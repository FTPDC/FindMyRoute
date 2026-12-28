import { h } from '../../lib/dom.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';

export const val = (fd, k) => String(fd.get(k) ?? '').trim();
export const field = (label, name, value = '', attrs = {}) => h('label', { class: 'field' }, h('span', {}, label), h('input', { name, value, maxlength: 100, ...attrs }));
export const fail = (e) => { console.error(e); toast('Операцію відхилено (немає прав або некоректні дані)', 'error'); };

let _reload = null;
export function setReload(fn) { _reload = fn; }
export async function reloadData() { if (_reload) await _reload(); }

export async function run(fn, okMsg) {
  try { await fn(); toast(okMsg, 'success'); await reloadData(); } catch (e) { fail(e); }
}

export function openAccessRequestDialog() {
  const formUrl = 'https://forms.gle/Tqz6PmQ9HunWuGWS6';
  const dlg = h('dialog', { style: 'width: min(720px, 95vw); max-height: 90vh; padding: 18px; overflow: hidden;' });
  const closeBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => dlg.close() }, 'Закрити');
  const header = h('div', { class: 'row between', style: 'margin-bottom: 12px;' }, h('h3', {}, 'Запит на доступ до кабінету'), closeBtn);
  const frame = h('iframe', { src: formUrl, title: 'Форма запиту на доступ', loading: 'lazy', style: 'width: 100%; height: 76vh; max-height: 760px; border: 0; border-radius: 12px; display: block;' });
  dlg.append(header, frame);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

export function loginCard() {
  const err = h('div', { class: 'alert hidden', role: 'alert' });
  const btn = h('button', { class: 'btn primary block', type: 'submit' }, 'Увійти');

  const form = h('form', {
    class: 'stack',
    async onsubmit(e) {
      e.preventDefault();
      err.classList.add('hidden');
      btn.disabled = true;

      const fd = new FormData(form);
      const email = val(fd, 'email').toLowerCase();
      const password = String(fd.get('password') || '');

      try {
        await api.signIn(email, password);
        toast('Вхід виконано', 'success');
      } catch {
        err.textContent = 'Невірний email або пароль';
        err.classList.remove('hidden');
        await new Promise((r) => setTimeout(r, 1200));
      }

      btn.disabled = false;
    }
  },
    h('label', { class: 'field' },
      h('span', {}, 'Email'),
      h('input', {
        name: 'email',
        type: 'email',
        required: true,
        autocomplete: 'username',
        maxlength: 100,
        placeholder: 'user@domain або test@fmr.local'
      })
    ),
    field('Пароль', 'password', '', {
      type: 'password',
      required: true,
      autocomplete: 'current-password',
      maxlength: 200
    }),
    err,
    btn
  );

  const requestBtn = h('button', {
    type: 'button',
    class: 'link',
    style: 'text-align:center; width:100%; margin-top:4px;',
    onclick: openAccessRequestDialog
  }, 'Немає облікового запису? Подати заявку на доступ');

  return h('div', { class: 'card narrow' }, h('h2', {}, 'Вхід'), form, requestBtn);
}
