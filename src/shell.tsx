import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Activity, ArrowLeftRight, Bell, CalendarDays, ChevronDown, ChevronsUpDown, ClipboardCheck, Clock3, FileUp, GraduationCap, Inbox, LogOut, Presentation, ScrollText, Settings, SlidersHorizontal, Users } from 'lucide-react';
import { type V, VERTICALS, all, db, sb, useLoad, vname } from './lib/db';
import { mine, useMe, useV } from './main';
import { today } from './lib/time';
import { WAITING, toFollow } from './lib/fields';
import { queue } from './pages/reviews';

/** Brand artwork, unaltered. Shown on white or the light shell only */
export const Logo = ({ v }: { v: V }) => <img className={'vlogo ' + v} src={`/${v}.svg`} alt={vname(v)} />;
/** The symbol from the logo in a circle, for places too small for the full logo */
export const Mark = ({ v }: { v: V }) => <><span className={'round ' + v}><img src={`/${v}-mark.svg`} alt="" /></span><span className="vname"><b>{vname(v)}</b><small>{VERTICALS.find((x) => x.id === v)?.sub}</small></span></>;
const MAIN = [['overview', 'Overview', Activity], ['admissions', 'New admissions', Inbox], ['demos', 'Demos', Presentation], ['reports', 'Reports', ScrollText], ['reviews', 'Review system', ClipboardCheck], ['students', 'Master database', GraduationCap], ['tutors', 'Tutor database', Users], ['slots', 'Tutor slots', CalendarDays]] as const;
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
  const notes: [number, string, string][] = n ? [[n.fresh, 'forms waiting for a demo', 'admissions'], [n.result, 'demos are over, add the result', 'demos?tab=done'], [n.follow, 'parents to follow up', 'demos?tab=follow'], [n.tasks, 'new admissions with tasks', 'reviews?tab=new'], [n.due, 'classes to review', 'reviews?tab=due']] : [], open = notes.filter((x) => x[0] > 0);
  const group = (name: string, items: readonly (readonly [string, string, any])[]) => <div className="navgroup"><button className="navhead" aria-expanded={!shut.includes(name)} onClick={() => setShut(shut.includes(name) ? shut.filter((x) => x !== name) : [...shut, name])}>{name}<ChevronDown size={14} /></button>{!shut.includes(name) && items.map(([k, l, I]) => <NavLink key={k} to={`/${v}/${k}`}><I size={17} />{l}{badge[k] > 0 && <em>{badge[k]}</em>}</NavLink>)}</div>;
  return <div className={'app ' + v}><aside className="side">
    <div className="switcher" ref={sw.ref}><button aria-haspopup="true" aria-expanded={sw.on} onClick={() => sw.set(!sw.on)}><Mark v={v} />{list.length > 1 && <ChevronsUpDown size={16} />}</button>
      {sw.on && list.length > 1 && <div className="menu">{list.map((x) => <button key={x.id} aria-current={x.id === v} onClick={() => { sw.set(false); nav(`/${x.id}/overview`); }}><Mark v={x.id} /></button>)}</div>}</div>
    <nav aria-label="Pages">{group('Dashboard', MAIN)}{group('Tools', TOOLS)}</nav>
    <div className="side-end">{me.role === 'admin' && <><NavLink to={`/${v}/settings`}><Settings size={17} />Settings</NavLink><Link to="/admin"><SlidersHorizontal size={17} />Setup</Link></>}<div className="usercard"><span className="ava">{initials(me.name || me.email)}</span><span><b>{me.name || 'Signed in'}</b><small title={me.email}>{me.email}</small></span><button aria-label="Sign out" title="Sign out" onClick={() => sb.auth.signOut()}><LogOut size={16} /></button></div></div></aside>
    <div className="body"><header className="top"><div className="crumb"><b>{title.includes(vname(v)) ? title : `${vname(v)} ${title}`}</b></div><div className="top-end"><img src="/logo-navy.png" alt="Chapterone Academy" width="62" /><div className="bell" ref={bell.ref}><button className="ib" aria-label={`Notifications, ${open.length} waiting`} aria-expanded={bell.on} onClick={() => bell.set(!bell.on)}><Bell size={17} />{open.length > 0 && <i />}</button>{bell.on && <div className="menu right">{open.length ? open.map(([c, l, to]) => <button key={l} onClick={() => { bell.set(false); nav(`/${v}/${to}`); }}><b>{c}</b>{l}</button>) : <p>Nothing is waiting.</p>}</div>}</div></div></header>
      <main className="main" key={v}><Outlet context={n} /></main></div></div>;
}
export const initials = (s: string) => s.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');

