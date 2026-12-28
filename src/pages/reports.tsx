import { useEffect, useMemo, useState } from 'react';
import { Row, useLoad, vname } from '../lib/db';
import { Head, State, copy } from '../ui';
import { useV } from '../main';
import { niceDate, today } from '../lib/time';
import { shortSubject } from '../lib/message';
import { STAGES, inFinance } from '../lib/fields';
import { type Period, PeriodPick, before, formDay, inside, nameOf, thisMonth } from '../period';
import { type Pipe, joined, loadPipe } from './pipeline';
import { type DemoLine, demoLines, people } from './analysis';
import { Num, ShowRows } from './card';
const s = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`, names = (r: Row[]) => r.map((a) => a.student_name).join(', ');
const top = (l: string[]) => { const g = new Map<string, number>(); l.forEach((x) => g.set(x, (g.get(x) ?? 0) + 1)); return [...g].sort((a, b) => b[1] - a[1]); };

function build(d: Pipe, p: Period) {
  const forms = d.adm.filter((a) => inside(p, formDay(a))), mine = new Set(forms.map((a) => a.id)), demos = demoLines(d), old = before(p), T = today();
  const booked = demos.filter((x) => inside(p, x.booked)), held = demos.filter((x) => inside(p, x.on)), is = (k: string) => held.filter((x) => x.status === k), split = (l: DemoLine[]) => [people(l).filter((a) => mine.has(a.id)), people(l).filter((a) => !mine.has(a.id))];
  const enr = d.adm.filter((a) => inside(p, a.enrolled_on)), lost = d.adm.filter((a) => a.stage === 'not_joining' && inside(p, a.lost_on)), had = new Set(demos.map((x) => x.a.id));
  return { forms, before: old ? d.adm.filter((a) => inside(old, formDay(a))) : null, booked, bookedFrom: split(booked), held, done: is('completed'), confirmed: held.filter((x) => x.status === 'booked' && x.confirmed), waiting: is('booked').filter((x) => !x.confirmed), missed: is('no_show'), cancelled: is('cancelled'), doneEnrolled: people(is('completed')).filter(joined),
    noDemo: forms.filter((a) => !had.has(a.id) && ['inquiry', 'new', 'later_demo', 'scenario', 'no_response'].includes(a.stage)), enr, enrMine: enr.filter((a) => mine.has(a.id)), enrOld: enr.filter((a) => !mine.has(a.id)), fromForms: forms.filter(joined), lost, finance: d.adm.filter((a) => inFinance(a) && !a.invoice_sent_on), noDate: [...new Map([...enr.filter((a) => !had.has(a.id)), ...held.filter((x) => x.guess).map((x) => x.a)].map((a) => [a.id, a])).values()], T };
}
type R = ReturnType<typeof build>;
function write(v: string, p: Period, r: R) {
  const n = nameOf(p), N = n[0].toUpperCase() + n.slice(1), o = before(p), diff = r.before ? r.forms.length - r.before.length : 0, L: string[] = [`${v} admissions report: ${N}`, `Prepared on ${niceDate(r.T)}`, ''];
  L.push('Forms', `${s(r.forms.length, 'form was', 'forms were')} filled${o ? `, ${diff === 0 ? 'the same as' : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than`} ${nameOf(o)}` : ''}.`);
  const sub = top(r.forms.map((a) => shortSubject(a.subject) || 'Subject not given')), con = top(r.forms.map((a) => a.country || 'Country not given')); if (sub.length) L.push(`By subject: ${sub.map(([k, c]) => `${k} ${c}`).join(', ')}.`, `By country: ${con.map(([k, c]) => `${k} ${c}`).join(', ')}.`);
  L.push('', 'Demos', `${s(people(r.booked).length, 'demo was', 'demos were')} booked: ${r.bookedFrom[0].length} from forms of this period and ${r.bookedFrom[1].length} from earlier forms.`, `Demos dated in this period: ${r.done.length} completed, ${r.confirmed.length} confirmed, ${r.waiting.length} booked and waiting, ${r.missed.length} did not attend, ${r.cancelled.length} cancelled.`);
  const tut = top(r.done.map((x) => x.tutor)); if (tut.length) L.push(`Completed demos by tutor: ${tut.map(([k, c]) => `${k} ${c}`).join(', ')}.`); L.push(`${s(r.noDemo.length, 'form is', 'forms are')} still waiting for a demo.`);
  const why = top(r.noDemo.map((a) => a.reason).filter(Boolean)); if (why.length) L.push(`Reasons noted: ${why.map(([k, c]) => `${k} (${c})`).join(', ')}.`);
  L.push('', 'Enrolments', `${s(r.enr.length, 'student')} enrolled in total: ${r.enrMine.length} from forms of this period and ${r.enrOld.length} from earlier forms.`, `${r.fromForms.length} of the ${s(r.forms.length, 'form')} have enrolled so far.`); if (r.enr.length) L.push(`Enrolled: ${names(r.enr)}.`); if (r.finance.length) L.push(`Invoice still to be sent: ${names(r.finance)}.`);
  L.push('', 'Not continuing', r.lost.length ? `${s(r.lost.length, 'student')}: ${top(r.lost.map((a) => a.lost_reason || 'no reason noted')).map(([k, c]) => `${k} (${c})`).join(', ')}.` : 'Nobody in this period.');
  return L.join('\n');
}
export function Reports() {
  const v = useV(), [p, setP] = useState<Period>(thisMonth()), { data: d, error } = useLoad(() => loadPipe(v), [v]), r = useMemo(() => d && build(d, p), [d, p]), text = useMemo(() => (r ? write(vname(v), p, r) : ''), [r]), [t, setT] = useState('');
  useEffect(() => setT(text), [text]); useEffect(() => { document.title = `${vname(v)} admissions report, ${nameOf(p)}`; }, [v, p]);
  if (!d || !r) return <><Head title="Reports" /><State error={error} loading={!error} /></>;
  const n = nameOf(p), G: [string, [string, Row[]][]][] = [
    ['Forms', [['Forms filled', r.forms], ['Still waiting for a demo', r.noDemo], ...STAGES.map(([k, l]) => [`Now in ${l}`, r.forms.filter((a) => a.stage === k)] as [string, Row[]]).filter((x) => x[1].length)]],
    ['Demos', [['Demos booked', people(r.booked)], ['From forms of this period', r.bookedFrom[0]], ['From earlier forms', r.bookedFrom[1]], ['Completed', people(r.done)], ['Confirmed', people(r.confirmed)], ['Booked, waiting', people(r.waiting)], ['Did not attend', people(r.missed)], ['Cancelled', people(r.cancelled)], ['Enrolled after a completed demo', r.doneEnrolled]]],
    ['Enrolments', [['Total enrolments', r.enr], ['From forms of this period', r.enrMine], ['From earlier forms', r.enrOld], ['Invoice still to be sent', r.finance], ['Not continuing', r.lost]]]];
  return <ShowRows><Head title="Admissions report"><PeriodPick value={p} set={setP} days={d.adm.map(formDay)} all={false} day /></Head>
    {r.noDate.length > 0 && <div className="note warn noprint">{s(r.noDate.length, 'student has', 'students have')} no demo date in the portal, so the demo numbers can be lower than they really were. <Num title="No demo date" rows={r.noDate}>See who</Num> and add the date from the timeline.</div>}
    <div className="report-grid noprint">{G.map(([g, l]) => <section className="card" key={g}><h2>{g}</h2><ul className="rows">{l.map(([k, x]) => <li key={k}><span>{k}</span><Num title={`${k}, ${n}`} rows={x} /></li>)}</ul></section>)}</div>
    <section className="card written"><div className="card-head noprint"><h2>Written report</h2><div className="bar">{t !== text && <button className="link" onClick={() => setT(text)}>Undo my edits</button>}<button className="btn ghost sm" onClick={() => copy(t)}>Copy</button><button className="btn sm" onClick={() => print()}>Print or save as PDF</button></div></div><textarea className="noprint" aria-label="Written report" rows={t.split('\n').length + 5} value={t} onChange={(e) => setT(e.target.value)} /><div className="printonly"><img src="/logo-navy.png" alt="" width="110" /><p className="pre">{t}</p></div></section></ShowRows>;
}
