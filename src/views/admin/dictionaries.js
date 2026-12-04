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
export function mountDictPicker() {
  const el = $('#dictMap');
  if (!el) return;
  dictPicker = L.map(el).setView([49, 31], 6);
  baseLayer().addTo(dictPicker);

  dictPicker.on('click', async (e) => {
    setCityCoords(e.latlng.lat, e.latlng.lng, true);
  });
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
