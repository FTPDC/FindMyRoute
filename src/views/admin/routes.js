import { h } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';
import { routeError, scheduleError, cityError } from '../../lib/validate.js';
import { val, field, fail, run, reloadData } from './shared.js';

let selectedRouteId = null;
 
export function renderRoutesView() {
  const filter = h('input', { type: 'search', placeholder: 'Фільтр за № або містом…', oninput: () => drawList() });
  const list = h('div', { class: 'list' });
  const editor = h('div', { class: 'stack' });

  const drawList = () => {
    const f = filter.value.trim().toLowerCase();
    list.replaceChildren(state.routes.filter((r) => !f || String(r.route_number).includes(f) || r.origin.toLowerCase().includes(f) || (r.route_description || '').toLowerCase().includes(f)
      || state.cities.some((c) => c.route_id === r.id && c.city_name.toLowerCase().includes(f)))
      .map((r) => h('button', { type: 'button', class: 'item' + (r.id === selectedRouteId ? ' active' : ''), onclick: () => { selectedRouteId = r.id; drawList(); drawEditor(); } },
        h('div', { class: 'row between' }, h('b', {}, `№${r.route_number} · ${r.origin}`), h('span', { class: 'badge ' + (r.is_active ? 'ok' : '') }, r.is_active ? 'Активний' : 'Вимкнено')),
        h('small', { class: 'muted' }, r.route_description))));
  };

  const drawEditor = () => {
    const route = state.routes.find((r) => r.id === selectedRouteId);
    editor.replaceChildren(route ? routeEditor(route) : h('div', { class: 'card empty muted' }, 'Оберіть маршрут зі списку.'));
  };

  drawList();
  drawEditor();

  return h('div', { class: 'stack' },
    h('div', { class: 'row end' }, h('button', { class: 'btn primary', onclick: newRouteDialog }, '+ Новий маршрут')),
    h('div', { class: 'admin-grid' }, h('aside', { class: 'card' }, h('h3', {}, `Маршрути (${state.routes.length})`), filter, list), editor)
  );
}

