import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { h } from '../lib/dom.js';
import { roadGeometry, waypoints, cityKey } from '../lib/geo.js';
import { state } from '../state.js';

const maps = new Map();
const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
export const baseLayer = () => L.tileLayer(TILES, { attribution: 'Tiles © Esri', maxZoom: 16 });
export { L };

export function unmountMaps(id) {
  for (const [k, m] of maps) if (id == null || k === id) { m.remove(); maps.delete(k); }
}

export async function mountRouteMap(el, status, route, cities, query) {
  unmountMaps(route.id);
  status.textContent = 'Будуємо шлях…';
  
  const names = waypoints(route, cities);
  const pts = [];
  
  // Беремо координати з локального довідника, який завантажується з бази
  for (const name of names) {
    const k = cityKey(name);
    const dbCity = state.citiesDirectory.find(c => cityKey(c.name) === k);
    if (dbCity && dbCity.lat && dbCity.lng) {
      pts.push({ name, lat: dbCity.lat, lng: dbCity.lng });
    }
  }

  if (!el.isConnected) return;

  const map = L.map(el, { scrollWheelZoom: false }).setView([49.5, 31], 6);
  maps.set(route.id, map);
  baseLayer().addTo(map);

  if (!pts.length) { 
    status.textContent = 'Немає координат для міст цього маршруту. Додайте їх у Довіднику міст.'; 
    return; 
  }

  const road = pts.length > 1 ? await roadGeometry(pts) : null;
  const bounds = [];
  if (road) {
    L.polyline(road.latLngs, { color: '#4f46e5', weight: 4.5, opacity: 0.9 }).addTo(map);
    bounds.push(...road.latLngs);
    status.textContent = `По дорогах • ~${road.km} км • ~${road.hours} год (без зупинок)`;
  } else if (pts.length > 1) {
    const ll = pts.map((p) => [p.lat, p.lng]);
    L.polyline(ll, { color: '#4f46e5', weight: 3.5, dashArray: '6 8' }).addTo(map);
    status.textContent = 'Резервний режим: з’єднано опорні точки.';
  } else status.textContent = `Опорна точка: ${pts[0].name}`;

  const origin = cityKey(route.origin);
  pts.forEach((p, i) => {
    const isOrigin = cityKey(p.name) === origin || i === 0;
    const hit = query.length >= 2 && p.name.toLowerCase().includes(query);
    const popup = h('div', {}, h('strong', {}, p.name), isOrigin && h('div', {}, 'Точка старту'), hit && h('div', {}, 'Обране місто пошуку'));
    L.circleMarker([p.lat, p.lng], { radius: hit ? 8 : isOrigin ? 7.5 : 5.5, fillColor: hit ? '#059669' : isOrigin ? '#4f46e5' : '#0f172a', color: '#fff', weight: 2.5, fillOpacity: 0.95 })
      .addTo(map).bindPopup(popup);
    const label = h('div', { class: 'pin' + (hit ? ' hit' : isOrigin ? ' origin' : '') }, p.name);
    L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: label, iconSize: null, iconAnchor: [-8, 10] }), interactive: false }).addTo(map);
    bounds.push([p.lat, p.lng]);
  });
  if (bounds.length === 1) map.setView(bounds[0], 10);
  else map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 11 });
  setTimeout(() => map.invalidateSize(), 120);
}
