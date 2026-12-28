import '@fontsource-variable/inter';
import './styles.css';
import { $ } from './lib/dom.js';
import { state } from './state.js';
import {
  loadAll,
  getUser,
  onAuth,
  checkAdmin,
  checkStorekeeper,
  checkViewer,
  getMyProfile
} from './lib/api.js';
import { kyivNow } from './lib/time.js';
import { toast } from './ui.js';
import { initSearch, renderSearch, refreshCountdowns } from './views/search.js';
import { renderPublicTimings } from './views/timingsPublic.js';
import { initAdmin, renderAdmin } from './views/admin/index.js';
import { unmountMaps } from './views/routeMap.js';

const badge = (text, cls = '') => {
  const b = $('#dbBadge');
  b.className = `badge ${cls}`;
  b.textContent = text;
};

let activeTab = 'public';

async function applyUser(user) {
  state.user = user || null;

  if (state.user) {
    const [adm, sk, vw, prof] = await Promise.all([
      checkAdmin().catch(() => false),
      checkStorekeeper().catch(() => false),
      checkViewer().catch(() => false),
      getMyProfile().catch(() => null)
    ]);
    state.isAdmin = adm;
    state.isStorekeeper = sk;
    state.isViewer = vw;
    state.profile = prof;
  } else {
    state.isAdmin = false;
    state.isStorekeeper = false;
    state.isViewer = false;
    state.profile = null;
  }
}

async function reload() {
  badge('Оновлення…');
  try {
    Object.assign(state, await loadAll());
    badge(`${state.routes.length} маршр. · ${new Set(state.cities.map((c) => c.city_name)).size} міст`, 'ok');
  } catch (e) {
    console.error(e);
    badge('Помилка БД', 'bad');
    toast('Не вдалося завантажити дані', 'error');
  }

  renderSearch();
  renderAdmin();

  if (activeTab === 'timings') renderPublicTimings();
}

function setTab(tab) {
  activeTab = tab;

  if (tab !== 'admin') {
    document.body.classList.remove('scanner-active');
  }

  document.querySelectorAll('[data-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });

  $('#publicView').classList.toggle('hidden', tab !== 'public');
  $('#timingsView')?.classList.toggle('hidden', tab !== 'timings');
  $('#adminView').classList.toggle('hidden', tab !== 'admin');

  if (tab === 'public') renderSearch();
  else if (tab === 'timings') renderPublicTimings();
  else if (tab === 'admin') renderAdmin();

  if (tab !== 'public') unmountMaps();
}

document.querySelectorAll('[data-tab]').forEach((b) => {
  b.addEventListener('click', () => setTab(b.dataset.tab));
});

$('#coverageBtn').addEventListener('click', () => $('#coverageDlg').showModal());
$('#coverageClose').addEventListener('click', () => $('#coverageDlg').close());

initSearch();
initAdmin(reload);

const tick = () => {
  $('#clock').textContent = kyivNow().clock;
  refreshCountdowns();
};
tick();
setInterval(tick, 30000);

let authInitialized = false;
let lastUserKey = null;

getUser()
  .then(async (u) => {
    authInitialized = true;
    lastUserKey = u?.id || null;
    await applyUser(u);
    await reload();
  })
  .catch(async (e) => {
    console.error(e);
    authInitialized = true;
    await reload();
  });

onAuth((user) => setTimeout(async () => {
  if (!authInitialized) return;

  const key = user?.id || null;
  if (key === lastUserKey) return;

  lastUserKey = key;
  await applyUser(user);
  await reload();
}, 0));
