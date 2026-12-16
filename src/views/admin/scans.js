import { h } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';

const clean = (s) => String(s || '').replace(/[^A-Za-z0-9]/g, '');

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

export function renderScansAdmin() {
  const st = { rows: [], query: '', timer: null };

  const input = h('input', {
    type: 'search',
    placeholder: 'Пошук за частиною ШК (мін. 3 символи)…',
    oninput: () => {
      st.query = input.value.trim();
      clearTimeout(st.timer);
      if (st.query.length >= 3) {
        st.timer = setTimeout(() => doSearch(st.query), 400);
      }
    },
    onkeydown: (e) => {
      if (e.key === 'Enter') { e.preventDefault(); doSearch(input.value.trim()); }
    }
  });

  const summary = h('p', { class: 'muted' }, 'Завантаження…');
  const tbody = h('tbody');

  const table = h('div', { class: 'table-wrap' },
    h('table', {},
      h('thead', {}, h('tr', {},
        h('th', {}, 'Час (Київ)'),
        h('th', {}, 'Складський ШК'),
        h('th', {}, 'Поштовий ШК')
      )),
      tbody
    )
  );

  function drawRows() {
    if (!st.rows.length) {
      tbody.replaceChildren(h('tr', {}, h('td', { colspan: 3, class: 'muted' }, 'Нічого не знайдено')));
      return;
    }
    const qRaw = st.query;
    const qClean = clean(st.query);
    const qs = [qRaw, qClean].filter((x, i, a) => x && a.indexOf(x) === i);

    tbody.replaceChildren(st.rows.map((r) => h('tr', {},
      h('td', { class: 'muted' }, fmtTime(r.created_at)),
      h('td', { class: 'mono' }, highlight(r.warehouse_barcode, qs)),
      h('td', { class: 'mono' }, highlight(r.postal_code, qs))
    )));
  }

  async function doSearch(query) {
    try {
      summary.textContent = 'Пошук…';
      const rows = await api.searchParcelScans(query || '', query ? 200 : 50);
      st.rows = rows;
      summary.textContent = query
        ? `Знайдено записів: ${rows.length}`
        : `Останні записи: ${rows.length}`;
      drawRows();
    } catch (e) {
      console.error(e);
      summary.textContent = 'Помилка пошуку';
      toast('Помилка пошуку', 'error');
    }
  }

  const searchBtn = h('button', { class: 'btn primary sm', type: 'button', onclick: () => doSearch(input.value.trim()) }, 'Шукати');
  const recentBtn = h('button', { class: 'btn sm', type: 'button', onclick: () => { input.value = ''; st.query = ''; doSearch(''); } }, 'Останні 50');
  const diagBtn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick: async () => {
      try {
        await api.searchParcelScans('', 1);
        toast('Зв’язок з БД OK', 'success');
      } catch (e) {
        toast('Помилка зв’язку з БД', 'error');
      }
    }
  }, 'Діагностика');

  setTimeout(() => doSearch(''), 0);

  return h('div', { class: 'card stack' },
    h('div', { class: 'row between wrap', style: 'gap: 8px;' },
      h('h3', {}, 'Сканування ШК — пошук'),
      h('div', { class: 'row wrap', style: 'gap: 6px;' }, searchBtn, recentBtn, diagBtn)
    ),
    input,
    summary,
    table
  );
}
