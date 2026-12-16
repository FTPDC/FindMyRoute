import { h } from '../../lib/dom.js';
import { state } from '../../state.js';
import { toast } from '../../ui.js';
import * as api from '../../lib/api.js';

const QUEUE_KEY = 'fmr_scan_queue_v1';
const HIST_PREFIX = 'fmr_scan_history_v1:';
const MAX_HISTORY = 50;
const VISIBLE_HISTORY = 3;

let els = {};
let audioCtx = null;
let audioUnlocked = false;
let processing = false;
let retryTimer = null;
let bannerTimer = null;

const clean = (s) => String(s || '').replace(/[^A-Za-z0-9]/g, '');
const SERVICE_WH_RE = /^KLIENT\d*$/i;
const isServiceWh = (v) => SERVICE_WH_RE.test(String(v || '').trim());

const SOUND_BASE = (import.meta.env?.BASE_URL || './').replace(/\/?$/, '/');
const audioMap = {
  ok: new Audio(`${SOUND_BASE}sounds/ok.mp3`),
  dup: new Audio(`${SOUND_BASE}sounds/dup.mp3`),
  err: new Audio(`${SOUND_BASE}sounds/error.mp3`)
};
Object.values(audioMap).forEach((a) => {
  a.preload = 'auto';
  a.volume = 1;
});

const userKey = () => String(state.user?.email || state.profile?.login || 'anon').toLowerCase();
const histKey = () => `${HIST_PREFIX}${userKey()}`;

const getQueue = () => {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch { return []; }
};
const setQueue = (q) => localStorage.setItem(QUEUE_KEY, JSON.stringify(q));

const getHistory = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(histKey()) || '[]');
    return Array.isArray(raw) ? raw.slice(0, MAX_HISTORY) : [];
  } catch { return []; }
};
const setHistory = (hst) => {
  localStorage.setItem(histKey(), JSON.stringify(hst.slice(0, MAX_HISTORY)));
};

const fmtTime = (iso) => {
  try {
    return new Date(iso).toLocaleString('uk-UA', {
      timeZone: 'Europe/Kyiv',
      day: '2-digit', month: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  } catch { return iso || ''; }
};

const fmtShortTime = (iso) => {
  try {
    return new Date(iso).toLocaleTimeString('uk-UA', {
      timeZone: 'Europe/Kyiv',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  } catch { return ''; }
};

function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}

  if (audioUnlocked) return;
  audioUnlocked = true;

  try {
    const a = audioMap.ok;
    if (a) {
      a.muted = true;
      const p = a.play();
      if (p && p.then) {
        p.then(() => { a.pause(); a.currentTime = 0; a.muted = false; })
         .catch(() => { a.muted = false; });
      } else {
        a.pause(); a.currentTime = 0; a.muted = false;
      }
    }
  } catch {}
}

function webBeep(kind) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.connect(audioCtx.destination);

    const playTone = (freq, duration, delay = 0, type = 'sine') => {
      const t0 = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.9, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain).connect(compressor);
      osc.start(t0);
      osc.stop(t0 + duration + 0.03);
    };

    if (kind === 'ok') {
      playTone(1200, 0.16, 0);
    } else if (kind === 'dup') {
      playTone(520, 0.14, 0);
      playTone(520, 0.14, 0.18);
    } else {
      playTone(320, 0.25, 0, 'sawtooth');
      playTone(180, 0.35, 0.22, 'sawtooth');
    }
  } catch (e) {
    console.warn('Audio fallback failed', e);
  }
}

function playSound(kind) {
  const key = kind === 'err' ? 'err' : kind;
  const a = audioMap[key];
  if (a) {
    try {
      a.pause();
      a.currentTime = 0;
      a.volume = 1;
      const p = a.play();
      if (p && p.catch) {
        p.catch(() => webBeep(kind));
      }
      return;
    } catch {
      // fallthrough
    }
  }
  webBeep(kind);
}

