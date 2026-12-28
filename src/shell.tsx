import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Activity, ArrowLeftRight, Bell, CalendarDays, ChevronDown, ChevronsUpDown, ClipboardCheck, Clock3, FileUp, GraduationCap, Inbox, LogOut, Plus, Presentation, Search, Settings, SlidersHorizontal, Users } from 'lucide-react';
import { type V, Row, VERTICALS, all, db, ok, sb, useLoad, vname } from './lib/db';
import { mine, useMe, useV } from './main';
import { addDays, IST, today, zonedToUtc } from './lib/time';
import { STAGES, label, WAITING, toFollow } from './lib/fields';
import { queue } from './pages/reviews';

/** Brand artwork, unaltered. Shown on white or the light shell only */
export const Logo = ({ v }: { v: V }) => <img className={'vlogo ' + v} src={`/${v}.svg`} alt={vname(v)} />;
/** The symbol from the logo in a circle, for places too small for the full logo */
export const Mark = ({ v }: { v: V }) => <><span className={'round ' + v}><img src={`/${v}-mark.svg`} alt="" /></span><span className="vname"><b>{vname(v)}</b><small>{VERTICALS.find((x) => x.id === v)?.sub}</small></span></>;
const MAIN = [['overview', 'Overview', Activity], ['admissions', 'New admissions', Inbox], ['demos', 'Demos', Presentation], ['reviews', 'Review system', ClipboardCheck], ['students', 'Master data', GraduationCap], ['tutors', 'Tutor database', Users], ['slots', 'Tutor slots', CalendarDays]] as const;
const TOOLS = [['converter', 'Time converter', Clock3], ['bulk', 'Bulk update', FileUp]] as const;
export type Counts = { fresh: number; result: number; follow: number; tasks: number; due: number };
/** Closes a small menu on an outside click or Escape. */
function useMenu() { const [on, set] = useState(false), ref = useRef<HTMLDivElement>(null); useEffect(() => { if (!on) return; const c = (e: Event) => !ref.current?.contains(e.target as Node) && set(false), k = (e: KeyboardEvent) => e.key === 'Escape' && set(false); addEventListener('mousedown', c); addEventListener('keydown', k); return () => { removeEventListener('mousedown', c); removeEventListener('keydown', k); }; }, [on]); return { on, set, ref }; }

export function Shell() {
  const v = useV(), me = useMe(), nav = useNavigate(), loc = useLocation(), list = mine(me), sw = useMenu(), bell = useMenu(), [shut, setShut] = useState<string[]>([]), allowed = list.some((x) => x.id === v);
  const page = loc.pathname.split('/')[2] ?? 'overview', title = [...MAIN, ...TOOLS].find((x) => x[0] === page)?.[1] ?? 'Settings';
  const { data: n } = useLoad<Counts | null>(async () => { if (!allowed) return null; await db(v).rpc('link_enrolled'); const [adm, dem, due, tasks] = await Promise.all([all(() => db(v).from('admissions').select('id,stage,follow_up_date').in('stage', ['new', ...WAITING]).order('id')), all(() => db(v).from('demos').select('id').eq('status', 'booked').lt('scheduled_at', new Date().toISOString()).order('id')), queue(v), all(() => db(v).from('tasks').select('student_id').is('done_at', null).order('id'))]);
    return { fresh: adm.filter((a) => a.stage === 'new').length, follow: adm.filter((a) => toFollow(a) && (a.follow_up_date ?? '') <= today()).length, result: dem.length, due: due.length, tasks: new Set(tasks.map((t) => t.student_id)).size }; }, [v, loc.pathname, allowed]);
  useEffect(() => { document.title = `${title}, ${vname(v)}`; }, [v, title]);
  if (!allowed) return <Navigate to="/" replace />;
  const badge: Record<string, number> = { admissions: n?.fresh ?? 0, demos: (n?.result ?? 0) + (n?.follow ?? 0), reviews: (n?.due ?? 0) + (n?.tasks ?? 0) };
  const notes: [number, string, string][] = n ? [[n.fresh, 'forms waiting for a demo', 'admissions'], [n.result, 'demos need a result', 'demos?tab=result'], [n.follow, 'parents to follow up', 'demos?tab=follow'], [n.tasks, 'new admissions with tasks', 'reviews?tab=new'], [n.due, 'classes to review', 'reviews']] : [], open = notes.filter((x) => x[0] > 0);
  const group = (name: string, items: readonly (readonly [string, string, any])[]) => <div className="navgroup"><button className="navhead" aria-expanded={!shut.includes(name)} onClick={() => setShut(shut.includes(name) ? shut.filter((x) => x !== name) : [...shut, name])}>{name}<ChevronDown size={14} /></button>{!shut.includes(name) && items.map(([k, l, I]) => <NavLink key={k} to={`/${v}/${k}`}><I size={17} />{l}{badge[k] > 0 && <em>{badge[k]}</em>}</NavLink>)}</div>;
  return <div className={'app ' + v}><aside className="side">
    <div className="switcher" ref={sw.ref}><button aria-haspopup="true" aria-expanded={sw.on} onClick={() => sw.set(!sw.on)}><Mark v={v} />{list.length > 1 && <ChevronsUpDown size={16} />}</button>
      {sw.on && list.length > 1 && <div className="menu">{list.map((x) => <button key={x.id} aria-current={x.id === v} onClick={() => { sw.set(false); nav(`/${x.id}/overview`); }}><Mark v={x.id} /></button>)}</div>}</div>
    <Finder key={v} />
    <nav aria-label="Pages">{group('Dashboard', MAIN)}{group('Tools', TOOLS)}</nav>
    <div className="side-end">{me.role === 'admin' && <><NavLink to={`/${v}/settings`}><Settings size={17} />Settings</NavLink><Link to="/admin"><SlidersHorizontal size={17} />Setup</Link></>}<div className="usercard"><span className="ava">{initials(me.name || me.email)}</span><span><b>{me.name || 'Signed in'}</b><small title={me.email}>{me.email}</small></span><button aria-label="Sign out" title="Sign out" onClick={() => sb.auth.signOut()}><LogOut size={16} /></button></div></div></aside>
    <div className="body"><header className="top"><div className="crumb"><Link to="/">{vname(v)}</Link><span>/</span><b>{title}</b></div><div className="top-end"><img src="/logo-navy.png" alt="Chapterone Academy" width="62" /><div className="bell" ref={bell.ref}><button className="ib" aria-label={`Notifications, ${open.length} waiting`} aria-expanded={bell.on} onClick={() => bell.set(!bell.on)}><Bell size={17} />{open.length > 0 && <i />}</button>{bell.on && <div className="menu right">{open.length ? open.map(([c, l, to]) => <button key={l} onClick={() => { bell.set(false); nav(`/${v}/${to}`); }}><b>{c}</b>{l}</button>) : <p>Nothing is waiting.</p>}</div>}</div><button className="btn" onClick={() => nav(`/${v}/admissions?add=1`)}><Plus size={17} />Add student</button></div></header>
      <main className="main" key={v}><Outlet context={n} /></main></div></div>;
}
export const initials = (s: string) => s.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');

