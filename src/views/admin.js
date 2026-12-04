import { h, $ } from '../lib/dom.js';
import { state } from '../state.js';
import { toast } from '../ui.js';
import * as api from '../lib/api.js';
import { routeError, scheduleError, cityError } from '../lib/validate.js';
import { reverseGeocode } from '../lib/geo.js';
import { L, baseLayer } from './routeMap.js';

let reload, selected = null, picker = null, dictPicker = null;
let currentTab = 'routes'; // 'routes' або 'dictionaries'

const val = (fd, k) => String(fd.get(k) ?? '').trim();
const field = (label, name, value = '', attrs = {}) => h('label', { class: 'field' }, h('span', {}, label), h('input', { name, value, maxlength: 100, ...attrs }));
const fail = (e) => { console.error(e); toast('Операцію відхилено (немає прав або некоректні дані)', 'error'); };

async function run(fn, okMsg) {
  try { await fn(); toast(okMsg, 'success'); await reload(); } catch (e) { fail(e); }
}

export function initAdmin(reloadFn) { reload = reloadFn; }

export function renderAdmin() {
  const v = $('#adminView');
  $('#adminDot').classList.toggle('hidden', !state.isAdmin);
  
  // Очищаємо карти при перемиканні вкладок
  if (picker) { picker.remove(); picker = null; }
  if (dictPicker) { dictPicker.remove(); dictPicker = null; }

  if (!state.user) return v.replaceChildren(loginCard());
  if (!state.isAdmin) return v.replaceChildren(h('div', { class: 'card narrow' }, 
    h('h2', {}, 'Немає доступу'),
    h('p', { class: 'muted' }, 'Обліковий запис не входить до списку адміністраторів.'), 
    h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
  ));

  v.replaceChildren(dashboard());
  
  if (currentTab === 'routes' && selected) mountPicker();
  if (currentTab === 'dictionaries') mountDictPicker();
}

