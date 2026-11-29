// Thin provider adapters. The browser keeps the conversation in a neutral format;
// this module translates it for the configured model provider and back.
// The API key stays on the server.

const DEFAULT_MODELS = 'gemini-3.5-flash,gemini-3.6-flash,gemini-flash-lite-latest';
const clean = (schema) => {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(clean);
  const o = {};
  for (const [k, v] of Object.entries(schema)) o[k] = clean(v);
  return o;
};

function toGemini(messages) {
  const contents = [];
  for (const m of messages) {
    if (m.role === 'user') contents.push({ role: 'user', parts: [{ text: m.text }] });
    else if (m.role === 'assistant') {
      if (m.raw?.provider === 'gemini' && m.raw.content?.parts?.length) contents.push({ role: 'model', parts: m.raw.content.parts });
      else {
        const parts = [];
        if (m.text) parts.push({ text: m.text });
        for (const c of m.toolCalls || []) parts.push({ functionCall: { name: c.name, args: c.args || {} } });
        if (parts.length) contents.push({ role: 'model', parts });
      }
    } else if (m.role === 'tool') {
      contents.push({ role: 'user', parts: m.results.map((r) => ({ functionResponse: { name: r.name, response: { result: r.result } } })) });
    }
  }
  return contents;
}

async function callGemini({ system, messages, tools, maxTokens = 2000 }) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const models = (process.env.GEMINI_MODEL || DEFAULT_MODELS).split(',').map((s) => s.trim()).filter(Boolean);
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: toGemini(messages),
    generationConfig: { temperature: 0.2, maxOutputTokens: maxTokens * 2 },
  };
  if (tools?.length) body.tools = [{ functionDeclarations: tools.map((t) => { const d = { name: t.name, description: t.description }; if (t.parameters && Object.keys(t.parameters.properties || {}).length) d.parameters = clean(t.parameters); return d; }) }];
  let lastErr;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let res; let text;
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(Number(process.env.LLM_TIMEOUT_MS) || 18000) });
        text = await res.text();
      } catch (e) { lastErr = new Error(`Gemini ${model} did not respond in time (${e.name}).`); lastErr.status = 504; break; }
      if (res.ok) {
        const data = JSON.parse(text);
        const cand = data.candidates?.[0];
        const parts = cand?.content?.parts || [];
        const out = { text: parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(''), toolCalls: [], raw: { provider: 'gemini', content: { role: 'model', parts } }, model };
        parts.forEach((p, i) => { if (p.functionCall) out.toolCalls.push({ id: `${Date.now()}_${i}`, name: p.functionCall.name, args: p.functionCall.args || {} }); });
        if (!out.text && !out.toolCalls.length) {
          lastErr = new Error(`The model returned an empty answer (${cand?.finishReason || data.promptFeedback?.blockReason || 'no content'}).`);
          continue; // retry once, then next model
        }
        return out;
      }
      lastErr = new Error(`Gemini ${model} error ${res.status}: ${text.slice(0, 400)}`);
      lastErr.status = res.status;
      if (res.status === 503 || res.status === 500) { await new Promise((r) => setTimeout(r, 1200)); continue; }
      break; // 404 / 429 / 400: try next model
    }
    if (lastErr?.status === 400 || lastErr?.status === 401 || lastErr?.status === 403) break;
  }
  throw lastErr;
}

function toAnthropic(messages) {
  const out = [];
  for (const m of messages) {
    if (m.role === 'user') out.push({ role: 'user', content: m.text });
    else if (m.role === 'assistant') {
      if (m.raw?.provider === 'anthropic') out.push({ role: 'assistant', content: m.raw.content });
      else {
        const c = []; if (m.text) c.push({ type: 'text', text: m.text });
        for (const t of m.toolCalls || []) c.push({ type: 'tool_use', id: t.id, name: t.name, input: t.args || {} });
        if (c.length) out.push({ role: 'assistant', content: c });
      }
    } else if (m.role === 'tool') out.push({ role: 'user', content: m.results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: JSON.stringify(r.result) })) });
  }
  return out;
}

