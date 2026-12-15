import { h, $ } from '../lib/dom.js';
import { state } from '../state.js';
import { closingCountdown } from '../lib/time.js';
import { mountRouteMap, unmountMaps } from './routeMap.js';

const expanded = new Set();        // розгорнуті карти маршрутів
const descExpanded = new Set();    // розгорнуті повні описи + списки зупинок
let showAll = false, lastRoutes = null;

const uniq = (a) => [...new Set(a.filter(Boolean))].sort((x, y) => x.localeCompare(y, 'uk'));
const thead = (...c) => h('thead', {}, h('tr', {}, c.map((t) => h('th', {}, t))));

// Локальна SVG-іконка піна (без глобального рефакторингу таймингів)
function pinSvg(size = 13) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.style.flexShrink = '0';

  ['M12 21s-6-5.35-6-10a6 6 0 0 1 12 0c0 4.65-6 10-6 10z', 'M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'].forEach((d) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  });
  return svg;
}

function highlight(text, q) {
  if (!q || q.length < 2) return text;
  const out = [], lo = text.toLowerCase();
  let i = 0, j;
  while ((j = lo.indexOf(q, i)) >= 0) {
    if (j > i) out.push(text.slice(i, j));
    out.push(h('mark', {}, text.slice(j, j + q.length)));
    i = j + q.length;
  }
  out.push(text.slice(i));
  return out;
}

function shortDesc(d = '') {
  const p = d.split(/\s*(?:→|->|>|,|\|)\s*/).filter(Boolean);
  return p.length <= 3 ? d : `${p[0]} → ${p[1]} … ${p.at(-1)}`;
}

export function countdownEl(day, time) {
  const c = closingCountdown(day, time);
  return h('span', { class: `cd ${c ? c.level : 'hidden'}`, 'data-day': day || '', 'data-time': time || '', title: c ? `Найближче закриття: ${c.title} (Київ)` : null },
    c ? `${c.level === 'urgent' ? 'залишилось' : 'через'} ${c.text}` : '');
}
export const refreshCountdowns = () => document.querySelectorAll('.cd').forEach((el) => el.replaceWith(countdownEl(el.dataset.day, el.dataset.time)));

