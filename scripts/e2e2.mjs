import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 950 } });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
p.on('dialog', (d) => d.accept());
await p.goto('http://localhost:3000'); await p.waitForSelector('.tiles');
const tile = async () => (await p.textContent('.tiles .tile')).slice(0, 60);
console.log('orig', await tile());
await p.click('.tab:text-is("Data")'); await p.setInputFiles('input[type=file]', '/tmp/claude-0/-home-user/63acad5d-d239-5445-9965-23927cf6c9b2/scratchpad/changed.xlsx'); await p.waitForTimeout(1500);
await p.click('.tab:text-is("Overview")'); console.log('uploaded', await tile());
await p.reload(); await p.waitForSelector('.tiles'); console.log('after reload', await tile(), '|', await p.textContent('.side-box.brand small'));
// edit a target record
await p.click('.tab:text-is("Data")'); await p.click('.tbl tbody tr:nth-child(2) .btn:text-is("Edit")');
const inp = p.locator('.modal .field:has-text("unique_external_visitors_goal") input'); await inp.fill('1900'); await p.click('.modal .btn.primary'); await p.waitForTimeout(300);
await p.click('.tab:text-is("Overview")'); console.log('target edited', await tile());
// log daily spend
await p.click('.tab:text-is("Manage")'); await p.click('.btn:text-is("Log daily results")'); await p.fill('.modal .field:has-text("Spend") input', '50000'); await p.click('.modal .btn.primary'); await p.waitForTimeout(300);
await p.click('.tab:text-is("Overview")'); console.log('spend tile', (await p.textContent('.tiles .tile:nth-child(4)')).slice(0, 70));
await p.screenshot({ path: '/tmp/shots/5-manage.png' });
await p.click('.tab:text-is("Data")'); await p.click('.btn:text-is("Switch back to the original dataset")'); await p.waitForTimeout(1500); await p.click('.tab:text-is("Overview")'); console.log('original again', await tile());
await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/shots/6-mobile.png' });
console.log(errs.length ? errs.join('\n') : 'no errors'); await b.close();
