import { h } from '../../lib/dom.js';
import { makeCopyable, badge, groupBy } from './shared.js';

// Розбиває "14:00:00 (сб -12:00, нд -вих)" на { main: "14:00", note: "сб -12:00, нд -вих" }
function parseCutoffTime(raw) {
  if (!raw) return { main: '—', note: '' };
  const match = raw.match(/^([^(]+?)(?:\s*\(([^)]+)\))?$/);
  if (!match) return { main: raw, note: '' };

  // Прибираємо зайві секунди ":00" в кінці (14:00:00 -> 14:00)
  const main = match[1].trim().replace(/^(\d{1,2}:\d{2}):00$/, '$1');
  const note = match[2] ? match[2].trim() : '';
  return { main, note };
}

// Робить плашку-чіп для підкатегорії ДОС із копіюванням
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
        // Шапка картки
        h('div', { class: 'tm-header' },
          h('div', { class: 'tm-header-left' },
            h('div', { class: 'tm-icon-box' }, '📦'),
            h('div', {},
              h('div', { class: 'tm-title-row' },
                h('span', { class: 'tm-title' }, makeCopyable(warehouseName)),
                badge(first.dispatch_time || 'день-в-день', 'green'),
                badge(`Категорія: ${first.dos_category || 'Новая почта'}`, 'blue')
              ),
              h('div', { class: 'tm-subtitle' },
                first.dos_shipment_type ? h('span', {}, '🏢 ', makeCopyable(first.dos_shipment_type)) : null,
                first.warehouse_address ? h('span', {}, '📍 ', makeCopyable(first.warehouse_address)) : null
              )
            )
          ),
          h('div', {}, badge(`${items.length} підкатегорій`, 'purple'))
        ),

        // Таблиця підкатегорій
        h('div', { style: 'overflow-x: auto;' },
          h('table', { class: 'tm-table' },
            h('thead', {}, h('tr', {},
              h('th', {}, 'Підкатегорія в ДОС'),
              h('th', {}, 'Тип відправки в ДОС'),
              h('th', { style: 'text-align: right;' }, 'Граничний час замовлення')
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
