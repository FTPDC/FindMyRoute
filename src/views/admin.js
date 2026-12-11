import { h, $ } from '../lib/dom.js';
import { state } from '../state.js';
import { toast } from '../ui.js';
import * as api from '../lib/api.js';
import { routeError, scheduleError, cityError } from '../lib/validate.js';
import { reverseGeocode } from '../lib/geo.js';
import { L, baseLayer } from './routeMap.js';

let reload, selected = null, picker = null, dictPicker = null, editingCityId = null;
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
  const formUrl = 'https://forms.gle/Tqz6PmQ9HunWuGWS6';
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
   const header = h('div', { class: 'card row between', style: 'flex-wrap: wrap; gap: 12px;' },
    h('div', {}, h('b', {}, state.user.email), h('div', { class: 'muted' }, 'Адміністратор')),
    h('div', { class: 'row', style: 'flex-wrap: wrap; gap: 6px;' },
      h('button', { class: 'btn ' + (currentTab === 'routes' ? 'primary' : ''), onclick: () => { currentTab = 'routes'; renderAdmin(); } }, 'Маршрути'),
      h('button', { class: 'btn ' + (currentTab === 'dictionaries' ? 'primary' : ''), onclick: () => { currentTab = 'dictionaries'; renderAdmin(); } }, 'Довідники'),
      
      // Нові вкладки:
      h('button', { class: 'btn ' + (currentTab === 'timings_np' ? 'primary' : ''), onclick: () => { currentTab = 'timings_np'; renderAdmin(); } }, 'Тайминги НП'),
      h('button', { class: 'btn ' + (currentTab === 'timings_pickup' ? 'primary' : ''), onclick: () => { currentTab = 'timings_pickup'; renderAdmin(); } }, 'Самовивіз'),
      h('button', { class: 'btn ' + (currentTab === 'timings_store' ? 'primary' : ''), onclick: () => { currentTab = 'timings_store'; renderAdmin(); } }, 'Магазин'),
      h('button', { class: 'btn ' + (currentTab === 'timings_dropshipping' ? 'primary' : ''), onclick: () => { currentTab = 'timings_dropshipping'; renderAdmin(); } }, 'Дропшипінг'),

      h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
    )
  );

  // Рендер відповідної вкладки
  if (currentTab === 'dictionaries') {
    return h('div', { class: 'stack' }, header, renderDictionaries());
  }
  
  if (currentTab === 'timings_np') {
    return h('div', { class: 'stack' }, header, renderTimingsNP());
  }
  if (currentTab === 'timings_pickup') {
    return h('div', { class: 'stack' }, header, renderTimingsPickup());
  }
  if (currentTab === 'timings_store') {
    return h('div', { class: 'stack' }, header, renderTimingsStore());
  }
  if (currentTab === 'timings_dropshipping') {
    return h('div', { class: 'stack' }, header, renderTimingsDropshipping());
  }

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

function setCityCoords(lat, lng, shouldGeocode = false) {
  const latInput = $('#dictLat');
  const lngInput = $('#dictLng');
  const nameInput = $('#dictCityName');
  if (!latInput || !lngInput) return;

  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return;

  latInput.value = latNum.toFixed(5);
  lngInput.value = lngNum.toFixed(5);

  if (dictPicker) {
    if (dictPicker._cityMarker) dictPicker.removeLayer(dictPicker._cityMarker);
    dictPicker._cityMarker = L.marker([latNum, lngNum]).addTo(dictPicker);
    dictPicker.setView([latNum, lngNum], Math.max(dictPicker.getZoom() || 7, 8));
  }

  if (shouldGeocode && nameInput && !nameInput.value.trim()) {
    nameInput.value = 'Визначення...';
    reverseGeocode(latNum, lngNum)
      .then((found) => { nameInput.value = found || ''; })
      .catch(() => { nameInput.value = ''; toast('Не вдалося визначити назву, введіть вручну', 'error'); });
  }
}