function routeEditor(r) {
  // 1. Розбиваємо текст на масив міст
  let currentStops = (r.route_description || '')
    .split(/\s*(?:-|–|—|→|->|\/|,|\|)\s*/)
    .map(s => s.trim())
    .filter(Boolean);

  // Приховане поле для форми
  const hiddenInput = h('input', { type: 'hidden', name: 'd', value: r.route_description || '' });
  const listContainer = h('div', { class: 'sortable-list' });

  // Функція малювання списку
  const renderStops = () => {
    listContainer.replaceChildren(...currentStops.map((stop, index) => {
      const item = h('div', { class: 'sortable-item', draggable: 'true', 'data-index': index },
        h('div', { class: 'drag-handle', title: 'Перетягніть мишкою' }, '⠿'),
        h('span', { class: 'badge stop-num' }, `#${index + 1}`),
        h('span', { class: 'stop-text' }, stop),
        
        // Стрілочки для зручності на мобільних
        h('div', { class: 'row', style: 'gap: 4px; margin-left: auto;' },
          h('button', { type: 'button', class: 'btn-arrow', onclick: () => moveStop(index, -1) }, '▲'),
          h('button', { type: 'button', class: 'btn-arrow', onclick: () => moveStop(index, 1) }, '▼')
        )
      );
      return item;
    }));
    
    // Оновлюємо приховане поле
    hiddenInput.value = currentStops.join(' - ');
    attachDragEvents();
  };

  // Логіка для стрілочок
  const moveStop = (index, direction) => {
    if (index + direction < 0 || index + direction >= currentStops.length) return;
    const temp = currentStops[index];
    currentStops[index] = currentStops[index + direction];
    currentStops[index + direction] = temp;
    renderStops();
  };

  // Логіка Drag-and-Drop
  const attachDragEvents = () => {
    let draggedItem = null;

    Array.from(listContainer.children).forEach(item => {
      item.ondragstart = (e) => {
        draggedItem = item;
        e.dataTransfer.effectAllowed = 'move';
        setTimeout(() => item.classList.add('sortable-ghost'), 0);
      };
      item.ondragend = () => {
        item.classList.remove('sortable-ghost');
        // Оновлюємо масив на основі нового DOM
        currentStops = Array.from(listContainer.children).map(el => el.querySelector('.stop-text').textContent);
        renderStops();
      };
      item.ondragover = (e) => {
        e.preventDefault();
        const bounding = item.getBoundingClientRect();
        const offset = e.clientY - bounding.top;
        // Визначаємо, куди кидаємо (вище чи нижче середини)
        if (offset > bounding.height / 2) {
          item.style.borderBottom = '2px solid var(--brand)';
          item.style.borderTop = '';
        } else {
          item.style.borderTop = '2px solid var(--brand)';
          item.style.borderBottom = '';
        }
      };
      item.ondragleave = () => {
        item.style.borderBottom = '';
        item.style.borderTop = '';
      };
      item.ondrop = (e) => {
        e.preventDefault();
        item.style.borderBottom = '';
        item.style.borderTop = '';
        if (item !== draggedItem) {
          const bounding = item.getBoundingClientRect();
          const offset = e.clientY - bounding.top;
          const nextItem = offset > bounding.height / 2 ? item.nextSibling : item;
          listContainer.insertBefore(draggedItem, nextItem);
        }
      };
    });
  };

  renderStops();

  const form = h('form', { class: 'card stack', onsubmit(e) {
    e.preventDefault(); const fd = new FormData(form);
    const patch = { 
      route_number: parseInt(val(fd, 'n'), 10), 
      origin: val(fd, 'o'), 
      route_description: val(fd, 'd'), // Беремо оновлений рядок
      is_active: fd.has('a') 
    };
    const msg = routeError(patch); if (msg) return toast(msg, 'error');
    run(() => api.updateRow('routes', r.id, patch), 'Маршрут збережено');
  } }, 
    h('h3', {}, 'Паспорт маршруту'),
    h('div', { class: 'grid3' }, 
      field('№', 'n', r.route_number, { type: 'number', min: 1, max: 9999, required: true }), 
      field('Звідки', 'o', r.origin, { required: true }),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'a', checked: r.is_active }), 'Активний')
    ),
    
    h('div', { class: 'field' },
      h('span', {}, 'Послідовність зупинок (перетягніть або використайте стрілки)'),
      hiddenInput,
      listContainer
    ),
    
    h('button', { class: 'btn primary', type: 'submit' }, 'Зберегти')
  );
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

function newRouteDialog() {
  const dlg = h('dialog', {}), form = h('form', { class: 'stack', onsubmit: submit });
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
      
      selectedRouteId = created.id; 
      dlg.close(); 
      toast(`Маршрут №${route.route_number} створено`, 'success'); 
      await reloadData(); 
    } catch (err) {
      fail(err);
      if (created) await api.deleteRow('routes', created.id).catch(() => {});
    }
  }

  form.append(
    h('h3', {}, 'Новий маршрут'),
    h('div', { class: 'grid2' }, field('№ *', 'n', '', { type: 'number', min: 1, max: 9999, required: true }), field('Звідки *', 'o', '', { required: true })),
    field('Опис *', 'd', '', { required: true, maxlength: 1000 }),
    field('Населені пункти (через кому)', 'c', '', { maxlength: 2000 }),
    h('div', { class: 'grid2' },
      h('label', { class: 'field' }, h('span', {}, 'Склад'), h('select', { name: 'w' }, whOptions)),
      h('label', { class: 'field' }, h('span', {}, 'Підкатегорія'), h('select', { name: 'sub' }, subcatOptions))
    ),
    h('div', { class: 'grid2' }, field('День закриття', 'cd', '', { maxlength: 60 }), field('Час', 'ct', '', { maxlength: 5 }), field('Завантаження', 'ld', '', { maxlength: 60 }), field('Доставка', 'dd', '', { maxlength: 60 })),
    h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Скасувати'), h('button', { class: 'btn primary', type: 'submit' }, 'Створити'))
  );
  dlg.append(form); dlg.addEventListener('close', () => dlg.remove()); document.body.append(dlg); dlg.showModal();
}
