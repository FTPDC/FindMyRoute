import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';
import { run } from './shared.js';

// --- ВИПРАВЛЕНО: Тепер функція приймає і label (назву), і key (системне ім'я) ---
function buildSelect(label, key, options, currentValue, emptyLabel = '— Оберіть —') {
  const opts = options.map(opt => {
    const val = typeof opt === 'string' ? opt : opt.name;
    return h('option', { value: val, selected: val === currentValue }, val);
  });

  if (currentValue && !options.some(o => (typeof o === 'string' ? o : o.name) === currentValue)) {
    opts.push(h('option', { value: currentValue, selected: true }, `${currentValue} (немає в довіднику)`));import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';
import { run } from './shared.js';

// --- ХЕЛПЕРИ ---
const clean = (s) => String(s || '').replace(/[^A-Za-z0-9]/g, '');

function shortEmail(email) {
  const s = String(email || '');
  const i = s.indexOf('@');
  return i > 0 ? s.slice(0, i) : s;
}

function whLabel(name) {
  if (!name) return 'Без складу';
  const w = (state.warehouses || []).find((x) => x.name === name || x.display_name === name);
  return w?.display_name || w?.name || name;
}

function buildSelect(label, key, options, currentValue, emptyLabel = '— Оберіть —') {
  const opts = options.map((opt) => {
    const val = typeof opt === 'string' ? opt : opt.name;
    const text = typeof opt === 'string' ? opt : (opt.display_name ? `${opt.display_name}` : opt.name);
    return h('option', { value: val, selected: val === currentValue }, text);
  });

  if (currentValue && !options.some((o) => (typeof o === 'string' ? o : o.name) === currentValue)) {
    opts.push(h('option', { value: currentValue, selected: true }, `${currentValue} (немає в довіднику)`));
  }

  return h('label', { class: 'field' },
    h('span', {}, label),
    h('select', { name: key },
      h('option', { value: '' }, emptyLabel),
      ...opts
    )
  );
}

function buildInput(label, key, value, isTextArea = false) {
  return h('label', { class: 'field' },
    h('span', {}, label),
    isTextArea
      ? h('textarea', { name: key, rows: 3, style: 'resize: vertical;' }, value || '')
      : h('input', { name: key, value: value || '', maxlength: 255 })
  );
}

// --- МОДАЛЬНЕ ВІКНО ---
function openTimingDialog(config, existingRow = null) {
  const dlg = h('dialog', { class: 'tm-modal', style: 'width: min(680px, 96vw); padding: 0; overflow: hidden;' });
  const isEdit = !!existingRow;

  const closeX = h('button', {
    type: 'button',
    class: 'x',
    'aria-label': 'Закрити',
    style: 'font-size: 22px; line-height: 1; padding: 4px 8px;',
    onclick: () => dlg.close()
  }, '×');

  const subtitleText = existingRow
    ? (existingRow[config.subtitleKey] || existingRow[config.titleKey] || '')
    : '';

  const header = h('div', { class: 'tm-modal-head' },
    h('div', {},
      h('h3', { style: 'margin: 0; font-size: 1.15rem;' }, isEdit ? `Редагування: ${config.title}` : `Новий запис: ${config.title}`),
      subtitleText ? h('div', { class: 'muted', style: 'font-size: 0.82rem; margin-top: 2px;' }, subtitleText) : null
    ),
    closeX
  );

  const form = h('form', { class: 'tm-modal-form' });

  const fields = config.fields.map((f) => {
    const val = existingRow ? existingRow[f.key] : '';
    if (f.type === 'warehouse') return buildSelect(f.label, f.key, state.warehouses, val, '— Без складу —');
    if (f.type === 'subcategory') return buildSelect(f.label, f.key, state.subcategories, val, '— Без підкатегорії —');
    return buildInput(f.label, f.key, val, f.type === 'textarea');
  });

  const body = h('div', { class: 'tm-modal-body' },
    h('div', { class: 'grid2' }, ...fields)
  );

  const footer = h('div', { class: 'tm-modal-foot' },
    h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Скасувати'),
    h('button', { class: 'btn primary', type: 'submit' }, isEdit ? 'Зберегти зміни' : 'Створити')
  );

  form.append(header, body, footer);
  form.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {};
    config.fields.forEach((f) => {
      payload[f.key] = String(fd.get(f.key) || '').trim() || null;
    });

    const action = isEdit
      ? () => api.updateRow(config.tableName, existingRow.id, payload)
      : () => api.insertRow(config.tableName, payload);

    run(action, isEdit ? 'Оновлено' : 'Додано').then(() => dlg.close());
  };

  dlg.append(form);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// --- КАРТКА ---
function buildTimingCard(config, row) {
  const whName = row[config.badgeKey];
  const whText = whName ? whLabel(whName) : 'Без складу';
  const title = row[config.titleKey] || '—';
  const subtitle = row[config.subtitleKey] || '';
  const snippet = row[config.snippetKey] || '';

  const copyText = [title, subtitle, snippet].filter(Boolean).join(' | ');

  return h('article', { class: 'tm-admin-card' },
    h('div', { class: 'tm-admin-card-head' },
      h('span', { class: 'tm-wh-pill' },
        h('span', { style: 'font-size: 11px;' }, '🏢'),
        whText
      ),
      h('button', {
        type: 'button',
        class: 'x',
        title: 'Скопіювати дані картки',
        style: 'margin-left: auto;',
        onclick: () => {
          navigator.clipboard?.writeText(copyText).then(() => toast('Скопійовано', 'success')).catch(() => {});
        }
      }, '⧉')
    ),

    h('div', { class: 'tm-admin-title' }, title),
    subtitle ? h('div', { class: 'tm-admin-sub mono' }, subtitle) : null,

    h('div', { class: 'tm-metrics-row' },
      ...config.metrics.map((m) => h('div', { class: `tm-metric ${m.tone === 'green' ? 'green' : ''}` },
        h('div', { class: 'tm-metric-label' }, m.label),
        h('div', { class: 'tm-metric-val' }, row[m.key] || '—')
      ))
    ),

    snippet ? h('div', { class: 'tm-snippet' }, snippet) : null,

    h('div', { class: 'tm-admin-card-foot' },
      h('button', {
        type: 'button',
        class: 'link danger-link',
        style: 'color: var(--bad);',
        onclick: () => {
          if (confirm('Видалити цей запис?')) {
            run(() => api.deleteRow(config.tableName, row.id), 'Видалено');
          }
        }
      }, 'Видалити'),
      h('button', {
        type: 'button',
        class: 'link',
        style: 'margin-left: auto; font-weight: 700;',
        onclick: () => openTimingDialog(config, row)
      }, 'Детальніше / Редагувати ›')
    )
  );
}

// --- ГОЛОВНИЙ РЕНДЕР ВКЛАДКИ ---
function renderTimingsGrid(config) {
  const data = state[config.tableName] || [];
  let query = '';

  const grid = h('div', { class: 'tm-admin-grid' });
  const countBadge = h('span', { class: 'badge' }, `${data.length} записів`);

  const draw = () => {
    const q = query.trim().toLowerCase();
    const filtered = !q ? data : data.filter((row) => {
      return config.searchKeys.some((k) => String(row[k] || '').toLowerCase().includes(q));
    });

    countBadge.textContent = `${filtered.length} з ${data.length}`;

    if (!filtered.length) {
      grid.replaceChildren(
        h('div', { class: 'card empty muted', style: 'grid-column: 1 / -1;' }, 'Немає записів')
      );
      return;
    }

    grid.replaceChildren(...filtered.map((row) => buildTimingCard(config, row)));
  };

  const searchInput = h('input', {
    type: 'search',
    placeholder: 'Фільтр за назвою, складом, підкатегорією…',
    style: 'flex: 1; min-width: 220px;',
    oninput: () => { query = searchInput.value; draw(); }
  });

  draw();

  return h('div', { class: 'stack' },
    h('div', { class: 'card tm-admin-top' },
      h('div', { class: 'row between wrap', style: 'gap: 12px;' },
        h('div', {},
          h('div', { class: 'row wrap', style: 'gap: 8px; align-items: center;' },
            h('span', { class: 'badge brand' }, 'Редагування'),
            h('h2', { style: 'margin: 0; font-size: 1.1rem;' }, config.title),
            countBadge
          ),
          h('p', { class: 'muted', style: 'margin-top: 4px; font-size: 0.85rem;' }, config.description)
        ),
        h('div', { class: 'row wrap', style: 'gap: 8px;' },
          h('button', {
            class: 'btn primary',
            type: 'button',
            onclick: () => openTimingDialog(config)
          }, '+ Додати запис')
        )
      ),
      h('div', { class: 'row', style: 'margin-top: 12px;' }, searchInput)
    ),
    grid
  );
}

// --- КОНФІГУРАЦІЇ ДЛЯ 4 ВКЛАДОК ---

export function renderTimingsNP() {
  return renderTimingsGrid({
    title: 'Тайминги Нова Пошта',
    description: 'Картки у сітці з чіткими бейджами. Повне редагування відкривається у модальному вікні.',
    tableName: 'timings_np',
    badgeKey: 'warehouse',
    titleKey: 'dos_subcategory',
    subtitleKey: 'dos_shipment_type',
    snippetKey: 'warehouse_address',
    searchKeys: ['warehouse', 'dos_subcategory', 'dos_shipment_type', 'warehouse_address', 'cutoff_time', 'dos_category'],
    metrics: [
      { label: 'ЗАКРИТТЯ', key: 'cutoff_time' },
      { label: 'ВІДПРАВКА', key: 'dispatch_time' },
      { label: 'КАТЕГОРІЯ', key: 'dos_category', tone: 'green' }
    ],
    fields: [
      { key: 'warehouse', label: 'Склад', type: 'warehouse' },
      { key: 'dos_subcategory', label: 'Підкатегорія в ДОС', type: 'subcategory' },
      { key: 'dispatch_time', label: 'Відправка' },
      { key: 'cutoff_time', label: 'Граничний час замовлення' },
      { key: 'dos_category', label: 'Категорія в ДОС' },
      { key: 'dos_shipment_type', label: 'Тип відправлення в ДОС' },
      { key: 'warehouse_address', label: 'Адреса складу', type: 'textarea' }
    ]
  });
}

export function renderTimingsPickup() {
  return renderTimingsGrid({
    title: 'Тайминги Самовивіз',
    description: 'Картки складів самовивозу з ключовими годинами та контактами.',
    tableName: 'timings_pickup',
    badgeKey: 'warehouse',
    titleKey: 'dos_subcategory',
    subtitleKey: 'dos_category',
    snippetKey: 'address',
    searchKeys: ['warehouse', 'dos_subcategory', 'dos_category', 'address', 'contact_person', 'issue_time'],
    metrics: [
      { label: 'ВИДАЧА', key: 'issue_time' },
      { label: 'ГРАНИЧНИЙ', key: 'cutoff_time_today' },
      { label: 'ОТРИМАННЯ', key: 'receipt_time', tone: 'green' }
    ],
    fields: [
      { key: 'warehouse', label: 'Склад', type: 'warehouse' },
      { key: 'dos_subcategory', label: 'Підкатегорія в ДОС', type: 'subcategory' },
      { key: 'issue_time', label: 'Час видачі' },
      { key: 'cutoff_time_today', label: 'Граничний час сьогодні' },
      { key: 'dos_category', label: 'Категорія в ДОС' },
      { key: 'receipt_time', label: 'Отримання після замовлення' },
      { key: 'contact_person', label: 'Контактна особа' },
      { key: 'address', label: 'Адреса', type: 'textarea' },
      { key: 'work_schedule', label: 'Графік роботи', type: 'textarea' }
    ]
  });
}

export function renderTimingsStore() {
  return renderTimingsGrid({
    title: 'Тайминги Магазин',
    description: 'Графік доставки замовлень до магазинів. Картки з бейджами та повним редагуванням.',
    tableName: 'timings_store',
    badgeKey: 'priority_warehouse',
    titleKey: 'route_name',
    subtitleKey: 'subcategory',
    snippetKey: 'comment',
    searchKeys: ['route_name', 'priority_warehouse', 'subcategory', 'closing_day', 'closing_time', 'delivery_day', 'comment'],
    metrics: [
      { label: 'ЗАКРИТТЯ', key: 'closing_time' },
      { label: 'ПРИЙОМ', key: 'closing_day' },
      { label: 'ДОСТАВКА', key: 'delivery_day', tone: 'green' }
    ],
    fields: [
      { key: 'route_name', label: 'Маршрут' },
      { key: 'priority_warehouse', label: 'Пріоритетний склад', type: 'warehouse' },
      { key: 'subcategory', label: 'Підкатегорія', type: 'subcategory' },
      { key: 'closing_day', label: 'День закриття' },
      { key: 'closing_time', label: 'Таймінг закриття' },
      { key: 'delivery_day', label: 'День доставки' },
      { key: 'comment', label: 'Коментар', type: 'textarea' }
    ]
  });
}

export function renderTimingsDropshipping() {
  return renderTimingsGrid({
    title: 'Дропшипінг НП',
    description: 'Відправлення дропшипінгу Новою Поштою. Картки у сітці 2–3 в ряд.',
    tableName: 'timings_dropshipping',
    badgeKey: 'city_warehouse',
    titleKey: 'dos_subcategory',
    subtitleKey: 'dos_delivery_type',
    snippetKey: 'shipping_address',
    searchKeys: ['city_warehouse', 'dos_subcategory', 'dos_delivery_type', 'shipping_address', 'warehouse_address', 'contact_person'],
    metrics: [
      { label: 'ЗАКРИТТЯ', key: 'cutoff_time' },
      { label: 'ВІДПРАВКА', key: 'dispatch_time' },
      { label: 'ТИП', key: 'dos_delivery_type', tone: 'green' }
    ],
    fields: [
      { key: 'city_warehouse', label: 'Місто / Склад', type: 'warehouse' },
      { key: 'dos_subcategory', label: 'Підкатегорія в ДОС', type: 'subcategory' },
      { key: 'dispatch_time', label: 'Відправка' },
      { key: 'cutoff_time', label: 'Граничний час замовлення' },
      { key: 'dos_category', label: 'Категорія в ДОС' },
      { key: 'dos_delivery_type', label: 'Тип доставки в ДОС' },
      { key: 'contact_person', label: 'Контактна особа' },
      { key: 'shipping_address', label: 'Адреса відправки', type: 'textarea' },
      { key: 'warehouse_address', label: 'Адреса складу', type: 'textarea' }
    ]
  });
}
  }

  return h('label', { class: 'field' }, 
    h('span', {}, label), 
    // ВИПРАВЛЕНО: тепер атрибут name дорівнює key (наприклад, "warehouse")
    h('select', { name: key }, 
      h('option', { value: '' }, emptyLabel),
      ...opts
    )
  );
}

