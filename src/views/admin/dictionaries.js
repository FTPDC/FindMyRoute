import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';
import { reverseGeocode } from '../../lib/geo.js';
import { L, baseLayer } from '../routeMap.js';
import { run } from './shared.js';

let dictPicker = null, editingCityId = null;

export function renderDictionaries() {
  const drawSimpleDict = (type, title, items) => {
    const input = h('input', { placeholder: `Нова назва (${title.toLowerCase()})…` });
    const addBtn = h('button', { type: 'button', class: 'btn primary', onclick: () => {
      const n = input.value.trim(); if (!n) return;
      run(() => api.insertRow(type, { name: n }), `Додано до «${title}»`);
      input.value = '';
    }}, 'Додати');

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
          h('button', { type: 'button', class: 'x', title: 'Видалити', onclick: () => confirm(`Видалити «${item.name}»?`) && run(() => api.deleteRow(type, item.id), 'Видалено') }, '✕')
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
    // Оновлюємо лише кнопку, без перемальовування всієї сторінки
    $('#btnSaveCity').textContent = 'Зберегти місто';
  };

  const selectCityForEdit = (item) => {
    editingCityId = item.id;
    if ($('#dictCityName')) $('#dictCityName').value = item.name || '';
    if ($('#dictLat')) $('#dictLat').value = item.lat != null ? String(item.lat) : '';
    if ($('#dictLng')) $('#dictLng').value = item.lng != null ? String(item.lng) : '';
    if (item.lat != null && item.lng != null) setCityCoords(item.lat, item.lng, false);
    if ($('#btnSaveCity')) $('#btnSaveCity').textContent = 'Оновити місто';
  };

  const saveCity = () => {
    const n = ($('#dictCityName')?.value || '').trim();
    const latRaw = ($('#dictLat')?.value || '').trim();
    const lngRaw = ($('#dictLng')?.value || '').trim();
    const lat = latRaw === '' ? null : parseFloat(latRaw);
    const lng = lngRaw === '' ? null : parseFloat(lngRaw);

    if (!n) return toast('Вкажіть назву населеного пункту', 'error');
    if ((lat != null && isNaN(lat)) || (lng != null && isNaN(lng))) return toast('Некоректні координати', 'error');

    const payload = { name: n, lat, lng };
    if (editingCityId) {
      run(() => api.updateRow('cities_directory', editingCityId, payload), `Місто «${n}» оновлено`).then(() => resetCityForm());
    } else {
      run(() => api.insertRow('cities_directory', payload), `Місто «${n}» додано`).then(() => resetCityForm());
    }
  };

  const cityFilter = h('input', { type: 'search', placeholder: 'Пошук міста…', oninput: () => drawCitiesList() });
  const citiesListBox = h('div', { class: 'list', style: 'max-height: 260px; overflow: auto;' });

  const drawCitiesList = () => {
    const q = (cityFilter.value || '').trim().toLowerCase();
    const filtered = state.citiesDirectory.filter((c) => !q || String(c.name || '').toLowerCase().includes(q));
    citiesListBox.replaceChildren(filtered.map((item) => {
      const hasCoords = item.lat != null && item.lng != null && !isNaN(Number(item.lat)) && !isNaN(Number(item.lng));
      const isSelected = editingCityId === item.id;
      return h('div', { class: 'row between', style: `padding: 8px 6px; border-bottom: 1px solid var(--line); border-radius: 8px; ${isSelected ? 'background: var(--accent-soft, rgba(99,102,241,.12));' : ''}` },
        h('button', { type: 'button', class: 'link', style: 'text-align: left; flex: 1; text-decoration: none; color: inherit;', onclick: () => selectCityForEdit(item) }, `${item.name} ${hasCoords ? '📍' : '❌'}`),
        h('button', { type: 'button', class: 'x', onclick: () => confirm(`Видалити «${item.name}»?`) && run(() => api.deleteRow('cities_directory', item.id), 'Видалено') }, '✕')
      );
    }));
  };

  drawCitiesList();

  const topRow = h('div', { class: 'grid2' },
    drawSimpleDict('warehouses', 'Склади', state.warehouses),
    drawSimpleDict('subcategories', 'Підкатегорії', state.subcategories)
  );

  const leftCityCol = h('div', { class: 'stack' },
    h('div', { class: 'row' }, h('input', { id: 'dictCityName', placeholder: 'Назва міста…', style: 'flex: 1;' }), h('button', { type: 'button', class: 'btn', onclick: () => { if (dictPicker) dictPicker.setView([49, 31], 6); } }, 'Центр')),
    h('div', { class: 'grid2' }, h('input', { id: 'dictLat', placeholder: 'Широта (lat)', inputmode: 'decimal' }), h('input', { id: 'dictLng', placeholder: 'Довгота (lng)', inputmode: 'decimal' })),
    h('div', { class: 'row' }, 
      h('button', { type: 'button', class: 'btn primary', id: 'btnSaveCity', style: 'flex: 1;', onclick: saveCity }, editingCityId ? 'Оновити місто' : 'Зберегти місто'), 
      editingCityId ? h('button', { type: 'button', class: 'btn', onclick: resetCityForm }, 'Нове') : null
    ),
    cityFilter, citiesListBox
  );

  const rightMapCol = h('div', { class: 'stack' }, h('div', { id: 'dictMap', class: 'map', style: 'height: 400px; border-radius: 12px;' }));

  const citiesCard = h('div', { class: 'card stack' },
    h('div', { class: 'row between' }, h('h3', {}, `Населені пункти (${state.citiesDirectory.length})`), h('button', { type: 'button', class: 'btn sm', onclick: openLargeDictMapDialog }, 'Велике вікно карти')),
    h('div', { class: 'grid2', style: 'align-items: start;' }, leftCityCol, rightMapCol)
  );

  // Ініціалізуємо карту після того, як DOM згенеровано
  setTimeout(() => mountDictPicker(), 100);

  return h('div', { class: 'stack' }, topRow, citiesCard);
}

