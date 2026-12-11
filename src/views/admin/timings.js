import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';
import { run } from './shared.js'; // Використовуємо ваш хелпер для запитів та перезавантаження

// --- ДОПОМІЖНІ ФУНКЦІЇ ---

// Генерує випадаючий список на основі довідника
function buildSelect(name, options, currentValue, emptyLabel = '— Оберіть —') {
  const opts = options.map(opt => {
    const val = typeof opt === 'string' ? opt : opt.name;
    return h('option', { value: val, selected: val === currentValue }, val);
  });

  // Якщо поточного значення немає в довіднику (наприклад, склад перейменували), додаємо його, щоб не втратити дані
  if (currentValue && !options.some(o => (typeof o === 'string' ? o : o.name) === currentValue)) {
    opts.push(h('option', { value: currentValue, selected: true }, `${currentValue} (немає в довіднику)`));
  }

  return h('label', { class: 'field' }, 
    h('span', {}, name), 
    h('select', { name: name }, 
      h('option', { value: '' }, emptyLabel),
      ...opts
    )
  );
}

// Генерує звичайне текстове поле
function buildInput(label, key, value, isTextArea = false) {
  return h('label', { class: 'field' }, 
    h('span', {}, label),
    isTextArea 
      ? h('textarea', { name: key, rows: 3, style: 'resize: vertical;' }, value || '')
      : h('input', { name: key, value: value || '', maxlength: 255 })
  );
}

