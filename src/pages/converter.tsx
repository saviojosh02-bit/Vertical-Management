import { useState } from 'react';
import { Head, ZoneSelect, copy } from '../ui';
import { DAYS, IST, ZONES, dateIn, dayTime, niceDate, time24, timeIn, today, weekdayIn, zoneLabel, zonedToUtc } from '../lib/time';
const SHOW = ['Asia/Kolkata', 'Australia/Sydney', 'Australia/Perth', 'Pacific/Auckland', 'Europe/London', 'Europe/Dublin', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Toronto', 'America/Vancouver', 'Asia/Dubai'];
export function Converter() {
  const [tz, setTz] = useState(IST), [date, setD] = useState(today()), [time, setT] = useState(() => time24(new Date(), IST).slice(0, 2) + ':00');
  const at = date && time && tz ? zonedToUtc(date, time, tz) : null; const missing = at && (time24(at, tz) !== time);
  const list = SHOW.includes(tz) ? SHOW : [tz, ...SHOW];
  return <><Head title="Time converter" sub="Clock changes abroad are included for the date you pick." />
    <section className="card"><div className="form three"><div className="field"><label htmlFor="cz">Time zone</label><ZoneSelect id="cz" value={tz} set={setTz} /></div><div className="field"><label htmlFor="cd">Date</label><input id="cd" type="date" value={date} onChange={(e) => setD(e.target.value)} /></div><div className="field"><label htmlFor="ct">Time</label><input id="ct" type="time" value={time} onChange={(e) => setT(e.target.value)} /></div></div>
      {missing && <div className="note warn">Clocks go forward at that moment in {zoneLabel(tz)}, so {time} does not exist that day.</div>}</section>
    {at && <section className="card"><div className="scroll"><table><thead><tr><th>Place</th><th>Time</th><th>Day</th><th></th></tr></thead><tbody>{list.map((z) => <tr key={z} className={z === tz ? 'hi' : ''}><td>{zoneLabel(z)} <small className="muted">{ZONES.find((x) => x.tz === z)?.country}</small></td><td className="t">{timeIn(at, z)}</td><td>{DAYS[weekdayIn(at, z)]}, {niceDate(dateIn(at, z))}</td><td><button className="link" onClick={() => copy(`${dayTime(at, z)}, ${niceDate(dateIn(at, z))} (${zoneLabel(z)} time)`)}>Copy</button></td></tr>)}</tbody></table></div></section>}</>;
}
