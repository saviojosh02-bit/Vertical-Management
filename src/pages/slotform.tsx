import { useEffect, useState } from 'react';
import { Row, server, vname } from '../lib/db';
import { WeekEditor, type Week } from '../calendar';
import { dateIn, niceDate } from '../lib/time';
/** A tutor opens this from their own link, without signing in */
export function SlotForm() {
  const [token] = useState(() => location.hash.slice(1)), [w, setW] = useState<Row | null>(null), [err, setErr] = useState(''), [done, setDone] = useState<'' | 'saved' | 'done'>('');
  const load = () => server('slot_form_info', { token }).then((x) => setW({ ...x, n: Date.now() }), (e) => setErr(e.message));
  useEffect(() => { document.title = 'Tutor slot form'; load(); }, [token]);
  return <main className="main solo form-page wide-form"><div className="form-logos"><img src="/logo-navy.png" alt="Chapterone Academy" width="110" />{w && <span className="round big sm"><img className={'vlogo ' + w.vertical} src={`/${w.vertical}.svg`} alt={vname(w.vertical)} /></span>}</div>
    {!w ? <section className="card">{err ? <div className="note bad">{err}</div> : <p className="muted">Opening your slots…</p>}</section> :
      <><h1>Weekly slots, {w.name}</h1><p className="lead">Update every student, then confirm. Choose the class type and class time for each one. Keep the student as Active, or choose holiday, paused or not active and write the reason. Holiday and paused students keep their time. You can open this link again whenever something changes.</p>{w.filled_at && !done && <p className="muted small">Last confirmed on {niceDate(dateIn(new Date(w.filled_at)))}</p>}
        {done && <div className="note good" role="status">{done === 'done' ? `Thank you, ${w.name}. Your slots are confirmed.` : 'Saved. Come back to this link to finish and confirm.'}</div>}
        <WeekEditor key={w.n} w={w as unknown as Week} tutor label="Confirm slots" save={async (data, fin) => { await server('slot_form_save', { token, data, done: fin }); setDone(fin ? 'done' : 'saved'); await load(); scrollTo(0, 0); }} /></>}</main>;
}
