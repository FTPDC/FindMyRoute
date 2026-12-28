import { h, $ } from '../lib/dom.js';
import { state } from '../state.js';
import { renderNPView } from './timings/npView.js';
import { renderPickupView } from './timings/pickupView.js';
import { renderStoreView } from './timings/storeView.js';
import { renderDropshippingView } from './timings/dropshippingView.js';

let currentSubTab = 'np';

export function renderPublicTimings() {
  const view = $('#timingsView');
  if (!view) return;

  const draw = () => {
    const subTabs = h('div', { class: 'row', style: 'margin-bottom: 20px; flex-wrap: wrap; gap: 8px;' },
      h('button', { class: 'btn ' + (currentSubTab === 'np' ? 'primary' : ''), onclick: () => { currentSubTab = 'np'; draw(); } }, 'Нова Пошта'),
      h('button', { class: 'btn ' + (currentSubTab === 'pickup' ? 'primary' : ''), onclick: () => { currentSubTab = 'pickup'; draw(); } }, 'Самовивіз'),
      h('button', { class: 'btn ' + (currentSubTab === 'store' ? 'primary' : ''), onclick: () => { currentSubTab = 'store'; draw(); } }, 'Доставка в магазини'),
      h('button', { class: 'btn ' + (currentSubTab === 'dropshipping' ? 'primary' : ''), onclick: () => { currentSubTab = 'dropshipping'; draw(); } }, 'Дропшипінг')
    );

    let content;
    if (currentSubTab === 'np') content = renderNPView(state.timings_np || []);
    else if (currentSubTab === 'pickup') content = renderPickupView(state.timings_pickup || []);
    else if (currentSubTab === 'store') content = renderStoreView(state.timings_store || []);
    else if (currentSubTab === 'dropshipping') content = renderDropshippingView(state.timings_dropshipping || []);

    const notice = !state.user
      ? h('div', { class: 'card', style: 'padding: 10px 14px; font-size: 0.85rem;' },
          'Контактні дані та адреси складів доступні після входу корпоративним акаунтом.')
      : null;

    view.replaceChildren(h('div', { class: 'stack' }, subTabs, notice, content));
  };

  draw();
}
