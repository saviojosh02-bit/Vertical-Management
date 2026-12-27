import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Row, all, db, loadPeople, nice, ok, useLoad } from '../lib/db';
import { Head, State, Tabs, Tag, toast } from '../ui';
import { useV } from '../main';
import { today } from '../lib/time';
import { COLS, Kind, Plan, download, parseText, plan, readFile } from '../lib/sheet';
const NAMES: [Kind, string][] = [['tutors', 'Tutors'], ['students', 'Students'], ['slots', 'Tutor slots'], ['admissions', 'Admissions']];
const HOW: Record<Kind, string> = { tutors: 'Matched by Tutor ID, or by name when there is no ID.', students: 'Matched by CAS ID. Upload tutors first if you fill the Tutor column.', slots: 'Matched by tutor, day and start time. Times are in the tutor’s own time zone.', admissions: 'Every row is added as a new admission.' };
export function Bulk() {
  const v = useV(), [sp, setSp] = useSearchParams(), kind = (NAMES.some(([k]) => k === sp.get('t')) ? sp.get('t') : 'students') as Kind;
  const { data: p, error, reload } = useLoad(() => loadPeople(v), [v]);
  const [text, setText] = useState(''), [res, setRes] = useState<{ plan: Plan; unknown: string[]; missing: string[] } | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  if (!p) return <><Head title="Bulk update" /><State error={error} loading={!error} /></>;
  const clear = () => { setRes(null); setErr(''); setText(''); };
  const check = (raw: any[][]) => { setErr(''); if (raw.length < 2) return setErr('I need a heading row and at least one row under it.'); setRes(plan(kind, raw, p)); };
  const file = async (f?: File) => { if (!f) return; try { check(await readFile(f)); } catch (e) { setErr(nice(e)); } };
  const good = res?.plan.filter((x) => !x.errors.length) ?? [], bad = res?.plan.filter((x) => x.errors.length) ?? [], adds = good.filter((x) => x.action === 'add'), ups = good.filter((x) => x.action === 'update');
  const run = async () => { setBusy(true); let done = 0; const fails: string[] = [];
    // One shape per insert batch, so columns that are blank in the file keep the database defaults
    const groups = new Map<string, Plan>(); adds.forEach((x) => { const k = Object.keys(x.data).sort().join(); groups.set(k, [...(groups.get(k) ?? []), x]); });
    for (const g of groups.values()) for (let i = 0; i < g.length; i += 200) { const part = g.slice(i, i + 200); try { await ok(db(v).from(kind).insert(part.map((x) => ({ ...x.data, ...(kind === 'admissions' ? { source: 'import' } : {}) })))); done += part.length; } catch { for (const x of part) try { await ok(db(v).from(kind).insert({ ...x.data, ...(kind === 'admissions' ? { source: 'import' } : {}) })); done++; } catch (e) { fails.push(`Row ${x.row}, ${x.label}: ${nice(e)}`); } } }
    for (let i = 0; i < ups.length; i += 8) await Promise.all(ups.slice(i, i + 8).map(async (x) => { try { await ok(db(v).from(kind).update(x.data).eq('id', x.id)); done++; } catch (e) { fails.push(`Row ${x.row}, ${x.label}: ${nice(e)}`); } }));
    setBusy(false); clear(); toast(`${done} saved`); if (fails.length) setErr(`${fails.length} rows were not saved.\n${fails.slice(0, 20).join('\n')}`); await reload(); };
  const current = async () => { const rows: Row[] = kind === 'admissions' ? await all(() => db(v).from('admissions').select('*').order('created_at').order('id')) : p[kind]; await download(`${v}-${kind}-${today()}`, kind, rows, p); };
  return <><Head title="Bulk update" sub="Upload or paste a list to add new records and update existing ones." /><Tabs value={kind} set={(k) => { clear(); setSp({ t: k }); }} items={NAMES} />
    <section className="card"><p>{HOW[kind]} Blank cells leave the old value as it is.</p><div className="bar"><button className="btn ghost" onClick={() => download(`${v}-${kind}-template`, kind, [], p)}>Download blank sheet</button><button className="btn ghost" onClick={current}>Download current list</button></div>
      <p className="muted small">Columns: {COLS[kind].map((c) => c.head + (c.need ? ' *' : '')).join(', ')}</p>
      <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); file(e.dataTransfer.files[0]); }}><label className="btn">Choose Excel or CSV<input type="file" accept=".xlsx,.csv" hidden onChange={(e) => { file(e.target.files?.[0]); e.target.value = ''; }} /></label><span>or paste from Excel or Google Sheets, with headings</span><textarea rows={4} aria-label="Paste rows" value={text} onChange={(e) => setText(e.target.value)} />{text.trim() && <button className="btn ghost" onClick={() => check(parseText(text))}>Check pasted rows</button>}</div></section>
    {err && <div className="card note bad pre">{err}</div>}
    {res && <section className="card">{res.missing.length ? <div className="note bad">Missing column: {res.missing.join(', ')}. Check the headings in the first row.</div> : <>
      <div className="card-head"><h2>{adds.length} to add, {ups.length} to update{good.length - adds.length - ups.length > 0 && `, ${good.length - adds.length - ups.length} unchanged`}{bad.length > 0 && `, ${bad.length} with problems`}</h2><div className="bar"><button className="btn ghost" onClick={clear}>Cancel</button><button className="btn" disabled={busy || !(adds.length + ups.length)} onClick={run}>{busy ? 'Saving…' : `Save ${adds.length + ups.length} rows`}</button></div></div>
      {res.unknown.length > 0 && <p className="note warn">These columns are not used: {res.unknown.join(', ')}</p>}
      <div className="scroll"><table><thead><tr><th>Row</th><th>Record</th><th>What happens</th></tr></thead><tbody>{[...bad, ...ups, ...adds].slice(0, 200).map((x) => <tr key={x.row}><td>{x.row}</td><td>{x.label}</td><td>{x.errors.length ? <span className="miss">{x.errors.join('. ')}. This row is skipped.</span> : x.action === 'add' ? <Tag k="active">Add</Tag> : <><Tag k="given">Update</Tag> {Object.keys(x.data).map((k) => COLS[kind].find((c) => c.key === k)?.head ?? k).join(', ')}</>}</td></tr>)}</tbody></table></div>{bad.length + adds.length + ups.length > 200 && <p className="muted">Showing the first 200 rows.</p>}</>}</section>}</>;
}