/** Finds anyone in the vertical: form entries, students and tutors. Press / to start. */
function Finder() {
  const v = useV(), nav = useNavigate(), [q, setQ] = useState(''), [res, setRes] = useState<Row[] | null>(null), inp = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); inp.current?.focus(); } }, c = (e: Event) => !box.current?.contains(e.target as Node) && setRes(null); addEventListener('keydown', k); addEventListener('mousedown', c); return () => { removeEventListener('keydown', k); removeEventListener('mousedown', c); }; }, []);
  useEffect(() => { const x = q.replace(/[%_,()\\"*]/g, ' ').trim(); if (x.length < 2) return setRes(null); let live = true; const h = setTimeout(async () => { const p = `%${x}%`, get = (t: string, sel: string, cols: string[]) => ok<Row[]>(db(v).from(t).select(sel).or(cols.map((c) => `${c}.ilike."${p}"`).join(',')).limit(6));
      try { const [a, s, t] = await Promise.all([get('admissions', 'id,student_name,parent_name,stage,student_id', ['student_name', 'parent_name', 'phone_father', 'phone_mother', 'phone_student', 'parent_email']), get('students', 'id,name,code', ['name', 'code', 'parent_name', 'phone_father', 'phone_mother']), get('tutors', 'id,name', ['name', 'phone'])]);
        if (live) setRes([...a.filter((y) => !y.student_id).map((y) => ({ k: 'a' + y.id, n: y.student_name, s: `Form, ${label(STAGES, y.stage)}`, to: `admissions/${y.id}` })), ...s.map((y) => ({ k: 's' + y.id, n: y.name, s: `Student ${y.code ?? ''}`, to: `students?f=all&open=${y.id}` })), ...t.map((y) => ({ k: 't' + y.id, n: y.name, s: 'Tutor', to: `slots?t=${y.id}` }))]); } catch { if (live) setRes([]); } }, 220); return () => { live = false; clearTimeout(h); }; }, [q, v]);
  return <div className="finder" ref={box}><Search size={16} /><input ref={inp} type="search" placeholder="Search" aria-label="Search forms, students and tutors" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && res?.[0]) { nav(`/${v}/${res[0].to}`); setQ(''); } if (e.key === 'Escape') { setQ(''); inp.current?.blur(); } }} /><kbd>/</kbd>{res && <div className="menu">{res.length ? res.map((r) => <button key={r.k} onClick={() => { setQ(''); nav(`/${v}/${r.to}`); }}><span>{r.n}<small>{r.s}</small></span></button>) : <p>Nobody found.</p>}</div>}</div>;
}
