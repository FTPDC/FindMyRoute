import { h } from '../../lib/dom.js';
import { state } from '../../state.js';
import * as api from '../../lib/api.js';

// Універсальна функція для рендеру таблиць таймингів
export function renderTimingsTable(title, tableName, columns) {
  // Отримуємо дані з вашого state (потрібно буде завантажити їх при старті)
  const data = state[tableName] || [];

  // Хелпер для створення комірки
  const td = (text) => h('td', { style: 'padding: 8px 12px; border-bottom: 1px solid var(--line); font-size: 13px; vertical-align: top;' }, text || '—');

  const table = h('table', { style: 'width: 100%; border-collapse: collapse; text-align: left;' },
    // Заголовок
    h('thead', {}, h('tr', {}, 
      columns.map(col => h('th', { style: 'padding: 12px; border-bottom: 2px solid var(--line); font-weight: 600; font-size: 12px; text-transform: uppercase; color: var(--muted);' }, col.label))
    )),
    // Тіло таблиці
    h('tbody', {}, 
      data.map(row => h('tr', { style: 'hover:background: var(--bg-soft);' }, 
        columns.map(col => td(row[col.key]))
      ))
    )
  );

  return h('div', { class: 'card stack' },
    h('div', { class: 'row between' }, 
      h('h3', {}, `${title} (${data.length})`),
      h('button', { class: 'btn sm', onclick: () => alert('Тут буде модалка для додавання') }, '+ Додати')
    ),
    h('div', { style: 'overflow-x: auto;' }, table) // Дозволяємо горизонтальний скрол
  );
}

// Експортуємо три різні вкладки
export function renderTimingsNP() {
  return renderTimingsTable('Тайминги НП', 'timings_np', [
    { key: 'warehouse', label: 'Склад' },
    { key: 'dispatch_time', label: 'Відправка' },
    { key: 'cutoff_time', label: 'Граничний час' },
    { key: 'dos_category', label: 'Категорія' },
    { key: 'dos_subcategory', label: 'Підкатегорія' },
    { key: 'dos_shipment_type', label: 'Тип' },
    { key: 'warehouse_address', label: 'Адреса' },
  ]);
}

export function renderTimingsPickup() {
  return renderTimingsTable('Тайминги Самовивіз', 'timings_pickup', [
    { key: 'warehouse', label: 'Склад' },
    { key: 'issue_time', label: 'Час видачі' },
    { key: 'cutoff_time_today', label: 'Граничний час' },
    { key: 'dos_subcategory', label: 'Підкатегорія' },
    { key: 'receipt_time', label: 'Отримання' },
    { key: 'address', label: 'Адреса' },
    { key: 'work_schedule', label: 'Графік' },
    { key: 'contact_person', label: 'Контакт' },
  ]);
}

export function renderTimingsStore() {
  return renderTimingsTable('Тайминги Магазин', 'timings_store', [
    { key: 'route_name', label: 'Маршрут' },
    { key: 'priority_warehouse', label: 'Пріоритетний склад' },
    { key: 'subcategory', label: 'Підкатегорія' },
    { key: 'closing_day', label: 'День закриття' },
    { key: 'closing_time', label: 'Таймінг закриття' },
    { key: 'delivery_day', label: 'День доставки' },
    { key: 'comment', label: 'Коментар' },
  ]);
}
export function renderTimingsDropshipping() {
  return renderTimingsTable('Дропшипінг НП', 'timings_dropshipping', [
    { key: 'city_warehouse', label: 'Місто/Склад' },
    { key: 'dispatch_time', label: 'Відправка' },
    { key: 'cutoff_time', label: 'Граничний час' },
    { key: 'dos_category', label: 'Категорія в ДОС' },
    { key: 'dos_subcategory', label: 'Підкатегорія в ДОС' },
    { key: 'dos_delivery_type', label: 'Тип доставки' },
    { key: 'contact_person', label: 'Контактна особа' },
    { key: 'shipping_address', label: 'Адреса відправки' },
    { key: 'warehouse_address', label: 'Адреса складу' },
  ]);
}
