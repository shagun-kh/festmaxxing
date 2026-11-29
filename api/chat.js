import { callModel, providerName, diagnose } from '../lib/llm.js';
import { checkRequest, limits } from '../lib/limits.js';

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  if (req.method === 'GET' && process.env.CHAT_DIAG === '1' && (req.query?.diag || /diag=1/.test(req.url || ''))) return res.status(200).json(await diagnose(req.query?.models, Number(req.query?.timeout) || 15000));
  if (req.method === 'GET') return res.status(200).json({ provider: providerName(), limits: limits() });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { system, messages, tools } = body;
    if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: 'messages required' });
    const gate = await checkRequest(req, body, JSON.stringify(body).length);
    if (!gate.ok) return res.status(gate.status).json({ error: gate.message, limit: gate.code });
    const out = await callModel({ system: String(system || ''), messages, tools: tools || [], maxTokens: limits().answerTokens });
    if (gate.remaining != null) out.remaining = gate.remaining;
    return res.status(200).json(out);
  } catch (e) {
    return res.status(e.status && e.status >= 400 ? e.status : 500).json({ error: e.message || String(e) });
  }
}