function openAccessRequestDialog() {
  const formUrl = 'https://docs.google.com/forms/d/e/1FAIpQLSek6jZdcP4gs3t_PE_UH3dFpTwauPIJFTaiWN_S70_GdqthOA/viewform?embedded=true';
  const dlg = h('dialog', {
    style: 'width: min(720px, 95vw); max-height: 90vh; padding: 18px; overflow: hidden;'
  });

  const closeBtn = h('button', {
    type: 'button',
    class: 'btn sm',
    onclick: () => dlg.close()
  }, 'Закрити');

  const header = h('div', {
    class: 'row between',
    style: 'margin-bottom: 12px;'
  }, h('h3', {}, 'Запит на доступ до адмін-панелі'), closeBtn);

  const frame = h('iframe', {
    src: formUrl,
    title: 'Форма запиту на доступ',
    loading: 'lazy',
    style: 'width: 100%; height: 76vh; max-height: 760px; border: 0; border-radius: 12px; display: block;'
  });

  dlg.append(header, frame);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

function loginCard() {
  const err = h('div', { class: 'alert hidden', role: 'alert' });
  const btn = h('button', { class: 'btn primary block', type: 'submit' }, 'Увійти');
  const form = h('form', { class: 'stack', async onsubmit(e) {
    e.preventDefault(); err.classList.add('hidden'); btn.disabled = true;
    const fd = new FormData(form);
    try { await api.signIn(val(fd, 'email'), String(fd.get('password'))); toast('Вхід виконано', 'success'); }
    catch { err.textContent = 'Невірний email або пароль'; err.classList.remove('hidden'); await new Promise((r) => setTimeout(r, 1200)); }
    btn.disabled = false;
  } }, field('Email', 'email', '', { type: 'email', required: true, autocomplete: 'username' }),
    field('Пароль', 'password', '', { type: 'password', required: true, autocomplete: 'current-password', maxlength: 200 }), err, btn);

  const requestBtn = h('button', {
    type: 'button',
    class: 'link',
    style: 'text-align:center; width:100%; margin-top:4px;',
    onclick: openAccessRequestDialog
  }, 'Немає облікового запису? Подати заявку на доступ');

  return h('div', { class: 'card narrow' }, h('h2', {}, 'Вхід для адміністратора'), form, requestBtn);
}

function dashboard() {
  const header = h('div', { class: 'card row between' }, 
    h('div', {}, h('b', {}, state.user.email), h('div', { class: 'muted' }, 'Адміністратор')),
    h('div', { class: 'row' }, 
      h('button', { class: 'btn ' + (currentTab === 'routes' ? 'primary' : ''), onclick: () => { currentTab = 'routes'; renderAdmin(); } }, 'Маршрути'),
      h('button', { class: 'btn ' + (currentTab === 'dictionaries' ? 'primary' : ''), onclick: () => { currentTab = 'dictionaries'; renderAdmin(); } }, 'Довідники'),
      h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
    )
  );

  if (currentTab === 'dictionaries') {
    return h('div', { class: 'stack' }, header, renderDictionaries());
  }

  // --- ВКЛАДКА МАРШРУТИ ---
  const filter = h('input', { type: 'search', placeholder: 'Фільтр за № або містом…', oninput: () => drawList() });
  const list = h('div', { class: 'list' });
  const editor = h('div', { class: 'stack' });
  
  const drawList = () => {
    const f = filter.value.trim().toLowerCase();
    list.replaceChildren(state.routes.filter((r) => !f || String(r.route_number).includes(f) || r.origin.toLowerCase().includes(f) || (r.route_description || '').toLowerCase().includes(f)
      || state.cities.some((c) => c.route_id === r.id && c.city_name.toLowerCase().includes(f)))
      .map((r) => h('button', { type: 'button', class: 'item' + (r.id === selected ? ' active' : ''), onclick: () => { selected = r.id; renderAdmin(); } },
        h('div', { class: 'row between' }, h('b', {}, `№${r.route_number} · ${r.origin}`), h('span', { class: 'badge ' + (r.is_active ? 'ok' : '') }, r.is_active ? 'Активний' : 'Вимкнено')),
        h('small', { class: 'muted' }, r.route_description))));
  };
  
  drawList();
  const route = state.routes.find((r) => r.id === selected);
  editor.append(route ? routeEditor(route) : h('div', { class: 'card empty muted' }, 'Оберіть маршрут зі списку.'));

  return h('div', { class: 'stack' }, header,
    h('div', { class: 'row end' }, h('button', { class: 'btn primary', onclick: newRouteDialog }, '+ Новий маршрут')),
    h('div', { class: 'admin-grid' }, h('aside', { class: 'card' }, h('h3', {}, `Маршрути (${state.routes.length})`), filter, list), editor)
  );
}

// --- ВКЛАДКА ДОВІДНИКИ ---
function renderDictionaries() {
  const drawList = (type, title, items, formatItem) => {
    const input = h('input', { placeholder: `Нова назва для ${title.toLowerCase()}...` });
    const addBtn = h('button', { class: 'btn primary', onclick: () => {
      const n = input.value.trim(); if (!n) return;
      run(() => api.insertRow(type, { name: n }), `Додано до ${title}`);
      input.value = '';
    }}, 'Додати');

    return h('div', { class: 'card stack' },
      h('h3', {}, title),
      h('div', { class: 'row' }, input, addBtn),
      h('div', { class: 'list' }, items.map(item => h('div', { class: 'row between', style: 'padding: 8px 0; border-bottom: 1px solid var(--line)' },
        formatItem(item),
        h('button', { class: 'x', onclick: () => confirm('Видалити?') && run(() => api.deleteRow(type, item.id), 'Видалено') }, '✕')
      )))
    );
  };

  const editName = (type, item) => {
    const newName = prompt('Нова назва:', item.name);
    if (newName && newName !== item.name) run(() => api.updateRow(type, item.id, { name: newName }), 'Оновлено');
  };

  return h('div', { class: 'grid3' },
    drawList('warehouses', 'Склади', state.warehouses, (item) => h('span', { style: 'cursor:pointer', onclick: () => editName('warehouses', item) }, item.name)),
    drawList('subcategories', 'Підкатегорії', state.subcategories, (item) => h('span', { style: 'cursor:pointer', onclick: () => editName('subcategories', item) }, item.name)),
    
    // Блок для МІСТ (з координатами)
    h('div', { class: 'card stack' },
      h('h3', {}, 'Населені пункти (Міста)'),
      h('div', { class: 'row' }, 
        h('input', { id: 'dictCityName', placeholder: 'Назва міста...' }),
        h('button', { class: 'btn', onclick: () => {
          if (dictPicker) dictPicker.setView([49, 31], 6);
        }}, 'Вказати на карті')
      ),
      h('div', { class: 'row', style: 'margin-bottom: 8px' },
        h('input', { id: 'dictLat', placeholder: 'Широта (lat)', readonly: true }),
        h('input', { id: 'dictLng', placeholder: 'Довгота (lng)', readonly: true })
      ),
      h('button', { class: 'btn primary', onclick: () => {
        const n = $('#dictCityName').value.trim();
        const lat = parseFloat($('#dictLat').value);
        const lng = parseFloat($('#dictLng').value);
        if (!n || isNaN(lat) || isNaN(lng)) return toast('Вкажіть назву та клікніть на карту', 'error');
        run(() => api.insertRow('cities_directory', { name: n, lat, lng }), `Місто «${n}» додано`);
        $('#dictCityName').value = ''; $('#dictLat').value = ''; $('#dictLng').value = '';
      }}, 'Зберегти місто'),
      
      h('div', { id: 'dictMap', class: 'map small', style: 'margin-top: 10px; margin-bottom: 10px' }),
      
      h('div', { class: 'list' }, state.citiesDirectory.map(item => h('div', { class: 'row between', style: 'padding: 8px 0; border-bottom: 1px solid var(--line)' },
        h('span', { style: 'cursor:pointer', onclick: () => {
          const n = prompt('Нова назва:', item.name);
          if (n && n !== item.name) run(() => api.updateRow('cities_directory', item.id, { name: n }), 'Оновлено');
        }}, `${item.name} ${item.lat ? '📍' : '❌'}`),
        h('button', { class: 'x', onclick: () => confirm('Видалити?') && run(() => api.deleteRow('cities_directory', item.id), 'Видалено') }, '✕')
      )))
    )
  );
}

function mountDictPicker() {
  const el = $('#dictMap'); if (!el) return;
  dictPicker = L.map(el).setView([49, 31], 5); baseLayer().addTo(dictPicker);
  let marker = null;

  dictPicker.on('click', async (e) => {
    const latInput = $('#dictLat');
    const lngInput = $('#dictLng');
    const nameInput = $('#dictCityName');
    
    latInput.value = e.latlng.lat.toFixed(5);
    lngInput.value = e.latlng.lng.toFixed(5);
    
    if (marker) dictPicker.removeLayer(marker);
    marker = L.marker(e.latlng).addTo(dictPicker);

    nameInput.value = 'Визначення...';
    try { 
      nameInput.value = (await reverseGeocode(e.latlng.lat, e.latlng.lng)) || ''; 
    } catch { 
      nameInput.value = ''; 
      toast('Не вдалося визначити назву, введіть вручну', 'error'); 
    }
  });
}

// --- РЕДАКТОР МАРШРУТУ ---
function routeEditor(r) {
  const form = h('form', { class: 'card stack', onsubmit(e) {
    e.preventDefault(); const fd = new FormData(form);
    const patch = { route_number: parseInt(val(fd, 'n'), 10), origin: val(fd, 'o'), route_description: val(fd, 'd'), is_active: fd.has('a') };
    const msg = routeError(patch); if (msg) return toast(msg, 'error');
    run(() => api.updateRow('routes', r.id, patch), 'Маршрут збережено');
  } }, h('h3', {}, 'Паспорт маршруту'),
    h('div', { class: 'grid3' }, field('№', 'n', r.route_number, { type: 'number', min: 1, max: 9999, required: true }), field('Звідки', 'o', r.origin, { required: true }),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'a', checked: r.is_active }), 'Активний')),
    h('label', { class: 'field' }, h('span', {}, 'Послідовність зупинок'), h('textarea', { name: 'd', rows: 2, maxlength: 1000 }, r.route_description || '')),
    h('button', { class: 'btn primary', type: 'submit' }, 'Зберегти'));

  const scheds = state.schedules.filter((s) => s.route_id === r.id).map(scheduleForm);
  
  // Блок додавання міст до маршруту (через випадаючий список з довідника)
  const cityInput = h('select', { id: 'newCity', style: 'flex:1; padding: 9px 12px; border-radius: 11px; border: 1px solid var(--line); background: var(--bg)' },
    h('option', { value: '' }, 'Оберіть місто з довідника...'),
    state.citiesDirectory.map(c => h('option', { value: c.name }, c.name))
  );
  const cities = state.cities.filter((c) => c.route_id === r.id);
  const addCity = () => { 
    const n = cityInput.value; 
    if (!n) return;
    const m = cityError(n); 
    if (m) return toast(m, 'error'); 
    run(() => api.insertRow('route_cities', { route_id: r.id, city_name: n }), `«${n}» додано`); 
  };

  return h('div', { class: 'stack' }, form,
    h('div', { class: 'card stack' }, 
      h('div', { class: 'row between' }, h('h3', {}, 'Графіки по складах'),
        h('button', { class: 'btn sm', onclick: () => run(() => api.insertRow('route_schedules', { route_id: r.id, warehouse: state.warehouses[0]?.name || 'Новий', closing_day: 'пн', closing_time: '16:00', loading_day: 'вт', delivery_day: 'ср' }), 'Додано') }, '+ Склад')), 
      scheds
    ),
    h('div', { class: 'card stack' }, 
      h('h3', {}, `Населені пункти (${cities.length})`),
      h('div', { class: 'row' }, cityInput, h('button', { class: 'btn primary', onclick: addCity }, 'Додати з довідника')),
      h('div', { class: 'cities' }, cities.map((c) => h('span', { class: 'chip' }, c.city_name, h('button', { class: 'x', title: 'Видалити', onclick: () => confirm(`Видалити «${c.city_name}» з маршруту?`) && run(() => api.deleteRow('route_cities', c.id), 'Видалено') }, '✕'))))
    )
  );
}

