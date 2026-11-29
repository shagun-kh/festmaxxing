// Copilot plan: describe a strategy, confirm once, check campaigns, tasks, thresholds and the brief were saved.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://localhost:3000/?v=1'); await p.waitForSelector('.kpis');
await p.fill('.cp-in textarea', 'Here is my strategy: pause creators and push hostels'); await p.click('.cp-in button');
await p.waitForSelector('.proposal.plan'); console.log('CARD:', (await p.textContent('.proposal.plan')).slice(0, 260));
await p.screenshot({ path: '/tmp/shots/plan-card.png' });
await p.click('.plan-acts li:nth-child(4) input'); // untick the threshold change
await p.click('.proposal.plan .btn.primary'); await p.waitForTimeout(400);
console.log('AFTER:', (await p.textContent('.proposal.plan .row.mt')).trim());
await p.click('.tab:text-is("Manage")'); await p.waitForTimeout(400);
const body = await p.textContent('.content');
console.log('task', body.includes('Mock plan task'), '| new campaign', body.includes('Mock Hostel Push'), '| paused', /Creator Partners[^]*?paused/.test(body), '| brief', body.includes('Mock activation'));
await p.screenshot({ path: '/tmp/shots/plan-manage.png', fullPage: false });
await p.click('.tab:text-is("Decide")'); await p.waitForTimeout(300); console.log('threshold unchanged', await p.inputValue('.field:has-text("show rate") input').catch(() => 'n/a'));
await p.reload(); await p.waitForSelector('.kpis'); await p.click('.tab:text-is("Manage")'); console.log('persisted', (await p.textContent('.content')).includes('Mock activation'));
console.log(errs.length ? errs : 'no errors'); await b.close();
