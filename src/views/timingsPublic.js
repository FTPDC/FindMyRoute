import { h, $ } from '../lib/dom.js';
import { state } from '../state.js';

export function renderPublicTimings() {
  const view = $('#timingsView');
  let currentSubTab = 'np'; // 'np', 'pickup', 'store', 'dropshipping'

  const draw = () => {
    // Кнопки підвкладок
    const subTabs = h('div', { class: 'row', style: 'margin-bottom: 20px; flex-wrap: wrap; gap: 8px;' },
      h('button', { class: 'btn ' + (currentSubTab === 'np' ? 'primary' : ''), onclick: () => { currentSubTab = 'np'; draw(); } }, 'Нова Пошта'),
      h('button', { class: 'btn ' + (currentSubTab === 'pickup' ? 'primary' : ''), onclick: () => { currentSubTab = 'pickup'; draw(); } }, 'Самовивіз'),
      h('button', { class: 'btn ' + (currentSubTab === 'store' ? 'primary' : ''), onclick: () => { currentSubTab = 'store'; draw(); } }, 'Доставка в магазини'),
      h('button', { class: 'btn ' + (currentSubTab === 'dropshipping' ? 'primary' : ''), onclick: () => { currentSubTab = 'dropshipping'; draw(); } }, 'Дропшипінг')
    );

    // Визначаємо, які дані та колонки показувати
    let title = '', data = [], columns = [];

    if (currentSubTab === 'np') {
      title = 'Відправка Новою Поштою';
      data = state.timings_np || [];
      columns = [
        { key: 'warehouse', label: 'Склад' }, { key: 'dispatch_time', label: 'Відправка' },
        { key: 'cutoff_time', label: 'Граничний час' }, { key: 'dos_subcategory', label: 'Підкатегорія' },
        { key: 'dos_shipment_type', label: 'Тип' }, { key: 'warehouse_address', label: 'Адреса' }
      ];
    } else if (currentSubTab === 'pickup') {
      title = 'Самовивіз зі складів';
      data = state.timings_pickup || [];
      columns = [
        { key: 'warehouse', label: 'Склад' }, { key: 'issue_time', label: 'Час видачі' },
        { key: 'cutoff_time_today', label: 'Граничний час' }, { key: 'address', label: 'Адреса' },
        { key: 'work_schedule', label: 'Графік роботи' }, { key: 'contact_person', label: 'Контакт' }
      ];
    } else if (currentSubTab === 'store') {
      title = 'Графік доставки до магазинів';
      data = state.timings_store || [];
      columns = [
        { key: 'route_name', label: 'Маршрут' }, { key: 'priority_warehouse', label: 'Склад' },
        { key: 'subcategory', label: 'Підкатегорія' }, { key: 'closing_day', label: 'День закриття' },
        { key: 'closing_time', label: 'Час' }, { key: 'delivery_day', label: 'Доставка' }
      ];
    } else if (currentSubTab === 'dropshipping') {
      title = 'Дропшипінг НП';
      data = state.timings_dropshipping || [];
      columns = [
        { key: 'city_warehouse', label: 'Місто/Склад' }, { key: 'cutoff_time', label: 'Граничний час' },
        { key: 'contact_person', label: 'Контакт' }, { key: 'shipping_address', label: 'Адреса відправки' }
      ];
    }

    const td = (text) => h('td', { style: 'padding: 12px; border-bottom: 1px solid var(--line); font-size: 14px; vertical-align: top;' }, text || '—');

    const table = h('table', { style: 'width: 100%; border-collapse: collapse; text-align: left;' },
      h('thead', {}, h('tr', {}, 
        columns.map(col => h('th', { style: 'padding: 12px; border-bottom: 2px solid var(--line); font-weight: 600; font-size: 12px; text-transform: uppercase; color: var(--muted); white-space: nowrap;' }, col.label))
      )),
      h('tbody', {}, 
        data.length ? data.map(row => h('tr', {}, columns.map(col => td(row[col.key]))))
        : h('tr', {}, h('td', { colspan: columns.length, style: 'padding: 20px; text-align: center; color: var(--muted);' }, 'Дані відсутні'))
      )
    );

    const content = h('div', { class: 'card stack' },
      h('h2', {}, title),
      h('div', { style: 'overflow-x: auto;' }, table)
    );

    view.replaceChildren(h('div', { class: 'stack' }, subTabs, content));
  };

  draw();
}