function scheduleForm(s) {
  const whOptions = state.warehouses.map(w => h('option', { value: w.name, selected: w.name === s.warehouse }, w.name));
  const subcatOptions = [h('option', { value: '' }, '— Без підкатегорії —'), ...state.subcategories.map(sub => h('option', { value: sub.name, selected: sub.name === s.subcategory }, sub.name))];

  const form = h('form', { class: 'sub stack', onsubmit(e) {
    e.preventDefault(); const fd = new FormData(form);
    const p = Object.fromEntries(['warehouse', 'subcategory', 'closing_day', 'closing_time', 'loading_day', 'delivery_day'].map((k) => [k, val(fd, k)]));
    const msg = scheduleError(p); if (msg) return toast(msg, 'error');
    run(() => api.updateRow('route_schedules', s.id, p), 'Графік збережено');
  }}, 
    h('div', { class: 'grid2' }, 
      h('label', { class: 'field' }, h('span', {}, 'Склад'), h('select', { name: 'warehouse' }, whOptions)),
      h('label', { class: 'field' }, h('span', {}, 'Підкатегорія'), h('select', { name: 'subcategory' }, subcatOptions))
    ),
    h('div', { class: 'grid4' }, field('День закриття', 'closing_day', s.closing_day || '', { maxlength: 60 }), field('Час (ГГ:ХХ)', 'closing_time', s.closing_time || '', { maxlength: 5 }),
      field('Завантаження', 'loading_day', s.loading_day || '', { maxlength: 60 }), field('Доставка', 'delivery_day', s.delivery_day || '', { maxlength: 60 })),
    h('div', { class: 'row end' }, h('button', { class: 'btn danger sm', type: 'button', onclick: () => confirm('Видалити графік складу?') && run(() => api.deleteRow('route_schedules', s.id), 'Видалено') }, 'Видалити'),
      h('button', { class: 'btn sm primary', type: 'submit' }, 'Зберегти')));
  return form;
}

