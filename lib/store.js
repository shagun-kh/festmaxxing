// Shared persistence for tasks, campaign edits, data edits and settings.
// Uses Upstash Redis (REST) when configured (one-click on Vercel), a JSON file
// when self-hosted with the bundled Node server, otherwise reports "not configured"
// and the browser falls back to its own local storage.
import fs from 'fs';
import path from 'path';

const KEY = process.env.STATE_KEY || 'growth-center-state-v1';
const url = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const file = () => process.env.STATE_FILE;

export function storeMode() { return url() && token() ? 'redis' : file() ? 'file' : 'none'; }

async function redis(cmd) {
  const res = await fetch(url(), { method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd) });
  if (!res.ok) throw new Error(`Storage error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).result;
}

export async function loadState() {
  const mode = storeMode();
  if (mode === 'redis') { const v = await redis(['GET', KEY]); return v ? JSON.parse(v) : null; }
  if (mode === 'file') { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return null; } }
  return null;
}

export async function saveState(state) {
  const mode = storeMode();
  if (mode === 'redis') { await redis(['SET', KEY, JSON.stringify(state)]); return true; }
  if (mode === 'file') { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(state)); return true; }
  return false;
}
