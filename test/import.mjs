// Loads real sheets into the LOCAL test database only, to prove the upload page reads them. Prints counts, not names.
import { chromium } from 'playwright-core'; const U = process.argv[2], f = (n) => U + '/' + n; const B = 'http://localhost:5600';
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await (await br.newContext({ timezoneId: 'Asia/Kolkata' })).newPage(); p.setDefaultTimeout(60000);
await p.goto(B + '/login'); await p.fill('#e', 'admin@example.test'); await p.fill('#p', 'Test-pass-1234'); await p.click('form .btn'); await p.waitForSelector('text=Choose a vertical');
for (const [v, db, sl] of [['pitone', 'ae3927d8-PYTONE_-_Database.csv', 'fd16fd29-Tutor_Slots_-_PYTONE.csv'], ['clefverse', '67490949-CLEF_-_Database.csv', 'e0be5b5c-Tutor_Slot_-_CLEF.csv'], ['artico', '0113183f-ARTICO_-_Database.csv', 'd5751f41-Tutor_Slot_-_ARTICO.csv']])
  for (const [k, file] of [['students', db], ['slots', sl]]) {
    await p.goto(`${B}/${v}/bulk?t=${k}`); await p.waitForSelector('.drop'); await p.setInputFiles('input[type=file]', f(file)); await p.waitForSelector('.card-head h2');
    const add = p.locator('text=/^Add these \\d+ tutors/'); if (await add.count()) { console.log(v, k, await add.innerText()); await add.click(); await add.waitFor({ state: 'detached' }); }
    console.log(v, k, '|', await p.innerText('.card-head h2')); const er = await p.locator('td .miss').allInnerTexts(); const g = {}; er.forEach((x) => { const s = x.replace(/“[^”]*”/g, '“…”').replace(/CAS\s*\d+/g, 'CAS…').replace(/Row \d+/, 'Row n'); g[s] = (g[s] ?? 0) + 1; }); console.log('   problems', JSON.stringify(g));
    const s = p.locator('button', { hasText: /^Save \d+ rows/ }); if (await s.isEnabled()) { await s.click(); await p.waitForFunction(() => !/to add,/.test(document.querySelector('.main').innerText), null, { timeout: 110000 }); await p.waitForTimeout(900); const e = p.locator('.card.note.bad.pre'); console.log('   result', await p.innerText('.toast').catch(() => ''), (await e.count()) ? (await e.innerText()).replace(/, [^:\n]*:/g, ':') : 'no failures'); }
  }
await p.goto(B + '/artico/slots'); await p.waitForTimeout(1500); await p.setViewportSize({ width: 1440, height: 900 }); console.log('slots filter:', await p.locator('.filters select >> nth=2').innerText()); await br.close();
