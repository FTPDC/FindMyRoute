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
      const rawLogin = String(fd.get('login') || '').trim();
      const password = String(fd.get('password') || '');

      try {
        let email = rawLogin;
        if (!rawLogin.includes('@')) {
          const resolved = await api.resolveLogin(rawLogin.toLowerCase());
          if (!resolved) throw new Error('LOGIN_NOT_FOUND');
          email = resolved;
        }
        await api.signIn(email, password);
        toast('Вхід виконано', 'success');
      } catch {
        err.textContent = 'Невірний логін або пароль';
        err.classList.remove('hidden');
        await new Promise((r) => setTimeout(r, 1200));
      }

      btn.disabled = false;
    }
  },
    h('label', { class: 'field' },
      h('span', {}, 'Логін або Email'),
      h('input', {
        name: 'login',
        required: true,
        autocomplete: 'username',
        maxlength: 100,
        placeholder: 'test'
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