function openLargeDictMapDialog() {
  const dlg = h('dialog', {
    style: 'width: min(960px, 95vw); padding: 18px;'
  });

  const closeBtn = h('button', {
    type: 'button',
    class: 'btn sm',
    onclick: () => dlg.close()
  }, 'Готово');

  const header = h('div', {
    class: 'row between',
    style: 'margin-bottom: 10px;'
  }, h('h3', {}, 'Вибір точки на великій карті'), closeBtn);

  const hint = h('p', { class: 'muted', style: 'margin-bottom: 10px;' },
    'Клікніть по потрібному населеному пункту на карті, щоб зафіксувати координати.'
  );

  const mapBox = h('div', {
    style: 'width: 100%; height: 65vh; min-height: 380px; border-radius: 12px; overflow: hidden; border: 1px solid var(--line);'
  });

  dlg.append(header, hint, mapBox);
  document.body.append(dlg);

  let largeMap = null;
  let marker = null;

  dlg.addEventListener('close', () => {
    if (largeMap) { largeMap.remove(); largeMap = null; }
    dlg.remove();
  });

  dlg.showModal();

  const curLat = parseFloat($('#dictLat')?.value);
  const curLng = parseFloat($('#dictLng')?.value);
  const startCenter = (!isNaN(curLat) && !isNaN(curLng)) ? [curLat, curLng] : [49.0, 31.0];
  const startZoom = (!isNaN(curLat) && !isNaN(curLng)) ? 9 : 6;

  largeMap = L.map(mapBox).setView(startCenter, startZoom);
  baseLayer().addTo(largeMap);

  if (!isNaN(curLat) && !isNaN(curLng)) {
    marker = L.marker([curLat, curLng]).addTo(largeMap);
  }

  largeMap.on('click', async (e) => {
    const latStr = e.latlng.lat.toFixed(5);
    const lngStr = e.latlng.lng.toFixed(5);

    if (marker) largeMap.removeLayer(marker);
    marker = L.marker(e.latlng).addTo(largeMap);

    setCityCoords(e.latlng.lat, e.latlng.lng, false);

    const nameInput = $('#dictCityName');
    if (nameInput && !nameInput.value.trim()) {
      nameInput.value = 'Визначення...';
      try {
        nameInput.value = (await reverseGeocode(e.latlng.lat, e.latlng.lng)) || '';
      } catch {
        nameInput.value = '';
      }
    }

    if ($('#dictLat')) $('#dictLat').value = latStr;
    if ($('#dictLng')) $('#dictLng').value = lngStr;
  });

  setTimeout(() => largeMap && largeMap.invalidateSize(), 50);
}

