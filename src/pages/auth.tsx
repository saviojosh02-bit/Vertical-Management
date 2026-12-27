import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { nice, sb, server } from '../lib/db';
const Box = ({ title, children }: { title: string; children: ReactNode }) => <main className="auth"><div className="auth-card"><img src="/logo-navy.png" alt="Chapterone Academy" width="120" /><h1>{title}</h1>{children}</div></main>;
export function Login() {
  const nav = useNavigate(), [email, setE] = useState(''), [pw, setP] = useState(''), [err, setErr] = useState(''), [busy, setB] = useState(false);
  const go = async (e: FormEvent) => { e.preventDefault(); setB(true); setErr(''); const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pw }); setB(false); error ? setErr(/invalid/i.test(error.message) ? 'Email or password is wrong.' : nice(error)) : nav('/', { replace: true }); };
  return <Box title="Academic Portal"><form onSubmit={go}><label htmlFor="e">Email</label><input id="e" type="email" autoComplete="username" required value={email} onChange={(e) => setE(e.target.value)} /><label htmlFor="p">Password</label><input id="p" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setP(e.target.value)} />
    {err && <div className="note bad" role="alert">{err}</div>}<button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form><p className="muted small">Forgot your password? Ask an admin for a new link.</p></Box>;
}
export function SetPassword() {
  const nav = useNavigate(), [token] = useState(() => location.hash.slice(1)), [who, setWho] = useState<any>(null), [err, setErr] = useState(''), [a, setA] = useState(''), [b, setB] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { server('invite_info', { token }).then(setWho, (e) => setErr(e.message)); }, [token]);
  const go = async (e: FormEvent) => { e.preventDefault(); if (a.length < 10) return setErr('Use at least 10 characters.'); if (a !== b) return setErr('The two passwords do not match.'); setBusy(true); setErr('');
    try { await server('accept_invite', { token, password: a }); await sb.auth.signOut({ scope: 'local' }); const { error } = await sb.auth.signInWithPassword({ email: who.email, password: a }); if (error) throw error; nav('/', { replace: true }); } catch (x) { setErr(nice(x)); } setBusy(false); };
  return <Box title="Set your password">{who && <form onSubmit={go}><p className="muted">For {who.email}</p><input type="email" autoComplete="username" value={who.email} readOnly hidden /><label htmlFor="a">New password</label><input id="a" type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /><small className="muted">At least 10 characters</small><label htmlFor="b">Type it again</label><input id="b" type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save and sign in'}</button></form>}
    {!who && !err && <p className="muted">Checking your link…</p>}{err && <div className="note bad" role="alert">{err}</div>}</Box>;
}
