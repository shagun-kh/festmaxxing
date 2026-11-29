import { callModel, providerName, diagnose } from '../lib/llm.js';
import { checkRequest, limits } from '../lib/limits.js';
import { sameOrigin } from '../lib/guard.js';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  if (req.method === 'GET' && process.env.CHAT_DIAG === '1' && (req.query?.diag || /diag=1/.test(req.url || ''))) return res.status(200).json(await diagnose(req.query?.models, Number(req.query?.timeout) || 15000));
  if (req.method === 'GET') return res.status(200).json({ provider: providerName(), limits: limits() });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'This endpoint only serves the copilot in this app.' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { system, messages, tools } = body;
    if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: 'messages required' });
    // Only this app's own conversation format and system prompt are accepted, so the key cannot be used as a general chatbot.
    const okMsg = (m) => m && typeof m === 'object' && (m.role === 'user' ? typeof m.text === 'string' : m.role === 'assistant' ? true : m.role === 'tool' && Array.isArray(m.results));
    if (messages.length > 400 || !messages.every(okMsg) || (tools != null && !Array.isArray(tools))) return res.status(400).json({ error: 'Malformed request.' });
    if (typeof system !== 'string' || !system.startsWith('You are the Growth Analyst & Copilot embedded in') || system.length > 60000) return res.status(400).json({ error: 'This endpoint only serves the copilot in this app.' });
    const gate = await checkRequest(req, body, JSON.stringify(body).length);
    if (!gate.ok) return res.status(gate.status).json({ error: gate.message, limit: gate.code });
    const out = await callModel({ system: String(system || ''), messages, tools: tools || [], maxTokens: limits().answerTokens });
    if (gate.remaining != null) out.remaining = gate.remaining;
    return res.status(200).json(out);
  } catch (e) {
    if (e instanceof SyntaxError) return res.status(400).json({ error: 'Malformed request.' });
    return res.status(e.status && e.status >= 400 ? e.status : 500).json({ error: e.message || String(e) });
  }
}
