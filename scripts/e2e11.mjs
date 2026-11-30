// Highly agentic copilot: evidence stops with a highlighted figure, typing into fields, stop, edit, revert, and chat scroll.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const say = async (t) => { await p.fill('.cp-in textarea', t); await p.press('.cp-in textarea', 'Enter'); };
await p.goto(process.argv[2] || 'http://localhost:3000'); await p.waitForSelector('.story');
await say('What are the major drivers of our spends?'); await p.waitForSelector('.guide-val', { timeout: 30000 });
console.log('stop 1:', (await p.textContent('.tab.on')).trim(), '| row:', (await p.textContent('tr.guide-hl')).slice(0, 12), '| figure highlighted:', await p.textContent('.guide-val'), '| caption:', await p.textContent('.guide-cap'));
await p.waitForFunction(() => document.querySelector('.tab.on')?.textContent.includes('Overview'), null, { timeout: 20000 }); console.log('stop 2:', (await p.textContent('.tab.on')).trim(), '|', await p.textContent('.card.guide-hl h3').catch(() => ''));
await p.waitForTimeout(3000); await say('Set some dummy values in my metric tree calculation.'); await p.waitForFunction(() => [...document.querySelectorAll('.mt-form input')].some((i) => i.value === '3000'), null, { timeout: 30000 }); await p.waitForTimeout(3500);
console.log('typed:', await p.locator('.mt-form input').evaluateAll((els) => els.map((e) => e.value)), '| result:', (await p.textContent('.mt-out')).slice(0, 50));
await p.click('.btn.revert:has-text("Revert typed")'); await p.waitForTimeout(600); console.log('reverted fields:', await p.locator('.mt-form input').evaluateAll((els) => els.map((e) => e.value)));
// stop
await say('slow answer please'); await p.waitForSelector('.btn.stop'); await p.click('.btn.stop'); await p.waitForSelector('.cp-note'); console.log('stop:', (await p.textContent('.cp-note')).slice(0, 40), '| send back:', await p.locator('.cp-in .btn.primary').count());
// edit
await p.locator('.msg.user-w .btn:has-text("Edit")').last().click(); console.log('edit loads text:', await p.inputValue('.cp-in textarea')); await p.fill('.cp-in textarea', 'track registrations'); await p.press('.cp-in textarea', 'Enter'); await p.waitForSelector('.proposal.plan .btn.primary');
console.log('after edit, user messages:', await p.locator('.msg.user').allTextContents());
// revert a confirmed plan
await p.click('.proposal.plan .btn.primary'); await p.waitForSelector('.btn.revert:has-text("Revert"):not(:has-text("typed"))'); await p.waitForTimeout(500); if (await p.locator('.btn.stop').count()) await p.click('.btn.stop'); await p.click('.tab:has-text("Brief")'); await p.waitForTimeout(400); console.log('trackers after confirm:', await p.locator('.trk-i').count(), '| goal:', (await p.textContent('.st-lead')).match(/of ([\d,]+)/)[1]);
await p.locator('.proposal .btn.revert').last().click(); await p.waitForTimeout(500); console.log('after revert: trackers', await p.locator('.trk-i').count(), '| goal:', (await p.textContent('.st-lead')).match(/of ([\d,]+)/)[1], '| card:', (await p.locator('.proposal.plan .row.mt b').last().textContent()));
// scroll: no clipped messages
const clip = await p.evaluate(() => [...document.querySelectorAll('.cp-msgs > *')].filter((e) => e.scrollHeight > e.clientHeight + 2 && !e.matches('.msg.bot')).length); const sc = await p.evaluate(() => { const m = document.querySelector('.cp-msgs'); return [m.scrollHeight > m.clientHeight, [...m.children].every((e) => e.offsetHeight >= e.scrollHeight - 2)]; });
console.log('chat scrolls as one column:', sc[0], '| no clipped message:', sc[1] && clip === 0);
console.log('errors:', errs.length ? errs : 'none'); await b.close();
