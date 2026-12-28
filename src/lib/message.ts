import { Row, V, vname } from './db';
import { DAY3, IST, dateIn, dayTime, hm, niceDate, time24, timeIn, weekdayIn, zoneLabel } from './time';
export const shortSubject = (s?: string | null) => (s ?? '').replace(/\s*\(.*\)/, '');
type Info = { v: V; student: Row; tutor?: Row | null; subject?: string | null; at: Date; list?: Date[]; tutorSide?: boolean };
/** Fills a saved message. Lines whose value is missing are left out. */
export function fill(body: string, i: Info) {
  const tz = i.student.timezone || IST, side = i.tutorSide ? IST : tz;
  const vals: Record<string, string> = {
    parent: i.student.parent_name || 'Parent', student: i.student.student_name ?? i.student.name, tutor: i.tutor?.name?.trim() ?? '', subject: shortSubject(i.subject), vertical: vname(i.v), place: zoneLabel(tz),
    student_time: timeIn(i.at, tz), india_time: `${dayTime(i.at, IST)}, ${niceDate(dateIn(i.at))}`, date: `${DAY3[weekdayIn(i.at, side)]}, ${niceDate(dateIn(i.at, side))}`, link: i.tutor?.meeting_link ?? '',
    timings: (i.list ?? [i.at]).map((d) => `• ${DAY3[weekdayIn(d, side)]} ${hm(time24(d, side))}${i.tutorSide ? '' : ` (${zoneLabel(tz)} time)`}`).join('\n'),
  };
  return body.split('\n').filter((l) => !(l.includes('{link}') && !vals.link)).join('\n').replace(/\{(\w+)\}/g, (m, k) => vals[k] ?? m).replace(/ {2,}/g, ' ');
}
