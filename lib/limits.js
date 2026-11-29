// Usage guardrails for the copilot. This is a public demo with a paid model key behind it,
// so every visitor gets a generous daily allowance and the site as a whole has a ceiling.
// Counters live in Upstash Redis when it is configured (exact, shared by all server
// instances) and otherwise in this server instance's memory (best effort).
import crypto from 'crypto';

const num = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && v > 0 ? v : d; };
export const limits = () => ({
  visitorDaily: num('CHAT_VISITOR_DAILY', 500),   // questions per browser per day
  networkDaily: num('CHAT_NETWORK_DAILY', 1000), // questions per IP address per day; equal to the site cap so a shared office network is never blocked first
  siteDaily: num('CHAT_SITE_DAILY', 1000),        // questions from everyone per day
  burst: num('CHAT_VISITOR_HOURLY', 100),        // questions per browser per 60 minutes
  lookupsPerQuestion: 10,                        // model round trips for one question
  questionChars: num('CHAT_QUESTION_CHARS', 2000),
  requestChars: num('CHAT_REQUEST_CHARS', 300000),
  answerTokens: num('CHAT_ANSWER_TOKENS', 2000),
});

const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = new Map(); // key -> { n, exp }

async function pipeline(cmds) {
  const res = await fetch(`${url().replace(/\/$/, '')}/pipeline`, { method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`limit store ${res.status}`);
  return (await res.json()).map((r) => r.result);
}
async function read(keys) {
  if (url() && token()) { try { return (await pipeline([['MGET', ...keys]]))[0].map((v) => Number(v) || 0); } catch { /* fall through to memory */ } }
  const now = Date.now();
  return keys.map((k) => { const e = mem.get(k); return e && e.exp > now ? e.n : 0; });
}
async function bump(entries) { // [key, ttlSeconds]
  if (url() && token()) { try { await pipeline(entries.flatMap(([k, ttl]) => [['INCR', k], ['EXPIRE', k, ttl]])); return; } catch { /* fall through */ } }
  const now = Date.now();
  if (mem.size > 20000) for (const [k, e] of mem) if (e.exp <= now) mem.delete(k);
  for (const [k, ttl] of entries) { const e = mem.get(k); if (e && e.exp > now) e.n += 1; else mem.set(k, { n: 1, exp: now + ttl * 1000 }); }
}

const refuse = (code, message, status = 429) => ({ ok: false, status, code, message });
const TOOLS = new Set(['get_overview', 'get_campaign_performance', 'get_time_series', 'query_data', 'describe_data', 'run_scenario', 'calculate', 'get_tasks', 'propose_task', 'propose_task_update', 'propose_campaign_change']);

// Checks one /api/chat request. Returns { ok: true, remaining } or { ok: false, status, code, message }.
export async function checkRequest(req, body, rawLength) {
  const L = limits();
  const { messages, tools } = body;
  const last = messages[messages.length - 1];
  if (rawLength > L.requestChars) return refuse('conversation_too_long', 'This conversation has grown too long for the demo. Start a new chat to continue.', 413);
  if ((tools || []).length > TOOLS.size || (tools || []).some((t) => !TOOLS.has(t?.name))) return refuse('not_allowed', 'This endpoint only serves the copilot in this app.', 400);
  if (last?.role === 'user' && String(last.text || '').length > L.questionChars + 600) return refuse('question_too_long', `Please keep a question under ${L.questionChars.toLocaleString('en-IN')} characters.`, 413);
  let rounds = 0; for (let i = messages.length - 1; i >= 0 && messages[i].role !== 'user'; i--) if (messages[i].role === 'tool') rounds++;
  if (rounds > L.lookupsPerQuestion) return refuse('too_many_lookups', 'That question needed too many data lookups. Please ask a narrower one.');

  const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const cid = String(req.headers?.['x-client-id'] || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const h = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
  const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // the day changes at midnight IST
  const win = Math.floor(Date.now() / 3600e3);
  const kV = `gc:q:v:${day}:${h(`${ip}|${cid}`)}`; const kN = `gc:q:n:${day}:${h(ip)}`; const kS = `gc:q:s:${day}`; const kB = `gc:q:b:${win}:${h(`${ip}|${cid}`)}`;
  const kCN = `gc:c:n:${day}:${h(ip)}`; const kCS = `gc:c:s:${day}`; // raw model calls, a backstop against forged follow-up requests
  const [v, n, s, b, cn, cs] = await read([kV, kN, kS, kB, kCN, kCS]);
  const rest = 'It resets at midnight IST. The dashboards, uploads and edits keep working.';
  if (cn >= L.networkDaily * L.lookupsPerQuestion || cs >= L.siteDaily * 6) return refuse('site_daily', `The copilot has reached its daily limit for this demo. ${rest}`);
  if (last?.role !== 'user') { await bump([[kCN, 90000], [kCS, 90000]]); return { ok: true }; }
  if (v >= L.visitorDaily) return refuse('visitor_daily', `You have used today's ${L.visitorDaily} copilot questions for this demo. ${rest}`);
  if (n >= L.networkDaily) return refuse('network_daily', `Your network has used today's ${L.networkDaily} copilot questions for this demo. ${rest}`);
  if (s >= L.siteDaily) return refuse('site_daily', `The copilot has reached its daily limit for this demo. ${rest}`);
  if (b >= L.burst) return refuse('burst', `You have asked ${L.burst} copilot questions this hour, which is the hourly limit for this demo. Please try again in about ${Math.max(1, Math.ceil(((win + 1) * 3600e3 - Date.now()) / 60e3))} minutes.`);
  await bump([[kV, 90000], [kN, 90000], [kS, 90000], [kB, 3700], [kCN, 90000], [kCS, 90000]]);
  return { ok: true, remaining: Math.min(L.visitorDaily - v, L.networkDaily - n, L.siteDaily - s) - 1 };
}
