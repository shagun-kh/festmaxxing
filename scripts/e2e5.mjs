// Metric tree calculator and experiment cards.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(process.argv[2] || 'http://localhost:3000/?v=1'); await p.waitForSelector('.kpis'); await p.click('.fold summary:has-text("Metric tree")'); await p.waitForSelector('.mtree');
console.log('TREE:', (await p.textContent('.mtree')).replace(/\s+/g, ' ').slice(0, 330));
console.log('DEFAULT:', (await p.textContent('.mt-out')).slice(0, 120));
await p.fill('.mt-form input >> nth=0', '3150'); await p.fill('.mt-form input >> nth=3', '2000'); await p.locator('.mt-form input >> nth=3').blur(); await p.waitForTimeout(300);
console.log('TARGET 3150:', (await p.textContent('.mt-out')).slice(0, 150)); console.log('PEAK:', await p.textContent('.mt-calc .sub')); console.log('WARN:', await p.textContent('.mt-calc .note.warn').catch(() => 'none'));
await p.locator('.mtree').scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/shots/mtree.png' });
await p.click('.tab:text-is("Manage")'); await p.click('button:has-text("New experiment")');
await p.fill('.modal textarea', 'If we send a reminder 24 hours before, show rate rises 5 points'); await p.fill('.modal input[placeholder="Show rate"]', 'Show rate');
console.log('SIZER:', await p.textContent('.sizer-out')); await p.click('.sizer button'); await p.screenshot({ path: '/tmp/shots/exp-form.png' }); await p.click('.modal .btn.primary'); await p.waitForTimeout(300);
console.log('CARD:', (await p.textContent('.exp')).slice(0, 170));
await p.waitForTimeout(1500); await p.reload(); await p.waitForSelector('.kpis'); await p.click('.tab:text-is("Manage")'); await p.waitForTimeout(300); console.log('persisted:', await p.locator('.exp').count(), '| capacity kept:', await (async () => { await p.click('.tab:text-is("Overview")'); return p.inputValue('.mt-form input >> nth=3'); })());
console.log(errs.length ? errs : 'no errors'); await b.close();
