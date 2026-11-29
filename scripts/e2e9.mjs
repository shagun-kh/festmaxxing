// Root-cause tool: a "why did X change" question runs explain_change and names the campaigns behind the change.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(process.argv[2] || 'http://localhost:3000'); await p.waitForSelector('.story');
await p.fill('.cp-in textarea', 'Why did registrations drop in early March?'); await p.press('.cp-in textarea', 'Enter'); await p.waitForSelector('.msg.bot', { timeout: 120000 });
console.log('answer:', (await p.textContent('.msg.bot')).slice(0, 1800)); console.log('errors:', errs.length ? errs : 'none'); await b.close();
