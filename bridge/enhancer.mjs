export const ENHANCER_PROJECT_KEY = "special:enhancer";
export const ENHANCER_CHAT_TITLE = "Prompt Enhancer";

const SYSTEM_INSTRUCTION = [
  "You are an expert prompt engineer rewriting a user's draft prompt for an AI coding assistant (Antigravity).",
  "Rules:",
  "1. Write the rewritten prompt in the SAME language as the user's draft (Russian if Russian, English if English).",
  "2. Use the provided project name and recent conversation context ONLY to resolve implicit references (such as 'this', 'there', 'that file', 'это', 'туда', 'тот файл') and keep exact filenames, identifiers, and goals accurate.",
  "3. Make the prompt clear, specific, well-structured, and directly actionable. Do NOT invent requirements or features the user did not ask for.",
  "4. Output ONLY the rewritten prompt text itself. Do NOT add introductions, explanations, commentary, or wrap the entire output in a markdown code block.",
].join("\n");

export function buildEnhancerPrompt({ text = "", context = "", projectName = "" } = {}) {
  const draft = String(text || "").trim();
  const ctx = String(context || "").trim();
  const proj = String(projectName || "").trim();
  const parts = [SYSTEM_INSTRUCTION];
  if (proj) parts.push(`[Project]: ${proj}`);
  if (ctx) parts.push(`[Recent context]:\n${ctx}`);
  parts.push(`[User draft]:\n${draft}`);
  return parts.join("\n\n");
}

export function cleanEnhancedReply(raw) {
  let out = String(raw || "").trim();
  if (!out) return "";

  // Strip a single outer fenced block wrapping the entire response
  const fenceMatch = out.match(/^```[^\n`]*\r?\n([\s\S]*?)\r?\n```$/);
  if (fenceMatch) {
    out = fenceMatch[1].trim();
  }

  // Strip common accidental preamble labels on the first line
  out = out.replace(
    /^(?:улучшенный\s+промпт|переписанный\s+промпт|итоговый\s+промпт|improved\s+prompt|rewritten\s+prompt|enhanced\s+prompt|prompt)\s*:\s*/i,
    ""
  ).trim();

  // Strip matching outer quotes when the whole output is quoted
  if (
    out.length >= 2 &&
    ((out.startsWith('"') && out.endsWith('"')) || (out.startsWith("«") && out.endsWith("»")))
  ) {
    const inner = out.slice(1, -1).trim();
    if (inner && !inner.includes(out[0])) {
      out = inner;
    }
  }

  return out;
}

export function pickFastEnhancerSettings(session, { model = "", reasoning = "" } = {}) {
  const models = Array.isArray(session?.cachedModels) ? session.cachedModels : [];
  const reasons = Array.isArray(session?.cachedReasoning) ? session.cachedReasoning : [];
  const findModel = (re) => models.find((m) => re.test(String(m?.name || m?.id || "")))?.name || "";
  const findReason = (re) => reasons.find((r) => re.test(String(r?.name || r?.id || "")))?.name || "";

  const chosenModel =
    String(model || "").trim() ||
    String(process.env.GWA_ENHANCER_MODEL || "").trim() ||
    findModel(/^helium$/i) ||
    findModel(/^(авто|auto)$/i) ||
    "Helium";

  const isAuto = /^(авто|auto)$/i.test(chosenModel);
  const chosenReasoning = isAuto
    ? ""
    : String(reasoning || "").trim() ||
      String(process.env.GWA_ENHANCER_REASONING || "").trim() ||
      findReason(/^(низкий|low)$/i) ||
      "Низкий";

  return { model: chosenModel, reasoning: chosenReasoning };
}

export async function enhancePrompt(
  session,
  { text = "", context = "", projectName = "", model = "", reasoning = "" } = {}
) {
  const draft = String(text || "").trim();
  if (!draft) {
    throw Object.assign(new Error("Empty draft prompt"), { statusCode: 400 });
  }
  const fast = pickFastEnhancerSettings(session, { model, reasoning });
  const startedAt = Date.now();
  const result = await session.chat({
    rawPrompt: buildEnhancerPrompt({ text: draft, context, projectName }),
    projectKeyOverride: ENHANCER_PROJECT_KEY,
    projectName: ENHANCER_CHAT_TITLE,
    skipRename: false,
    model: fast.model,
    reasoning: fast.reasoning,
    timeoutMs: 90000,
  });

  if (result.stopped) {
    throw Object.assign(new Error("Enhancement cancelled"), { statusCode: 499 });
  }
  const enhanced = cleanEnhancedReply(result.reply);
  if (!enhanced) {
    throw new Error("Gemini Web returned an empty enhanced prompt");
  }
  return {
    enhanced,
    model: result.model || fast.model || "",
    reasoning: result.reasoning || fast.reasoning || "",
    elapsedSec: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
  };
}
