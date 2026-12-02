const DAYS = { пн: 0, по: 0, вт: 1, ві: 1, ср: 2, се: 2, чт: 3, че: 3, пт: 4, пя: 4, сб: 5, су: 5, нд: 6, не: 6 };
const NAMES = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'];
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function kyivNow() {
  const p = Object.fromEntries(fmt.formatToParts(new Date()).map((x) => [x.type, x.value]));
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
  return { day, clock: `${p.hour}:${p.minute}`, minutes: day * 1440 + +p.hour * 60 + +p.minute };
}

const dayIdx = (t) => DAYS[t.toLowerCase().replace(/['’`ʼ]/g, '').slice(0, 2)];

export function parseDays(str) {
  const s = String(str || '').replace(/[–—]/g, '-').trim();
  if (!s) return [];
  const range = s.split(/\s*-\s*/);
  if (range.length === 2 && dayIdx(range[0]) !== undefined && dayIdx(range[1]) !== undefined) {
    const out = []; let i = dayIdx(range[0]);
    for (let n = 0; n < 7; n++) { out.push(i); if (i === dayIdx(range[1])) break; i = (i + 1) % 7; }
    return out;
  }
  return [...new Set(s.split(/[\s,/]+/).map(dayIdx).filter((d) => d !== undefined))];
}

function duration(total) {
  const r = Math.max(0, Math.round(total)), d = Math.floor(r / 1440), h = Math.floor((r % 1440) / 60), m = r % 60;
  if (d) return h ? `${d} дн. ${h} год` : `${d} дн.`;
  if (h) return m ? `${h} год ${m} хв` : `${h} год`;
  return `${m} хв`;
}

export function closingCountdown(dayStr, timeStr) {
  const days = parseDays(dayStr);
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(String(timeStr || '').trim());
  if (!days.length || !m || +m[1] > 23 || +m[2] > 59) return null;
  const t = +m[1] * 60 + +m[2], now = kyivNow();
  let best = Infinity, bestDay = 0;
  for (const d of days) {
    let diff = d * 1440 + t - now.minutes;
    if (diff < 0) diff += 7 * 1440;
    if (diff < best) { best = diff; bestDay = d; }
  }
  const level = best <= 120 ? 'urgent' : best < 1440 && bestDay === now.day ? 'today' : 'later';
  return { level, text: duration(best), title: `${NAMES[bestDay]} ${timeStr}` };
}
