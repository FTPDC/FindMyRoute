import '@fontsource-variable/inter';
import './styles.css';
import { $ } from './lib/dom.js';
import { state } from './state.js';
import { loadAll, getUser, onAuth, checkAdmin } from './lib/api.js';
import { kyivNow } from './lib/time.js';
import { toast } from './ui.js';
import { initSearch, renderSearch, refreshCountdowns } from './views/search.js';
import { initAdmin, renderAdmin } from './views/admin/index.js';
import { unmountMaps } from './views/routeMap.js';
import { renderPublicTimings } from './views/timingsPublic.js';

const badge = (text, cls = '') => { const b = $('#dbBadge'); b.className = `badge ${cls}`; b.textContent = text; };

async function reload() {
  badge('Оновлення…');
  try {
    Object.assign(state, await loadAll());
    badge(`${state.routes.length} маршр. · ${new Set(state.cities.map((c) => c.city_name)).size} міст`, 'ok');
  } catch (e) {
    console.error(e); badge('Помилка БД', 'bad'); toast('Не вдалося завантажити дані', 'error');
  }
  renderSearch(); renderAdmin();
}

function setTab(tab) {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $('#publicView').classList.toggle('hidden', tab !== 'public');
  $('#adminView').classList.toggle('hidden', tab !== 'admin');
  $('#timingsView').classList.toggle('hidden', tab !== 'timings');
     if (tab === 'public') {
        renderSearch();
      } else if (tab === 'timings') {
        renderPublicTimings(); // ДОДАНО
      } else {
        unmountMaps();
      }
}

document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
$('#coverageBtn').addEventListener('click', () => $('#coverageDlg').showModal());
$('#coverageClose').addEventListener('click', () => $('#coverageDlg').close());

initSearch();
initAdmin(reload);
const tick = () => { $('#clock').textContent = kyivNow().clock; refreshCountdowns(); };
tick(); setInterval(tick, 30000);

// Не робимо await supabase-запитів прямо в колбеку onAuthStateChange (може заблокувати SDK). 
onAuth((user) => setTimeout(async () => {
  state.user = user;
  state.isAdmin = user ? await checkAdmin().catch(() => false) : false;
  if (state.routes.length) await reload(); else renderAdmin();
}, 0));
getUser().then((u) => { state.user = u; }).finally(reload);
