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

let currentTab = 'routes';

const shortEmail = (email) => {
  const s = String(email || '');
  const i = s.indexOf('@');
  return i > 0 ? s.slice(0, i) : s;
};

const ADMIN_TABS = [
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
  $('#adminDot').classList.toggle('hidden', !(state.isAdmin || state.isStorekeeper));

  if (!state.user) {
    document.body.classList.remove('scanner-active');
    return v.replaceChildren(loginCard());
  }

  if (!state.isAdmin && !state.isStorekeeper) {
    return v.replaceChildren(h('div', { class: 'card narrow' },
      h('h2', {}, 'Немає доступу'),
      h('p', { class: 'muted' }, 'Обліковий запис не має активної ролі адміністратора або комірника.'),
      h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
    ));
  }

  if (state.isStorekeeper && !state.isAdmin) {
    return v.replaceChildren(h('div', { class: 'card narrow' },
      h('h2', {}, 'Сканування ШК'),
      h('p', { class: 'muted' }, 'Сканування доступне на окремій сторінці.'),
      h('a', { class: 'btn primary block', href: './scan/' }, 'Перейти до сканування'),
      h('button', { class: 'btn block', type: 'button', onclick: () => api.signOut() }, 'Вийти')
    ));
  }

  const navButtons = ADMIN_TABS.map((tab) => h('button', {
    class: 'btn ' + (currentTab === tab.id ? 'primary' : ''),
    type: 'button',
    onclick: () => { currentTab = tab.id; renderAdmin(); }
  }, tab.label));

  const header = h('div', { class: 'card row between admin-bar', style: 'flex-wrap: wrap; gap: 12px;' },
    h('div', {},
      h('b', {}, shortEmail(state.user.email)),
      h('div', { class: 'muted' }, 'Адміністратор')
    ),
    h('div', { class: 'row', style: 'flex-wrap: wrap; gap: 6px;' },
      ...navButtons,
      h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
    )
  );

  const activeTab = ADMIN_TABS.find((t) => t.id === currentTab) || ADMIN_TABS[0];

  v.replaceChildren(h('div', { class: 'stack' }, header, activeTab.render()));
}
