import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
await p.goto('http://localhost:3000/?v=1'); await p.waitForSelector('.kpis'); await p.waitForTimeout(800);
await p.screenshot({ path: '/tmp/shots/n1.png' });
await p.click('.menu-wrap .btn'); await p.waitForTimeout(200); await p.screenshot({ path: '/tmp/shots/n1b.png', clip: { x: 900, y: 0, width: 700, height: 330 } }); await p.keyboard.press('Escape'); await p.mouse.click(600, 500);
await p.evaluate(() => document.querySelector('.content').scrollTo(0, 620)); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/shots/n2.png' });
for (const t of ['Campaigns', 'Decide', 'Manage']) { await p.click(`.tab:text-is("${t}")`); await p.waitForTimeout(400); await p.screenshot({ path: `/tmp/shots/n-${t}.png` }); }
await p.setViewportSize({ width: 390, height: 800 }); await p.click('.cp-h .btn.ghost').catch(() => {}); await p.click('.burger'); await p.click('.tab:text-is("Overview")'); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/shots/n-mobile.png' });
await b.close();