function renderDictionaries() {
  const drawSimpleDict = (type, title, items) => {
    const input = h('input', { placeholder: `Нова назва (${title.toLowerCase()})…` });
    const addBtn = h('button', {
      type: 'button',
      class: 'btn primary',
      onclick: () => {
        const n = input.value.trim();
        if (!n) return;
        run(() => api.insertRow(type, { name: n }), `Додано до «${title}»`);
        input.value = '';
      }
    }, 'Додати');

    const editName = (item) => {
      const newName = prompt('Нова назва:', item.name);
      if (newName && newName.trim() && newName.trim() !== item.name) {
        run(() => api.updateRow(type, item.id, { name: newName.trim() }), 'Оновлено');
      }
    };

    return h('div', { class: 'card stack' },
      h('h3', {}, `${title} (${items.length})`),
      h('div', { class: 'row' }, input, addBtn),
      h('div', { class: 'list', style: 'max-height: 280px; overflow: auto;' }, items.map((item) =>
        h('div', { class: 'row between', style: 'padding: 8px 0; border-bottom: 1px solid var(--line)' },
          h('span', { style: 'cursor:pointer', title: 'Натисніть, щоб перейменувати', onclick: () => editName(item) }, item.name),
          h('button', {
            type: 'button',
            class: 'x',
            title: 'Видалити',
            onclick: () => confirm(`Видалити «${item.name}»?`) && run(() => api.deleteRow(type, item.id), 'Видалено')
          }, '✕')
        )
      ))
    );
  };

  const resetCityForm = () => {
    editingCityId = null;
    if ($('#dictCityName')) $('#dictCityName').value = '';
    if ($('#dictLat')) $('#dictLat').value = '';
    if ($('#dictLng')) $('#dictLng').value = '';
    if (dictPicker && dictPicker._cityMarker) {
      dictPicker.removeLayer(dictPicker._cityMarker);
      dictPicker._cityMarker = null;
    }
    renderAdmin();
  };

  const selectCityForEdit = (item) => {
    editingCityId = item.id;
    renderAdmin();
    setTimeout(() => {
      const nameInput = $('#dictCityName');
      const latInput = $('#dictLat');
      const lngInput = $('#dictLng');
      if (nameInput) nameInput.value = item.name || '';
      if (latInput) latInput.value = item.lat != null ? String(item.lat) : '';
      if (lngInput) lngInput.value = item.lng != null ? String(item.lng) : '';
      if (item.lat != null && item.lng != null) {
        setCityCoords(item.lat, item.lng, false);
      }
    }, 0);
  };

  const saveCity = () => {
    const n = ($('#dictCityName')?.value || '').trim();
    const latRaw = ($('#dictLat')?.value || '').trim();
    const lngRaw = ($('#dictLng')?.value || '').trim();
    const lat = latRaw === '' ? null : parseFloat(latRaw);
    const lng = lngRaw === '' ? null : parseFloat(lngRaw);

    if (!n) return toast('Вкажіть назву населеного пункту', 'error');
    if ((lat != null && isNaN(lat)) || (lng != null && isNaN(lng))) {
      return toast('Некоректні координати', 'error');
    }

    const payload = { name: n, lat, lng };
    if (editingCityId) {
      run(() => api.updateRow('cities_directory', editingCityId, payload), `Місто «${n}» оновлено`).then(() => {
        editingCityId = null;
      });
    } else {
      run(() => api.insertRow('cities_directory', payload), `Місто «${n}» додано`).then(() => {
        if ($('#dictCityName')) $('#dictCityName').value = '';
        if ($('#dictLat')) $('#dictLat').value = '';
        if ($('#dictLng')) $('#dictLng').value = '';
      });
    }
  };

  const cityFilter = h('input', {
    type: 'search',
    placeholder: 'Пошук міста в довіднику…',
    oninput: () => drawCitiesList()
  });
  const citiesListBox = h('div', { class: 'list', style: 'max-height: 260px; overflow: auto;' });

  const drawCitiesList = () => {
    const q = (cityFilter.value || '').trim().toLowerCase();
    const filtered = state.citiesDirectory.filter((c) => !q || String(c.name || '').toLowerCase().includes(q));
    citiesListBox.replaceChildren(filtered.map((item) => {
      const hasCoords = item.lat != null && item.lng != null && !isNaN(Number(item.lat)) && !isNaN(Number(item.lng));
      const isSelected = editingCityId === item.id;
      return h('div', {
        class: 'row between',
        style: `padding: 8px 6px; border-bottom: 1px solid var(--line); border-radius: 8px; ${isSelected ? 'background: var(--accent-soft, rgba(99,102,241,.12));' : ''}`
      },
        h('button', {
          type: 'button',
          class: 'link',
          style: 'text-align: left; flex: 1; text-decoration: none; color: inherit;',
          title: 'Натисніть, щоб вказати або змінити координати міста',
          onclick: () => selectCityForEdit(item)
        }, `${item.name} ${hasCoords ? '📍' : '❌'}`),
        h('button', {
          type: 'button',
          class: 'x',
          title: 'Видалити',
          onclick: () => confirm(`Видалити «${item.name}» з довідника?`) && run(() => api.deleteRow('cities_directory', item.id), 'Видалено')
        }, '✕')
      );
    }));
  };

  drawCitiesList();

  const topRow = h('div', { class: 'grid2' },
    drawSimpleDict('warehouses', 'Склади', state.warehouses),
    drawSimpleDict('subcategories', 'Підкатегорії', state.subcategories)
  );

  const leftCityCol = h('div', { class: 'stack' },
    h('div', { class: 'row' },
      h('input', { id: 'dictCityName', placeholder: 'Назва міста…', style: 'flex: 1;' }),
      h('button', {
        type: 'button',
        class: 'btn',
        onclick: () => { if (dictPicker) dictPicker.setView([49, 31], 6); }
      }, 'Центр')
    ),
    h('div', { class: 'grid2' },
      h('input', { id: 'dictLat', placeholder: 'Широта (lat)', inputmode: 'decimal' }),
      h('input', { id: 'dictLng', placeholder: 'Довгота (lng)', inputmode: 'decimal' })
    ),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn primary', style: 'flex: 1;', onclick: saveCity },
        editingCityId ? 'Оновити місто' : 'Зберегти місто'
      ),
      editingCityId ? h('button', { type: 'button', class: 'btn', onclick: resetCityForm }, 'Нове') : null
    ),
    cityFilter,
    citiesListBox
  );

  const rightMapCol = h('div', { class: 'stack' },
    h('div', { id: 'dictMap', class: 'map', style: 'height: 400px; border-radius: 12px;' })
  );

  const citiesCard = h('div', { class: 'card stack' },
    h('div', { class: 'row between' },
      h('h3', {}, `Населені пункти (${state.citiesDirectory.length})`),
      h('button', { type: 'button', class: 'btn sm', onclick: openLargeDictMapDialog }, 'Велике вікно карти')
    ),
    h('div', { class: 'grid2', style: 'align-items: start;' }, leftCityCol, rightMapCol)
  );

  return h('div', { class: 'stack' }, topRow, citiesCard);
}