async function callAnthropic({ system, messages, tools, maxTokens = 2000 }) {
  const models = (process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5,claude-haiku-4-5').split(',').map((x) => x.trim()).filter(Boolean);
  let data; let lastErr;
  // Cache the conversation so far as well as the system prompt: follow-up lookups re-read it at the cached rate.
  const msgs = toAnthropic(messages); const lm = msgs[msgs.length - 1]; const cc = { cache_control: { type: 'ephemeral' } };
  if (lm && typeof lm.content === 'string') lm.content = [{ type: 'text', text: lm.content, ...cc }];
  else if (lm?.content?.length) lm.content = lm.content.map((blk, i) => (i === lm.content.length - 1 ? { ...blk, ...cc } : blk));
  const deadline = Date.now() + 50000; // the serverless function is cut off at 60 seconds
  for (const model of models) {
    if (Date.now() > deadline - 6000) break;
    const body = { model, max_tokens: maxTokens, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], messages: msgs };
    if (tools?.length) body.tools = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters || { type: 'object', properties: {} } }));
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body), signal: AbortSignal.timeout(Math.max(5000, Math.min(Number(process.env.LLM_TIMEOUT_MS) || 30000, deadline - Date.now()))) });
      const text = await res.text();
      if (res.ok) { data = JSON.parse(text); break; }
      lastErr = new Error(`Anthropic ${model} error ${res.status}: ${text.slice(0, 400)}`); lastErr.status = res.status;
      if (res.status === 401 || res.status === 403) break;
    } catch (e) { lastErr = new Error(`Anthropic ${model} did not respond in time (${e.name}).`); lastErr.status = 504; }
  }
  if (!data) throw lastErr;
  return {
    text: data.content.filter((b) => b.type === 'text').map((b) => b.text).join(''),
    toolCalls: data.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input })),
    raw: { provider: 'anthropic', content: data.content }, model: data.model,
  };
}

// Scripted stand-in used only by automated UI tests (MOCK_LLM=1). Never used in production.
function callMock({ messages }) {
  const last = messages[messages.length - 1];
  if (last.role === 'tool') {
    const r = last.results[0];
    if (r.name === 'explain_change') return { text: `MOCK: ${r.result?.concentration || r.result?.error}`, toolCalls: [], raw: null };
    if (r.name === 'fill_form') return { text: 'MOCK: the form is open.', toolCalls: [], raw: null };
    if (r.name === 'show_in_app') return { text: 'MOCK: opened Decide.', toolCalls: [], raw: null };
    if (r.name === 'set_fields') return { text: r.result?.fields === 2 && messages.some((m) => /silent trend/i.test(m.text || '')) ? '' : 'MOCK: typed the values.', toolCalls: [], raw: null };
    if (r.name === 'propose_plan') return { text: 'MOCK: the plan card is waiting for your confirmation.', toolCalls: [], raw: null };
    if (r.name === 'propose_task') return { text: 'MOCK: I have proposed the task. It is waiting for your confirmation.', toolCalls: [], raw: null };
    const v = r.result?.totals?.visitors;
    return { text: `MOCK: verified visitors = ${v}`, toolCalls: [], raw: null };
  }
  if (/\[App: you have not answered yet/.test(last.text)) return { text: '', toolCalls: [], raw: null };
  if (/silent trend/i.test(last.text)) return { text: '', toolCalls: [{ id: 'm10', name: 'set_fields', args: { tab: 'diagnose', section: 'Trend', fields: [{ label: 'Metric', value: 'Clicks' }, { label: 'Campaign', value: 'Paid Social' }] } }], raw: null };
  if (/dummy values/i.test(last.text)) return { text: '', toolCalls: [{ id: 'm8', name: 'set_fields', args: { tab: 'overview', section: 'Metric tree', fields: [{ label: 'Target attendees', value: '3000' }, { label: 'Show rate %', value: '80' }] } }], raw: null };
  if (/drivers of/i.test(last.text)) return { text: '', toolCalls: [{ id: 'm9', name: 'show_in_app', args: { stops: [{ tab: 'campaigns', section: 'Campaign performance', row: 'Paid Social', value: '₹93,000', note: 'Paid Social is the largest spend.' }, { tab: 'overview', section: 'Spend vs approved budget', note: 'Total spend against the budget.' }] } }], raw: null };
  if (/slow answer/i.test(last.text)) { const t = Date.now(); while (Date.now() - t < 4000) { /* test-only delay */ } return { text: 'MOCK: slow answer done', toolCalls: [], raw: null }; }
  if (/^why did/i.test(last.text)) return { text: '', toolCalls: [{ id: 'm7', name: 'explain_change', args: { metric: 'registrations', start: '2025-03-01', end: '2025-03-10' } }], raw: null };
  if (/fill in a campaign/i.test(last.text)) return { text: '', toolCalls: [{ id: 'm5', name: 'fill_form', args: { form: 'campaign', fields: { campaign_name: 'Mock campaign', channel: 'email', budget_inr: 5000 } } }], raw: null };
  if (/^track /i.test(last.text)) return { text: '', toolCalls: [{ id: 'm6', name: 'propose_plan', args: { title: 'Mock tracking', objective: 'Watch the numbers', summary: 'Mock', actions: [{ type: 'add_tracker', metric: 'registrations', target: 3000, label: 'Registrations' }, { type: 'set_target', unique_external_visitors_goal: 2100 }, { type: 'create_experiment', hypothesis: 'If we remind people, show rate rises', primary_metric: 'Show rate' }] } }], raw: null };
  if (/show me/i.test(last.text)) return { text: '', toolCalls: [{ id: 'm4', name: 'show_in_app', args: { tab: 'decide', section: 'Scale, fix or stop', row: 'Creator Partners' } }], raw: null };
  if (/strategy/i.test(last.text)) return { text: '', toolCalls: [{ id: 'm3', name: 'propose_plan', args: { title: 'Mock activation', objective: 'Mock objective', summary: 'Mock summary', success_metrics: ['Cost per attendee under 100'], risks: ['Mock risk'], actions: [{ type: 'update_campaign', campaign_id: 'C03', status: 'paused', budget_inr: 10000, rationale: 'mock' }, { type: 'create_campaign', campaign_name: 'Mock Hostel Push', channel: 'offline', owner_name: 'Meera Iyer', budget_inr: 20000 }, { type: 'create_task', title: 'Mock plan task', campaign_id: 'Mock Hostel Push', priority: 'high' }, { type: 'update_settings', settings: { minShowRate: 0.65 } }] } }], raw: null };
  if (/task/i.test(last.text)) return { text: '', toolCalls: [{ id: 'm2', name: 'propose_task', args: { title: 'Mock task from copilot', rationale: 'mock rationale', campaign_id: 'C02', priority: 'high' } }], raw: null };
  return { text: '', toolCalls: [{ id: 'm1', name: 'get_overview', args: {} }], raw: null };
}

export function providerName() {
  if (process.env.MOCK_LLM === '1') return 'mock';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) return 'gemini';
  return null;
}

