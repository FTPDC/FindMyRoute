import { h, $ } from '../lib/dom.js';
import { state } from '../state.js';
import { toast } from '../ui.js';
import * as api from '../lib/api.js';
import { routeError, scheduleError, cityError } from '../lib/validate.js';
import { reverseGeocode } from '../lib/geo.js';
import { L, baseLayer } from './routeMap.js';

let reload, selected = null, picker = null;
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
  picker?.remove(); picker = null;
  if (!state.user) return v.replaceChildren(loginCard());
  if (!state.isAdmin) return v.replaceChildren(h('div', { class: 'card narrow' }, h('h2', {}, 'Немає доступу'),
    h('p', { class: 'muted' }, 'Обліковий запис не входить до списку адміністраторів.'), h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')));
  v.replaceChildren(dashboard());
  loadAudit();
  if (selected) mountPicker();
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
  return h('div', { class: 'card narrow' }, h('h2', {}, 'Вхід для адміністратора'), form);
}

function dashboard() {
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

  return h('div', { class: 'stack' },
    h('div', { class: 'card row between' }, h('div', {}, h('b', {}, state.user.email), h('div', { class: 'muted' }, 'Адміністратор')),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: newRouteDialog }, '+ Новий маршрут'), h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти'))),
    h('div', { class: 'admin-grid' }, h('aside', { class: 'card' }, h('h3', {}, `Маршрути (${state.routes.length})`), filter, list), editor),
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', {}, 'Журнал змін'), h('button', { class: 'link', onclick: loadAudit }, 'Оновити')),
      h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Час', 'Користувач', 'Дія', 'Об’єкт', 'Деталі'].map((t) => h('th', {}, t)))), h('tbody', { id: 'auditBody' })))));
}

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
  const cityInput = h('input', { id: 'newCity', placeholder: 'Назва міста або клік по карті', maxlength: 100 });
  const cities = state.cities.filter((c) => c.route_id === r.id);
  const addCity = () => { const n = cityInput.value.trim(), m = cityError(n); if (m) return toast(m, 'error'); run(() => api.insertRow('route_cities', { route_id: r.id, city_name: n }), `«${n}» додано`); };

  return h('div', { class: 'stack' }, form,
    h('div', { class: 'card stack' }, h('div', { class: 'row between' }, h('h3', {}, 'Графіки по складах'),
      h('button', { class: 'btn sm', onclick: () => run(() => api.insertRow('route_schedules', { route_id: r.id, warehouse: 'Новий склад' }), 'Додано') }, '+ Склад')), scheds),
    h('div', { class: 'card stack' }, h('h3', {}, `Населені пункти (${cities.length})`),
      h('div', { class: 'row' }, cityInput, h('button', { class: 'btn primary', onclick: addCity }, 'Додати')),
      h('div', { id: 'pickerMap', class: 'map small' }),
      h('div', { class: 'cities' }, cities.map((c) => h('span', { class: 'chip' }, c.city_name, h('button', { class: 'x', title: 'Видалити', onclick: () => confirm(`Видалити «${c.city_name}»?`) && run(() => api.deleteRow('route_cities', c.id), 'Видалено') }, '✕'))))));
}

function scheduleForm(s) {
  const form = h('form', { class: 'sub stack', onsubmit(e) {
    e.preventDefault(); const fd = new FormData(form);
    const p = Object.fromEntries(['warehouse', 'subcategory', 'closing_day', 'closing_time', 'loading_day', 'delivery_day'].map((k) => [k, val(fd, k)]));
    const msg = scheduleError(p); if (msg) return toast(msg, 'error');
    run(() => api.updateRow('route_schedules', s.id, p), 'Графік збережено');
  } }, h('div', { class: 'grid2' }, field('Склад', 'warehouse', s.warehouse), field('Підкатегорія', 'subcategory', s.subcategory || '', { maxlength: 60 })),
    h('div', { class: 'grid4' }, field('День закриття', 'closing_day', s.closing_day || '', { maxlength: 60 }), field('Час (ГГ:ХХ)', 'closing_time', s.closing_time || '', { maxlength: 5 }),
      field('Завантаження', 'loading_day', s.loading_day || '', { maxlength: 60 }), field('Доставка', 'delivery_day', s.delivery_day || '', { maxlength: 60 })),
    h('div', { class: 'row end' }, h('button', { class: 'btn danger sm', type: 'button', onclick: () => confirm('Видалити графік складу?') && run(() => api.deleteRow('route_schedules', s.id), 'Видалено') }, 'Видалити'),
      h('button', { class: 'btn sm primary', type: 'submit' }, 'Зберегти')));
  return form;
}

function mountPicker() {
  const el = $('#pickerMap'); if (!el) return;
  picker = L.map(el).setView([49, 31], 5); baseLayer().addTo(picker);
  picker.on('click', async (e) => {
    const input = $('#newCity'); input.value = 'Визначення…';
    try { input.value = (await reverseGeocode(e.latlng.lat, e.latlng.lng)) || ''; } catch { input.value = ''; toast('Не вдалося визначити назву', 'error'); }
  });
}

async function loadAudit() {
  const body = $('#auditBody'); if (!body) return;
  try {
    const rows = await api.loadAudit();
    body.replaceChildren(rows.length ? rows.map((l) => h('tr', {}, h('td', {}, new Date(l.created_at).toLocaleString('uk-UA')), h('td', {}, l.user_email || '—'),
      h('td', {}, l.action), h('td', {}, l.entity_type), h('td', { class: 'mono muted' }, JSON.stringify(l.details).slice(0, 120))))
      : h('tr', {}, h('td', { colspan: 5, class: 'muted' }, 'Записів ще немає')));
  } catch (e) { console.error(e); }
}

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
    } catch (err) { fail(err); if (created) await api.deleteRow('routes', created.id).catch(() => {}); } // відкат
  }
  form.append(h('h3', {}, 'Новий маршрут'),
    h('div', { class: 'grid2' }, field('№ *', 'n', '', { type: 'number', min: 1, max: 9999, required: true }), field('Звідки *', 'o', '', { required: true })),
    field('Опис (послідовність) *', 'd', '', { required: true, maxlength: 1000 }), field('Населені пункти (через кому)', 'c', '', { maxlength: 2000 }),
    h('div', { class: 'grid2' }, field('Склад', 'w'), field('День закриття', 'cd', '', { maxlength: 60 }), field('Час (ГГ:ХХ)', 'ct', '', { maxlength: 5 }), field('Завантаження', 'ld', '', { maxlength: 60 }), field('Доставка', 'dd', '', { maxlength: 60 })),
    h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Скасувати'), h('button', { class: 'btn primary', type: 'submit' }, 'Створити')));
  dlg.append(form); dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal();
}
