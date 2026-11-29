// Agentic Copilot: capabilities panel, chat history (reopen, survive refresh, delete) and the tidy ribbon.
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(process.argv[2] || 'http://localhost:3000'); await p.waitForSelector('.story');
console.log('name:', await p.textContent('.cp-h b'), '| capabilities:', await p.locator('.caps button').count(), '| ribbon one row:', await p.evaluate(() => document.querySelector('.top').offsetHeight < 70), '| no Growth center label:', !(await p.textContent('.top')).includes('Growth center'));
await p.click('.caps button:has-text("Why did registrations dip")'); await p.waitForSelector('.msg.bot'); console.log('capability ran:', (await p.textContent('.msg.user')).slice(0, 40));
await p.click('.cp-h .btn:text-is("New chat")'); await p.fill('.cp-in textarea', 'second chat question'); await p.press('.cp-in textarea', 'Enter'); await p.waitForSelector('.msg.bot');
await p.click('.hist-btn'); console.log('history entries:', await p.locator('.hist-i').count(), '|', await p.locator('.hist-o b').allTextContents());
await p.click('.hist-o:has-text("Why did")'); console.log('reopened:', (await p.textContent('.msg.user')).slice(0, 30), '| answers:', await p.locator('.msg.bot').count());
await p.reload(); await p.waitForSelector('.story'); await p.click('.hist-btn'); console.log('history after refresh:', await p.locator('.hist-i').count());
await p.click('.hist-i >> nth=1 >> .btn'); console.log('after delete:', await p.locator('.hist-i').count());
console.log('errors:', errs.length ? errs : 'none'); await b.close();
