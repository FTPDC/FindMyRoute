import { h, $ } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';

const QUEUE_KEY = 'fmr_scan_queue_v1';
const HIST_KEY = 'fmr_scan_history_v1';

let els = {};
let audioCtx = null;
let processing = false;
let retryTimer = null;

const clean = (s) => String(s || '').replace(/[^A-Za-z0-9]/g, '');
const getQueue = () => { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch { return []; } };
const setQueue = (q) => localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
const getHistory = () => { try { return JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch { return []; } };
const setHistory = (hst) => localStorage.setItem(HIST_KEY, JSON.stringify(hst.slice(0, 10)));

const fmtTime = (iso) => {
  try {
    return new Date(iso).toLocaleString('uk-UA', {
      timeZone: 'Europe/Kyiv', day: '2-digit', month: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  } catch { return iso || ''; }
};

function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
}

function playTone(freq, duration = 0.12, delay = 0, type = 'sine', gainVal = 0.15) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(gainVal, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function beep(kind) {
  if (kind === 'ok') playTone(880, 0.12);
  else if (kind === 'dup') { playTone(440, 0.1, 0); playTone(440, 0.1, 0.15); }
  else playTone(220, 0.35, 0, 'sawtooth', 0.2);
}

function addHistory(item) {
  const hist = getHistory();
  hist.unshift(item);
  setHistory(hist);
  updateUI();
}

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; processQueue(); }, 5000);
}

async function processQueue() {
  if (processing) return;
  if (!navigator.onLine) { updateUI(); scheduleRetry(); return; }

  const initial = getQueue();
  if (!initial.length) { updateUI(); return; }

  processing = true;
  updateUI();

  while (true) {
    const q = getQueue();
    if (!q.length) break;
    const item = q[0];

    try {
      const res = await api.saveParcelScan(item.warehouse, item.postal, item.warehouse_id || null);
      setQueue(q.slice(1));

      if (res?.ok) {
        addHistory({
          warehouse: res.warehouse_barcode,
          postal: res.postal_code,
          created_at: res.created_at
        });
        beep('ok');
        toast('Збережено', 'success');
      } else if (res?.duplicate) {
        beep('dup');
        toast(res.message || 'Дублікат', 'error');
      } else {
        beep('err');
        toast(res?.message || 'Помилка', 'error');
      }
    } catch (e) {
      console.error(e);
      beep('err');
      scheduleRetry();
      break;
    }
  }

  processing = false;
  updateUI();
}

function renderHistory() {
  if (!els.historyBox || !els.historyBox.isConnected) return;
  const hist = getHistory();
  if (!hist.length) {
    els.historyBox.replaceChildren(h('div', { class: 'muted', style: 'padding: 8px;' }, 'Ще немає збережених пар'));
    return;
  }

  els.historyBox.replaceChildren(
    h('div', { class: 'table-wrap' },
      h('table', {},
        h('thead', {}, h('tr', {},
          h('th', {}, 'Час'),
          h('th', {}, 'Складський ШК'),
          h('th', {}, 'Поштовий ШК')
        )),
        h('tbody', {}, hist.map((x) => h('tr', {},
          h('td', { class: 'muted' }, fmtTime(x.created_at || x.ts)),
          h('td', { class: 'mono' }, x.warehouse),
          h('td', { class: 'mono' }, x.postal)
        )))
      )
    )
  );
}

function updateUI() {
  if (!els.statusBox || !els.statusBox.isConnected) return;

  const q = getQueue();
  const online = navigator.onLine;
  const roleText = state.isAdmin ? 'Адмін' : 'Комірник';

  els.statusBox.replaceChildren(
    h('span', { class: 'badge brand' }, roleText),
    h('span', { class: `badge ${online ? 'ok' : 'bad'}` }, online ? 'Онлайн' : 'Офлайн'),
    h('span', { class: `badge ${q.length ? 'warn' : ''}` }, `У черзі: ${q.length}`),
    processing ? h('span', { class: 'badge info' }, 'Синхронізація…') : null
  );

  renderHistory();
}