function card(route, q, wh) {
  const scheds = state.schedules.filter((s) => s.route_id === route.id && (!wh || s.warehouse === wh));
  const cities = state.cities.filter((c) => c.route_id === route.id).map((c) => c.city_name).sort((a, b) => a.localeCompare(b, 'uk'));
  const hits = q ? cities.filter((c) => c.toLowerCase().includes(q)) : [];
  const open = expanded.has(route.id);
  const isDescOpen = descExpanded.has(route.id);

  const short = h('p', { class: 'desc' + (isDescOpen ? ' hidden' : '') }, shortDesc(route.route_description));
  const full = h('p', { class: 'desc' + (isDescOpen ? '' : ' hidden') }, highlight(route.route_description || '', q));
  const list = h('div', { class: 'cities' + (isDescOpen ? '' : ' hidden') }, h('span', { class: 'muted' }, `Населені пункти (${cities.length}):`),
    cities.map((c) => h('span', { class: 'chip' + (q && c.toLowerCase().includes(q) ? ' hit' : '') }, c)));

  const more = h('button', {
    class: 'link',
    type: 'button',
    onclick() {
      const collapsed = full.classList.toggle('hidden');
      short.classList.toggle('hidden', !collapsed);
      list.classList.toggle('hidden', collapsed);
      more.textContent = collapsed ? 'Показати всі зупинки' : 'Згорнути';
      if (collapsed) descExpanded.delete(route.id);
      else descExpanded.add(route.id);
    }
  }, isDescOpen ? 'Згорнути' : 'Показати всі зупинки');

  const status = h('span', { class: 'muted' }), canvas = h('div', { class: 'map' });
  const panel = h('div', { class: 'map-panel' + (open ? '' : ' hidden') }, status, canvas);
  const mount = () => mountRouteMap(canvas, status, route, state.cities, q);
  const btn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick() {
      if (expanded.delete(route.id)) { panel.classList.add('hidden'); unmountMaps(route.id); btn.textContent = 'Карта маршруту'; }
      else { expanded.add(route.id); panel.classList.remove('hidden'); btn.textContent = 'Сховати карту'; mount(); }
    }
  }, open ? 'Сховати карту' : 'Карта маршруту');
  if (open) requestAnimationFrame(mount);

  const rows = scheds.length ? scheds.map((s) => h('tr', {},
    h('td', { class: 'strong' }, s.warehouse),
    h('td', {}, s.subcategory ? h('span', { class: 'badge' }, s.subcategory) : '—'),
    h('td', {}, h('b', {}, s.closing_day || '—'), ' ', s.closing_time && h('span', { class: 'badge warn' }, s.closing_time), h('div', {}, countdownEl(s.closing_day, s.closing_time))),
    h('td', {}, h('span', { class: 'badge info' }, s.loading_day || '—')),
    h('td', {}, h('span', { class: 'badge ok' }, s.delivery_day || '—'))))
    : [h('tr', {}, h('td', { colspan: 5, class: 'muted' }, 'Графіки по складах ще не додані'))];

  return h('article', { class: 'card route' },
    h('header', {},
      h('div', {}, h('div', { class: 'row wrap' }, h('span', { class: 'badge brand' }, `Маршрут №${route.route_number}`),
        h('span', { class: 'badge' }, `Звідки: ${route.origin}`),
        hits.map((c) => h('span', { class: 'badge ok', style: 'display:inline-flex; align-items:center; gap:4px;' }, pinSvg(), c))), short, full, more),
      btn),
    h('div', { class: 'table-wrap' }, h('table', {}, thead('Склад', 'Підкатегорія', 'Закриття замовлень', 'Завантаження', 'Доставка'), h('tbody', {}, rows))),
    panel, list);
}

function fillSelect(sel, label, values) {
  const cur = sel.value;
  sel.replaceChildren(h('option', { value: '' }, `${label} (${values.length})`), values.map((v) => h('option', { value: v }, v)));
  sel.value = values.includes(cur) ? cur : '';
}

function populate() {
  fillSelect($('#whFilter'), 'Усі склади', uniq(state.schedules.map((s) => s.warehouse)));
  fillSelect($('#originFilter'), 'Усі напрямки', uniq(state.routes.map((r) => r.origin)));
  const names = uniq(state.cities.map((c) => c.city_name.trim()));
  
  const step = Math.max(1, Math.floor(names.length / 6));
  $('#quickCities').replaceChildren(h('span', { class: 'muted' }, 'Приклади:'),
    names.filter((_, i) => i % step === 0).slice(0, 6).map((n) => h('button', { class: 'chip btn-chip', type: 'button', onclick: () => setQuery(n) }, n)));
  $('#registry tbody').replaceChildren(state.routes.map((r) => h('tr', { class: 'click', tabindex: 0, onclick: () => setQuery(`№${r.route_number}`) },
    h('td', { class: 'strong' }, `№${r.route_number}`), h('td', {}, r.origin), h('td', {}, r.route_description),
    h('td', { class: 'muted' }, uniq(state.schedules.filter((s) => s.route_id === r.id).map((s) => s.warehouse)).join(', ')),
    h('td', {}, state.cities.filter((c) => c.route_id === r.id).length))));
}