function setCityCoords(lat, lng, shouldGeocode = false) {
  const latInput = $('#dictLat'), lngInput = $('#dictLng'), nameInput = $('#dictCityName');
  if (!latInput || !lngInput) return;
  const latNum = Number(lat), lngNum = Number(lng);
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
    reverseGeocode(latNum, lngNum).then((found) => { nameInput.value = found || ''; }).catch(() => { nameInput.value = ''; });
  }
}

function openLargeDictMapDialog() {
  const dlg = h('dialog', { style: 'width: min(960px, 95vw); padding: 18px;' });
  const closeBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => dlg.close() }, 'Готово');
  const header = h('div', { class: 'row between', style: 'margin-bottom: 10px;' }, h('h3', {}, 'Вибір точки на великій карті'), closeBtn);
  const mapBox = h('div', { style: 'width: 100%; height: 65vh; min-height: 380px; border-radius: 12px; overflow: hidden; border: 1px solid var(--line);' });
  dlg.append(header, mapBox); document.body.append(dlg); dlg.showModal();

  let largeMap = L.map(mapBox).setView([49.0, 31.0], 6);
  baseLayer().addTo(largeMap);
  let marker = null;

  largeMap.on('click', async (e) => {
    if (marker) largeMap.removeLayer(marker);
    marker = L.marker(e.latlng).addTo(largeMap);
    setCityCoords(e.latlng.lat, e.latlng.lng, false);
    const nameInput = $('#dictCityName');
    if (nameInput && !nameInput.value.trim()) {
      nameInput.value = 'Визначення...';
      try { nameInput.value = (await reverseGeocode(e.latlng.lat, e.latlng.lng)) || ''; } catch { nameInput.value = ''; }
    }
  });
  dlg.addEventListener('close', () => { largeMap.remove(); dlg.remove(); });
  setTimeout(() => largeMap.invalidateSize(), 50);
}

function mountDictPicker() {
  const el = $('#dictMap'); if (!el) return;
  if (dictPicker) { dictPicker.remove(); }
  dictPicker = L.map(el).setView([49, 31], 6);
  baseLayer().addTo(dictPicker);
  dictPicker.on('click', (e) => setCityCoords(e.latlng.lat, e.latlng.lng, true));
}