function clearFields() {
  if (els.whInput) els.whInput.value = '';
  if (els.postInput) els.postInput.value = '';
  if (els.whInput) els.whInput.focus();
}

function normalizeFields() {
  let wh = clean(els.whInput?.value);
  let post = clean(els.postInput?.value);

  if (wh.length >= 14 && wh.length <= 18 && !post) {
    post = wh; wh = '';
    if (els.whInput) els.whInput.value = '';
    if (els.postInput) els.postInput.value = post;
  }

  if (post.length >= 7 && post.length <= 9 && !wh) {
    wh = post; post = '';
    if (els.postInput) els.postInput.value = '';
    if (els.whInput) els.whInput.value = wh;
  }

  return { wh, post };
}

function submitPair(wh, post) {
  const dupLocal = [...getQueue(), ...getHistory()].some((x) => x.postal === post);
  if (dupLocal) {
    beep('dup');
    toast('Дублікат (вже є в черзі або історії)', 'error');
    clearFields();
    return;
  }

  const item = {
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())),
    warehouse: wh,
    postal: post,
    warehouse_id: els.adminWhSelect ? Number(els.adminWhSelect.value) || null : null,
    ts: Date.now()
  };

  setQueue([...getQueue(), item]);
  updateUI();
  clearFields();
  processQueue();
}

function handleEnter(from) {
  unlockAudio();
  let { wh, post } = normalizeFields();

  if (!wh && !post) return;

  if (wh && !post) {
    if (wh.length < 7 || wh.length > 9) {
      beep('err');
      toast('Складський ШК має бути 7–9 символів', 'error');
      els.whInput?.focus();
      return;
    }
    if (from === 'wh') els.postInput?.focus();
    else els.whInput?.focus();
    return;
  }

  if (!wh && post) {
    if (post.length < 14 || post.length > 18) {
      beep('err');
      toast('Поштовий ШК має бути 14–18 символів', 'error');
      els.postInput?.focus();
      return;
    }
    if (from === 'post') els.whInput?.focus();
    else els.postInput?.focus();
    return;
  }

  if (wh.length < 7 || wh.length > 9) {
    beep('err');
    toast('Складський ШК має бути 7–9 символів', 'error');
    els.whInput?.focus();
    return;
  }
  if (post.length < 14 || post.length > 18) {
    beep('err');
    toast('Поштовий ШК має бути 14–18 символів', 'error');
    els.postInput?.focus();
    return;
  }

  submitPair(wh, post);
}

async function loadRecentFromServer() {
  if (!state.user || !(state.isAdmin || state.isStorekeeper)) return;
  try {
    const rows = await api.searchParcelScans('', 10);
    const mapped = rows.map((r) => ({
      warehouse: r.warehouse_barcode,
      postal: r.postal_code,
      created_at: r.created_at
    }));
    if (mapped.length) {
      setHistory(mapped);
      updateUI();
    }
  } catch (e) {
    console.warn('Не вдалося підтягнути останні скани', e);
  }
}