// --- МОДАЛЬНЕ ВІКНО ДЛЯ ДОДАВАННЯ/РЕДАГУВАННЯ ---
function openTimingDialog(tableName, title, columns, existingRow = null) {
  const dlg = h('dialog', { style: 'width: min(800px, 95vw); padding: 20px;' });
  const form = h('form', { class: 'stack', style: 'max-height: 80vh; overflow-y: auto; padding-right: 8px;' });
  
  const isEdit = !!existingRow;
  const dialogTitle = isEdit ? `Редагувати: ${title}` : `Додати: ${title}`;

  // Генеруємо поля форми
  const formFields = columns.map(col => {
    const val = existingRow ? existingRow[col.key] : '';
    
    // Поля, які беремо з довідників
    if (col.type === 'warehouse') {
      return buildSelect(col.label, state.warehouses, val);
    }
    if (col.type === 'subcategory') {
      return buildSelect(col.label, state.subcategories, val);
    }
    
    // Звичайні текстові поля
    return buildInput(col.label, col.key, val, col.type === 'textarea');
  });

  form.append(
    h('h3', {}, dialogTitle),
    h('div', { class: 'grid2' }, ...formFields),
    h('div', { class: 'row end', style: 'margin-top: 16px;' },
      h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Скасувати'),
      h('button', { 
        class: 'btn primary', 
        type: 'submit',
        onclick: (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const payload = {};
          
          // Збираємо дані з форми
          columns.forEach(col => {
            payload[col.key] = String(fd.get(col.key) || '').trim() || null;
          });

          // Зберігаємо в БД
          const action = isEdit 
            ? () => api.updateRow(tableName, existingRow.id, payload)
            : () => api.insertRow(tableName, payload);

          run(action, isEdit ? 'Оновлено' : 'Додано').then(() => dlg.close());
        }
      }, isEdit ? 'Зберегти зміни' : 'Створити')
    )
  );

  dlg.append(form);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// --- УНІВЕРСАЛЬНИЙ РЕНДЕР ТАБЛИЦІ ---
export function renderTimingsTable(title, tableName, columns) {
  const data = state[tableName] || [];

  // Хелпер для комірок
  const td = (text) => h('td', { style: 'padding: 10px 12px; border-bottom: 1px solid var(--line); font-size: 13px; vertical-align: top; max-width: 300px; word-wrap: break-word;' }, text || '—');

  const table = h('table', { style: 'width: 100%; border-collapse: collapse; text-align: left;' },
    h('thead', {}, h('tr', {}, 
      columns.map(col => h('th', { style: 'padding: 12px; border-bottom: 2px solid var(--line); font-weight: 600; font-size: 12px; text-transform: uppercase; color: var(--muted); white-space: nowrap;' }, col.label)),
      h('th', { style: 'padding: 12px; border-bottom: 2px solid var(--line); width: 80px;' }, 'Дії') // Колонка для кнопок
    )),
    h('tbody', {}, 
      data.length ? data.map(row => h('tr', {}, 
        columns.map(col => td(row[col.key])),
        // Кнопки редагування та видалення
        h('td', { style: 'padding: 10px; border-bottom: 1px solid var(--line); white-space: nowrap;' },
          h('button', { class: 'btn sm', style: 'margin-right: 6px;', onclick: () => openTimingDialog(tableName, title, columns, row) }, '✎'),
          h('button', { class: 'btn danger sm', onclick: () => {
            if (confirm(`Видалити цей запис?`)) {
              run(() => api.deleteRow(tableName, row.id), 'Видалено');
            }
          } }, '✕')
        )
      )) : h('tr', {}, h('td', { colspan: columns.length + 1, style: 'padding: 20px; text-align: center; color: var(--muted);' }, 'Немає записів. Натисніть "+ Додати", щоб створити перший.'))
    )
  );

  return h('div', { class: 'card stack' },
    h('div', { class: 'row between' }, 
      h('h3', {}, `${title} (${data.length})`),
      h('button', { class: 'btn primary sm', onclick: () => openTimingDialog(tableName, title, columns) }, '+ Додати')
    ),
    h('div', { style: 'overflow-x: auto;' }, table)
  );
}

// --- КОНФІГУРАЦІЇ ДЛЯ КОЖНОЇ ВКЛАДКИ ---

export function renderTimingsNP() {
  const columns = [
    { key: 'warehouse', label: 'Склад', type: 'warehouse' },
    { key: 'dispatch_time', label: 'Відправка' },
    { key: 'cutoff_time', label: 'Граничний час' },
    { key: 'dos_category', label: 'Категорія' },
    { key: 'dos_subcategory', label: 'Підкатегорія', type: 'subcategory' },
    { key: 'dos_shipment_type', label: 'Тип' },
    { key: 'warehouse_address', label: 'Адреса', type: 'textarea' },
  ];
  return renderTimingsTable('Тайминги НП', 'timings_np', columns);
}

export function renderTimingsPickup() {
  const columns = [
    { key: 'warehouse', label: 'Склад', type: 'warehouse' },
    { key: 'issue_time', label: 'Час видачі' },
    { key: 'cutoff_time_today', label: 'Граничний час' },
    { key: 'dos_category', label: 'Категорія' },
    { key: 'dos_subcategory', label: 'Підкатегорія', type: 'subcategory' },
    { key: 'receipt_time', label: 'Отримання' },
    { key: 'address', label: 'Адреса', type: 'textarea' },
    { key: 'work_schedule', label: 'Графік', type: 'textarea' },
    { key: 'contact_person', label: 'Контакт' },
  ];
  return renderTimingsTable('Тайминги Самовивіз', 'timings_pickup', columns);
}

export function renderTimingsStore() {
  const columns = [
    { key: 'route_name', label: 'Маршрут' },
    { key: 'priority_warehouse', label: 'Пріоритетний склад', type: 'warehouse' },
    { key: 'subcategory', label: 'Підкатегорія', type: 'subcategory' },
    { key: 'closing_day', label: 'День закриття' },
    { key: 'closing_time', label: 'Таймінг закриття' },
    { key: 'delivery_day', label: 'День доставки' },
    { key: 'comment', label: 'Коментар', type: 'textarea' },
  ];
  return renderTimingsTable('Тайминги Магазин', 'timings_store', columns);
}

export function renderTimingsDropshipping() {
  const columns = [
    { key: 'city_warehouse', label: 'Місто/Склад', type: 'warehouse' },
    { key: 'dispatch_time', label: 'Відправка' },
    { key: 'cutoff_time', label: 'Граничний час' },
    { key: 'dos_category', label: 'Категорія в ДОС' },
    { key: 'dos_subcategory', label: 'Підкатегорія в ДОС', type: 'subcategory' },
    { key: 'dos_delivery_type', label: 'Тип доставки' },
    { key: 'contact_person', label: 'Контактна особа' },
    { key: 'shipping_address', label: 'Адреса відправки', type: 'textarea' },
    { key: 'warehouse_address', label: 'Адреса складу', type: 'textarea' },
  ];
  return renderTimingsTable('Дропшипінг НП', 'timings_dropshipping', columns);
}
