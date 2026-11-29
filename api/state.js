import { loadState, saveState, storeMode } from '../lib/store.js';

export default async function handler(req, res) {
  try {
    const mode = storeMode();
    if (req.method === 'GET') {
      if (mode === 'none') return res.status(200).json({ configured: false });
      return res.status(200).json({ configured: true, mode, state: await loadState() });
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      if (mode === 'none') return res.status(200).json({ configured: false });
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const current = await loadState();
      // Optimistic concurrency: refuse to overwrite a newer version from another browser.
      if (current && body.baseVersion != null && current.version != null && current.version !== body.baseVersion) return res.status(409).json({ configured: true, conflict: true, state: current });
      await saveState(body.state);
      return res.status(200).json({ configured: true, saved: true, version: body.state?.version });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: e.message || String(e) });
  }
}