function mountDictPicker() {
  const el = $('#dictMap');
  if (!el) return;
  dictPicker = L.map(el).setView([49, 31], 6);
  baseLayer().addTo(dictPicker);

  dictPicker.on('click', async (e) => {
    setCityCoords(e.latlng.lat, e.latlng.lng, true);
  });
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

  const cityInput = h('select', { id: 'newCity', style: 'flex:1; padding: 9px 12px; border-radius: 11px; border: 1px solid var(--line); background: var(--bg)' },
    h('option', { value: '' }, 'Оберіть місто з довідника…'),
    state.citiesDirectory.map((c) => h('option', { value: c.name }, c.name))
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
  const whOptions = state.warehouses.map((w) => h('option', { value: w.name, selected: w.name === s.warehouse }, w.name));
  const subcatOptions = [h('option', { value: '' }, '— Без підкатегорії —'), ...state.subcategories.map((sub) => h('option', { value: sub.name, selected: sub.name === s.subcategory }, sub.name))];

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

function newRouteDialog() {
  const dlg = h('dialog', {}), form = h('form', { class: 'stack', onsubmit: submit });

  // Генеруємо списки опцій для нової форми
  const whOptions = state.warehouses.map((w) => h('option', { value: w.name }, w.name));
  const subcatOptions = [h('option', { value: '' }, '— Без підкатегорії —'), ...state.subcategories.map((sub) => h('option', { value: sub.name }, sub.name))];

  async function submit(e) {
    e.preventDefault(); const fd = new FormData(form);
    const route = { route_number: parseInt(val(fd, 'n'), 10), origin: val(fd, 'o'), route_description: val(fd, 'd'), is_active: true };
    const cities = val(fd, 'c').split(',').map((s) => s.trim()).filter(Boolean);
    const sched = { warehouse: val(fd, 'w'), subcategory: val(fd, 'sub'), closing_day: val(fd, 'cd'), closing_time: val(fd, 'ct'), loading_day: val(fd, 'ld'), delivery_day: val(fd, 'dd') };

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
    
    // ТУТ ЗМІНА: Використовуємо <select> замість текстових полів
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', {}, 'Склад'), h('select', { name: 'w' }, whOptions)),
      h('label', { class: 'field' }, h('span', {}, 'Підкатегорія'), h('select', { name: 'sub' }, subcatOptions))
    ),
    
    h('div', { class: 'grid2' },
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
