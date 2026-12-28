import { ReactNode, useEffect, useState } from 'react';
import { COUNTRIES, DAY3, ZONES, countryName, zoneFor, zonesOf } from './lib/time';
import { Row, nice } from './lib/db';

let push: (m: string, bad?: boolean) => void = () => {};
export const toast = (m: string, bad = false) => push(m, bad);
export const attempt = async (fn: () => Promise<any>, done?: string) => { try { await fn(); if (done) toast(done); return true; } catch (e) { toast(nice(e), true); return false; } };
export function Toaster() {
  const [t, set] = useState<{ m: string; bad?: boolean } | null>(null);
  useEffect(() => { let h: any; push = (m, bad) => { set({ m, bad }); clearTimeout(h); h = setTimeout(() => set(null), bad ? 7000 : 3000); }; }, []);
  return <div role="status" aria-live="polite">{t && <div className={'toast' + (t.bad ? ' bad' : '')}>{t.m}</div>}</div>;
}
export function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return <header className="head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="bar">{children}</div></header>;
}
export function State({ error, loading, empty, children }: { error?: string; loading?: boolean; empty?: ReactNode; children?: ReactNode }) {
  if (error) return <div className="card note bad">{error}</div>;
  if (loading) return <div className="card muted">Loading…</div>;
  if (empty) return <div className="card empty">{empty}</div>;
  return <>{children}</>;
}
export function Drawer({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return <div className="shade" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className={'drawer' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
    <div className="drawer-head"><h2>{title}</h2><button className="x" onClick={onClose} aria-label="Close">×</button></div>{children}</section></div>;
}
export const Tag = ({ k, children }: { k: string; children: ReactNode }) => <span className={'tag ' + k}>{children}</span>;
export function Tabs<T extends string>({ value, set, items }: { value: T; set: (v: T) => void; items: [T, string, number?][] }) {
  return <div className="tabs" role="tablist">{items.map(([k, l, n]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => set(k)}>{l}{n !== undefined && <i>{n}</i>}</button>)}</div>;
}
export function ZoneSelect({ value, set, country, id, allowEmpty }: { value: string; set: (v: string) => void; country?: string; id?: string; allowEmpty?: boolean }) {
  const own = zonesOf(country), rest = ZONES.filter((z) => z.country !== country);
  const unknown = value && !ZONES.some((z) => z.tz === value);
  return <select id={id} value={value} onChange={(e) => set(e.target.value)}>
    {(allowEmpty || !value) && <option value="">Choose time zone</option>}{unknown && <option value={value}>{value}</option>}
    {own.length > 0 && <optgroup label={country}>{own.map((z) => <option key={z.tz} value={z.tz}>{z.label}</option>)}</optgroup>}
    <optgroup label={own.length ? 'Other' : 'All'}>{rest.map((z) => <option key={z.tz} value={z.tz}>{z.label}</option>)}</optgroup></select>;
}
export type Field = { key: string; label: string; type?: 'text' | 'area' | 'select' | 'date' | 'time' | 'tz' | 'country' | 'days' | 'multi' | 'check'; options?: [string, string][]; list?: string[]; required?: boolean; hint?: string; full?: boolean };
export function RecordForm({ fields, initial, onSave, saveLabel = 'Save', extra }: { fields: Field[]; initial: Row; onSave: (r: Row) => Promise<void>; saveLabel?: string; extra?: ReactNode }) {
  const [r, setR] = useState<Row>(initial), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = (k: string, v: any) => setR((o) => { const n = { ...o, [k]: v }; if ((k === 'country' || k === 'state') && fields.some((f) => f.key === 'timezone')) { const z = zoneFor(countryName(n.country ?? ''), n.state); if (z) n.timezone = z; else if (k === 'country' && zonesOf(countryName(v)).length && !zonesOf(countryName(v)).some((x) => x.tz === o.timezone)) n.timezone = ''; } return n; });
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); const miss = fields.find((f) => f.required && !String(r[f.key] ?? '').trim()); if (miss) return setErr(`${miss.label} is needed.`);
    setBusy(true); setErr(''); const out: Row = {};
    for (const f of fields) { const v = r[f.key]; out[f.key] = f.type === 'days' || f.type === 'multi' ? v ?? [] : f.type === 'check' ? !!v : typeof v === 'string' ? v.trim() || null : v ?? null; }
    if (typeof out.country === 'string') out.country = countryName(out.country);
    try { await onSave(out); } catch (x) { setErr(nice(x)); } setBusy(false);
  };
  return <form className="form" onSubmit={save} noValidate>{fields.map((f) => { const id = 'f-' + f.key, v = r[f.key] ?? ''; return <div key={f.key} className={'field' + (f.full || f.type === 'area' || f.type === 'days' || f.type === 'multi' ? ' full' : '')}>
    <label htmlFor={id}>{f.label}{f.required && <b> *</b>}</label>
    {f.type === 'area' ? <textarea id={id} rows={3} value={v} onChange={(e) => set(f.key, e.target.value)} /> :
      f.type === 'select' ? <select id={id} value={v} onChange={(e) => set(f.key, e.target.value)}>{f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select> :
      f.type === 'tz' ? <ZoneSelect id={id} value={v} set={(x) => set(f.key, x)} country={countryName(r.country ?? '')} /> :
      f.type === 'multi' ? <Pick value={v || []} set={(x) => set(f.key, x)} options={f.list ?? []} /> :
      f.type === 'check' ? <label className="tick"><input id={id} type="checkbox" checked={!!v} onChange={(e) => set(f.key, e.target.checked)} />{f.hint}</label> :
      f.type === 'days' ? <Days value={v || []} set={(x) => set(f.key, x)} /> :
      <><input id={id} type={f.type === 'date' || f.type === 'time' ? f.type : 'text'} list={f.list || f.type === 'country' ? id + 'l' : undefined} value={v} onChange={(e) => set(f.key, e.target.value)} />
        {(f.list || f.type === 'country') && <datalist id={id + 'l'}>{(f.list ?? COUNTRIES).map((o) => <option key={o} value={o} />)}</datalist>}</>}
    {f.hint && f.type !== 'check' && <small>{f.hint}</small>}</div>; })}
    {extra}{err && <div className="note bad full">{err}</div>}
    <div className="full bar"><button className="btn" disabled={busy}>{busy ? 'Saving…' : saveLabel}</button></div></form>;
}
export const Days = ({ value, set }: { value: number[]; set: (v: number[]) => void }) => <div className="days">{DAY3.map((d, i) => <button type="button" key={d} aria-pressed={value.includes(i)} className={value.includes(i) ? 'on' : ''} onClick={() => set(value.includes(i) ? value.filter((x) => x !== i) : [...value, i].sort())}>{d}</button>)}</div>;
export const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('Could not copy. Select the text and copy it.', true); } };
/** Asks once more on the button itself before doing something that cannot be undone. */
export function Sure({ label, sure, onYes, className = 'btn danger' }: { label: string; sure: string; onYes: () => void; className?: string }) {
  const [on, set] = useState(false); useEffect(() => { if (on) { const h = setTimeout(() => set(false), 4000); return () => clearTimeout(h); } }, [on]);
  return <button type="button" className={className} onClick={() => (on ? (set(false), onYes()) : set(true))}>{on ? sure : label}</button>;
}
export const Pick = ({ value, set, options }: { value: string[]; set: (v: string[]) => void; options: string[] }) => <div className="days">{options.map((o) => <button type="button" key={o} aria-pressed={value.includes(o)} className={value.includes(o) ? 'on' : ''} onClick={() => set(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])}>{o}</button>)}</div>;
/** A message ready to send: edit it, copy it, or open WhatsApp with it typed in. */
export function Message({ title, text, phone, sent, onSent }: { title: string; text: string; phone?: string | null; sent?: boolean; onSent?: (v: boolean) => void }) {
  const [t, set] = useState(text); useEffect(() => set(text), [text]);
  const n = (phone ?? '').replace(/\D/g, '').replace(/^00/, '');
  return <div className="message"><div className="card-head"><h3>{title}</h3>{onSent && <label className="tick"><input type="checkbox" checked={!!sent} onChange={(e) => onSent(e.target.checked)} />Sent</label>}</div>
    <textarea rows={Math.min(12, t.split('\n').length + 1)} aria-label={title} value={t} onChange={(e) => set(e.target.value)} /><div className="bar"><button type="button" className="btn sm" onClick={() => copy(t)}>Copy</button>{n.length >= 10 && <a className="btn ghost sm" target="_blank" rel="noreferrer" href={`https://wa.me/${n}?text=${encodeURIComponent(t)}`}>Open in WhatsApp</a>}</div></div>;
}