export async function callModel(payload) {
  const p = providerName();
  if (p === 'mock') return callMock(payload);
  const hasGemini = !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  const started = Date.now();
  if (p === 'anthropic') {
    try { return await callAnthropic(payload); } catch (e) {
      // Fall back to Gemini only if the conversation holds no provider-specific tool turns yet.
      const mixed = payload.messages.some((m) => m.raw?.provider === 'anthropic');
      if (hasGemini && !mixed && Date.now() - started < 30000) return callGemini(payload);
      throw e;
    }
  }
  if (p === 'gemini') return callGemini(payload);
  const e = new Error('No AI key is configured on the server. Add GEMINI_API_KEY (free from Google AI Studio) to the environment variables and redeploy.');
  e.status = 503; throw e;
}

// Diagnostics for setup: which models the key can use and how fast a trivial call is. Never returns the key.
export async function diagnose(modelsParam, timeoutMs = 15000) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const out = { provider: providerName(), keyLength: key ? key.length : 0, anthropicKey: !!process.env.ANTHROPIC_API_KEY, region: process.env.VERCEL_REGION || null };
  if (!key) return out;
  try {
    const t0 = Date.now();
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000) });
    const j = await r.json(); out.listStatus = r.status; out.listMs = Date.now() - t0;
    out.models = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace('models/', ''));
    if (j.error) out.listError = j.error.message;
  } catch (e) { out.listError = String(e); }
  for (const model of (modelsParam || process.env.GEMINI_MODEL || DEFAULT_MODELS).split(',')) {
    const t0 = Date.now();
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model.trim()}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with the word ok.' }] }] }), signal: AbortSignal.timeout(timeoutMs) });
      const t = await r.text(); (out.tests ||= []).push({ model, status: r.status, ms: Date.now() - t0, body: t.slice(0, 300) });
    } catch (e) { (out.tests ||= []).push({ model, error: String(e), ms: Date.now() - t0 }); }
  }
  return out;
}
