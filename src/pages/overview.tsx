import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { ChevronRight, ClipboardCheck, FileText, GraduationCap, KanbanSquare, NotebookPen, Presentation, Rows3, Sparkles, ChartColumn, UserCheck } from 'lucide-react';
import { Row, all, db, loadPeople, ok, useLoad } from '../lib/db';
import { State } from '../ui';
import { useMe, useV } from '../main';
import { IST, addDays, dateIn, today, zonedToUtc } from '../lib/time';
import type { Counts } from '../shell';
import { ALL, type Period, PeriodPick, formDay, inside, nameOf, thisMonth } from '../period';
import { Analysis } from './analysis';
import { Timetable } from './timetable';
import { Board, joined, loadPipe } from './pipeline';
import { FollowNotes, QuickCard, ShowRows, useShow } from './card';
export const Overview = () => <ShowRows><Home /></ShowRows>;
function Home() {
  const v = useV(), me = useMe(), nav = useNavigate(), show = useShow(), n = useOutletContext<Counts | null>(), [view, setView] = useState<'board' | 'day' | 'months'>('board'), [p, setP] = useState<Period>(thisMonth()), [bp, setBp] = useState<Period>(ALL), [notes, setNotes] = useState(false), [quick, setQuick] = useState<string | null>(null), T = today();
  const { data: d, error, reload } = useLoad(async () => { await ok(db(v).rpc('make_classes', { p_from: addDays(T, -7), p_to: addDays(T, 7) })); const mon = addDays(T, -((new Date(T + 'T00:00:00Z').getUTCDay() + 6) % 7)), a = zonedToUtc(mon, '00:00', IST).toISOString(), b = zonedToUtc(addDays(mon, 7), '00:00', IST).toISOString();
    const [pipe, p, demos, cls] = await Promise.all([loadPipe(v), loadPeople(v), all(() => db(v).from('demos').select('*').in('status', ['booked', 'completed']).gte('scheduled_at', a).lt('scheduled_at', b).order('scheduled_at').order('id')), all(() => db(v).from('classes').select('*, class_students(student_id)').gte('scheduled_at', a).lt('scheduled_at', b).order('scheduled_at').order('id'))]); return { pipe, p, cls, week: demos, mon, demos: demos.filter((m) => dateIn(new Date(m.scheduled_at)) === T) }; }, [v]);
  const name = (me.name || '').split(' ')[0]; if (!d) return <><h1>Welcome back{name && `, ${name}`}</h1><State error={error} loading={!error} /></>;
  const adm = d.pipe.adm, days = adm.map(formDay), forms = adm.filter((a) => inside(p, formDay(a))), from = forms.filter(joined), enr = adm.filter((a) => inside(p, a.enrolled_on)), when = nameOf(p), rows = adm.filter((a) => inside(bp, formDay(a))), cur = quick && adm.find((a) => a.id === quick), go = (to: string) => () => nav(`/${v}/${to}`);
  const tiles: [any, number, string, string, () => void][] = [[FileText, forms.length, `Forms filled, ${when}`, `${from.length} enrolled from these forms`, () => show({ title: `Forms filled, ${when}`, rows: forms })], [UserCheck, enr.length, `Total enrolments, ${when}`, '', () => show({ title: `Total enrolments, ${when}`, rows: enr })], [Presentation, d.demos.length, 'Demos today', '', go('demos')], [ClipboardCheck, n?.due ?? 0, 'Classes to review', '', go('reviews?tab=due')], [GraduationCap, d.p.students.filter((s) => s.status === 'active').length, 'Active students', '', go('students')]];
  return <><div className="hello"><h1>Welcome back{name && `, ${name}`}</h1><PeriodPick value={p} set={setP} days={days} /></div>
    <div className="banner"><span className="vicon"><Sparkles size={17} /></span><p>{n?.follow ? <><b>Follow-ups are due.</b> {n.follow} {n.follow === 1 ? 'parent is' : 'parents are'} waiting to hear from you.</> : <><b>Follow-ups.</b> Nobody is waiting today.</>}</p><button className="btn ghost sm" onClick={go('demos?tab=follow')}>View follow-ups</button><button className="btn ghost sm" onClick={() => setNotes(true)}><NotebookPen size={15} />Follow-up notes</button></div>
    <div className="stats">{tiles.map(([I, x, l, s, f]) => <button key={l} onClick={f}><span className="tile-top"><span className="ico"><I size={18} /></span><span>View<ChevronRight size={15} /></span></span><strong>{x}</strong><span>{l}</span>{s && <small>{s}</small>}</button>)}</div>
    <div className="viewbar"><div className="seg" role="group" aria-label="View">{([['board', 'Board', KanbanSquare], ['day', 'Today’s timetable', Rows3], ['months', 'Form analysis', ChartColumn]] as const).map(([k, l, I]) => <button key={k} aria-pressed={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}><I size={16} />{l}</button>)}</div>
      {view === 'board' && <PeriodPick value={bp} set={setBp} days={days} />}</div>
    {view === 'board' ? <Board d={d.pipe} rows={rows} reload={reload} /> : view === 'months' ? <Analysis d={d.pipe} pick={(x) => { setBp(x); setView('board'); }} /> : <Timetable d={d} />}
    {notes && <FollowNotes adm={adm} onClose={() => setNotes(false)} open={(a) => { setNotes(false); setQuick(a.id); }} />}{cur && <QuickCard a={cur} reload={reload} onClose={() => setQuick(null)} />}</>;
}