function setBanner(text, type = 'info') {
  if (!els.banner || !els.banner.isConnected) return;
  els.banner.textContent = text || '';
  els.banner.className = `scan-banner ${type}`;
  clearTimeout(bannerTimer);
  if (type === 'ok') {
    bannerTimer = setTimeout(() => {
      if (els.banner && els.banner.isConnected) {
        els.banner.textContent = '';
        els.banner.className = 'scan-banner';
      }
    }, 4000);
  } else if (type === 'dup' || type === 'err') {
    bannerTimer = setTimeout(() => {
      if (els.banner && els.banner.isConnected) {
        els.banner.textContent = '';
        els.banner.className = 'scan-banner';
      }
    }, 6000);
  }
}

function addHistory(item) {
  const hist = getHistory();
  hist.unshift({ ...item, user: state.user?.email || '' });
  setHistory(hist);
  updateUI();
}

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; processQueue(); }, 5000);
}

async function processQueue() {
  if (processing) return;
  if (!navigator.onLine) {
    updateUI();
    setBanner('НЕМАЄ ІНТЕРНЕТУ — пари в черзі', 'dup');
    scheduleRetry();
    return;
  }

  const initial = getQueue();
  if (!initial.length) { updateUI(); return; }

  processing = true;
  updateUI();

  while (true) {
    const q = getQueue();
    if (!q.length) break;
    const item = q[0];

    try {
      const res = await api.saveParcelScan(
        item.warehouse,
        item.postal,
        item.warehouse_id || null
      );

      setQueue(q.slice(1));

      if (res?.ok) {
        addHistory({
          warehouse: res.warehouse_barcode,
          postal: res.postal_code,
          created_at: res.created_at
        });
        playSound('ok');
        setBanner(`ЗБЕРЕЖЕНО: ${res.warehouse_barcode} / ${res.postal_code}`, 'ok');
        toast('Збережено', 'success');
      } else if (res?.duplicate) {
        playSound('dup');
        setBanner(res.message || 'ДУБЛІКАТ', 'dup');
        toast(res.message || 'Дублікат', 'error');
      } else {
        playSound('err');
        setBanner(res?.message || 'ПОМИЛКА', 'err');
        toast(res?.message || 'Помилка', 'error');
      }
    } catch (e) {
      console.error(e);
      playSound('err');
      setBanner('ПОМИЛКА ЗВ’ЯЗКУ — повтор через 5с', 'err');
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
  const latest = hist.slice(0, VISIBLE_HISTORY);

  if (!latest.length) {
    els.historyBox.replaceChildren(
      h('div', { class: 'muted', style: 'padding: 6px 8px; font-size: 0.82rem;' }, 'Ще немає збережених пар')
    );
    return;
  }

  els.historyBox.replaceChildren(
    h('div', { class: 'scan-history-mini' },
      latest.map((x) => h('div', { class: 'scan-hist-row' },
        h('span', { class: 'muted' }, fmtShortTime(x.created_at || x.ts)),
        h('span', { class: 'mono' }, x.warehouse),
        h('span', { class: 'mono' }, x.postal)
      ))
    )
  );
}

function openHistoryDialog() {
  const hist = getHistory();

  const dlg = h('dialog', { style: 'width: min(680px, 96vw); padding: 16px;' });
  const closeBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => dlg.close() }, 'Закрити');

  const body = hist.length
    ? h('div', { class: 'table-wrap', style: 'max-height: 65vh; overflow: auto;' },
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
    : h('p', { class: 'muted' }, 'Історія порожня');

  dlg.append(
    h('div', { class: 'row between', style: 'margin-bottom: 10px;' },
      h('h3', { style: 'margin:0;' }, `Історія сканів (${hist.length})`),
      closeBtn
    ),
    body
  );

  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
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

  if (isServiceWh(wh)) wh = wh.toUpperCase();

  if (wh.length >= 14 && wh.length <= 18 && !post) {
    post = wh;
    wh = '';
    if (els.whInput) els.whInput.value = '';
    if (els.postInput) els.postInput.value = post;
  }

  if (post.length >= 7 && post.length <= 9 && !wh) {
    wh = post;
    post = '';
    if (els.postInput) els.postInput.value = '';
    if (els.whInput) els.whInput.value = wh;
  }

  return { wh, post };
}

function submitPair(wh, post) {
  const all = [...getQueue(), ...getHistory()];

  // Дублікат складського ШК — тільки якщо це НЕ службовий код
  if (!isServiceWh(wh) && all.some((x) => x.warehouse === wh)) {
    playSound('dup');
    setBanner('ДУБЛІКАТ: цей складський ШК вже відскановано', 'dup');
    toast('Цей складський ШК вже відскановано', 'error');
    clearFields();
    return;
  }

  // Поштовий ШК — завжди унікальний
  if (all.some((x) => x.postal === post)) {
    playSound('dup');
    setBanner('ДУБЛІКАТ: цей поштовий ШК вже відскановано', 'dup');
    toast('Цей поштовий ШК вже відскановано', 'error');
    clearFields();
    return;
  }

  const item = {
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())),
    warehouse: wh,
    postal: post,
    warehouse_id: els.adminWhSelect ? (Number(els.adminWhSelect.value) || null) : null,
    ts: Date.now()
  };

  setQueue([...getQueue(), item]);
  updateUI();
  clearFields();
  setBanner('ВІДПРАВКА…', 'info');
  processQueue();
}

