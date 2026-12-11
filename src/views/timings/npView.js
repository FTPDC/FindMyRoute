import { h } from '../../lib/dom.js';
import { makeCopyable, badge, groupBy } from './shared.js';

function svgIcon(paths, size = 16, extraClass = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  if (extraClass) svg.setAttribute('class', extraClass);

  paths.forEach(d => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  });
  return svg;
}

function cubeIcon() {
  return svgIcon([
    'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z',
    'M3.27 6.96L12 12.01l8.73-5.05',
    'M12 22.08V12'
  ], 20);
}

function branchIcon() {
  return svgIcon([
    'M3 21h18',
    'M5 21V7l8-4v18',
    'M19 21V11l-6-4',
    'M9 9h1',
    'M9 13h1',
    'M9 17h1'
  ], 15, 'tm-meta-icon');
}

function pinIcon() {
  return svgIcon([
    'M12 21s-6-5.35-6-10a6 6 0 0 1 12 0c0 4.65-6 10-6 10z',
    'M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'
  ], 15, 'tm-meta-icon');
}

function parseCutoffTime(raw) {
  if (!raw) return { main: '—', note: '' };
  const match = raw.match(/^([^(]+?)(?:\s*\(([^)]+)\))?$/);
  if (!match) return { main: raw, note: '' };

  const main = match[1].trim().replace(/^(\d{1,2}:\d{2}):00$/, '$1');
  const note = match[2] ? match[2].trim() : '';
  return { main, note };
}

function makeCodeChip(text) {
  if (!text) return '—';
  const el = makeCopyable(text);
  el.className = 'tm-code-chip';
  return el;
}

export function renderNPView(data) {
  if (!data.length) return h('div', { class: 'muted', style: 'padding: 20px;' }, 'Немає даних');

  const grouped = groupBy(data, 'warehouse');

  return h('div', { class: 'tm-stack' },
    Object.keys(grouped).map(warehouseName => {
      const items = grouped[warehouseName];
      const first = items[0];

      return h('div', { class: 'tm-card' },
        h('div', { class: 'tm-header' },
          h('div', { class: 'tm-header-left' },
            h('div', { class: 'tm-icon-box' }, cubeIcon()),
            h('div', {},
              h('div', { class: 'tm-title-row' },
                h('span', { class: 'tm-title' }, makeCopyable(warehouseName)),
                badge(`Відправка: ${first.dispatch_time || 'день-в-день'}`, 'green'),
                badge(`Категорія в ДОС: ${first.dos_category || 'Новая почта'}`, 'blue')
              ),
              h('div', { class: 'tm-subtitle' },
                first.dos_shipment_type
                  ? h('span', { class: 'tm-meta-item' }, branchIcon(), makeCopyable(first.dos_shipment_type))
                  : null,
                first.warehouse_address
                  ? h('span', { class: 'tm-meta-item' }, pinIcon(), makeCopyable(first.warehouse_address))
                  : null
              )
            )
          ),
          h('div', {}, badge(`${items.length} підкатегорій`, 'purple'))
        ),

        h('div', { style: 'overflow-x: auto;' },
          h('table', { class: 'tm-table' },
            h('thead', {}, h('tr', {},
              h('th', {}, 'Підкатегорія в ДОС'),
              h('th', {}, 'Тип відправки в ДОС'),
              h('th', { style: 'text-align: right;' }, 'Граничне время заказа')
            )),
            h('tbody', {},
              items.map(row => {
                const time = parseCutoffTime(row.cutoff_time);
                const isDefaultDays = !time.note || time.note.toLowerCase() === 'пн-пт';

                return h('tr', {},
                  h('td', {}, makeCodeChip(row.dos_subcategory)),
                  h('td', {}, row.dos_shipment_type || '—'),
                  h('td', {},
                    h('div', { class: 'tm-time-cell' },
                      time.note ? badge(time.note, isDefaultDays ? 'gray' : 'orange') : null,
                      h('span', { class: 'tm-time-main' }, makeCopyable(time.main))
                    )
                  )
                );
              })
            )
          )
        )
      );
    })
  );
}
