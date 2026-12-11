import { h } from '../../lib/dom.js';
import { makeCopyable, badge, groupBy } from './shared.js';

export function renderNPView(data) {
  if (!data.length) return h('div', { class: 'muted', style: 'padding: 20px;' }, 'Немає даних');

  // Групуємо дані по складу
  const grouped = groupBy(data, 'warehouse');

  return h('div', { class: 'stack' }, 
    Object.keys(grouped).map(warehouseName => {
      const items = grouped[warehouseName];
      const first = items[0];

      return h('div', { class: 'tm-card' },
        // Заголовок картки (Склад)
        h('div', { class: 'tm-header' },
          h('div', {},
            h('div', { class: 'tm-title' }, 
              h('span', { style: 'font-size: 20px;' }, '📦'), // Іконка
              makeCopyable(warehouseName),
              badge(first.dispatch_time || 'день-в-день', 'green'),
              badge(`Категорія ДОС: ${first.dos_category || '—'}`, 'blue')
            ),
            h('div', { class: 'tm-subtitle' },
              h('span', {}, makeCopyable(first.dos_shipment_type)),
              h('span', {}, '📍 ', makeCopyable(first.warehouse_address))
            )
          ),
          h('div', {}, badge(`${items.length} підкатегорій`, 'purple'))
        ),

        // Таблиця з підкатегоріями
        h('div', { style: 'overflow-x: auto;' },
          h('table', { class: 'tm-table' },
            h('thead', {}, h('tr', {},
              h('th', {}, 'Підкатегорія в ДОС'),
              h('th', {}, 'Тип відправки в ДОС'),
              h('th', {}, 'Граничне время заказа')
            )),
            h('tbody', {}, 
              items.map(row => h('tr', {},
                h('td', {}, makeCopyable(row.dos_subcategory)),
                h('td', {}, row.dos_shipment_type || '—'),
                h('td', {}, 
                  h('div', { style: 'font-weight: 600;' }, makeCopyable(row.cutoff_time)),
                  row.cutoff_time ? h('div', { style: 'margin-top: 4px;' }, badge(row.cutoff_time.includes('сб') ? 'сб, нд до 13:00' : 'пн-пт', 'orange')) : null
                )
              ))
            )
          )
        )
      );
    })
  );
}