function buildInput(label, key, value, isTextArea = false) {
  return h('label', { class: 'field' }, 
    h('span', {}, label),
    isTextArea 
      ? h('textarea', { name: key, rows: 3, style: 'resize: vertical;' }, value || '')
      : h('input', { name: key, value: value || '', maxlength: 255 })
  );
}

function openTimingDialog(tableName, title, columns, existingRow = null) {
  const dlg = h('dialog', { style: 'width: min(800px, 95vw); padding: 20px;' });
  const form = h('form', { class: 'stack', style: 'max-height: 80vh; overflow-y: auto; padding-right: 8px;' });
  
  const isEdit = !!existingRow;
  const dialogTitle = isEdit ? `Редагувати: ${title}` : `Додати: ${title}`;

  const formFields = columns.map(col => {
    const val = existingRow ? existingRow[col.key] : '';
    
    // ВИПРАВЛЕНО: передаємо col.label та col.key
    if (col.type === 'warehouse') {
      return buildSelect(col.label, col.key, state.warehouses, val);
    }
    if (col.type === 'subcategory') {
      return buildSelect(col.label, col.key, state.subcategories, val);
    }
    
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
          
          columns.forEach(col => {
            payload[col.key] = String(fd.get(col.key) || '').trim() || null;
          });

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

export function renderTimingsTable(title, tableName, columns) {
  const data = state[tableName] || [];

  const td = (text) => h('td', { style: 'padding: 10px 12px; border-bottom: 1px solid var(--line); font-size: 13px; vertical-align: top; max-width: 300px; word-wrap: break-word;' }, text || '—');

  const table = h('table', { style: 'width: 100%; border-collapse: collapse; text-align: left;' },
    h('thead', {}, h('tr', {}, 
      columns.map(col => h('th', { style: 'padding: 12px; border-bottom: 2px solid var(--line); font-weight: 600; font-size: 12px; text-transform: uppercase; color: var(--muted); white-space: nowrap;' }, col.label)),
      h('th', { style: 'padding: 12px; border-bottom: 2px solid var(--line); width: 80px;' }, 'Дії')
    )),
    h('tbody', {}, 
      data.length ? data.map(row => h('tr', {}, 
        columns.map(col => td(row[col.key])),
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
