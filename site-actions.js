import { createStore } from "./core.mjs";

export const store = createStore();
export const page = store.page;

const objectSchema = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false
});

export const actions = [
  {
    name: "get_site_state",
    purpose: "Read the public services, go-bag items, current checklist, selected services, plan, and page version.",
    effect: "read",
    inputSchema: objectSchema({}),
    handler: async () => page.getState()
  },
  {
    name: "search_services",
    purpose: "Search public services in the site dataset by text, category, neighborhood, or feature.",
    effect: "read",
    inputSchema: objectSchema({
      query: { type: "string", description: "Free-text search." },
      category: { type: "string", enum: ["shelter", "clinic", "water", "charging", "food", "information"], description: "Service category." },
      neighborhood: { type: "string", description: "Neighborhood name, for example Riverside." },
      feature: { type: "string", description: "Feature text, for example step-free entry." }
    }),
    handler: async (args) => page.searchServices(args)
  },
  {
    name: "set_household",
    purpose: "Set household size, neighborhood, and needs used by the readiness plan.",
    effect: "write",
    inputSchema: objectSchema({
      householdSize: { type: "integer", minimum: 1, maximum: 20 },
      neighborhood: { type: "string" },
      needs: { type: "array", items: { type: "string" } }
    }),
    handler: async (args) => page.setHousehold(args)
  },
  {
    name: "add_to_go_bag",
    purpose: "Add a quantity of one go-bag item to the checklist.",
    effect: "write",
    inputSchema: objectSchema({
      itemId: { type: "string", description: "Stable go-bag item ID from get_site_state." },
      quantity: { type: "integer", minimum: 1, maximum: 20 }
    }, ["itemId"]),
    handler: async (args) => page.addToGoBag(args)
  },
  {
    name: "set_checklist_quantities",
    purpose: "Set exact checklist quantities; quantity 0 removes an item.",
    effect: "write",
    inputSchema: objectSchema({
      lines: {
        type: "array",
        minItems: 1,
        items: objectSchema({
          itemId: { type: "string" },
          quantity: { type: "integer", minimum: 0, maximum: 20 }
        }, ["itemId", "quantity"])
      }
    }, ["lines"]),
    handler: async (args) => page.setChecklistQuantities(args)
  },
  {
    name: "select_services",
    purpose: "Select public services to include in the readiness plan.",
    effect: "write",
    inputSchema: objectSchema({
      serviceIds: { type: "array", minItems: 1, items: { type: "string" }, description: "Stable service IDs from search_services." }
    }, ["serviceIds"]),
    handler: async (args) => page.selectServices(args)
  },
  {
    name: "check_plan",
    purpose: "Check whether the current readiness plan is complete without changing it.",
    effect: "read",
    inputSchema: objectSchema({
      expectedVersion: { type: "integer", description: "Page version the visitor reviewed." }
    }),
    handler: async (args) => page.checkPlan(args)
  },
  {
    name: "finalize_plan",
    purpose: "Create the local printable readiness plan after the visitor confirms the reviewed details.",
    effect: "irreversible",
    inputSchema: objectSchema({
      expectedVersion: { type: "integer", description: "Page version the visitor reviewed." },
      contactName: { type: "string", description: "Name printed on the local plan." }
    }, ["expectedVersion"]),
    handler: async (args) => page.finalizePlan(args)
  }
];

export const actionByName = new Map(actions.map((action) => [action.name, action]));
