import { actions, page } from "./site-actions.js";
import { createRuntime } from "./runtime/agent-runtime.js";

const SETTINGS_KEY = "civicready-byok-settings";
const chatLog = document.querySelector("#chat-log");
const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const settingsForm = document.querySelector("#settings-form");
const dialog = document.querySelector("#confirm-dialog");
const dialogText = document.querySelector("#confirm-text");
const dialogYes = document.querySelector("#confirm-yes");
const dialogNo = document.querySelector("#confirm-no");
let runtime = null;
let pendingConfirm = null;

function addMessage(role, text) {
  const item = document.createElement("div");
  item.className = `message ${role}`;
  item.textContent = text;
  chatLog.append(item);
  item.scrollIntoView({ block: "nearest" });
}

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function confirmAction({ action, args }) {
  return new Promise((resolve) => {
    pendingConfirm = resolve;
    dialogText.textContent = `Run ${action.name} (${action.effect}) with ${JSON.stringify(args)}?`;
    dialog.showModal();
  });
}

dialogYes?.addEventListener("click", () => {
  dialog.close();
  pendingConfirm?.(true);
  pendingConfirm = null;
});
dialogNo?.addEventListener("click", () => {
  dialog.close();
  pendingConfirm?.(false);
  pendingConfirm = null;
});

async function boot() {
  const [manifest, network] = await Promise.all([
    fetch("./agent-manifest.json", { credentials: "omit" }).then((r) => r.json()),
    fetch("./civic_ready.network.json", { credentials: "omit" }).then((r) => r.json())
  ]);
  runtime = createRuntime({
    manifest,
    network,
    actions,
    confirmAction,
    consentToPeer: async ({ origin, purpose }) => window.confirm(`${purpose} from ${origin}?`)
  });
  const settings = loadSettings();
  if (settingsForm) {
    settingsForm.elements.baseUrl.value = settings.baseUrl || manifest.llm_router.base_url;
    settingsForm.elements.model.value = settings.model || network.llm_config.model_name;
    settingsForm.elements.apiKey.value = settings.apiKey || "";
  }
  addMessage("assistant", "Ask me to find water or shelter near Riverside, or build a go-bag checklist for three people. Without an API key, I use local demo mode with the same site actions.");
}

settingsForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(settingsForm);
  saveSettings({
    baseUrl: String(data.get("baseUrl") || ""),
    model: String(data.get("model") || ""),
    apiKey: String(data.get("apiKey") || "")
  });
  addMessage("assistant", "AI model settings saved in this browser. Your key is sent only to the router you selected.");
});

document.querySelector("#delete-settings")?.addEventListener("click", () => {
  localStorage.removeItem(SETTINGS_KEY);
  settingsForm?.reset();
  addMessage("assistant", "Saved AI model settings deleted from this browser.");
});

chatForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const request = chatInput.value.trim();
  if (!request || !runtime) return;
  chatInput.value = "";
  addMessage("user", request);
  const result = await runtime.run(request, loadSettings(), { localFallback: true });
  addMessage("assistant", result.text ?? result.error ?? "I could not complete that request.");
  window.dispatchEvent(new CustomEvent("civicready:state-changed"));
});

document.querySelector("#finalize-plan")?.addEventListener("click", async () => {
  if (!runtime) return;
  const result = await runtime.run("Finalize my readiness plan", loadSettings(), { localFallback: true });
  addMessage("assistant", result.text ?? result.error ?? "I could not finalize the plan.");
  window.dispatchEvent(new CustomEvent("civicready:state-changed"));
});

window.addEventListener("civicready:state-changed", () => {
  const state = page.getState();
  const status = document.querySelector("#status");
  if (status) status.textContent = `${state.site.city} sample dataset · Household ${state.householdSize} · ${state.neighborhood} · Page version ${state.version}`;
});

boot().catch((error) => {
  addMessage("assistant", `Assistant failed to start: ${error.message}. The page controls still work.`);
});
