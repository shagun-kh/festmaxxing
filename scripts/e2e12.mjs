// A response never ends as "(no answer)": a silent model is asked again, then the app states what it did.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(process.argv[2] || 'http://localhost:3000'); await p.waitForSelector('.story'); console.log('title:', await p.title());
await p.fill('.cp-in textarea', 'silent trend for clicks under paid social'); await p.press('.cp-in textarea', 'Enter'); await p.waitForSelector('.msg.bot', { timeout: 60000 });
console.log('answer:', (await p.locator('.msg.bot > div').first().innerText()).slice(0, 200)); await p.waitForTimeout(6000);
console.log('trend filters:', await p.locator('.content select').evaluateAll((els) => els.map((e) => e.selectedOptions[0]?.textContent)));
console.log('errors:', errs.length ? errs : 'none'); await b.close();
