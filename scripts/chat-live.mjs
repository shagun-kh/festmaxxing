// Runs real conversations against a deployed /api/chat using the same tool loop as the browser.
// usage: node scripts/chat-live.mjs <base-url> [xlsx] [as-of] -- "question 1" "follow-up 2" ...
import fs from 'fs';
import { parseWorkbook, dedupe } from '../src/engine/load.js';
import { executeTool, TOOL_DEFS, systemPrompt } from '../src/engine/tools.js';
const args = process.argv.slice(2); const sep = args.indexOf('--'); const [base, file = 'public/attendee-dataset.xlsx', asOf = '2025-04-20'] = args.slice(0, sep); const qs = args.slice(sep + 1);
const p = parseWorkbook(fs.readFileSync(file)); const d = dedupe(p.tables);
const proposals = []; const tasks = [];
const ctx = () => ({ tables: d.tables, asOf, settings: {}, tasks, fieldGuide: p.fieldGuide, readme: p.readme, dupes: d.dupes, datasetName: file, today: new Date().toISOString().slice(0, 10), show: (x) => console.log('  [screen]', JSON.stringify(x)), tour: () => console.log('  [tour started]'), propose: (x) => { proposals.push(x); return `P${proposals.length}`; } });
const convo = [];
for (const q of qs) {
  convo.push({ role: 'user', text: q }); console.log(`\n=== USER: ${q}`);
  for (let step = 0; step < 10; step++) {
    const t0 = Date.now();
    const res = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ system: systemPrompt(ctx()), messages: convo, tools: TOOL_DEFS }) });
    const out = await res.json(); if (out.error) { console.log('ERROR', out.error); process.exit(1); }
    convo.push({ role: 'assistant', text: out.text, toolCalls: out.toolCalls, raw: out.raw });
    if (!out.toolCalls?.length) { console.log(`--- BOT (${out.model}, ${Date.now() - t0}ms):\n${out.text}`); break; }
    const results = out.toolCalls.map((c) => { let r; try { r = executeTool(c.name, c.args || {}, ctx()); } catch (e) { r = { error: e.message }; } console.log(`  [tool ${Date.now() - t0}ms] ${c.name}(${JSON.stringify(c.args)})${r.error ? ' -> ERROR ' + r.error : ''}`); return { id: c.id, name: c.name, result: r }; });
    convo.push({ role: 'tool', results });
  }
}
if (proposals.length) console.log('\nPROPOSALS:', JSON.stringify(proposals, null, 1));