function handleEnter(from) {
  unlockAudio();
  const { wh, post } = normalizeFields();

  if (!wh && !post) return;

  if (wh && !post) {
    if (wh.length < 7 || wh.length > 9) {
      playSound('err');
      setBanner('ПОМИЛКА: складський ШК має бути 7–9 символів', 'err');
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
      playSound('err');
      setBanner('ПОМИЛКА: поштовий ШК має бути 14–18 символів', 'err');
      toast('Поштовий ШК має бути 14–18 символів', 'error');
      els.postInput?.focus();
      return;
    }
    if (from === 'post') els.whInput?.focus();
    else els.postInput?.focus();
    return;
  }

  if (wh.length < 7 || wh.length > 9) {
    playSound('err');
    setBanner('ПОМИЛКА: складський ШК має бути 7–9 символів', 'err');
    toast('Складський ШК має бути 7–9 символів', 'error');
    els.whInput?.focus();
    return;
  }

  if (post.length < 14 || post.length > 18) {
    playSound('err');
    setBanner('ПОМИЛКА: поштовий ШК має бути 14–18 символів', 'err');
    toast('Поштовий ШК має бути 14–18 символів', 'error');
    els.postInput?.focus();
    return;
  }

  submitPair(wh, post);
}

async function loadRecentFromServer() {
  if (!state.user || !(state.isAdmin || state.isStorekeeper)) return;
  if (getHistory().length > 0) return;

  try {
    const rows = await api.searchParcelScans('', 50);
    const myEmail = String(state.user.email || '').toLowerCase();

    const mapped = rows
      .filter((r) => !r.created_by || String(r.created_by).toLowerCase() === myEmail)
      .slice(0, MAX_HISTORY)
      .map((r) => ({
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
  els = {};

  const profileWhId = state.profile?.warehouse_id || null;
  const profileWh = state.warehouses.find((w) => Number(w.id) === Number(profileWhId));
  const isStorekeeperOnly = state.isStorekeeper && !state.isAdmin;

  if (isStorekeeperOnly && !profileWhId) {
    return h('div', { class: 'card narrow' },
      h('h2', {}, 'Склад не призначено'),
      h('p', { class: 'muted' }, 'Склад не призначено. Зверніться до адміністратора.'),
      h('button', { class: 'btn', type: 'button', onclick: () => api.signOut() }, 'Вийти')
    );
  }

  const whInput = h('input', {
    id: 'scanWarehouse',
    class: 'scan-input',
    placeholder: 'Складський ШК (7–9)',
    autocomplete: 'off',
    inputmode: 'text',
    oninput: (e) => {
      e.target.value = clean(e.target.value);
      if (els.banner && (els.banner.className.includes('err') || els.banner.className.includes('dup'))) {
        setBanner('', 'info');
      }
    },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); handleEnter('wh'); } }
  });

  const postInput = h('input', {
    id: 'scanPostal',
    class: 'scan-input',
    placeholder: 'Поштовий ШК (14–18)',
    autocomplete: 'off',
    inputmode: 'text',
    oninput: (e) => {
      e.target.value = clean(e.target.value);
      if (els.banner && (els.banner.className.includes('err') || els.banner.className.includes('dup'))) {
        setBanner('', 'info');
      }
    },
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); handleEnter('post'); } }
  });

  els.whInput = whInput;
  els.postInput = postInput;

  let adminWhSelect = null;
  if (!profileWhId && state.isAdmin) {
    adminWhSelect = h('select', {},
      h('option', { value: '' }, '— Склад не вибрано —'),
      ...state.warehouses.map((w) => h('option', { value: w.id }, w.display_name || w.name))
    );
    els.adminWhSelect = adminWhSelect;
  }

  const banner = h('div', { class: 'scan-banner', 'aria-live': 'polite' });
  const statusBox = h('div', { class: 'row wrap', style: 'gap: 6px;' });
  const historyBox = h('div', {});

  els.banner = banner;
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

  const historyBtn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick: () => openHistoryDialog()
  }, `Історія (${getHistory().length})`);

  const logoutBtn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick: () => api.signOut()
  }, 'Вийти');

  const menuBtn = h('button', {
    class: 'btn sm',
    type: 'button',
    onclick: () => {
      document.body.classList.remove('scanner-active');
      document.querySelector('[data-tab="public"]')?.click();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, '← Меню');

  // Для комірника: перемикання на вкладку Пошук ШК
  const searchBtn = (!state.isAdmin && state.isStorekeeper)
    ? h('button', {
        class: 'btn sm',
        type: 'button',
        onclick: () => {
          document.body.classList.remove('scanner-active');
          window.dispatchEvent(new CustomEvent('fmr:storekeeper-tab', { detail: 'scans' }));
        }
      }, 'Пошук ШК')
    : null;

  // Для адміна: вихід із повноекранного сканера назад в адмінку
  const backAdminBtn = state.isAdmin
    ? h('button', {
        class: 'btn sm',
        type: 'button',
        onclick: () => {
          document.body.classList.remove('scanner-active');
          window.dispatchEvent(new CustomEvent('fmr:exit-scanner-admin'));
        }
      }, '← Адмінка')
    : null;

  const content = h('div', { class: 'scan-shell stack' },
    h('div', { class: 'card stack scan-card' },
      h('div', { class: 'row between wrap', style: 'gap: 8px;' },
        h('div', { class: 'scan-title-block' },
          h('h2', {}, 'Сканування посилок'),
          h('p', { class: 'muted' }, profileWh
            ? `Склад: ${profileWh.display_name || profileWh.name}`
            : 'Скануйте складський і поштовий ШК у будь-якому порядку.')
        ),
        h('div', { class: 'row wrap', style: 'gap: 6px;' },
          menuBtn,
          backAdminBtn,
          searchBtn,
          syncBtn,
          historyBtn,
          logoutBtn
        )
      ),
      statusBox,
      adminWhSelect
        ? h('label', { class: 'field' }, h('span', {}, 'Склад для сканів (адмін)'), adminWhSelect)
        : null,
      banner,
      h('div', { class: 'scan-grid' },
        h('label', { class: 'field' }, h('span', {}, 'Складський ШК (7–9 символів)'), whInput),
        h('label', { class: 'field' }, h('span', {}, 'Поштовий ШК (14–18 символів)'), postInput)
      ),
      submitBtn
    ),
    h('div', { class: 'card stack scan-card' },
      h('div', { class: 'row between', style: 'align-items: center;' },
        h('h3', { style: 'margin: 0; font-size: 0.95rem;' }, 'Останні 3 пари'),
        h('button', { class: 'btn sm', type: 'button', onclick: openHistoryDialog }, `Всі 50 (${getHistory().length})`)
      ),
      historyBox
    )
  );

  setTimeout(() => {
    updateUI();
    unlockAudio();
    whInput.focus();
  }, 30);

  if (getQueue().length) processQueue();
  loadRecentFromServer();

  window.addEventListener('online', () => { updateUI(); processQueue(); });
  window.addEventListener('offline', updateUI);
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  return content;
}