function mountPicker() {
  // Ця функція більше не використовується для вибору міст, 
  // але залишена, якщо ви захочете повернути карту в редактор
}

// --- СТВОРЕННЯ НОВОГО МАРШРУТУ ---
function newRouteDialog() {
  const dlg = h('dialog', {}), form = h('form', { class: 'stack', onsubmit: submit });
  
  async function submit(e) {
    e.preventDefault(); const fd = new FormData(form);
    const route = { route_number: parseInt(val(fd, 'n'), 10), origin: val(fd, 'o'), route_description: val(fd, 'd'), is_active: true };
    const cities = val(fd, 'c').split(',').map((s) => s.trim()).filter(Boolean);
    const sched = { warehouse: val(fd, 'w'), closing_day: val(fd, 'cd'), closing_time: val(fd, 'ct'), loading_day: val(fd, 'ld'), delivery_day: val(fd, 'dd') };
    
    const msg = routeError(route) || (sched.warehouse && scheduleError(sched)) || cities.map(cityError).find(Boolean);
    if (msg) return toast(msg, 'error');
    
    let created;
    try {
      created = await api.insertRow('routes', route);
      if (sched.warehouse) await api.insertRow('route_schedules', { ...sched, route_id: created.id });
      if (cities.length) await api.insertMany('route_cities', cities.map((city_name) => ({ route_id: created.id, city_name })));
      selected = created.id; dlg.close(); toast(`Маршрут №${route.route_number} створено`, 'success'); await reload();
    } catch (err) { 
      fail(err); 
      if (created) await api.deleteRow('routes', created.id).catch(() => {}); 
    } 
  }
  
  form.append(
    h('h3', {}, 'Новий маршрут'),
    h('div', { class: 'grid2' }, 
      field('№ *', 'n', '', { type: 'number', min: 1, max: 9999, required: true }), 
      field('Звідки *', 'o', '', { required: true })
    ),
    field('Опис (послідовність) *', 'd', '', { required: true, maxlength: 1000 }), 
    field('Населені пункти (через кому)', 'c', '', { maxlength: 2000 }),
    h('div', { class: 'grid2' }, 
      field('Склад', 'w'), 
      field('День закриття', 'cd', '', { maxlength: 60 }), 
      field('Час (ГГ:ХХ)', 'ct', '', { maxlength: 5 }), 
      field('Завантаження', 'ld', '', { maxlength: 60 }), 
      field('Доставка', 'dd', '', { maxlength: 60 })
    ),
    h('div', { class: 'row end' }, 
      h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Скасувати'), 
      h('button', { class: 'btn primary', type: 'submit' }, 'Створити')
    )
  );
  dlg.append(form); 
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); 
  dlg.showModal();
}
