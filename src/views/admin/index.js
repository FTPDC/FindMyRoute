import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import * as api from '../../lib/api.js';
import { setReload, loginCard } from './shared.js';
import { renderRoutesView } from './routes.js';
import { renderDictionaries } from './dictionaries.js';
 
let currentTab = 'routes'; 

export function initAdmin(reloadFn) {
  setReload(reloadFn);
}

// Експортуємо, щоб файли вкладок могли викликати перемальовку
export function renderAdmin() {
  const v = $('#adminView');
  $('#adminDot').classList.toggle('hidden', !state.isAdmin);

  if (!state.user) return v.replaceChildren(loginCard());
  if (!state.isAdmin) return v.replaceChildren(h('div', { class: 'card narrow' }, 
    h('h2', {}, 'Немає доступу'),
    h('p', { class: 'muted' }, 'Обліковий запис не входить до списку адміністраторів.'), 
    h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
  ));

  const header = h('div', { class: 'card row between' }, 
    h('div', {}, h('b', {}, state.user.email), h('div', { class: 'muted' }, 'Адміністратор')),
    h('div', { class: 'row' }, 
      h('button', { class: 'btn ' + (currentTab === 'routes' ? 'primary' : ''), onclick: () => { currentTab = 'routes'; renderAdmin(); } }, 'Маршрути'),
      h('button', { class: 'btn ' + (currentTab === 'dictionaries' ? 'primary' : ''), onclick: () => { currentTab = 'dictionaries'; renderAdmin(); } }, 'Довідники'),
      h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
    )
  );

  const content = currentTab === 'routes' ? renderRoutesView() : renderDictionaries();
  
  v.replaceChildren(h('div', { class: 'stack' }, header, content));
}
