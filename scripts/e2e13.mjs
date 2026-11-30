// Voice and action in step: every subtitle appears when its sentence starts, the cursor moves during that sentence, and the next step waits for the sentence to end.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const url = process.argv[2] || 'http://localhost:3000'; const b = await chromium.launch();
const fake = () => { // a stand-in voice with real timing: starts 250 ms after it is asked, lasts 45 ms a character
  window.__log = []; const t0 = performance.now(); const now = () => Math.round(performance.now() - t0); let q = []; let busy = false; let gen = 0;
  const next = () => { if (busy || !q.length) return; busy = true; const u = q.shift(); const g = gen; setTimeout(() => { if (g !== gen) return; window.__log.push({ k: 'voice-start', t: now(), text: u.text }); u.onstart?.(); setTimeout(() => { if (g !== gen) return; window.__log.push({ k: 'voice-end', t: now(), text: u.text }); busy = false; u.onend?.(); next(); }, u.text.length * 45); }, 250); };
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
  Object.defineProperty(window, 'speechSynthesis', { value: { speak: (u) => { q.push(u); next(); }, cancel: () => { gen++; q = []; busy = false; }, getVoices: () => [] }, configurable: true });
  new MutationObserver(() => { const c = document.querySelector('.guide-cap.on'); const cap = c ? c.textContent : ''; if (cap !== window.__cap) { window.__cap = cap; window.__log.push({ k: 'subtitle', t: now(), text: cap }); }
    const h = [...document.querySelectorAll('.guide-hl, .guide-val')].map((e) => (e.querySelector?.('h3')?.textContent || e.textContent).trim().slice(0, 30)).join(' + '); if (h !== window.__hl) { window.__hl = h; if (h) window.__log.push({ k: 'highlight', t: now(), text: h }); }
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
};
const check = (log, label) => {
  const starts = log.filter((e) => e.k === 'voice-start'); let worst = 0; let ok = true; let inside = 0; const hl = log.filter((e) => e.k === 'highlight');
  starts.forEach((s, i) => { const sub = log.find((e) => e.k === 'subtitle' && e.text === s.text && e.t >= s.t - 5); const lag = sub ? sub.t - s.t : 9999; worst = Math.max(worst, lag); const end = log.find((e) => e.k === 'voice-end' && e.text === s.text && e.t >= s.t); const nxt = starts[i + 1]; if (nxt && end && nxt.t < end.t) ok = false; });
  hl.forEach((h) => { if (starts.some((s) => { const end = log.find((e) => e.k === 'voice-end' && e.text === s.text && e.t >= s.t); return h.t >= s.t && (!end || h.t <= end.t + 250); })) inside++; });
  console.log(`${label}: ${starts.length} sentences | worst subtitle lag ${worst} ms | no sentence overlaps the next: ${ok} | highlights that land while their sentence is being spoken: ${inside}/${hl.length}`);
  return { starts, hl };
};
for (const voice of [true, false]) {
  const ctx = await b.newContext({ viewport: { width: 1500, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(fake); await p.addInitScript((v) => { try { localStorage.setItem('gc-voice', v ? '1' : '0'); } catch {} }, voice);
  await p.goto(url); await p.waitForSelector('.story');
  await p.fill('.cp-in textarea', 'What are the major drivers of our spends?'); await p.press('.cp-in textarea', 'Enter');
  await p.waitForSelector('.guide-cap.on', { timeout: 30000 }); await p.waitForFunction(() => !document.querySelector('.guide-cap.on'), null, { timeout: 60000 });
  const log = await p.evaluate(() => window.__log);
  if (voice) { const r = check(log, 'spend drivers, voice on'); console.log('  first lines:', r.starts.slice(0, 3).map((s) => s.text.slice(0, 60))); }
  else { const subs = log.filter((e) => e.k === 'subtitle' && e.text); const hl = log.filter((e) => e.k === 'highlight'); console.log(`spend drivers, voice off: ${subs.length} subtitles, ${hl.length} highlights | every highlight follows a subtitle within 4 s: ${hl.every((h) => subs.some((s) => s.t <= h.t && h.t - s.t < 4000))} | voice calls: ${log.filter((e) => e.k === 'voice-start').length}`); }
  if (voice) { // the guided tour
    await p.evaluate(() => { window.__log.length = 0; }); await p.click('button:has-text("New chat")'); await p.click('button:has-text("Take the guided tour")');
    await p.waitForSelector('.guide-cap.on', { timeout: 30000 }); await p.waitForFunction(() => window.__log.filter((e) => e.k === 'voice-end').length >= 4, null, { timeout: 90000 });
    const tl = await p.evaluate(() => window.__log); check(tl, 'guided tour, first four stops');
    await p.mouse.click(700, 500); await p.waitForTimeout(600); const kept = await p.locator('.guide-cap.on').count() === 1; await p.click('.btn.stop'); await p.waitForTimeout(400); console.log('a click elsewhere keeps it running:', kept, '| Stop ends it:', !(await p.locator('.guide-cap.on').count()), '| Send is back:', await p.locator('.cp-in .btn.primary').count() === 1);
  }
  console.log('errors:', errs.length ? errs : 'none'); await ctx.close();
}
await b.close();
