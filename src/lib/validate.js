const TIME = /^([01]?\d|2[0-3])[:.][0-5]\d$/;

export function routeError({ route_number: n, origin, route_description: d }) {
  if (!Number.isInteger(n) || n < 1 || n > 9999) return '№ маршруту: ціле число 1–9999';
  if (!origin || origin.length > 100) return '«Звідки»: 1–100 символів';
  if ((d || '').length > 1000) return 'Опис маршруту задовгий (макс. 1000)';
}

export function scheduleError(s) {
  if (!s.warehouse || s.warehouse.length > 100) return 'Склад: 1–100 символів';
  if (s.closing_time && !TIME.test(s.closing_time)) return 'Час закриття: формат ГГ:ХХ';
  for (const k of ['subcategory', 'closing_day', 'loading_day', 'delivery_day'])
    if ((s[k] || '').length > 60) return 'Одне з полів графіка задовге (макс. 60)';
}

export const cityError = (n) => (!n || n.length > 100 ? 'Назва міста: 1–100 символів' : null);
