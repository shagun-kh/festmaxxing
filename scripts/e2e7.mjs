// V2 co-work layout: opens on the Brief, Brief buttons talk to the copilot, tasks prefill, both layouts reachable.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const base = process.argv[2] || 'http://localhost:3000';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(base); await p.waitForSelector('.story');
console.log('default layout v2:', await p.locator('.app.v2').count() === 1, '| tab:', (await p.textContent('.tab.on')).trim(), '| chat docked right:', await p.evaluate(() => Math.round(document.querySelector('.copilot').getBoundingClientRect().right) === innerWidth));
console.log('headline:', await p.textContent('.st-lead'));
console.log('problems:', await p.locator('.st-list li').count());
await p.click('.st-list li:first-child .btn:text-is("Ask why")'); await p.waitForSelector('.msg.bot'); console.log('ask why sent:', (await p.textContent('.msg.user')).slice(0, 60));
await p.click('.st-list li:first-child .btn:has-text("+ Task")'); await p.waitForSelector('.modal'); console.log('task form on', (await p.textContent('.tab.on')).trim().slice(0, 6), '| title:', await p.inputValue('.modal input'));
await p.click('.modal .btn.primary'); await p.waitForTimeout(400); console.log('task saved:', await p.locator('.tbl tbody tr').count() > 0);
for (const t of ['Overview', 'Campaigns', 'Diagnose', 'Decide', 'Data', 'Brief']) { await p.click(`.tab:has-text("${t}")`); await p.waitForTimeout(250); }
console.log('all views open, back on:', (await p.textContent('.tab.on')).trim(), '| open tasks line:', (await p.textContent('.st-next li:last-child b')));
await p.click('.story .btn.primary'); await p.waitForSelector('.proposal', { timeout: 20000 }); console.log('plan button reached the copilot:', await p.locator('.proposal').count() > 0);
await p.click('.menu-wrap > .btn.primary'); await p.click('.menu button:has-text("classic")'); await p.waitForSelector('.side'); console.log('classic:', await p.locator('.app.v2').count() === 0, '| tab:', (await p.textContent('.tab.on')).trim(), '| chat kept:', await p.locator('.msg.bot').count() > 0);
await p.click('.menu-wrap > .btn.primary'); await p.click('.menu button:has-text("co-work")'); await p.waitForSelector('.app.v2'); console.log('back to v2:', true);
await p.reload(); await p.waitForSelector('.kpis'); console.log('choice remembered:', await p.locator('.app.v2').count() === 1);
await p.setViewportSize({ width: 390, height: 800 }); await p.reload(); await p.waitForSelector('.story'); console.log('phone: chat hidden first:', await p.locator('.copilot:visible').count() === 0, '| no sideways scroll:', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
console.log('errors:', errs.length ? errs : 'none'); await b.close();
