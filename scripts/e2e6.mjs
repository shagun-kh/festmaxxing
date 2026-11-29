// Chat resilience: a dropped connection is retried; if it keeps failing the user gets a prefilled task form; the conversation survives close and refresh.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://localhost:3000/?v=1'); await p.waitForSelector('.kpis');
let drop = 1; let calls = 0; await p.route('**/api/chat', (r) => { if (r.request().method() !== 'POST') return r.continue(); calls++; return drop-- > 0 ? r.abort('connectionreset') : r.continue(); });
await p.fill('.cp-in textarea', 'How many attended?'); await p.click('.cp-in button'); await p.waitForSelector('.msg.bot', { timeout: 20000 }); console.log('one dropped connection, answered anyway:', (await p.textContent('.msg.bot')).slice(0, 34), '| calls', calls);
await p.click('.cp-h .btn.ghost'); await p.waitForTimeout(200); await p.click('.top .btn.icon:not(.burger)'); console.log('kept after close and reopen:', await p.locator('.msg.bot').count());
await p.reload(); await p.waitForSelector('.kpis'); console.log('kept after refresh:', await p.locator('.msg.bot').count());
await p.route('**/api/chat', (r) => (r.request().method() === 'POST' ? r.abort('connectionreset') : r.continue()));
await p.fill('.cp-in textarea', 'Draft a task for the Paid Social owner to fix opt-outs'); await p.click('.cp-in button'); await p.waitForSelector('.cp-msgs .err', { timeout: 30000 }); console.log('ERR:', (await p.textContent('.cp-msgs .err')).slice(0, 150));
await p.click('.cp-msgs .err button:has-text("Create the task by hand")'); await p.waitForSelector('.modal'); console.log('form: campaign', await p.inputValue('.modal select >> nth=0').catch(() => '?'), '| modal text has owner:', (await p.innerHTML('.modal')).includes('Arjun Verma'));
console.log(errs.length ? errs : 'no errors'); await b.close();
