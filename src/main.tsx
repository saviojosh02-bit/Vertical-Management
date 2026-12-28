import '@fontsource/open-sans/400.css'; import '@fontsource/open-sans/600.css'; import '@fontsource/open-sans/700.css';
import '@fontsource-variable/anek-latin/standard.css';
import './style.css';
import './timetable.css';
import { createContext, useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { Row, V, VERTICALS, ok, sb, vname } from './lib/db';
import { Toaster } from './ui';
import { Login, SetPassword } from './pages/auth';
import { Overview } from './pages/overview';
import { Admission, Admissions } from './pages/admissions';
import { Demos } from './pages/demos';
import { TutorForm } from './pages/tutorform';
import { Students, Tutors } from './pages/people';
import { Slots } from './pages/slots';
import { Reviews } from './pages/reviews';
import { Converter } from './pages/converter';
import { Bulk } from './pages/bulk';
import { VSettings, Admin } from './pages/settings';

const Me = createContext<Row>({}); export const useMe = () => useContext(Me);
export const useV = () => useParams().v as V;

function Guard() {
  const [me, setMe] = useState<Row | null | undefined>(undefined), [err, setErr] = useState('');
  useEffect(() => {
    let last: string | null = '';
    const load = async (uid: string | null) => { if (uid === last) return; last = uid; if (!uid) return setMe(null);
      try { const r = await ok(sb.from('staff').select('*').eq('user_id', uid).maybeSingle()); r?.active ? setMe(r) : (setErr('This account has no access. Ask an admin.')); } catch (e: any) { setErr(e.message); } };
    sb.auth.getSession().then(({ data }) => load(data.session?.user.id ?? null));
    const { data } = sb.auth.onAuthStateChange((_e, s) => { setTimeout(() => load(s?.user.id ?? null)); });
    return () => data.subscription.unsubscribe();
  }, []);
  if (err) return <main className="auth"><div className="auth-card"><p>{err}</p><button className="btn" onClick={() => sb.auth.signOut().then(() => location.assign('/login'))}>Sign out</button></div></main>;
  if (me === undefined) return <main className="auth"><p className="muted">Loading…</p></main>;
  if (me === null) return <Navigate to="/login" replace />;
  return <Me.Provider value={me}><Outlet /></Me.Provider>;
}
const mine = (me: Row) => VERTICALS.filter((x) => me.role === 'admin' || me.verticals.includes(x.id));
function Pick() {
  const me = useMe(), list = mine(me);
  if (me.role !== 'admin' && list.length === 1) return <Navigate to={`/${list[0].id}/overview`} replace />;
  return <main className="pick"><div className="pick-top"><img src="/logo-navy.png" alt="Chapterone Academy" width="110" /><div className="bar">{me.role === 'admin' && <Link className="btn ghost" to="/admin">Setup</Link>}<button className="btn ghost" onClick={() => sb.auth.signOut()}>Sign out</button></div></div>
    <h1>Choose a vertical</h1><div className="pick-grid">{list.map((x) => <Link key={x.id} to={`/${x.id}/overview`} className={'pick-card ' + x.id}><strong>{x.name}</strong><span>{x.sub}</span></Link>)}</div></main>;
}
const NAV: [string, string][] = [['overview', 'Today'], ['admissions', 'New admissions'], ['demos', 'Demos'], ['reviews', 'Review system'], ['students', 'Master data'], ['tutors', 'Tutor database'], ['slots', 'Tutor slots'], ['converter', 'Time converter'], ['bulk', 'Bulk update']];
function Shell() {
  const v = useV(), me = useMe(), nav = useNavigate(), list = mine(me);
  useEffect(() => { document.title = `${vname(v)} · Chapterone Portal`; }, [v]);
  if (!list.some((x) => x.id === v)) return <Navigate to="/" replace />;
  const link = ([k, l]: [string, string]) => <NavLink key={k} to={`/${v}/${k}`}>{l}</NavLink>;
  return <div className={'desk ' + v}><header className="mast"><div className="mast-top"><Link to="/" className="mark"><img src="/logo-white.png" alt="Chapterone Academy, choose a vertical" width="74" /></Link>
      <div className="verts" role="group" aria-label="Vertical">{list.map((x) => <Link key={x.id} to={`/${x.id}/overview`} className={x.id === v ? 'on' : ''} aria-current={x.id === v ? 'true' : undefined}>{x.name}</Link>)}</div>
      <div className="mast-end">{me.role === 'admin' && <><NavLink to={`/${v}/settings`}>Settings</NavLink><Link to="/admin">Setup</Link></>}<span title={me.email}>{me.name || me.email}</span><button onClick={() => sb.auth.signOut()}>Sign out</button></div></div>
    <nav className="work" aria-label="Pages">{NAV.slice(0, 4).map(link)}<i aria-hidden="true" />{NAV.slice(4, 7).map(link)}<i aria-hidden="true" />{NAV.slice(7).map(link)}</nav></header>
    <main className="main" key={v}><Outlet /></main></div>;
}
const AdminOnly = () => (useMe().role === 'admin' ? <Outlet /> : <Navigate to="/" replace />);
createRoot(document.getElementById('root')!).render(<BrowserRouter><Toaster /><Routes>
  <Route path="/login" element={<Login />} /><Route path="/set-password" element={<SetPassword />} /><Route path="/tutor-form" element={<TutorForm />} />
  <Route element={<Guard />}><Route path="/" element={<Pick />} />
    <Route element={<AdminOnly />}><Route path="/admin" element={<Admin />} /></Route>
    <Route path="/:v" element={<Shell />}><Route index element={<Navigate to="overview" replace />} /><Route path="overview" element={<Overview />} /><Route path="admissions" element={<Admissions />} /><Route path="admissions/:id" element={<Admission />} /><Route path="demos" element={<Demos />} />
      <Route path="students" element={<Students />} /><Route path="tutors" element={<Tutors />} /><Route path="slots" element={<Slots />} /><Route path="reviews" element={<Reviews />} /><Route path="converter" element={<Converter />} /><Route path="bulk" element={<Bulk />} />
      <Route element={<AdminOnly />}><Route path="settings" element={<VSettings />} /></Route></Route></Route>
  <Route path="*" element={<Navigate to="/" replace />} /></Routes></BrowserRouter>);
