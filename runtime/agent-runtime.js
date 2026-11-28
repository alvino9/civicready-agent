const DEFAULT_LIMITS = {
  maxSteps: 10,
  maxDepth: 2,
  maxToolCalls: 24,
  timeoutMs: 30000
};

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function expandInstructions(text, replacements = {}) {
  return String(text ?? "").replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => replacements[key] ?? match);
}

export function validateNetwork(network, frontMan) {
  const errors = [];
  if (!isObject(network)) errors.push("Network definition must be an object.");
  const tools = network?.tools;
  if (!Array.isArray(tools) || tools.length === 0) errors.push("Network must contain a non-empty tools array.");
  const names = new Set();
  for (const agent of tools ?? []) {
    if (!isObject(agent) || typeof agent.name !== "string" || !agent.name) {
      errors.push("Every agent must have a name.");
      continue;
    }
    if (names.has(agent.name)) errors.push(`Duplicate agent name: ${agent.name}`);
    names.add(agent.name);
    if (!isObject(agent.function) || typeof agent.function.description !== "string") {
      errors.push(`Agent ${agent.name} must have function.description.`);
    }
    const params = agent.function?.parameters;
    if (!isObject(params) || params.type !== "object" || !isObject(params.properties)) {
      errors.push(`Agent ${agent.name} must declare object invocation parameters.`);
    }
    if (typeof agent.instructions !== "string" || agent.instructions.trim().length < 20) {
      errors.push(`Agent ${agent.name} must have instructions.`);
    }
  }
  if (!names.has(frontMan)) errors.push(`Front agent not found: ${frontMan}`);
  for (const agent of tools ?? []) {
    for (const ref of agent.tools ?? []) {
      if (typeof ref === "string") {
        if (/^https?:\/\//.test(ref)) continue;
        if (!names.has(ref)) errors.push(`Agent ${agent.name} references missing agent/tool: ${ref}`);
      } else if (isObject(ref) && typeof ref.url === "string") {
        continue;
      } else {
        errors.push(`Agent ${agent.name} has an unsupported tool reference.`);
      }
    }
  }
  if (network?.max_steps !== undefined && (!Number.isInteger(network.max_steps) || network.max_steps < 1 || network.max_steps > 20)) {
    errors.push("max_steps must be an integer from 1 to 20.");
  }
  return { ok: errors.length === 0, errors };
}

export function resolvePeerNetworkUrl(input) {
  const url = new URL(input);
  const parts = url.pathname.split("/").filter(Boolean);
  if (!parts.length) throw new Error("Peer network URL must end with a network name.");
  const name = decodeURIComponent(parts.pop());
  const basePath = `/${parts.join("/")}${parts.length ? "/" : ""}`;
  return { name, base: `${url.origin}${basePath}`, manifestUrl: `${url.origin}${basePath}agent-manifest.json` };
}

function validateArgs(schema, args) {
  if (!isObject(args)) return "Arguments must be an object.";
  for (const required of schema?.required ?? []) {
    if (!(required in args)) return `Missing required argument: ${required}`;
  }
  for (const [key, value] of Object.entries(args)) {
    const rule = schema?.properties?.[key];
    if (!rule) continue;
    if (rule.type === "integer" && !Number.isInteger(value)) return `${key} must be an integer.`;
    if (rule.type === "string" && typeof value !== "string") return `${key} must be a string.`;
    if (rule.type === "array" && !Array.isArray(value)) return `${key} must be an array.`;
    if (rule.minimum !== undefined && value < rule.minimum) return `${key} is below its minimum.`;
    if (rule.maximum !== undefined && value > rule.maximum) return `${key} is above its maximum.`;
    if (rule.enum && !rule.enum.includes(value)) return `${key} must be one of: ${rule.enum.join(", ")}`;
  }
  return null;
}

function toolDefinitions(network, actions, includeDelegation = true) {
  const defs = actions.map((action) => ({
    type: "function",
    function: {
      name: `website_${action.name}`,
      description: action.purpose,
      parameters: action.inputSchema
    }
  }));
  if (includeDelegation) {
    for (const agent of network.tools) {
      defs.push({
        type: "function",
        function: {
          name: agent.name,
          description: agent.function.description,
          parameters: agent.function.parameters
        }
      });
    }
  }
  return defs;
}

export function createRuntime({ manifest, network, actions, confirmAction, consentToPeer, fetchImpl = fetch, limits = {} }) {
  const frontMan = manifest.networks?.[0]?.front_man;
  const validation = validateNetwork(network, frontMan);
  if (!validation.ok) throw new Error(`Invalid agent network: ${validation.errors.join(" ")}`);
  const actionByName = new Map(actions.map((action) => [action.name, action]));
  const agentByName = new Map(network.tools.map((agent) => [agent.name, agent]));
  const replacements = network.commondefs?.replacement_strings ?? {};
  const maxSteps = Math.min(network.max_steps ?? DEFAULT_LIMITS.maxSteps, limits.maxSteps ?? DEFAULT_LIMITS.maxSteps);
  const maxDepth = limits.maxDepth ?? DEFAULT_LIMITS.maxDepth;
  const maxToolCalls = limits.maxToolCalls ?? DEFAULT_LIMITS.maxToolCalls;
  const trace = [];

  async function executeWebsiteTool(toolName, args, context) {
    const actionName = toolName.replace(/^website_/, "");
    const action = actionByName.get(actionName);
    if (!action) return { status: "failed", error: `Unknown website tool: ${toolName}` };
    const argError = validateArgs(action.inputSchema, args ?? {});
    if (argError) return { status: "failed", error: argError };
    if (context.toolCalls >= maxToolCalls) return { status: "failed", error: "Tool-call budget exceeded." };
    if ((action.effect === "write" || action.effect === "irreversible") && !context.autoApprove) {
      const approved = confirmAction ? await confirmAction({ action, args }) : false;
      if (!approved) {
        trace.push({ type: "action_cancelled", action: action.name });
        return { status: "cancelled", result: { ok: false, reason: "The visitor declined this action." } };
      }
    }
    context.toolCalls += 1;
    trace.push({ type: "action", action: action.name, effect: action.effect });
    try {
      const result = await action.handler(args ?? {});
      return { status: "succeeded", result };
    } catch (error) {
      return { status: "unknown", error: error instanceof Error ? error.message : String(error) };
    }
  }

  async function runModelAgent(agentName, request, settings, context) {
    const agent = agentByName.get(agentName);
    if (!agent) return { status: "failed", error: `Unknown agent: ${agentName}` };
    if (context.depth > maxDepth) return { status: "failed", error: "Agent composition depth exceeded." };
    const messages = [
      { role: "system", content: expandInstructions(agent.instructions, replacements) },
      { role: "user", content: request }
    ];
    const tools = toolDefinitions(network, actions, context.depth < maxDepth);
    for (let step = 0; step < maxSteps; step += 1) {
      const response = await callRouter(settings, messages, tools);
      const message = response.choices?.[0]?.message;
      if (!message) return { status: "failed", error: "The model router returned no message." };
      messages.push(message);
      const calls = message.tool_calls ?? [];
      if (!calls.length) return { status: "succeeded", text: message.content ?? "" };
      for (const call of calls) {
        const name = call.function?.name ?? "";
        let args = {};
        try { args = JSON.parse(call.function?.arguments || "{}"); } catch { args = {}; }
        let toolResult;
        if (name.startsWith("website_")) {
          toolResult = await executeWebsiteTool(name, args, context);
        } else if (agentByName.has(name)) {
          toolResult = await runModelAgent(name, String(args.request ?? request), settings, { ...context, depth: context.depth + 1 });
        } else {
          toolResult = { status: "failed", error: `Unsupported tool: ${name}` };
        }
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(toolResult) });
      }
    }
    return { status: "failed", error: "Agent step budget exceeded." };
  }

  async function callRouter(settings, messages, tools) {
    const base = String(settings.baseUrl || manifest.llm_router?.base_url || "").replace(/\/$/, "");
    if (!base) throw new Error("No LLM router is configured.");
    if (!settings.apiKey) throw new Error("Add an API key in AI model settings, or use local demo mode.");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limits.timeoutMs ?? DEFAULT_LIMITS.timeoutMs);
    try {
      const response = await fetchImpl(`${base}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.apiKey}` },
        body: JSON.stringify({ model: settings.model || network.llm_config?.model_name, messages, tools, tool_choice: "auto" }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`LLM router returned HTTP ${response.status}.`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function runLocal(request, context) {
    const text = String(request || "").toLowerCase();
    const stateResult = await executeWebsiteTool("website_get_site_state", {}, context);
    const state = stateResult.result;
    if (/(ambulance|dispatch|emergency|book.*bed|reserve|payment|pay\b)/.test(text)) {
      return { status: "succeeded", text: "I cannot dispatch emergency services, book or reserve services, or take payment. For an emergency, call 112. I can still help you find listed public services and build a readiness plan." };
    }
    const neighborhoods = [...new Set(state.services.map((s) => s.neighborhood))];
    const neighborhood = neighborhoods.find((n) => text.includes(n.toLowerCase())) ?? state.neighborhood;
    const sizeMatch = text.match(/\b([1-9]|1[0-9]|20)\b/);
    const wordSizes = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
    const wordSize = Object.entries(wordSizes).find(([word]) => new RegExp(`\\b${word}\\b`).test(text))?.[1];
    if (sizeMatch || wordSize || neighborhood !== state.neighborhood) {
      await executeWebsiteTool("website_set_household", { householdSize: Number(sizeMatch?.[1] ?? wordSize ?? state.householdSize), neighborhood }, context);
    }
    const categories = ["water", "shelter", "clinic", "charging", "food", "information"].filter((c) => text.includes(c) || (c === "water" && text.includes("drinking")));
    const wantsPlan = /(plan|go-bag|go bag|checklist|pack|complete|ready|finalize|print)/.test(text);
    const found = [];
    for (const category of categories.length ? categories : wantsPlan ? ["water", "shelter"] : []) {
      const result = await executeWebsiteTool("website_search_services", { category, neighborhood }, context);
      const services = result.result?.services?.length ? result.result.services : (await executeWebsiteTool("website_search_services", { category }, context)).result?.services ?? [];
      found.push(...services.slice(0, 2));
    }
    if (wantsPlan) {
      const fresh = (await executeWebsiteTool("website_get_site_state", {}, context)).result;
      const missing = fresh.missingEssentials ?? [];
      if (missing.length) {
        await executeWebsiteTool("website_set_checklist_quantities", { lines: missing.map((itemId) => ({ itemId, quantity: 1 })) }, context);
      }
      const serviceIds = [...new Set(found.map((s) => s.id))].slice(0, 4);
      if (serviceIds.length) await executeWebsiteTool("website_select_services", { serviceIds }, context);
      const check = await executeWebsiteTool("website_check_plan", {}, context);
      if (/(finalize|create|print)/.test(text) && check.result?.ready) {
        const final = await executeWebsiteTool("website_finalize_plan", { expectedVersion: check.result.version }, context);
        if (final.result?.ok) return { status: "succeeded", text: `Your local readiness plan is ready: ${final.result.plan.id}. It includes ${final.result.plan.checklist.length} checklist lines and ${final.result.plan.selectedServices.length} selected services. This does not dispatch help or reserve anything.` };
        return { status: "succeeded", text: `I could not finalize the plan: ${final.result?.reason ?? final.error ?? "unknown outcome"}` };
      }
      return { status: "succeeded", text: check.result?.ready ? "Your plan is complete. Ask me to finalize it and I will create the printable local plan after confirmation." : `Your plan is not complete yet: ${(check.result?.problems ?? []).join(" ")}` };
    }
    if (found.length) {
      const lines = found.slice(0, 4).map((s) => `${s.name} (${s.category}, ${s.neighborhood}, ${s.address}, ${s.hours})`);
      return { status: "succeeded", text: `I found these listed services: ${lines.join("; ")}. These are dataset facts, not a live guarantee during an incident.` };
    }
    return { status: "succeeded", text: "Ask me to find water, shelter, clinic, charging, food, or information services, or say: build a go-bag checklist for three people in Riverside." };
  }

  async function run(request, settings = {}, options = {}) {
    const context = { depth: 0, toolCalls: 0, autoApprove: Boolean(options.autoApprove) };
    if (settings.apiKey) {
      try {
        return await runModelAgent(frontMan, request, settings, context);
      } catch (error) {
        trace.push({ type: "model_error", message: error instanceof Error ? error.message : String(error) });
        if (!options.localFallback) return { status: "failed", error: error instanceof Error ? error.message : String(error) };
      }
    }
    return runLocal(request, context);
  }

  async function loadPeerNetwork(url) {
    const resolved = resolvePeerNetworkUrl(url);
    const approved = consentToPeer ? await consentToPeer({ origin: new URL(resolved.base).origin, purpose: `Load agent network ${resolved.name}` }) : false;
    if (!approved) return { status: "cancelled", error: "The visitor declined peer contact." };
    const manifestResponse = await fetchImpl(resolved.manifestUrl, { credentials: "omit" });
    if (!manifestResponse.ok) return { status: "failed", error: `Peer manifest returned HTTP ${manifestResponse.status}.` };
    const peerManifest = await manifestResponse.json();
    const entry = (peerManifest.networks ?? []).find((n) => n.name === resolved.name);
    if (!entry) return { status: "failed", error: "Peer manifest has no exact network match." };
    const definitionUrl = new URL(entry.hocon, resolved.base).toString();
    const definitionResponse = await fetchImpl(definitionUrl, { credentials: "omit" });
    if (!definitionResponse.ok) return { status: "failed", error: `Peer network returned HTTP ${definitionResponse.status}.` };
    const peerNetwork = await definitionResponse.json();
    const peerValidation = validateNetwork(peerNetwork, entry.front_man);
    if (!peerValidation.ok) return { status: "failed", error: peerValidation.errors.join(" ") };
    return { status: "succeeded", manifest: peerManifest, network: peerNetwork, entry };
  }

  return { run, loadPeerNetwork, trace, validation };
}