function setQuery(v) { $('#searchInput').value = v; renderSearch(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

function updateAutocomplete(query) {
  const dropdown = $('#autocompleteDropdown');
  if (!query || query.length < 1) {
    dropdown.classList.add('hidden');
    return;
  }
  const q = query.toLowerCase();
  const matches = uniq(state.cities.map(c => c.city_name)).filter(c => c.toLowerCase().includes(q)).slice(0, 8);

  if (matches.length === 0) {
    dropdown.classList.add('hidden');
    return;
  }

  dropdown.replaceChildren(...matches.map(city => {
    const routeIds = state.cities.filter(c => c.city_name === city).map(c => c.route_id);
    const nums = state.routes.filter(r => routeIds.includes(r.id)).map(r => `№${r.route_number}`).join(', ');
    return h('button', { class: 'autocomplete-item', type: 'button', onclick: () => {
      setQuery(city);
      dropdown.classList.add('hidden');
    }},
      h('b', {}, city),
      h('span', { class: 'badge brand' }, `Маршрут ${nums}`)
    );
  }));
  dropdown.classList.remove('hidden');
}

export function renderSearch() {
  if (lastRoutes !== state.routes) { lastRoutes = state.routes; populate(); }
  const q = $('#searchInput').value.trim().toLowerCase(), wh = $('#whFilter').value, org = $('#originFilter').value;
  $('#clearBtn').classList.toggle('hidden', !q);
  unmountMaps();

  const num = q.replace(/^№\s*/, '');
  const matched = state.routes.filter((r) => {
    if (r.is_active === false || (org && r.origin !== org)) return false;
    if (wh && !state.schedules.some((s) => s.route_id === r.id && s.warehouse === wh)) return false;
    if (!q) return true;
    return String(r.route_number) === num || (r.route_description || '').toLowerCase().includes(q)
      || state.cities.some((c) => c.route_id === r.id && c.city_name.toLowerCase().includes(q));
  });
  const isDefault = !q && !wh && !org, shown = isDefault ? matched.slice(0, 5) : matched;
  $('#summary').textContent = isDefault
    ? `Показано 5 маршрутів для прикладу (усього ${matched.length}). Введіть назву міста або № маршруту.`
    : `Знайдено маршрутів: ${matched.length}`;
  $('#results').replaceChildren(shown.length ? shown.map((r) => card(r, q, wh))
    : h('div', { class: 'card empty' }, h('h3', {}, 'Нічого не знайдено'), h('p', { class: 'muted' }, 'Змініть запит або скиньте фільтри.')));
}

export function initSearch() {
  let t;
  $('#searchInput').addEventListener('input', (e) => { 
    const val = e.target.value.trim();
    updateAutocomplete(val);
    
    clearTimeout(t); 
    t = setTimeout(renderSearch, 150); 
  });
  
  $('#clearBtn').addEventListener('click', () => { 
    $('#searchInput').value = ''; 
    $('#autocompleteDropdown').classList.add('hidden');
    renderSearch(); 
  });
  
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrapper')) {
      $('#autocompleteDropdown').classList.add('hidden');
    }
  });
  
  $('#whFilter').addEventListener('change', renderSearch);
  $('#originFilter').addEventListener('change', renderSearch);
  $('#toggleAll').addEventListener('click', () => {
    showAll = !showAll;
    $('#registry').classList.toggle('hidden', !showAll);
    $('#toggleAll').textContent = showAll ? 'Сховати реєстр' : 'Реєстр маршрутів';
  });

  // Додаємо кнопки "Розгорнути всі" / "Згорнути всі" під блоком "Київ: час"
  const clockEl = $('#clock');
  if (clockEl && !$('#expandAllRoutes')) {
    const badgeEl = clockEl.closest('.badge') || clockEl.parentElement;
    const parent = badgeEl.parentElement;
    badgeEl.remove();

    const rightBox = h('div', { class: 'stack', style: 'gap: 6px; align-items: flex-end;' },
      badgeEl,
      h('div', { class: 'row', style: 'gap: 6px; flex-wrap: wrap; justify-content: flex-end;' },
        h('button', {
          id: 'expandAllRoutes',
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            state.routes.forEach((r) => descExpanded.add(r.id));
            renderSearch();
          }
        }, 'Розгорнути всі'),
        h('button', {
          id: 'collapseAllRoutes',
          class: 'btn sm',
          type: 'button',
          onclick: () => {
            descExpanded.clear();
            renderSearch();
          }
        }, 'Згорнути всі')
      )
    );
    parent.append(rightBox);
  }
}
