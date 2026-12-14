import { h } from '../../lib/dom.js';
import { makeCopyable, badge, groupBy } from './shared.js';

// Допоміжна функція для іконок (щоб не дублювати код з npView)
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

const homeIcon = () => svgIcon(['M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 22V12h6v10'], 20);
const phoneIcon = () => svgIcon(['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'], 15, 'tm-meta-icon');
const pinIcon = () => svgIcon(['M12 21s-6-5.35-6-10a6 6 0 0 1 12 0c0 4.65-6 10-6 10z', 'M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'], 15, 'tm-meta-icon');

export function renderPickupView(data) {
  if (!data.length) return h('div', { class: 'muted', style: 'padding: 20px;' }, 'Немає даних');

  const grouped = groupBy(data, 'warehouse');

  return h('div', { class: 'tm-stack' },
    Object.keys(grouped).map(warehouseName => {
      const items = grouped[warehouseName];
      const first = items[0];

      return h('div', { class: 'tm-card' },
        h('div', { class: 'tm-header' },
          h('div', { class: 'tm-header-left' },
            h('div', { class: 'tm-icon-box', style: 'background: #8b5cf6;' }, homeIcon()), // Фіолетова іконка
            h('div', {},
              h('div', { class: 'tm-title-row' },
                h('span', { class: 'tm-title' }, makeCopyable(warehouseName)),
                badge(`Категорія: ${first.dos_category || 'Доставка на магазин'}`, 'blue'),
                badge(first.dos_subcategory, 'purple')
              ),
              h('div', { class: 'tm-subtitle' },
                first.address ? h('span', { class: 'tm-meta-item' }, pinIcon(), makeCopyable(first.address)) : null
              )
            )
          ),
          h('div', {},
            first.contact_person ? h('div', { class: 'tm-grid-cell', style: 'padding: 8px 12px; display: flex; align-items: center; gap: 8px;' }, 
              phoneIcon(), 
              h('span', { style: 'font-size: 13px;' }, makeCopyable(first.contact_person))
            ) : null
          )
        ),

        h('div', { class: 'tm-grid' },
          // Блок 1: Час видачі
          h('div', { class: 'tm-grid-cell' },
            h('div', { class: 'tm-label' }, 'Час видачі'),
            h('div', { class: 'tm-value' }, makeCopyable(first.issue_time || '—'))
          ),
          // Блок 2: Граничний час
          h('div', { class: 'tm-grid-cell' },
            h('div', { class: 'tm-label' }, 'Граничний час замовлення'),
            h('div', { class: 'tm-value' }, makeCopyable(first.cutoff_time_today || '—')),
            h('div', { style: 'margin-top: 6px;' }, badge('щоб отримати сьогодні', 'gray'))
          ),
          // Блок 3: Графік роботи
          h('div', { class: 'tm-grid-cell' },
            h('div', { class: 'tm-label' }, 'Графік роботи'),
            h('div', { class: 'tm-value', style: 'white-space: pre-line;' }, first.work_schedule || '—')
          ),
          // Блок 4: Отримання
          h('div', { class: 'tm-grid-cell', style: 'background: #f0fdf4; border-color: #bbf7d0;' },
            h('div', { class: 'tm-label', style: 'color: #166534;' }, 'Отримання після замовлення'),
            h('div', { class: 'tm-value', style: 'color: #15803d;' }, makeCopyable(first.receipt_time || '—'))
          )
        )
      );
    })
  );
}
