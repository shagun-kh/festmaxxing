import { loadState, saveState, storeMode } from '../lib/store.js';
import { sameOrigin } from '../lib/guard.js';

const MAX_STATE_CHARS = 2_000_000;
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
// The saved state has a fixed shape; anything else is refused.
const validState = (s) => isObj(s) && Array.isArray(s.tasks) && s.tasks.length <= 2000 && isObj(s.overlays) && isObj(s.settings) && (s.log == null || Array.isArray(s.log)) && (s.briefs == null || Array.isArray(s.briefs)) && (s.experiments == null || Array.isArray(s.experiments)) && (s.trackers == null || Array.isArray(s.trackers)) && Object.keys(s).every((k) => ['version', 'tasks', 'overlays', 'settings', 'log', 'briefs', 'experiments', 'trackers'].includes(k));

export default async function handler(req, res) {
  try {
    const mode = storeMode();
    if (req.method === 'GET') {
      if (mode === 'none') return res.status(200).json({ configured: false });
      return res.status(200).json({ configured: true, mode, state: await loadState() });
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      if (mode === 'none') return res.status(200).json({ configured: false });
      if (!sameOrigin(req)) return res.status(403).json({ error: 'Cross-site requests are not allowed.' });
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      if (!validState(body.state) || JSON.stringify(body.state).length > MAX_STATE_CHARS) return res.status(400).json({ error: 'The saved state is malformed or too large.' });
      const current = await loadState();
      // Optimistic concurrency: refuse to overwrite a newer version from another browser.
      if (current && body.baseVersion != null && current.version != null && current.version !== body.baseVersion) return res.status(409).json({ configured: true, conflict: true, state: current });
      await saveState(body.state);
      return res.status(200).json({ configured: true, saved: true, version: body.state?.version });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    console.error('state error', e);
    return res.status(e instanceof SyntaxError ? 400 : 500).json({ error: e instanceof SyntaxError ? 'Malformed request.' : 'Could not read or save the shared state.' });
  }
}
