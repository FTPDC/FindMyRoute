import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import * as api from '../../lib/api.js';
import { setReload, loginCard } from './shared.js';
import { renderRoutesView } from './routes.js';
import { renderDictionaries } from './dictionaries.js';

import { 
  renderTimingsNP, 
  renderTimingsPickup, 
  renderTimingsStore, 
  renderTimingsDropshipping 
} from './timings.js';

import { renderScannerView } from '../../shared/scanner.js';
import { renderScansAdmin } from '../../shared/scans.js';

let currentTab = 'routes';
let storekeeperTab = 'scanner';

const ADMIN_TABS = [
  { id: 'routes', label: 'Маршрути', render: renderRoutesView },
  { id: 'dictionaries', label: 'Довідники', render: renderDictionaries },
  { id: 'timings_np', label: 'Тайминги НП', render: renderTimingsNP },
  { id: 'timings_pickup', label: 'Самовивіз', render: renderTimingsPickup },
  { id: 'timings_store', label: 'Тайминги магазин', render: renderTimingsStore },
  { id: 'timings_dropshipping', label: 'Дропшипінг НП', render: renderTimingsDropshipping },
  { id: 'scanner', label: 'Сканер ШК', render: renderScannerView },
  { id: 'scans', label: 'Пошук ШК', render: renderScansAdmin }
];

// Події з scanner.js для перемикання вкладок
window.addEventListener('fmr:storekeeper-tab', (e) => {
  if (state.isStorekeeper && !state.isAdmin) {
    storekeeperTab = e.detail;
    renderAdmin();
  }
});

window.addEventListener('fmr:exit-scanner-admin', () => {
  if (state.isAdmin) {
    currentTab = 'routes';
    renderAdmin();
  }
});

export function initAdmin(reloadFn) {
  setReload(reloadFn);
}

export function renderAdmin() {
  const v = $('#adminView');
  $('#adminDot').classList.toggle('hidden', !(state.isAdmin || state.isStorekeeper));

  if (!state.user) {
    document.body.classList.remove('scanner-active');
    return v.replaceChildren(loginCard());
  }

  if (!state.isAdmin && !state.isStorekeeper) {
    document.body.classList.remove('scanner-active');
    return v.replaceChildren(h('div', { class: 'card narrow' },
      h('h2', {}, 'Немає доступу'),
      h('p', { class: 'muted' }, 'Обліковий запис не має активної ролі адміністратора або комірника.'),
      h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
    ));
  }

  // --- КОМІРНИК (без прав адміна) ---
  if (state.isStorekeeper && !state.isAdmin) {
    const tabs = [
      { id: 'scanner', label: 'Сканування ШК', render: renderScannerView },
      { id: 'scans', label: 'Пошук ШК', render: renderScansAdmin }
    ];

    const active = tabs.find((t) => t.id === storekeeperTab) || tabs[0];

    // Повноекранний режим сканера на ТСД вмикається лише коли активний сканер
    document.body.classList.toggle('scanner-active', active.id === 'scanner');

    const header = h('div', { class: 'card row between admin-bar', style: 'flex-wrap: wrap; gap: 12px;' },
      h('div', {},
        h('b', {}, state.user.email),
        h('div', { class: 'muted' }, 'Комірник')
      ),
      h('div', { class: 'row wrap', style: 'gap: 6px;' },
        ...tabs.map((t) => h('button', {
          class: 'btn ' + (storekeeperTab === t.id ? 'primary' : ''),
          type: 'button',
          onclick: () => { storekeeperTab = t.id; renderAdmin(); }
        }, t.label)),
        h('button', { class: 'btn', type: 'button', onclick: () => api.signOut() }, 'Вийти')
      )
    );

    return v.replaceChildren(h('div', { class: 'stack' }, header, active.render()));
  }

  // --- АДМІН ---
  const navButtons = ADMIN_TABS.map((tab) => h('button', {
    class: 'btn ' + (currentTab === tab.id ? 'primary' : ''),
    type: 'button',
    onclick: () => { currentTab = tab.id; renderAdmin(); }
  }, tab.label));

  const header = h('div', { class: 'card row between admin-bar', style: 'flex-wrap: wrap; gap: 12px;' },
    h('div', {}, h('b', {}, state.user.email), h('div', { class: 'muted' }, 'Адміністратор')),
    h('div', { class: 'row', style: 'flex-wrap: wrap; gap: 6px;' },
      ...navButtons,
      h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
    )
  );

  const activeTab = ADMIN_TABS.find((t) => t.id === currentTab) || ADMIN_TABS[0];

  // Для адміна теж вмикаємо повноекранний сканер на ТСД, коли відкрита вкладка сканера
  document.body.classList.toggle('scanner-active', activeTab.id === 'scanner');

  v.replaceChildren(h('div', { class: 'stack' }, header, activeTab.render()));
}
