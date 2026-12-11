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

const storeIcon = () => svgIcon(['M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'], 20);

export function renderStoreView(data) {
  if (!data.length) return h('div', { class: 'muted', style: 'padding: 20px;' }, 'Немає даних');

  const grouped = groupBy(data, 'route_name');

  return h('div', { class: 'tm-stack' },
    Object.keys(grouped).map(routeName => {
      const items = grouped[routeName];
      const first = items[0];

      return h('div', { class: 'tm-card' },
        h('div', { class: 'tm-header' },
          h('div', { class: 'tm-header-left' },
            h('div', { class: 'tm-icon-box', style: 'background: #4f46e5;' }, storeIcon()),
            h('div', {},
              h('div', { class: 'tm-title-row' },
                h('span', { class: 'tm-title' }, makeCopyable(routeName)),
                badge(`Пріоритетний склад: ${first.priority_warehouse || '—'}`, 'purple')
              )
            )
          ),
          h('div', {}, badge(`${items.length} напрямків`, 'gray'))
        ),

        h('div', { style: 'overflow-x: auto;' },
          h('table', { class: 'tm-table' },
            h('thead', {}, h('tr', {},
              h('th', {}, 'Склад відвантаження'),
              h('th', {}, 'Підкатегорія в ДОС'),
              h('th', {}, 'Закриття'),
              h('th', { style: 'text-align: right;' }, 'Таймінг закриття'),
              h('th', { style: 'text-align: center;' }, 'Доставка')
            )),
            h('tbody', {},
              items.map(row => h('tr', {},
                h('td', {}, makeCopyable(row.priority_warehouse)),
                h('td', {}, h('span', { class: 'tm-code-chip' }, makeCopyable(row.subcategory))),
                h('td', {}, row.closing_day || '—'),
                h('td', { style: 'text-align: right;' }, 
                  h('span', { class: 'tm-time-main' }, makeCopyable(row.closing_time)),
                  row.closing_time && row.closing_time.includes('ПН') ? h('div', { style: 'margin-top:4px;' }, badge('ПН 14:00', 'orange')) : null
                ),
                h('td', { style: 'text-align: center;' }, badge(row.delivery_day || '—', 'purple'))
              ))
            )
          )
        ),
        
        // Блок коментаря (якщо є)
        first.comment ? h('div', { style: 'padding: 14px 20px; background: #fffbeb; border-top: 1px solid #fde68a; display: flex; gap: 10px; align-items: flex-start;' },
          h('span', { style: 'font-size: 16px;' }, '💡'),
          h('div', { style: 'font-size: 13px; color: #92400e; line-height: 1.4;' }, first.comment)
        ) : null
      );
    })
  );
}
