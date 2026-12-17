import { h } from '../lib/dom.js';
import { state } from '../state.js';
import { toast } from '../ui.js';
import * as api from '../lib/api.js';

const clean = (s) => String(s || '').replace(/[^A-Za-z0-9]/g, '');
const PAGE_SIZE = 100;

const fmtTime = (iso) => {
  try {
    return new Date(iso).toLocaleString('uk-UA', {
      timeZone: 'Europe/Kyiv',
      day: '2-digit', month: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  } catch { return iso || ''; }
};

function highlight(text, queries) {
  const s = String(text || '');
  const qs = [...new Set(queries.map((q) => String(q || '').toLowerCase()).filter(Boolean))];
  if (!qs.length) return s;

  let parts = [s];
  for (const q of qs) {
    const next = [];
    for (const part of parts) {
      if (typeof part !== 'string') { next.push(part); continue; }
      const lo = part.toLowerCase();
      let i = 0, j;
      while ((j = lo.indexOf(q, i)) >= 0) {
        if (j > i) next.push(part.slice(i, j));
        next.push(h('mark', {}, part.slice(j, j + q.length)));
        i = j + q.length;
      }
      next.push(part.slice(i));
    }
    parts = next;
  }
  return parts;
}

function shortEmail(email) {
  const s = String(email || '');
  const at = s.indexOf('@');
  return at > 0 ? s.slice(0, at) : s;
}

function userLabel(r) {
  return r.user_full_name || r.user_login || r.created_by_short || shortEmail(r.created_by) || '—';
}

export function renderScansAdmin() {
  const st = {
    rows: [],
    total: 0,
    page: 0,
    sortKey: 'created_at',
    sortDir: 'desc',
    timer: null,
    loading: false
  };

  const queryInput = h('input', {
    type: 'search',
    placeholder: 'ШК (мін. 4 символи)…',
    oninput: () => scheduleSearch()
  });

  const whSelect = h('select', { onchange: () => { st.page = 0; doSearch(); } },
    h('option', { value: '' }, 'Усі склади'),
    ...(state.warehouses || []).map((w) =>
      h('option', { value: String(w.id) }, w.display_name || w.name)
    )
  );

  const userInput = h('input', {
    type: 'search',
    placeholder: 'Користувач (логін / ПІБ / email)…',
    oninput: () => scheduleSearch()
  });

  const fromInput = h('input', {
    type: 'datetime-local',
    onchange: () => { st.page = 0; doSearch(); }
  });

  const toInput = h('input', {
    type: 'datetime-local',
    onchange: () => { st.page = 0; doSearch(); }
  });

  const summary = h('p', { class: 'muted' }, 'Завантаження…');
  const tbody = h('tbody');
  const paginationBox = h('div', { class: 'row between wrap', style: 'gap: 8px; margin-top: 10px;' });

  const columns = [
    { key: 'created_at', label: 'Час (Київ)' },
    { key: 'warehouse', label: 'Склад' },
    { key: 'warehouse_barcode', label: 'Складський ШК' },
    { key: 'postal_code', label: 'Поштовий ШК' },
    { key: 'user', label: 'Користувач' }
  ];

  const thead = h('thead', {}, h('tr', {},
    ...columns.map((col) => h('th', {
      style: 'cursor: pointer; user-select: none; white-space: nowrap;',
      title: 'Натисніть для сортування',
      onclick: () => {
        if (st.sortKey === col.key) {
          st.sortDir = st.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          st.sortKey = col.key;
          st.sortDir = 'desc';
        }
        st.page = 0;
        doSearch();
      }
    }, `${col.label}${st.sortKey === col.key ? (st.sortDir === 'asc' ? ' ▲' : ' ▼') : ''}`))
  ));

  const table = h('div', { class: 'table-wrap' },
    h('table', {}, thead, tbody)
  );

  function drawRows() {
    if (!st.rows.length) {
      tbody.replaceChildren(h('tr', {}, h('td', { colspan: 5, class: 'muted' }, 'Нічого не знайдено')));
      return;
    }

    const rawQ = queryInput.value.trim();
    const qs = [rawQ, clean(rawQ)].filter((x, i, a) => x && a.indexOf(x) === i);

    tbody.replaceChildren(st.rows.map((r) => h('tr', {},
      h('td', { class: 'muted' }, fmtTime(r.created_at)),
      h('td', {}, r.warehouse_name || '—'),
      h('td', { class: 'mono' }, highlight(r.warehouse_barcode, qs)),
      h('td', { class: 'mono' }, highlight(r.postal_code, qs)),
      h('td', {}, userLabel(r))
    )));
  }

  function renderPagination() {
    const totalPages = Math.max(1, Math.ceil(st.total / PAGE_SIZE));
    const pageNum = st.page + 1;

    const prevBtn = h('button', {
      class: 'btn sm',
      type: 'button',
      disabled: st.page <= 0,
      onclick: () => { if (st.page > 0) { st.page--; doSearch(); } }
    }, '← Попередня');

    const nextBtn = h('button', {
      class: 'btn sm',
      type: 'button',
      disabled: st.page + 1 >= totalPages,
      onclick: () => { if (st.page + 1 < totalPages) { st.page++; doSearch(); } }
    }, 'Наступна →');

    paginationBox.replaceChildren(
      h('span', { class: 'muted', style: 'font-size: 0.82rem;' }, `Сторінка ${pageNum} з ${totalPages} · записів: ${st.total}`),
      h('div', { class: 'row', style: 'gap: 6px;' }, prevBtn, nextBtn)
    );
  }

  function buildParams() {
    const rawQuery = queryInput.value.trim();
    const q = rawQuery.length >= 4 ? rawQuery : '';
    const wh = whSelect.value ? Number(whSelect.value) : null;
    const usr = userInput.value.trim();
    const fromVal = fromInput.value ? new Date(fromInput.value).toISOString() : null;
    const toVal = toInput.value ? new Date(toInput.value).toISOString() : null;

    return {
      rawQuery,
      query: q,
      warehouseId: wh,
      user: usr,
      from: fromVal,
      to: toVal
    };
  }

  function validateParams(p) {
    const hasOther = p.warehouseId || p.user || p.from || p.to;

    if (p.rawQuery && p.rawQuery.length < 4 && !hasOther) {
      summary.textContent = 'Для пошуку по ШК введіть мінімум 4 символи.';
      return false;
    }

    if (p.from && p.to) {
      const diff = new Date(p.to).getTime() - new Date(p.from).getTime();
      if (diff < 0) {
        toast('Початок періоду більший за кінець', 'error');
        return false;
      }
      if (diff > 366 * 24 * 3600 * 1000) {
        toast('Період занадто великий (максимум 1 рік)', 'error');
        return false;
      }
    }

    return true;
  }

  function scheduleSearch() {
    clearTimeout(st.timer);
    st.timer = setTimeout(() => {
      const p = buildParams();
      if (p.rawQuery && p.rawQuery.length < 4) {
        const hasOther = p.warehouseId || p.user || p.from || p.to;
        if (!hasOther) {
          summary.textContent = 'Для пошуку по ШК введіть мінімум 4 символи.';
          return;
        }
      }
      st.page = 0;
      doSearch();
    }, 450);
  }

  async function doSearch() {
    if (st.loading) return;

    const p = buildParams();
    if (!validateParams(p)) return;

    st.loading = true;
    summary.textContent = 'Пошук…';

    try {
      const res = await api.searchParcelScans({
        query: p.query,
        warehouseId: p.warehouseId,
        user: p.user,
        from: p.from,
        to: p.to,
        limit: PAGE_SIZE,
        offset: st.page * PAGE_SIZE,
        sortKey: st.sortKey,
        sortDir: st.sortDir
      });

      st.rows = res.rows || [];
      st.total = Number(res.total || 0);
      drawRows();
      renderPagination();

      summary.textContent = st.total
        ? `Знайдено записів: ${st.total}`
        : 'Нічого не знайдено';
    } catch (e) {
      console.error(e);
      summary.textContent = 'Помилка пошуку';
      toast('Помилка пошуку', 'error');
    } finally {
      st.loading = false;
    }
  }

  const searchBtn = h('button', {
    class: 'btn primary sm',
    type: 'button',
    onclick: () => { st.page = 0; doSearch(); }
  }, 'Шукати');

  const resetBtn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick: () => {
      queryInput.value = '';
      whSelect.value = '';
      userInput.value = '';
      fromInput.value = '';
      toInput.value = '';
      st.page = 0;
      doSearch();
    }
  }, 'Скинути фільтри');

  const recentBtn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick: () => {
      queryInput.value = '';
      whSelect.value = '';
      userInput.value = '';
      fromInput.value = '';
      toInput.value = '';
      st.page = 0;
      st.sortKey = 'created_at';
      st.sortDir = 'desc';
      doSearch();
    }
  }, 'Останні 100');

  setTimeout(() => doSearch(), 0);

  return h('div', { class: 'card stack' },
    h('div', { class: 'row between wrap', style: 'gap: 8px;' },
      h('h3', { style: 'margin: 0;' }, 'Пошук сканів ШК'),
      h('div', { class: 'row wrap', style: 'gap: 6px;' }, searchBtn, recentBtn, resetBtn)
    ),
    h('div', { class: 'grid3' },
      h('label', { class: 'field' }, h('span', {}, 'Пошук по ШК (мін. 4)'), queryInput),
      h('label', { class: 'field' }, h('span', {}, 'Склад'), whSelect),
      h('label', { class: 'field' }, h('span', {}, 'Користувач'), userInput)
    ),
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', {}, 'Період з'), fromInput),
      h('label', { class: 'field' }, h('span', {}, 'Період по'), toInput)
    ),
    summary,
    table,
    paginationBox
  );
}
