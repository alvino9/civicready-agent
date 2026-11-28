export const SITE_FACTS = {
  siteName: "CivicReady Agent",
  city: "Arus City",
  datasetNote: "Sample civic dataset for the hackathon demo. Replace with a city's open data before production use.",
  emergencyNumber: "112",
  supported: [
    "Find public services in the site dataset",
    "Build a household go-bag checklist",
    "Check whether a readiness plan is complete",
    "Create a printable local readiness plan"
  ],
  notSupported: [
    "Dispatch emergency services",
    "Book transport, rooms, clinics, or shelters",
    "Take payment",
    "Guarantee that a listed service is open during a real incident"
  ]
};

export const SERVICES = [
  { id: "shelter-river-hall", name: "River Hall Shelter", category: "shelter", neighborhood: "North Bank", address: "12 Riverwalk Ave", hours: "24 hours during declared alerts", capacity: 180, features: ["step-free entry", "family area", "phone charging"], status: "listed" },
  { id: "clinic-north", name: "North Bank Clinic", category: "clinic", neighborhood: "North Bank", address: "44 Canal Street", hours: "07:00-21:00", capacity: 60, features: ["first aid", "wheelchair access"], status: "listed" },
  { id: "water-market", name: "Market Square Water Point", category: "water", neighborhood: "Old Market", address: "3 Market Square", hours: "06:00-22:00", capacity: 400, features: ["drinking water", "container filling"], status: "listed" },
  { id: "water-school", name: "Riverside School Water Point", category: "water", neighborhood: "Riverside", address: "9 School Lane", hours: "08:00-20:00", capacity: 250, features: ["drinking water", "shade"], status: "listed" },
  { id: "charging-library", name: "Central Library Charging Desk", category: "charging", neighborhood: "Civic Center", address: "1 Library Plaza", hours: "09:00-20:00", capacity: 90, features: ["phone charging", "wifi", "quiet room"], status: "listed" },
  { id: "food-community", name: "Community Kitchen", category: "food", neighborhood: "Old Market", address: "21 Spice Row", hours: "11:00-19:00", capacity: 220, features: ["hot meals", "baby food on request"], status: "listed" },
  { id: "shelter-school-gym", name: "Riverside School Gym Shelter", category: "shelter", neighborhood: "Riverside", address: "9 School Lane", hours: "Opens during flood alerts", capacity: 300, features: ["cots", "pet corner", "step-free entry"], status: "listed" },
  { id: "info-civic-desk", name: "Civic Information Desk", category: "information", neighborhood: "Civic Center", address: "City Hall Lobby", hours: "08:00-17:00", capacity: 120, features: ["printed maps", "lost-and-found board"], status: "listed" }
];

export const GO_BAG_ITEMS = [
  { id: "water-3l", name: "Water, 3 liters per person", category: "water", essential: true },
  { id: "food-bars", name: "Ready-to-eat food for 24 hours", category: "food", essential: true },
  { id: "flashlight", name: "Flashlight and spare batteries", category: "light", essential: true },
  { id: "power-bank", name: "Charged power bank", category: "power", essential: true },
  { id: "medicine", name: "Daily medicine in a waterproof pouch", category: "health", essential: true },
  { id: "documents", name: "Copies of ID and insurance in a sealed pouch", category: "documents", essential: true },
  { id: "whistle", name: "Whistle", category: "safety", essential: false },
  { id: "rain-poncho", name: "Rain poncho", category: "weather", essential: false },
  { id: "cash-small", name: "Small cash notes", category: "money", essential: false },
  { id: "contact-card", name: "Printed family contact card", category: "documents", essential: true }
];

const serviceById = new Map(SERVICES.map((s) => [s.id, s]));
const itemById = new Map(GO_BAG_ITEMS.map((i) => [i.id, i]));

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function fail(reason, field = null) {
  return { ok: false, reason, field };
}

