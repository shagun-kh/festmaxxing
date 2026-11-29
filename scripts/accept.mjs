// Acceptance test for insight-to-action against a deployed site with the real model:
// ask about an underperforming campaign, follow up, ask for a task for its owner, confirm, reload, find it in Manage.
// usage: node scripts/accept.mjs <base-url> [runs]
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const base = process.argv[2] || 'http://localhost:3000'; const runs = Number(process.argv[3]) || 1; let pass = 0;
const b = await chromium.launch();
for (let i = 1; i <= runs; i++) {
  const c = await b.newContext({ viewport: { width: 1600, height: 1000 } }); const p = await c.newPage(); const bad = [];
  p.on('requestfailed', (r) => bad.push(`${r.url().split('/').slice(3).join('/')} ${r.failure()?.errorText}`)); p.on('response', (r) => r.status() >= 400 && bad.push(`${r.url().split('/').slice(3).join('/')} ${r.status()}`));
  const ask = async (q, n) => { const t0 = Date.now(); await p.fill('.cp-in textarea', q); await p.click('.cp-in button'); await p.waitForFunction((k) => document.querySelectorAll('.msg.bot, .cp-msgs .err').length >= k, n, { timeout: 120000 }); if (await p.locator('.cp-msgs .err').count()) throw new Error('chat error: ' + await p.textContent('.cp-msgs .err')); return Date.now() - t0; };
  try {
    await p.goto(base); await p.waitForSelector('.kpis');
    const t1 = await ask('Paid Social is struggling. Show me where, and tell me what the data can establish.', 1);
    const t2 = await ask('How big is the gap versus the portfolio average, and what can we not conclude about why people did not show up?', 2);
    const t3 = await ask('Draft a task for its owner to fix the biggest problem, due in 5 days.', 3);
    await p.waitForSelector('.proposal .btn.primary', { timeout: 5000 }); const title = await p.inputValue('.proposal input >> nth=0').catch(() => '');
    // close and reopen the panel: the conversation must survive
    await p.click('.cp-h .btn.ghost'); await p.waitForTimeout(300); await p.click('.top .btn.icon:not(.burger)'); await p.waitForSelector('.proposal .btn.primary'); const kept = await p.locator('.msg.bot').count();
    await p.click('.proposal .btn.primary'); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForSelector('.kpis'); await p.click('.tab:text-is("Manage")'); await p.waitForTimeout(400);
    const rows = await p.textContent('.content .card >> nth=0'); const ok = title && rows.includes(title.slice(0, 25)) && /Arjun Verma/.test(rows);
    console.log(`run ${i}: ${ok ? 'PASS' : 'FAIL'} | times ${t1}/${t2}/${t3} ms | answers kept after reopen ${kept} | task "${title.slice(0, 60)}" in Manage after refresh: ${!!ok}${bad.length ? ' | request problems: ' + bad.join('; ') : ''}`); if (ok) pass++;
  } catch (e) { console.log(`run ${i}: FAIL | ${e.message.split('\n')[0].slice(0, 200)}${bad.length ? ' | request problems: ' + bad.join('; ') : ''}`); await p.screenshot({ path: `/tmp/shots/accept-fail-${i}.png` }).catch(() => {}); }
  await c.close();
}
console.log(`${pass}/${runs} passed`); await b.close();
