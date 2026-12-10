import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import * as api from '../../lib/api.js';
import { setReload, loginCard } from './shared.js';
import { renderRoutesView } from './routes.js';
import { renderDictionaries } from './dictionaries.js';

// Імпортуємо нові функції таймингів
import { 
  renderTimingsNP, 
  renderTimingsPickup, 
  renderTimingsStore, 
  renderTimingsDropshipping 
} from './timings.js';

let currentTab = 'routes'; 

// Конфігурація всіх вкладок
const TABS = [
  { id: 'routes', label: 'Маршрути', render: renderRoutesView },
  { id: 'dictionaries', label: 'Довідники', render: renderDictionaries },
  { id: 'timings_np', label: 'Тайминги НП', render: renderTimingsNP },
  { id: 'timings_pickup', label: 'Самовивіз', render: renderTimingsPickup },
  { id: 'timings_store', label: 'Тайминги магазин', render: renderTimingsStore },
  { id: 'timings_dropshipping', label: 'Дропшипінг НП', render: renderTimingsDropshipping }
];

export function initAdmin(reloadFn) {
  setReload(reloadFn);
}

export function renderAdmin() {
  const v = $('#adminView');
  $('#adminDot').classList.toggle('hidden', !state.isAdmin);

  if (!state.user) return v.replaceChildren(loginCard());
  if (!state.isAdmin) return v.replaceChildren(h('div', { class: 'card narrow' }, 
    h('h2', {}, 'Немає доступу'),
    h('p', { class: 'muted' }, 'Обліковий запис не входить до списку адміністраторів.'), 
    h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
  ));

  // Генеруємо кнопки навігації на основі масиву TABS
  const navButtons = TABS.map(tab => 
    h('button', { 
      class: 'btn ' + (currentTab === tab.id ? 'primary' : ''), 
      onclick: () => { currentTab = tab.id; renderAdmin(); } 
    }, tab.label)
  );

  const header = h('div', { class: 'card row between', style: 'flex-wrap: wrap; gap: 12px;' }, 
    h('div', {}, h('b', {}, state.user.email), h('div', { class: 'muted' }, 'Адміністратор')),
    // Додано flex-wrap: wrap для кнопок, щоб на мобільних вони переносилися
    h('div', { class: 'row', style: 'flex-wrap: wrap; gap: 6px;' }, 
      ...navButtons,
      h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
    )
  );

  // Знаходимо активну вкладку і рендеримо її контент
  const activeTab = TABS.find(t => t.id === currentTab) || TABS[0];
  const content = activeTab.render();
  
  v.replaceChildren(h('div', { class: 'stack' }, header, content));
}
