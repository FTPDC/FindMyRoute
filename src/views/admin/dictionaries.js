import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';
import { reverseGeocode } from '../../lib/geo.js';
import { L, baseLayer } from '../routeMap.js';
import { run } from './shared.js';

function pinSvg(size = 14) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.style.color = '#64748b';
  svg.style.flexShrink = '0';

  ['M12 21s-6-5.35-6-10a6 6 0 0 1 12 0c0 4.65-6 10-6 10z', 'M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'].forEach((d) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  });
  return svg;
}

function crossSvg(size = 13) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.style.color = '#e11d48';
  svg.style.flexShrink = '0';

  ['M6 6l12 12', 'M18 6L6 18'].forEach((d) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  });
  return svg;
} 

let dictPicker = null, editingCityId = null;

export function renderDictionaries() {
  const drawSimpleDict = (type, title, items) => {
    const input = h('input', { placeholder: `Нова назва (${title.toLowerCase()})…`, name: `new_${type}` });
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

  // --- НОВА ФУНКЦІЯ ДЛЯ ПІДКАТЕГОРІЙ З ЧАСОМ ---
  const drawSubcategoriesDict = (items) => {
    const input = h('input', { placeholder: 'Нова підкатегорія…', name: 'new_subcategory' });
    const addBtn = h('button', {
      type: 'button',
      class: 'btn primary',
      onclick: () => {
        const n = input.value.trim();
        if (!n) return;
        run(() => api.insertRow('subcategories', { name: n }), `Додано «${n}»`);
        input.value = '';
      }
    }, 'Додати');

    const editName = (item) => {
      const newName = prompt('Нова назва:', item.name);
      if (newName && newName.trim() && newName.trim() !== item.name) {
        run(() => api.updateRow('subcategories', item.id, { name: newName.trim() }), 'Назву оновлено');
      }
    };

    const rows = items.map((item) => {
      const timeInput = h('input', {
        name: `cutoff_${item.id}`,
        value: item.cutoff_time || '',
        placeholder: 'напр. 15:00',
        title: 'Граничний час замовлення / таймінг закриття',
        style: 'width: 115px; padding: 6px 8px; font-size: 13px;'
      });

      const saveTime = () => {
        const val = timeInput.value.trim();
        if (val === (item.cutoff_time || '')) return;
        run(() => api.updateRow('subcategories', item.id, { cutoff_time: val || null }), `Час для «${item.name}» оновлено`);
      };

      timeInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveTime();
        }
      });

      return h('div', {
        class: 'row between',
        style: 'padding: 8px 0; border-bottom: 1px solid var(--line); gap: 8px; flex-wrap: wrap;'
      },
        h('span', {
          style: 'cursor:pointer; flex: 1; min-width: 120px;',
          title: 'Натисніть, щоб перейменувати',
          onclick: () => editName(item)
        }, item.name),
        timeInput,
        h('button', {
          type: 'button',
          class: 'btn sm primary',
          onclick: saveTime
        }, 'OK'),
        h('button', {
          type: 'button',
          class: 'x',
          title: 'Видалити',
          onclick: () => confirm(`Видалити «${item.name}»?`) && run(() => api.deleteRow('subcategories', item.id), 'Видалено')
        }, '✕')
      );
    });

    return h('div', { class: 'card stack' },
      h('h3', {}, `Підкатегорії (${items.length})`),
      h('div', { class: 'row' }, input, addBtn),
      h('div', { class: 'list', style: 'max-height: 280px; overflow: auto;' }, rows)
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
    if ($('#btnSaveCity')) $('#btnSaveCity').textContent = 'Зберегти місто';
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

  const cityFilter = h('input', { type: 'search', placeholder: 'Пошук міста…', name: 'city_search', oninput: () => drawCitiesList() });
  const citiesListBox = h('div', { class: 'list', style: 'max-height: 260px; overflow: auto;' });
 const coordsFilter = h('select', {
    onchange: () => drawCitiesList()
  },
    h('option', { value: 'all' }, 'Усі населені пункти'),
    h('option', { value: 'with' }, 'Тільки з координатами'),
    h('option', { value: 'without' }, 'Тільки без координат')
  );

   const drawCitiesList = () => {
    const q = (cityFilter.value || '').trim().toLowerCase();
    const cf = coordsFilter.value;

    const filtered = state.citiesDirectory.filter((c) => {
      if (q && !String(c.name || '').toLowerCase().includes(q)) return false;

      const hasCoords = c.lat != null && c.lng != null && !isNaN(Number(c.lat)) && !isNaN(Number(c.lng));
      if (cf === 'with' && !hasCoords) return false;
      if (cf === 'without' && hasCoords) return false;

      return true;
    });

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
          style: 'text-align: left; flex: 1; text-decoration: none; color: inherit; display: inline-flex; align-items: center; gap: 6px;',
          onclick: () => selectCityForEdit(item)
        },
          h('span', {}, item.name),
          hasCoords ? pinSvg() : crossSvg()
        ),
        h('button', {
          type: 'button',
          class: 'x',
          title: 'Видалити',
          onclick: () => confirm(`Видалити «${item.name}»?`) && run(() => api.deleteRow('cities_directory', item.id), 'Видалено')
        }, '✕')
      );
    }));
  };

  drawCitiesList();

  const topRow = h('div', { class: 'grid2' },
    drawSimpleDict('warehouses', 'Склади', state.warehouses),
    drawSubcategoriesDict(state.subcategories)
  );

  const leftCityCol = h('div', { class: 'stack' },
    h('div', { class: 'row' }, h('input', { id: 'dictCityName', placeholder: 'Назва міста…', style: 'flex: 1;' }), h('button', { type: 'button', class: 'btn', onclick: () => { if (dictPicker) dictPicker.setView([49, 31], 6); } }, 'Центр')),
    h('div', { class: 'grid2' }, h('input', { id: 'dictLat', placeholder: 'Широта (lat)', inputmode: 'decimal' }), h('input', { id: 'dictLng', placeholder: 'Довгота (lng)', inputmode: 'decimal' })),
    h('div', { class: 'row' }, 
      h('button', { type: 'button', class: 'btn primary', id: 'btnSaveCity', style: 'flex: 1;', onclick: saveCity }, editingCityId ? 'Оновити місто' : 'Зберегти місто'), 
      editingCityId ? h('button', { type: 'button', class: 'btn', onclick: resetCityForm }, 'Нове') : null
    ),
    cityFilter,
    coordsFilter,
    citiesListBox
  );

  const rightMapCol = h('div', { class: 'stack' }, h('div', { id: 'dictMap', class: 'map', style: 'height: 400px; border-radius: 12px;' }));

  const citiesCard = h('div', { class: 'card stack' },
    h('div', { class: 'row between' }, h('h3', {}, `Населені пункти (${state.citiesDirectory.length})`), h('button', { type: 'button', class: 'btn sm', onclick: openLargeDictMapDialog }, 'Велике вікно карти')),
    h('div', { class: 'grid2', style: 'align-items: start;' }, leftCityCol, rightMapCol)
  );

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
  const dlg = h('dialog', {
    style: 'width: 96vw; max-width: 96vw; height: 94vh; max-height: 94vh; padding: 18px; display: flex; flex-direction: column; overflow: hidden;'
  });

  // Кнопка закриття "×"
  const closeXBtn = h('button', {
    type: 'button',
    class: 'x', // використовуємо ваш клас для хрестика
    'aria-label': 'Закрити вікно',
    title: 'Закрити',
    style: 'font-size: 24px; line-height: 1; padding: 0 8px; background: none; border: none; cursor: pointer; color: inherit;',
    onclick: () => dlg.close()
  }, '×');

  // Кнопка "Готово" (залишаємо для зручності)
  const doneBtn = h('button', {
    type: 'button',
    class: 'btn sm',
    onclick: () => dlg.close()
  }, 'Готово');

  const header = h('div', {
    class: 'row between',
    style: 'margin-bottom: 10px; flex-shrink: 0; align-items: center;'
  }, h('h3', { style: 'margin: 0;' }, 'Вибір точки на великій карті'),
     h('div', { class: 'row', style: 'gap: 8px;' }, doneBtn, closeXBtn));

  const searchInput = h('input', {
    type: 'search',
    placeholder: 'Знайти населений пункт на карті (наприклад, Дунаївці або Рокитне)…',
    style: 'flex: 1; min-width: 0;'
  });

  const searchStatus = h('div', { class: 'muted', style: 'font-size: 13px; margin-bottom: 8px; flex-shrink: 0;' });

  const mapBox = h('div', {
    style: 'width: 100%; flex: 1; min-height: 0; border-radius: 12px; overflow: hidden; border: 1px solid var(--line);'
  });

  let largeMap = null;
  let marker = null;

  const placePoint = async (lat, lng, autoFillName = false) => {
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return;

    if (largeMap) {
      if (marker) largeMap.removeLayer(marker);
      marker = L.marker([latNum, lngNum]).addTo(largeMap);
    }

    // setCityCoords вже записує .toFixed(5) у #dictLat/#dictLng і синхронізує малу карту
    setCityCoords(latNum, lngNum, false);

    const nameInput = $('#dictCityName');
    if (autoFillName && nameInput && !nameInput.value.trim()) {
      nameInput.value = 'Визначення...';
      try {
        nameInput.value = (await reverseGeocode(latNum, lngNum)) || '';
      } catch {
        nameInput.value = '';
      }
    }
  };

  const runMapSearch = async () => {
    const q = searchInput.value.trim();
    if (!q || !largeMap) return;

    searchStatus.textContent = 'Пошук…';
    try {
      // Використовуємо Nominatim для надійного пошуку в Україні
      const url =
        'https://nominatim.openstreetmap.org/search?format=json&countrycodes=ua&limit=1&accept-language=uk&q=' +
        encodeURIComponent(q);
      
      const res = await fetch(url, {
        headers: { 'Accept-Language': 'uk' } // Додатковий заголовок для локалізації
      });
      const data = await res.json();

      if (Array.isArray(data) && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lon = parseFloat(data[0].lon);
        
        // Центруємо карту та ставимо маркер
        largeMap.setView([lat, lon], 12);
        
        // Оновлюємо координати в формі (це важливо!)
        await placePoint(lat, lon, false);
        
        // Показуємо гарну назву в статусі
        const displayName = data[0].display_name 
          ? data[0].display_name.split(',').slice(0, 3).join(', ') 
          : 'Знайдено';
        searchStatus.textContent = displayName;
      } else {
        searchStatus.textContent = 'Нічого не знайдено в Україні';
      }
    } catch (err) {
      console.error('Помилка пошуку:', err);
      searchStatus.textContent = 'Помилка пошуку (перевірте консоль)';
    }
  };

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runMapSearch();
    }
  });

  const searchBar = h('div', {
    class: 'row',
    style: 'margin-bottom: 10px; flex-shrink: 0; flex-wrap: wrap; gap: 8px;'
  },
    searchInput,
    h('button', { type: 'button', class: 'btn', onclick: runMapSearch }, 'Знайти')
  );

  dlg.append(header, searchBar, searchStatus, mapBox);
  document.body.append(dlg);

  const onResize = () => { if (largeMap) largeMap.invalidateSize(); };
  window.addEventListener('resize', onResize);

  dlg.addEventListener('close', () => {
    window.removeEventListener('resize', onResize);
    if (largeMap) { largeMap.remove(); largeMap = null; }
    dlg.remove();
  });

  dlg.showModal();

  const curLat = parseFloat($('#dictLat')?.value);
  const curLng = parseFloat($('#dictLng')?.value);
  const startCenter = (!isNaN(curLat) && !isNaN(curLng)) ? [curLat, curLng] : [49.0, 31.0];
  const startZoom = (!isNaN(curLat) && !isNaN(curLng)) ? 10 : 6;

  largeMap = L.map(mapBox).setView(startCenter, startZoom);
  baseLayer().addTo(largeMap);

  if (!isNaN(curLat) && !isNaN(curLng)) {
    marker = L.marker([curLat, curLng]).addTo(largeMap);
  }

  largeMap.on('click', async (e) => {
    await placePoint(e.latlng.lat, e.latlng.lng, true);
  });

  setTimeout(() => largeMap && largeMap.invalidateSize(), 60);
}

function mountDictPicker() {
  const el = $('#dictMap'); if (!el) return;
  if (dictPicker) { dictPicker.remove(); }
  dictPicker = L.map(el).setView([49, 31], 6);
  baseLayer().addTo(dictPicker);
  dictPicker.on('click', (e) => setCityCoords(e.latlng.lat, e.latlng.lng, true));
}
