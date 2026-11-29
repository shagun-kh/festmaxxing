// The copilot's voice: the browser's built-in speech synthesis, so there is no key and no cost.
// Off until the user turns it on (or starts the guided tour); the choice is remembered.
const KEY = 'gc-voice'; const listeners = new Set();
const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);
let on = false; try { on = localStorage.getItem(KEY) === '1'; } catch { /* private mode */ }

export const voiceSupported = () => !!synth();
export const voiceOn = () => on && !!synth();
export function setVoice(v) { on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignore */ } if (!on) synth()?.cancel(); listeners.forEach((f) => f(on)); }
export function onVoiceChange(f) { listeners.add(f); return () => listeners.delete(f); }
export function hush() { synth()?.cancel(); }

function pickVoice() {
  const vs = synth()?.getVoices() || []; const en = vs.filter((v) => /^en/i.test(v.lang));
  return en.find((v) => /en-IN/i.test(v.lang)) || en.find((v) => /Google|Natural|Samantha|Daniel/i.test(v.name)) || en[0] || null;
}
// Turns an answer into something pleasant to hear: no markdown, no tables, currency read as rupees.
export function speakable(text, max = 420) {
  let t = String(text || '').split('\n').filter((l) => !/^\s*\|/.test(l)).join(' ').replace(/[*_`#>]/g, '').replace(/₹\s?([\d,.]+)/g, '$1 rupees').replace(/\s+/g, ' ').trim();
  if (t.length > max) { const cut = t.slice(0, max); t = cut.slice(0, Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), 120) + 1); }
  return t;
}
// Speaks if the voice is on. Always resolves, after the speech ends or after a reading-time fallback.
export function speak(text, { queue = false } = {}) {
  const wait = Math.min(14000, 700 + String(text || '').length * 62);
  return new Promise((resolve) => {
    const s = synth(); if (!text) return resolve();
    if (!on || !s) return setTimeout(resolve, Math.min(wait, 2600));
    let done = false; const end = () => { if (!done) { done = true; resolve(); } };
    try { if (!queue) s.cancel(); const u = new SpeechSynthesisUtterance(text); const v = pickVoice(); if (v) u.voice = v; u.rate = 1.04; u.onend = end; u.onerror = end; s.speak(u); } catch { /* fall back to the timer */ }
    setTimeout(end, wait + 1500);
  });
}
