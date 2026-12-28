// The three real form layouts, with made-up answers
import postgres from 'postgres'; const sql = postgres('postgres://postgres@localhost:5544/postgres'); let bad = 0; const t = (n, ok, x) => { console.log(ok ? 'ok  ' : 'FAIL', n, ok ? '' : JSON.stringify(x)); if (!ok) bad++; };
const send = async (v, b) => { const [h] = await sql`select token from app.hooks where vertical=${v}`; return (await fetch('http://localhost:5599/functions/v1/portal?form=' + h.token, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(); };
const base = { Student_Name: 'Test Kid', Student_Email: 'k@example.test', Date_of_Birth: '05-Sep-2017', Gender: 'Male', City_Region: 'Town', Parent_Name: 'Test Parent', Parent_Mail_ID: 'p@example.test', Mobile_Number: '+61400000222', Address_Street_Address: '1 Road', Modes_of_Learning: ['Micro Batch Class'], Your_preffered_Day_1: 'Saturday', Time_Slots_1: '5:30 pm', Your_preffered_Day_2: 'Sunday', Time_Slots_2: '8:00 pm', Any_Comments: 'Hello', Added_Time: '21-Dec-2026 03:54:11' };
await send('artico', { ...base, Country: 'Australia', State_Territory: 'Northern Territory', Art_Dance_Courses: ['sketch book', 'Bollywood, Hip-Hop', 'Painting (Watercolour, Oil Painting)'] });
const [a] = await sql`select * from artico.admissions where student_name='Test Kid'`;
t('artico fields', a.subject.startsWith('Contemporary') && a.timezone === 'Australia/Darwin' && a.state === 'Northern Territory' && a.address === '1 Road' && a.parent_email === 'p@example.test' && a.phone_father === '+61400000222' && a.city === 'Town', a);
t('preferred', String(a.preferred_days) === '6,0' && a.preferred_time === '17:30:00' && a.notes.includes('Sunday 8:00 pm') && a.notes.includes('Hello') && a.notes.includes('sketch book'), a);
t('Los Angeles time', a.received_at.toISOString() === '2026-12-21T11:54:11.000Z', a.received_at);
t('same entry twice', (await send('artico', { ...base, Country: 'Australia' })).repeat === true && (await sql`select 1 from artico.admissions where student_name='Test Kid'`).length === 1);
await send('clefverse', { ...base, Added_Time: '01-Jul-2026 10:00:00', Country: 'England- UK', State_Territory: 'London', Music_Programs_Instrumental_Vocal: ['Drums'] }); const [c] = await sql`select * from clefverse.admissions`;
t('clefverse', c.subject === 'Drum' && c.country === 'United Kingdom' && c.timezone === 'Europe/London' && c.received_at.toISOString() === '2026-07-01T17:00:00.000Z', c);
await send('pitone', { ...base, Country: 'Canada', Provinces_Territories: 'Ontario', Courses_Required: ['C++'] }); const [p] = await sql`select * from pitone.admissions`; t('pitone', p.subject === 'Coding' && p.timezone === 'America/Toronto' && p.notes.includes('C++'), p);
t('test button adds nobody', (await send('pitone', { ...base, Student_Name: 'This is a test submission', Added_Time: '10.00 AM' })).test && (await sql`select 1 from pitone.admissions`).length === 1);
const f = await send('pitone', { ...base, Student_Name: 'Late', Added_Time: '31-Dec-2099 10:00:00' }); const [l] = await sql`select received_at from pitone.admissions where student_name='Late'`; t('future time not trusted', Math.abs(l.received_at - Date.now()) < 60000, l);
t('only its own vertical', (await sql`select 1 from artico.admissions`).length === 1 && (await sql`select 1 from clefverse.admissions`).length === 1);
// Enrolled in Bigin before master data exists, then linked when the student is uploaded
await sql`update artico.admissions set stage='converted', converted_at=now(), bigin_stage='Enrolled'`; await sql`insert into artico.students(name,phone_father,status) values ('Test Kid B','0400 000 222','active')`; await sql`select artico.link_enrolled()`;
const [e] = await sql`select stage, student_id, converted_at from artico.admissions`; t('enrolled form joins its student', e.stage === 'converted' && !!e.student_id && !!e.converted_at, e);
await sql`update clefverse.admissions set stage='finance'`; const dup = await sql`select clefverse.book_demo(id, gen_random_uuid(), current_date, 'Drum', 60) from clefverse.admissions`.catch((x) => x.message); t('no demo after enrolment', /already converted/.test(dup), dup);
const st = await sql`update pitone.admissions set stage='anything'`.catch((x) => x.message); t('only the ten stages', /admissions_stage_check/.test(st), st);
console.log(bad ? 'BAD' : 'ALL GOOD'); await sql.end();
