import { h, $ } from './lib/dom.js';

export function toast(msg, type = 'info') {
  const t = h('div', { class: `toast ${type}`, role: 'status' }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3500);
}
