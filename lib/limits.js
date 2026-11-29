// Safety checks for the copilot endpoint. There are no usage quotas: these only stop requests
// that would fail or misuse the endpoint (oversized input, runaway lookup loops, foreign tools).
const num = (k, d) => { const v = Number(process.env[k]); return Number.isFinite(v) && v > 0 ? v : d; };
export const limits = () => ({
  lookupsPerQuestion: 10,                        // model round trips for one question
  questionChars: num('CHAT_QUESTION_CHARS', 2000),
  requestChars: num('CHAT_REQUEST_CHARS', 300000),
  answerTokens: num('CHAT_ANSWER_TOKENS', 4000),
});

const refuse = (code, message, status = 429) => ({ ok: false, status, code, message });
const TOOLS = new Set(['get_overview', 'get_campaign_performance', 'get_time_series', 'query_data', 'describe_data', 'run_scenario', 'calculate', 'get_tasks', 'propose_task', 'propose_task_update', 'propose_campaign_change', 'propose_plan', 'show_in_app', 'start_tour', 'experiment_math', 'fill_form', 'get_trackers', 'explain_change', 'set_fields']);

// Checks one /api/chat request. Returns { ok: true } or { ok: false, status, code, message }.
export async function checkRequest(req, body, rawLength) {
  const L = limits();
  const { messages, tools } = body;
  const last = messages[messages.length - 1];
  if (rawLength > L.requestChars) return refuse('conversation_too_long', 'This conversation has grown too long for the demo. Start a new chat to continue.', 413);
  if ((tools || []).length > TOOLS.size || (tools || []).some((t) => !TOOLS.has(t?.name))) return refuse('not_allowed', 'This endpoint only serves the copilot in this app.', 400);
  if (last?.role === 'user' && String(last.text || '').length > L.questionChars + 600) return refuse('question_too_long', `Please keep a question under ${L.questionChars.toLocaleString('en-IN')} characters.`, 413);
  let rounds = 0; for (let i = messages.length - 1; i >= 0 && messages[i].role !== 'user'; i--) if (messages[i].role === 'tool') rounds++;
  if (rounds > L.lookupsPerQuestion) return refuse('too_many_lookups', 'That question needed too many data lookups. Please ask a narrower one.');

  return { ok: true };
}
