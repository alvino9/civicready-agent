import { page } from "./site-actions.js";

const els = {
  services: document.querySelector("#services"),
  checklist: document.querySelector("#checklist"),
  plan: document.querySelector("#plan"),
  status: document.querySelector("#status"),
  householdForm: document.querySelector("#household-form"),
  searchForm: document.querySelector("#search-form")
};

function text(value) {
  return String(value ?? "");
}

function render() {
  const state = page.getState();
  els.status.textContent = `${state.site.city} sample dataset · Household ${state.householdSize} · ${state.neighborhood} · Page version ${state.version}`;
  els.services.innerHTML = state.services.map((service) => `
    <article class="card">
      <h3>${text(service.name)}</h3>
      <p><strong>${text(service.category)}</strong> · ${text(service.neighborhood)}</p>
      <p>${text(service.address)}<br>${text(service.hours)}</p>
      <p>${service.features.map(text).join(" · ")}</p>
      <button type="button" data-select-service="${text(service.id)}">Select for plan</button>
    </article>`).join("");
  els.checklist.innerHTML = state.goBagItems.map((item) => {
    const line = state.checklist.find((entry) => entry.id === item.id);
    return `<li><span>${text(item.name)}${item.essential ? " (essential)" : ""}</span><strong>${line?.quantity ?? 0}</strong><button type="button" data-add-item="${text(item.id)}">Add</button></li>`;
  }).join("");
  const missing = state.missingEssentials.length ? `Missing essentials: ${state.missingEssentials.join(", ")}` : "All essentials are in the checklist.";
  const selected = state.selectedServices.length ? state.selectedServices.map((s) => s.name).join(", ") : "No service selected yet.";
  els.plan.innerHTML = state.plan
    ? `<h3>Plan ${text(state.plan.id)}</h3><p>${text(state.plan.note)}</p><p><strong>Services:</strong> ${state.plan.selectedServices.map((s) => text(s.name)).join(", ")}</p><button type="button" onclick="window.print()">Print plan</button>`
    : `<p>${missing}</p><p><strong>Selected services:</strong> ${selected}</p>`;
}

document.addEventListener("click", (event) => {
  const add = event.target.closest("[data-add-item]");
  if (add) {
    page.addToGoBag({ itemId: add.dataset.addItem, quantity: 1 });
    render();
    return;
  }
  const select = event.target.closest("[data-select-service]");
  if (select) {
    const current = page.getState().selectedServices.map((s) => s.id);
    page.selectServices({ serviceIds: [...new Set([...current, select.dataset.selectService])] });
    render();
  }
});

els.householdForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(els.householdForm);
  page.setHousehold({
    householdSize: Number(data.get("householdSize")),
    neighborhood: String(data.get("neighborhood") || "Riverside"),
    needs: String(data.get("needs") || "water,shelter").split(",").map((s) => s.trim()).filter(Boolean)
  });
  render();
});

els.searchForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(els.searchForm);
  const result = page.searchServices({ query: String(data.get("query") || ""), category: String(data.get("category") || "") });
  els.services.innerHTML = result.services.map((service) => `<article class="card"><h3>${text(service.name)}</h3><p>${text(service.category)} · ${text(service.neighborhood)}</p><p>${text(service.address)}<br>${text(service.hours)}</p></article>`).join("") || "<p>No matching listed service.</p>";
});

window.addEventListener("civicready:state-changed", render);
render();
window.CivicReadyPage = page;
export { page };
