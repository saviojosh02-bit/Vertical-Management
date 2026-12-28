export const IST = 'Asia/Kolkata';
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY3 = DAYS.map((d) => d.slice(0, 3));

export const ZONES: { tz: string; label: string; country: string }[] = [
  { tz: 'Asia/Kolkata', label: 'India', country: 'India' },
  { tz: 'Australia/Sydney', label: 'Sydney, Canberra', country: 'Australia' }, { tz: 'Australia/Melbourne', label: 'Melbourne', country: 'Australia' },
  { tz: 'Australia/Brisbane', label: 'Brisbane', country: 'Australia' }, { tz: 'Australia/Adelaide', label: 'Adelaide', country: 'Australia' },
  { tz: 'Australia/Darwin', label: 'Darwin', country: 'Australia' }, { tz: 'Australia/Perth', label: 'Perth', country: 'Australia' }, { tz: 'Australia/Hobart', label: 'Hobart', country: 'Australia' },
  { tz: 'Pacific/Auckland', label: 'New Zealand', country: 'New Zealand' },
  { tz: 'Europe/London', label: 'United Kingdom', country: 'United Kingdom' }, { tz: 'Europe/Dublin', label: 'Ireland', country: 'Ireland' },
  { tz: 'America/New_York', label: 'US Eastern', country: 'United States' }, { tz: 'America/Chicago', label: 'US Central', country: 'United States' },
  { tz: 'America/Denver', label: 'US Mountain', country: 'United States' }, { tz: 'America/Phoenix', label: 'US Arizona', country: 'United States' },
  { tz: 'America/Los_Angeles', label: 'US Pacific', country: 'United States' }, { tz: 'America/Anchorage', label: 'US Alaska', country: 'United States' }, { tz: 'Pacific/Honolulu', label: 'US Hawaii', country: 'United States' },
  { tz: 'America/Toronto', label: 'Toronto, Ottawa', country: 'Canada' }, { tz: 'America/Winnipeg', label: 'Winnipeg', country: 'Canada' }, { tz: 'America/Regina', label: 'Saskatchewan', country: 'Canada' },
  { tz: 'America/Edmonton', label: 'Alberta', country: 'Canada' }, { tz: 'America/Vancouver', label: 'Vancouver', country: 'Canada' }, { tz: 'America/Halifax', label: 'Halifax', country: 'Canada' }, { tz: 'America/St_Johns', label: 'Newfoundland', country: 'Canada' },
  { tz: 'Asia/Dubai', label: 'UAE', country: 'United Arab Emirates' }, { tz: 'Asia/Qatar', label: 'Qatar', country: 'Qatar' }, { tz: 'Asia/Riyadh', label: 'Saudi Arabia', country: 'Saudi Arabia' },
  { tz: 'Asia/Kuwait', label: 'Kuwait', country: 'Kuwait' }, { tz: 'Asia/Bahrain', label: 'Bahrain', country: 'Bahrain' }, { tz: 'Asia/Muscat', label: 'Oman', country: 'Oman' },
  { tz: 'Asia/Singapore', label: 'Singapore', country: 'Singapore' }, { tz: 'Asia/Kuala_Lumpur', label: 'Malaysia', country: 'Malaysia' }, { tz: 'Europe/Berlin', label: 'Germany', country: 'Germany' },
];
export const COUNTRIES = [...new Set(ZONES.map((z) => z.country))];
const ALIAS: Record<string, string> = { uk: 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom', wales: 'United Kingdom', 'northern ireland': 'United Kingdom', 'england uk': 'United Kingdom', 'scotland uk': 'United Kingdom', 'wales uk': 'United Kingdom', 'northern ireland uk': 'United Kingdom', us: 'United States', usa: 'United States', america: 'United States', 'united states of america': 'United States', uae: 'United Arab Emirates', nz: 'New Zealand', newzealand: 'New Zealand', aus: 'Australia', ksa: 'Saudi Arabia', 'republic of ireland': 'Ireland' };
export const countryName = (s: string) => { const k = s.trim().toLowerCase().replace(/[^a-z]+/g, ' ').trim(); return ALIAS[k] ?? COUNTRIES.find((c) => c.toLowerCase() === k) ?? s.trim(); };
const STATES: Record<string, string> = Object.fromEntries(([
  ['Australia/Sydney', 'new south wales,nsw,australian capital territory,act'], ['Australia/Melbourne', 'victoria,vic'], ['Australia/Brisbane', 'queensland,qld'], ['Australia/Adelaide', 'south australia'], ['Australia/Perth', 'western australia'], ['Australia/Hobart', 'tasmania'], ['Australia/Darwin', 'northern territory'],
  ['America/New_York', 'connecticut,delaware,district of columbia,florida,georgia,maine,maryland,massachusetts,michigan,new hampshire,new jersey,new york,north carolina,ohio,pennsylvania,rhode island,south carolina,vermont,virginia,west virginia'],
  ['America/Chicago', 'alabama,arkansas,illinois,iowa,louisiana,minnesota,mississippi,missouri,oklahoma,texas,wisconsin'], ['America/Denver', 'colorado,montana,new mexico,utah,wyoming'], ['America/Phoenix', 'arizona'], ['America/Los_Angeles', 'california,nevada,washington'], ['America/Anchorage', 'alaska'], ['Pacific/Honolulu', 'hawaii'],
  ['America/Toronto', 'ontario,quebec'], ['America/Winnipeg', 'manitoba'], ['America/Regina', 'saskatchewan'], ['America/Edmonton', 'alberta'], ['America/Vancouver', 'british columbia'], ['America/Halifax', 'nova scotia,new brunswick,prince edward island'], ['America/St_Johns', 'newfoundland and labrador'],
] as [string, string][]).flatMap(([z, l]) => l.split(',').map((x) => [x, z])));
/** Time zone from country and, for large countries, the state. States split across two zones are left for a person to choose. */
export const zoneFor = (country?: string | null, state?: string | null) => { if (!country) return null; const z = STATES[(state ?? '').trim().toLowerCase()]; return onlyZone(country) ?? (z && zonesOf(country).some((x) => x.tz === z) ? z : null); };
export const zonesOf = (country?: string | null) => ZONES.filter((z) => z.country === country);
/** The zone when a country has only one; null when someone must choose (US, Canada, Australia). */
export const onlyZone = (country?: string | null) => { const z = zonesOf(country); return z.length === 1 ? z[0].tz : null; };
export const zoneLabel = (tz?: string | null) => ZONES.find((z) => z.tz === tz)?.label ?? tz?.split('/').pop()?.replace(/_/g, ' ') ?? 'No time zone';
export const findZone = (s: string) => { const k = s.trim().toLowerCase(); return ZONES.find((z) => z.tz.toLowerCase() === k || z.label.toLowerCase() === k || z.label.toLowerCase().split(', ').includes(k))?.tz ?? null; };

const cache = new Map<string, Intl.DateTimeFormat>();
const parts = (d: Date, tz: string) => {
  let f = cache.get(tz);
  if (!f) cache.set(tz, (f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })));
  const o: Record<string, number> = {}; for (const p of f.formatToParts(d)) if (p.type !== 'literal') o[p.type] = +p.value; return o;
};
/** Minutes ahead of UTC in that zone at that moment. */
export const offset = (d: Date, tz: string) => { const p = parts(d, tz); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(d.getTime() / 1000) * 1000) / 60000); };
export function zonedToUtc(date: string, time: string, tz: string) {
  const [y, m, dd] = date.split('-').map(Number), [h, mi] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, dd, h, mi);
  let t = wall - offset(new Date(wall), tz) * 60000;
  t = wall - offset(new Date(t), tz) * 60000;
  return new Date(t);
}
const p2 = (n: number) => String(n).padStart(2, '0');
export const dateIn = (d: Date, tz = IST) => { const p = parts(d, tz); return `${p.year}-${p2(p.month)}-${p2(p.day)}`; };
export const time24 = (d: Date, tz: string) => { const p = parts(d, tz); return `${p2(p.hour)}:${p2(p.minute)}`; };
export const minutesIn = (d: Date, tz: string) => { const p = parts(d, tz); return p.hour * 60 + p.minute; };
export const weekdayIn = (d: Date, tz: string) => new Date(dateIn(d, tz) + 'T00:00:00Z').getUTCDay();
export const hm = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${p2(m)} ${h < 12 ? 'am' : 'pm'}`; };
export const timeIn = (d: Date, tz: string) => hm(time24(d, tz));
export const dayTime = (d: Date, tz: string) => `${DAY3[weekdayIn(d, tz)]} ${timeIn(d, tz)}`;
export const addDays = (date: string, n: number) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const niceDate = (date: string) => new Date(date.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const today = () => dateIn(new Date());

/** The next time a weekly slot happens, on or after a date in the slot's own zone. */
export function nextOccurrence(weekday: number, start: string, tz: string, from?: string) {
  const base = from ?? dateIn(new Date(), tz);
  const now = new Date(base + 'T00:00:00Z').getUTCDay();
  return zonedToUtc(addDays(base, (weekday - now + 7) % 7), start.slice(0, 5), tz);
}
/** First date in the coming weeks when clocks change so the student's local class time shifts. */
export function clockShift(weekday: number, start: string, tz: string, other: string, weeks = 16) {
  const first = nextOccurrence(weekday, start, tz); const base = timeIn(first, other);
  for (let i = 1; i <= weeks; i++) {
    const d = nextOccurrence(weekday, start, tz, addDays(dateIn(first, tz), i * 7));
    if (timeIn(d, other) !== base) return { date: dateIn(d, other), time: dayTime(d, other) };
  }
  return null;
}
