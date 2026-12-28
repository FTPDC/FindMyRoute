import { h } from '../lib/dom.js';
import { toast } from '../ui.js';
import * as api from '../lib/api.js';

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
      const email = String(fd.get('email') || '').trim().toLowerCase();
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
        placeholder: 'test@fmr.local'
      })
    ),
    h('label', { class: 'field' },
      h('span', {}, 'Пароль'),
      h('input', {
        name: 'password',
        type: 'password',
        required: true,
        autocomplete: 'current-password',
        maxlength: 200
      })
    ),
    err, btn
  );

  return h('div', { class: 'card narrow' },
    h('h2', {}, 'Сканування ШК'),
    h('p', { class: 'muted' }, 'Увійдіть як комірник або адміністратор.'),
    form
  );
}
