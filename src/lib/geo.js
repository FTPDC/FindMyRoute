const KNOWN = {
  'київ': [50.4501, 30.5234], 'хмельницький': [49.423, 26.9871], 'вінниця': [49.2331, 28.4682], 'житомир': [50.2547, 28.6587],
  'рівне': [50.6199, 26.2516], 'луцьк': [50.7472, 25.3254], 'львів': [49.8397, 24.0297], 'тернопіль': [49.5535, 25.5948],
  'івано-франківськ': [48.9226, 24.7111], 'ужгород': [48.6208, 22.2879], 'чернівці': [48.2921, 25.9352], 'черкаси': [49.4444, 32.0598],
  'кропивницький': [48.5079, 32.2623], 'миколаїв': [46.975, 31.9946], 'одеса': [46.4825, 30.7233], 'полтава': [49.5883, 34.5514],
  'суми': [50.9077, 34.7981], 'харків': [49.9935, 36.2304], 'дніпро': [48.4647, 35.0462], 'чернігів': [51.4982, 31.2893],
  'конотоп': [51.2392, 33.2046], 'дунаївці': [48.8878, 26.8544], "кам'янець-подільський": [48.6809, 26.5852],
  'шепетівка': [50.1846, 27.0644], 'старокостянтинів': [49.7547, 27.2244], 'славута': [50.3025, 26.8686],
  'нетішин': [50.3372, 26.6328], 'летичів': [49.3894, 27.6247], 'дережня': [49.28, 27.4342],
};

const KEY = 'fmr_geocache_v2';
const cache = {};
try {
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}')))
    if (Number.isFinite(v?.lat) && Number.isFinite(v?.lng)) cache[k] = v;
} catch { /* ignore */ }

export const cityKey = (n) => String(n || '').toLowerCase()
  .replace(/^(м\.|смт\.?|с\.|місто|село|селище)\s*/i, '').replace(/[’`ʼ]/g, "'").trim();

let fetchQueue = Promise.resolve();

export function geocode(name) {
  const k = cityKey(name);
  if (!k) return Promise.resolve(null);
  
  const hit = KNOWN[k] || (cache[k] && [cache[k].lat, cache[k].lng]);
  if (hit) return Promise.resolve({ name, lat: hit[0], lng: hit[1] });

  const task = async () => {
    try {
      // Таймаут зменшено до 4000 мс, щоб не чекати вічно
      const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(name)}&limit=1&bbox=22,44,40.5,52.5`, { signal: AbortSignal.timeout(4000) });
      if (!r.ok) return null;
      const f = (await r.json()).features?.[0];
      const [lng, lat] = f?.geometry?.coordinates ?? [];
      if (f?.properties?.countrycode === 'UA' && Number.isFinite(lat) && Number.isFinite(lng)) {
        cache[k] = { lat, lng };
        try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* quota */ }
        return { name, lat, lng };
      }
    } catch (e) { 
      // Якщо таймаут або помилка CORS, тихо ігноруємо
      console.warn('geocode failed', name); 
    }
    return null;
  };

  // Черга із затримкою 500мс
  const result = fetchQueue.then(() => new Promise(r => setTimeout(r, 500))).then(task);
  fetchQueue = result.catch(() => {}); 
  return result;
}

export async function reverseGeocode(lat, lng) {
  try {
    const r = await fetch(`https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}&limit=1`, { signal: AbortSignal.timeout(4000) });
    const p = (await r.json()).features?.[0]?.properties;
    return p?.city || p?.name || p?.county || null;
  } catch { return null; }
}

export async function roadGeometry(points) {
  if (points.length < 2) return null;
  const coords = points.slice(0, 25).map((p) => `${p.lng},${p.lat}`).join(';');
  try {
    const r = await fetch(`https://router.project-osrm.org/trip/v1/driving/${coords}?roundtrip=false&source=first&overview=full&geometries=geojson`, { signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    const t = d.code === 'Ok' && d.trips?.[0];
    if (!t) return null;
    return { latLngs: t.geometry.coordinates.map(([x, y]) => [y, x]), km: Math.round(t.distance / 1000), hours: (t.duration / 3600).toFixed(1) };
  } catch (e) { console.warn('osrm', e); return null; }
}

export function waypoints(route, cities) {
  const out = [], seen = new Set();
  const add = (raw) => { 
    const c = String(raw || '').trim(); 
    const k = cityKey(c); 
    if (k && !seen.has(k)) { seen.add(k); out.push(c); } 
  };
  
  add(route.origin);
  
  // ТУТ ЗМІНА: розділяємо ТІЛЬКИ по стрілці або комі. Дефіс більше не ламає міста!
  String(route.route_description || '')
    .split(/\s*(?:→|->|>|,|\|)\s*/)
    .filter((p) => p.trim().length > 1 && !/^(маршрут|рейс|№\d+)/i.test(p.trim()))
    .forEach(add);
    
  cities.filter((c) => c.route_id === route.id).forEach((c) => add(c.city_name));
  return out.slice(0, 18);
}
