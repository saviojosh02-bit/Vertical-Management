import '@fontsource-variable/inter';
import './style.css';
import './board.css';
import { createContext, useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { Row, V, VERTICALS, ok, sb } from './lib/db';
import { Toaster } from './ui';
import { Login, SetPassword } from './pages/auth';
import { Overview } from './pages/overview';
import { Shell, Logo } from './shell';
import { Admission, Admissions } from './pages/admissions';
import { Demos } from './pages/demos';
import { TutorForm } from './pages/tutorform';
import { Students, Tutors } from './pages/people';
import { Slots } from './pages/slots';
import { Reviews } from './pages/reviews';
import { Converter } from './pages/converter';
import { Reports } from './pages/reports';
import { SlotForm } from './pages/slotform';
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
export const mine = (me: Row) => VERTICALS.filter((x) => me.role === 'admin' || me.verticals.includes(x.id));
function Pick() {
  const me = useMe(), list = mine(me);
  if (me.role !== 'admin' && list.length === 1) return <Navigate to={`/${list[0].id}/overview`} replace />;
  return <main className="pick"><div className="pick-top"><img src="/logo-navy.png" alt="Chapterone Academy" width="110" /><div className="bar">{me.role === 'admin' && <Link className="btn ghost" to="/admin">Setup</Link>}<button className="btn ghost" onClick={() => sb.auth.signOut()}>Sign out</button></div></div>
    <h1>Choose a vertical</h1><div className="pick-grid">{list.map((x) => <Link key={x.id} to={`/${x.id}/overview`} className={'pick-card ' + x.id}><span className="round big"><Logo v={x.id} /></span><span className="pick-name"><b>{x.name}</b><small>{x.sub}</small></span></Link>)}</div></main>;
}
const AdminOnly = () => (useMe().role === 'admin' ? <Outlet /> : <Navigate to="/" replace />);
createRoot(document.getElementById('root')!).render(<BrowserRouter><Toaster /><Routes>
  <Route path="/login" element={<Login />} /><Route path="/set-password" element={<SetPassword />} /><Route path="/tutor-form" element={<TutorForm />} /><Route path="/slot-form" element={<SlotForm />} />
  <Route element={<Guard />}><Route path="/" element={<Pick />} />
    <Route element={<AdminOnly />}><Route path="/admin" element={<Admin />} /></Route>
    <Route path="/:v" element={<Shell />}><Route index element={<Navigate to="overview" replace />} /><Route path="overview" element={<Overview />} /><Route path="admissions" element={<Admissions />} /><Route path="admissions/:id" element={<Admission />} /><Route path="demos" element={<Demos />} />
      <Route path="students" element={<Students />} /><Route path="tutors" element={<Tutors />} /><Route path="slots" element={<Slots />} /><Route path="reports" element={<Reports />} /><Route path="reviews" element={<Reviews />} /><Route path="converter" element={<Converter />} /><Route path="bulk" element={<Bulk />} />
      <Route element={<AdminOnly />}><Route path="settings" element={<VSettings />} /></Route></Route></Route>
  <Route path="*" element={<Navigate to="/" replace />} /></Routes></BrowserRouter>);
