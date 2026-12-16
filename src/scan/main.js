import '../styles.css';
import { h } from '../lib/dom.js';
import { state } from '../state.js';
import * as api from '../lib/api.js';
import { loginCard } from './login.js';
import { renderScannerView } from '../shared/scanner.js';
import { renderScansAdmin } from '../shared/scans.js';

let activeTab = 'scanner';

async function applyUser(user) {
  state.user = user || null;

  if (!state.user) {
    state.isAdmin = false;
    state.isStorekeeper = false;
    state.profile = null;
    state.warehouses = [];
    return;
  }

  const [adm, sk, prof] = await Promise.all([
    api.checkAdmin().catch(() => false),
    api.checkStorekeeper().catch(() => false),
    api.getMyProfile().catch(() => null)
  ]);

  state.isAdmin = adm;
  state.isStorekeeper = sk;
  state.profile = prof;

  try {
    state.warehouses = await api.loadWarehouses();
  } catch {
    state.warehouses = [];
  }
}

function render() {
  const app = document.getElementById('scanApp');
  if (!app) return;

  if (!state.user) {
    app.replaceChildren(loginCard());
    return;
  }

  if (!state.isAdmin && !state.isStorekeeper) {
    app.replaceChildren(
      h('div', { class: 'card narrow' },
        h('h2', {}, 'Немає доступу'),
        h('p', { class: 'muted' }, 'Обліковий запис не має ролі комірника або адміністратора.'),
        h('button', { class: 'btn', type: 'button', onclick: () => api.signOut() }, 'Вийти')
      )
    );
    return;
  }

  const tabs = [
    { id: 'scanner', label: 'Сканування ШК', render: renderScannerView },
    { id: 'scans', label: 'Пошук ШК', render: renderScansAdmin }
  ];

  const active = tabs.find((t) => t.id === activeTab) || tabs[0];

  const header = h('div', {
    class: 'card row between admin-bar',
    style: 'flex-wrap: wrap; gap: 12px;'
  },
    h('div', {},
      h('b', {}, state.user.email),
      h('div', { class: 'muted' }, state.isAdmin ? 'Адміністратор' : 'Комірник')
    ),
    h('div', { class: 'row wrap', style: 'gap: 6px;' },
      ...tabs.map((t) => h('button', {
        class: 'btn ' + (activeTab === t.id ? 'primary' : ''),
        type: 'button',
        onclick: () => { activeTab = t.id; render(); }
      }, t.label)),
      h('a', { class: 'btn', href: '../' }, '← Основний сайт'),
      h('button', { class: 'btn', type: 'button', onclick: () => api.signOut() }, 'Вийти')
    )
  );

  app.replaceChildren(h('div', { class: 'stack' }, header, active.render()));
}

api.onAuth((user) => setTimeout(async () => {
  await applyUser(user);
  render();
}, 0));

api.getUser()
  .then(applyUser)
  .finally(render);
