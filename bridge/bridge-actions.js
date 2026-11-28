import { createStore } from "../core.mjs";

const store = createStore();
const allowedOrigins = new Set([window.location.origin]);

window.addEventListener("message", async (event) => {
  if (!allowedOrigins.has(event.origin)) {
    event.source?.postMessage({ type: "civicready-bridge-result", ok: false, reason: "Origin is not allowed by this static bridge." }, event.origin);
    return;
  }
  const data = event.data ?? {};
  if (data.type !== "civicready-bridge-call" || data.action !== "get_site_state") {
    event.source?.postMessage({ type: "civicready-bridge-result", ok: false, reason: "Only get_site_state is shared through this bridge." }, event.origin);
    return;
  }
  event.source?.postMessage({ type: "civicready-bridge-result", ok: true, result: store.page.getState() }, event.origin);
});
