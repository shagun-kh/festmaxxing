// Harness: trackers and targets through a plan, a form filled in by the copilot, start from scratch, and reset.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const base = process.argv[2] || 'http://localhost:3000';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const say = async (t) => { await p.fill('.cp-in textarea', t); await p.press('.cp-in textarea', 'Enter'); };
await p.goto(base); await p.waitForSelector('.story');
await say('track registrations'); await p.waitForSelector('.proposal.plan .btn.primary'); console.log('plan:', (await p.textContent('.plan-acts')).slice(0, 160));
await p.click('.proposal.plan .btn.primary'); await p.waitForTimeout(600); await p.mouse.click(900, 500); await p.click('.tab:has-text("Brief")'); await p.waitForSelector('.trk-i');
console.log('tracker:', await p.textContent('.trk-i'), '| goal now:', (await p.textContent('.st-lead')).slice(0, 60));
await say('fill in a campaign form'); await p.waitForSelector('.modal'); console.log('form filled:', await p.inputValue('.modal input >> nth=0'), '|', await p.inputValue('.modal .field:has-text("Channel") input'), '|', await p.inputValue('.modal .field:has-text("budget") input'));
await p.click('.modal .btn.primary'); await p.waitForTimeout(400); console.log('campaign saved after the user pressed Save:', (await p.textContent('.content')).includes('Mock campaign'));
await p.waitForTimeout(1500); await p.reload(); await p.waitForSelector('.trk-i'); console.log('tracker kept after refresh:', await p.locator('.trk-i').count());
// start from scratch
await p.click('.btn.ws'); await p.click('.menu button:has-text("Start from scratch")'); await p.fill('.modal input >> nth=0', 'Test Fest'); await p.click('.modal .btn.primary');
await p.waitForSelector('.starter', { timeout: 15000 }); console.log('scratch mode:', (await p.textContent('.btn.ws')).trim(), '| event:', await p.getAttribute('.btn.ws', 'data-event'), '| headline:', (await p.textContent('.st-lead')).slice(0, 70));
await p.waitForSelector('.msg.user'); console.log('guide kicked off:', (await p.textContent('.msg.user')).slice(0, 50)); await p.waitForTimeout(1500);
for (const t of ['Overview', 'Campaigns', 'Diagnose', 'Decide', 'Manage', 'Data', 'Brief']) { await p.click(`.tab:has-text("${t}")`); await p.waitForTimeout(350); }
console.log('all views open on a blank event, errors so far:', errs.length);
await say('fill in a campaign form'); await p.waitForSelector('.modal'); await p.click('.modal .btn.primary'); await p.waitForTimeout(500); await p.click('.tab:has-text("Brief")'); console.log('first campaign added, starter gone:', await p.locator('.starter').count() === 0);
await p.click('.seg.sim'); await p.waitForTimeout(1500); await p.click('.seg.sim'); 
await p.waitForTimeout(1200); await p.reload(); await p.waitForSelector('.story'); console.log('scratch kept after refresh:', (await p.textContent('.btn.ws')).trim(), await p.getAttribute('.btn.ws', 'data-event'));
// reset
await p.click('.btn.ws'); await p.click('.menu button:has-text("Reset")'); await p.click('.modal .btn.primary'); await p.waitForFunction(() => document.querySelector('.btn.ws')?.dataset.event.includes('CampusFest'), null, { timeout: 15000 }); await p.waitForTimeout(500);
console.log('reset:', (await p.textContent('.btn.ws')).trim(), '| trackers:', await p.locator('.trk-i').count(), '| chat cleared:', await p.locator('.msg').count() === 0, '| headline:', (await p.textContent('.st-lead')).slice(0, 50));
console.log('errors:', errs.length ? errs : 'none'); await b.close();
