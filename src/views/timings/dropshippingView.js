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

const arrowsIcon = () => svgIcon(['M17 3l4 4-4 4', 'M3 7h18', 'M7 21l-4-4 4-4', 'M21 17H3'], 20);
const phoneIcon = () => svgIcon(['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'], 15, 'tm-meta-icon');
const pinIcon = () => svgIcon([ 'M12 21s-6-5.35-6-10a6 6 0 0 1 12 0c0 4.65-6 10-6 10z', 'M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'], 15, 'tm-meta-icon');
export function renderDropshippingView(data) {
  if (!data.length) return h('div', { class: 'muted', style: 'padding: 20px;' }, 'Немає даних');

  const grouped = groupBy(data, 'city_warehouse');

  return h('div', { class: 'tm-stack' },
    Object.keys(grouped).map(cityWarehouse => {
      const items = grouped[cityWarehouse];
      const first = items[0];

      return h('div', { class: 'tm-card' },
        h('div', { class: 'tm-header' },
          h('div', { class: 'tm-header-left' },
            h('div', { class: 'tm-icon-box', style: 'background: #ec4899;' }, arrowsIcon()), // Рожева іконка
            h('div', {},
              h('div', { class: 'tm-title-row' },
                h('span', { class: 'tm-title' }, makeCopyable(cityWarehouse)),
                badge(`Відправка: ${first.dispatch_time || 'день-в-день'}`, 'green')
              ),
              h('div', { class: 'tm-subtitle' },
               first.warehouse_address ? h('span', { class: 'tm-meta-item' }, pinIcon(), 'Адреса складу: ', makeCopyable(first.warehouse_address)) : null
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

        h('div', { class: 'tm-grid', style: 'grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));' },
          h('div', { class: 'tm-grid-cell' },
            h('div', { class: 'tm-label' }, 'Граничний час замовлення'),
            h('div', { class: 'tm-value' }, makeCopyable(first.cutoff_time || '—'))
          ),
          h('div', { class: 'tm-grid-cell' },
            h('div', { class: 'tm-label' }, 'Категорія в ДОС'),
            h('div', { class: 'tm-value' }, first.dos_category || '—')
          ),
          h('div', { class: 'tm-grid-cell' },
            h('div', { class: 'tm-label' }, 'Підкатегорія в ДОС'),
            h('div', { class: 'tm-value' }, h('span', { class: 'tm-code-chip' }, makeCopyable(first.dos_subcategory)))
          ),
          h('div', { class: 'tm-grid-cell' },
            h('div', { class: 'tm-label' }, 'Тип доставки в ДОС'),
            h('div', { class: 'tm-value' }, first.dos_delivery_type || '—')
          ),
          h('div', { class: 'tm-grid-cell', style: 'grid-column: span 2; background: #eff6ff; border-color: #bfdbfe;' },
            h('div', { class: 'tm-label', style: 'color: #1e40af;' }, 'Адреса відправки (НП)'),
            h('div', { class: 'tm-value', style: 'color: #1d4ed8;' }, makeCopyable(first.shipping_address || '—'))
          )
        )
      );
    })
  );
}