export function createStore(initial = {}) {
  const state = {
    householdSize: initial.householdSize ?? 3,
    neighborhood: initial.neighborhood ?? "Riverside",
    needs: initial.needs ?? ["water", "shelter"],
    checklist: { ...(initial.checklist ?? {}) },
    selectedServiceIds: [...(initial.selectedServiceIds ?? [])],
    plan: null,
    version: 1
  };

  function bump() {
    state.version += 1;
  }

  function checklistLines() {
    return Object.entries(state.checklist)
      .filter(([, qty]) => qty > 0)
      .map(([id, quantity]) => ({ id, name: itemById.get(id)?.name ?? id, quantity, essential: Boolean(itemById.get(id)?.essential) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  function missingEssentials() {
    return GO_BAG_ITEMS.filter((item) => item.essential && !(state.checklist[item.id] > 0)).map((item) => item.id);
  }

  function selectedServices() {
    return state.selectedServiceIds.map((id) => serviceById.get(id)).filter(Boolean).map(clone);
  }

  const page = {
    getState() {
      return {
        ok: true,
        site: clone(SITE_FACTS),
        services: clone(SERVICES),
        goBagItems: clone(GO_BAG_ITEMS),
        householdSize: state.householdSize,
        neighborhood: state.neighborhood,
        needs: [...state.needs],
        checklist: checklistLines(),
        missingEssentials: missingEssentials(),
        selectedServices: selectedServices(),
        plan: clone(state.plan),
        version: state.version
      };
    },

    searchServices({ query = "", category = "", neighborhood = "", feature = "" } = {}) {
      const q = String(query).toLowerCase().trim();
      const cat = String(category).toLowerCase().trim();
      const hood = String(neighborhood).toLowerCase().trim();
      const feat = String(feature).toLowerCase().trim();
      const results = SERVICES.filter((service) => {
        const haystack = [service.name, service.category, service.neighborhood, service.address, service.hours, ...service.features].join(" ").toLowerCase();
        return (!q || haystack.includes(q)) && (!cat || service.category === cat) && (!hood || service.neighborhood.toLowerCase() === hood) && (!feat || service.features.some((f) => f.toLowerCase().includes(feat)));
      });
      return { ok: true, count: results.length, services: clone(results), version: state.version };
    },

    setHousehold({ householdSize, neighborhood, needs } = {}) {
      if (householdSize !== undefined && (!Number.isInteger(householdSize) || householdSize < 1 || householdSize > 20)) {
        return fail("Household size must be an integer from 1 to 20.", "householdSize");
      }
      if (neighborhood !== undefined && (typeof neighborhood !== "string" || neighborhood.trim().length < 2)) {
        return fail("Neighborhood must be a non-empty string.", "neighborhood");
      }
      if (needs !== undefined && (!Array.isArray(needs) || needs.some((n) => typeof n !== "string"))) {
        return fail("Needs must be an array of strings.", "needs");
      }
      if (householdSize !== undefined) state.householdSize = householdSize;
      if (neighborhood !== undefined) state.neighborhood = neighborhood.trim();
      if (needs !== undefined) state.needs = [...new Set(needs.map((n) => n.trim().toLowerCase()).filter(Boolean))];
      state.plan = null;
      bump();
      return { ok: true, householdSize: state.householdSize, neighborhood: state.neighborhood, needs: [...state.needs], version: state.version };
    },

    addToGoBag({ itemId, quantity = 1 } = {}) {
      if (!itemById.has(itemId)) return fail(`Unknown go-bag item: ${itemId}`, "itemId");
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) return fail("Quantity must be an integer from 1 to 20.", "quantity");
      state.checklist[itemId] = (state.checklist[itemId] ?? 0) + quantity;
      state.plan = null;
      bump();
      return { ok: true, checklist: checklistLines(), missingEssentials: missingEssentials(), version: state.version };
    },

    setChecklistQuantities({ lines } = {}) {
      if (!Array.isArray(lines) || lines.length === 0) return fail("Lines must be a non-empty array.", "lines");
      for (const line of lines) {
        if (!line || !itemById.has(line.itemId)) return fail(`Unknown go-bag item: ${line?.itemId}`, "lines");
        if (!Number.isInteger(line.quantity) || line.quantity < 0 || line.quantity > 20) return fail("Each quantity must be an integer from 0 to 20.", "lines");
      }
      for (const line of lines) {
        if (line.quantity === 0) delete state.checklist[line.itemId];
        else state.checklist[line.itemId] = line.quantity;
      }
      state.plan = null;
      bump();
      return { ok: true, checklist: checklistLines(), missingEssentials: missingEssentials(), version: state.version };
    },

    selectServices({ serviceIds } = {}) {
      if (!Array.isArray(serviceIds) || serviceIds.length === 0) return fail("serviceIds must be a non-empty array.", "serviceIds");
      for (const id of serviceIds) {
        if (!serviceById.has(id)) return fail(`Unknown service: ${id}`, "serviceIds");
      }
      state.selectedServiceIds = [...new Set(serviceIds)];
      state.plan = null;
      bump();
      return { ok: true, selectedServices: selectedServices(), version: state.version };
    },

    checkPlan({ expectedVersion } = {}) {
      if (expectedVersion !== undefined && expectedVersion !== state.version) {
        return fail("The page changed since this plan was reviewed. Read the current state and review again.", "expectedVersion");
      }
      const missing = missingEssentials();
      const selected = selectedServices();
      const problems = [];
      if (missing.length) problems.push(`Missing essential go-bag items: ${missing.join(", ")}`);
      if (!selected.length) problems.push("No public service has been selected.");
      return {
        ok: problems.length === 0,
        ready: problems.length === 0,
        problems,
        householdSize: state.householdSize,
        neighborhood: state.neighborhood,
        needs: [...state.needs],
        checklist: checklistLines(),
        selectedServices: selected,
        version: state.version
      };
    },

    finalizePlan({ expectedVersion, contactName = "Household contact" } = {}) {
      const check = page.checkPlan({ expectedVersion });
      if (!check.ok) return check;
      const planId = `CR-${String(state.version).padStart(4, "0")}-${state.selectedServiceIds.length}${checklistLines().length}`;
      state.plan = {
        id: planId,
        contactName: String(contactName || "Household contact").slice(0, 80),
        householdSize: state.householdSize,
        neighborhood: state.neighborhood,
        needs: [...state.needs],
        checklist: checklistLines(),
        selectedServices: selectedServices(),
        note: "Local demo plan only. It does not dispatch help, reserve a service, or replace official alerts."
      };
      bump();
      return { ok: true, plan: clone(state.plan), version: state.version };
    }
  };

  return { state, page };
}