export function renderScannerView() {
  const view = $('#scannerView');
  if (!view) return;

  els = {};

  if (!state.user) {
    view.replaceChildren(
      h('div', { class: 'card narrow' },
        h('h2', {}, 'Сканування ШК'),
        h('p', { class: 'muted' }, 'Увійдіть як комірник або адміністратор.'),
        h('button', {
          class: 'btn primary block',
          type: 'button',
          onclick: () => document.querySelector('[data-tab="admin"]')?.click()
        }, 'Перейти до входу')
      )
    );
    return;
  }

  if (!state.isAdmin && !state.isStorekeeper) {
    view.replaceChildren(
      h('div', { class: 'card narrow' },
        h('h2', {}, 'Немає доступу'),
        h('p', { class: 'muted' }, 'Ваш обліковий запис не має ролі «комірник» або «адміністратор», або вимкнений.'),
        h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
      )
    );
    return;
  }

  const profileWhId = state.profile?.warehouse_id || null;
  const profileWh = state.warehouses.find((w) => Number(w.id) === Number(profileWhId));
  const isStorekeeperOnly = state.isStorekeeper && !state.isAdmin;

  if (isStorekeeperOnly && !profileWhId) {
    view.replaceChildren(
      h('div', { class: 'card narrow' },
        h('h2', {}, 'Склад не призначено'),
        h('p', { class: 'muted' }, 'Склад не призначено. Зверніться до адміністратора'),
        h('button', { class: 'btn', onclick: () => api.signOut() }, 'Вийти')
      )
    );
    return;
  }

  const whInput = h('input', {
    id: 'scanWarehouse',
    class: 'scan-input',
    placeholder: 'Складський ШК (7–9)',
    autocomplete: 'off',
    inputmode: 'text',
    oninput: (e) => { e.target.value = clean(e.target.value); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); handleEnter('wh'); } }
  });

  const postInput = h('input', {
    id: 'scanPostal',
    class: 'scan-input',
    placeholder: 'Поштовий ШК (14–18)',
    autocomplete: 'off',
    inputmode: 'text',
    oninput: (e) => { e.target.value = clean(e.target.value); },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); handleEnter('post'); } }
  });

  els.whInput = whInput;
  els.postInput = postInput;

  // Для адміна, якщо в профілі немає складу — дозволяємо вибрати склад вручну
  let adminWhSelect = null;
  if (!profileWhId && state.isAdmin) {
    adminWhSelect = h('select', {
      onchange: () => {}
    },
      h('option', { value: '' }, '— Склад не вибрано —'),
      ...state.warehouses.map((w) => h('option', { value: w.id }, w.display_name || w.name))
    );
    els.adminWhSelect = adminWhSelect;
  }

  const statusBox = h('div', { class: 'row wrap', style: 'gap: 6px;' });
  const historyBox = h('div', { style: 'margin-top: 8px;' });
  els.statusBox = statusBox;
  els.historyBox = historyBox;

  const submitBtn = h('button', {
    class: 'btn primary block',
    type: 'button',
    onclick: () => handleEnter('post')
  }, 'Зареєструвати пару');

  const syncBtn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick: () => { unlockAudio(); processQueue(); }
  }, 'Синхронізувати чергу');

  const logoutBtn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick: () => api.signOut()
  }, 'Вийти');

  view.replaceChildren(
    h('div', { class: 'stack' },
      h('div', { class: 'card stack' },
        h('div', { class: 'row between wrap', style: 'gap: 10px;' },
          h('div', {},
            h('h2', {}, 'Сканування посилок'),
            h('p', { class: 'muted' }, profileWh
              ? `Склад: ${profileWh.display_name || profileWh.name}`
              : 'Скануйте складський і поштовий ШК у будь-якому порядку.')
          ),
          h('div', { class: 'row wrap', style: 'gap: 6px;' }, syncBtn, logoutBtn)
        ),
        statusBox,
        adminWhSelect
          ? h('label', { class: 'field' }, h('span', {}, 'Склад для сканів (адмін)'), adminWhSelect)
          : null,
        h('div', { class: 'scan-grid' },
          h('label', { class: 'field' }, h('span', {}, 'Складський ШК (7–9 символів)'), whInput),
          h('label', { class: 'field' }, h('span', {}, 'Поштовий ШК (14–18 символів)'), postInput)
        ),
        submitBtn
      ),
      h('div', { class: 'card stack' },
        h('h3', {}, 'Останні 10 пар'),
        historyBox
      )
    )
  );

  updateUI();
  setTimeout(() => { unlockAudio(); whInput.focus(); }, 50);

  if (getQueue().length) processQueue();
  loadRecentFromServer();

  window.addEventListener('online', () => { updateUI(); processQueue(); }, { once: false });
  window.addEventListener('offline', updateUI, { once: false });
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
}
