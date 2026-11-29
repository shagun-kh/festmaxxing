import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const shots = process.argv[2] || '/tmp/shots';
import fs from 'fs'; fs.mkdirSync(shots, { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 950 } });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
await p.goto('http://localhost:3000/?v=1'); await p.waitForSelector('.kpis', { timeout: 20000 });
const shot = async (n) => p.screenshot({ path: `${shots}/${n}.png`, fullPage: false });
await shot('1-overview');
for (const t of ['Campaigns', 'Diagnose', 'Decide', 'Manage', 'Data']) { await p.click(`.tab:text-is("${t}")`); await p.waitForTimeout(400); await shot(`2-${t}`); }
// chat
await p.fill('.cp-in textarea', 'How many attended?'); await p.click('.cp-in button'); await p.waitForSelector('.msg.bot'); console.log('BOT:', await p.textContent('.msg.bot'));
await p.fill('.cp-in textarea', 'make a task'); await p.click('.cp-in button'); await p.waitForSelector('.proposal'); await p.click('.proposal .btn.primary'); await p.waitForTimeout(300);
await p.click('.tab:text-is("Manage")'); await p.waitForTimeout(300); console.log('TASK ROW:', (await p.textContent('.tbl tbody tr')).slice(0, 120)); await shot('3-manage-task');
// as-of
await p.fill('.asof input[type=date]', '2025-03-15'); await p.click('.tab:text-is("Overview")'); await p.waitForTimeout(400); await shot('4-asof'); console.log('TILES:', (await p.textContent('.kpis')).slice(0, 300));
// reload persistence
await p.reload(); await p.waitForSelector('.kpis'); await p.click('.tab:text-is("Manage")'); console.log('AFTER RELOAD:', (await p.textContent('.tbl tbody tr')).slice(0, 60));
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
