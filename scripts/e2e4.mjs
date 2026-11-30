// Copilot pointer: asking to be shown something opens the tab and highlights the section and row.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(process.argv[2] || 'http://localhost:3000/?v=1'); await p.waitForSelector('.kpis');
await p.fill('.cp-in textarea', 'Show me which campaign to cut'); await p.click('.cp-in button');
await p.waitForSelector('tr.guide-hl', { timeout: 15000 }); await p.waitForTimeout(700);
console.log('tab:', await p.textContent('.tab.on'), '| card lit:', await p.textContent('.card.guide-soft h3'), '| row lit:', (await p.textContent('tr.guide-hl')).slice(0, 40), '| pointer:', await p.evaluate(() => document.querySelector('.guide-ptr')?.classList.contains('on')));
await p.screenshot({ path: '/tmp/shots/pointer.png' });
await p.waitForTimeout(10000); console.log('cleared:', await p.locator('.guide-hl, .guide-soft, .guide-dot').count() === 0);
// plan confirm tour
await p.fill('.cp-in textarea', 'Here is my strategy: pause creators'); await p.click('.cp-in button'); await p.waitForSelector('.proposal.plan .btn.primary'); await p.click('.proposal.plan .btn.primary');
await p.waitForSelector('tr.guide-hl', { timeout: 15000 }); console.log('tour 1:', await p.textContent('.tab.on'), (await p.textContent('tr.guide-hl')).slice(0, 30));
await p.waitForSelector('.brief.guide-hl', { timeout: 20000 }); console.log('tour end:', await p.textContent('.tab.on'), (await p.textContent('.brief.guide-hl summary')).slice(0, 40));
// guided tour with voice: runs through the tabs with captions, and a click stops it
await p.waitForTimeout(4000); await p.click('.cp-h .btn:text-is("New chat")'); await p.click('button:has-text("Take the guided tour")');
await p.waitForSelector('.guide-cap.on'); console.log('tour caption:', (await p.textContent('.guide-cap')).slice(0, 50), '| voice button:', await p.textContent('.cp-h .btn.voice-on').catch(() => 'n/a'));
await p.waitForFunction(() => document.querySelector('.tab.on')?.textContent.startsWith('Campaigns'), null, { timeout: 40000 }); console.log('tour reached:', await p.textContent('.tab.on'));
await p.screenshot({ path: '/tmp/shots/tour.png' });
await p.click('.btn.stop'); await p.waitForTimeout(400); console.log('stopped by the Stop button:', await p.locator('.guide-cap.on').count() === 0);
console.log(errs.length ? errs : 'no errors'); await b.close();
