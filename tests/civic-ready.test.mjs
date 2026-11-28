import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createStore } from "../core.mjs";
import { createRuntime, resolvePeerNetworkUrl, validateNetwork } from "../runtime/agent-runtime.js";
import { actions } from "../site-actions.js";

const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
const network = JSON.parse(await readFile(new URL("../civic_ready.network.json", import.meta.url), "utf8"));

test("manifest and network agree on the front agent", () => {
  assert.equal(manifest.networks[0].name, "civic_ready");
  assert.equal(manifest.networks[0].front_man, "civic_ready_assistant");
  assert.equal(manifest.networks[0].hocon, "./civic_ready.network.json");
  assert.deepEqual(validateNetwork(network, manifest.networks[0].front_man), { ok: true, errors: [] });
});

test("manifest action list matches registered site actions", () => {
  assert.deepEqual(manifest.actions.agentTools, actions.map((action) => action.name));
});

test("site actions search, build, check, and finalize a plan", () => {
  const { page } = createStore();
  const water = page.searchServices({ category: "water", neighborhood: "Riverside" });
  assert.equal(water.ok, true);
  assert.equal(water.services[0].id, "water-school");
  const state = page.getState();
  const essentials = state.goBagItems.filter((item) => item.essential).map((item) => ({ itemId: item.id, quantity: 1 }));
  assert.equal(page.setChecklistQuantities({ lines: essentials }).ok, true);
  assert.equal(page.selectServices({ serviceIds: ["water-school", "shelter-school-gym"] }).ok, true);
  const check = page.checkPlan();
  assert.equal(check.ready, true);
  const final = page.finalizePlan({ expectedVersion: check.version, contactName: "Demo Household" });
  assert.equal(final.ok, true);
  assert.match(final.plan.id, /^CR-/);
});

test("runtime local mode completes a readiness request with confirmations bypassed for tests", async () => {
  const runtime = createRuntime({ manifest, network, actions, confirmAction: async () => true });
  const result = await runtime.run("Build a go-bag checklist for three people in Riverside and finalize my plan", {}, { autoApprove: true });
  assert.equal(result.status, "succeeded");
  assert.match(result.text, /readiness plan is ready/);
});

test("runtime rejects invalid networks and resolves peer URLs exactly", () => {
  const invalid = structuredClone(network);
  invalid.tools[0].tools.push("missing_agent");
  assert.equal(validateNetwork(invalid, "civic_ready_assistant").ok, false);
  assert.deepEqual(resolvePeerNetworkUrl("https://peer.example/agents/transit"), {
    name: "transit",
    base: "https://peer.example/agents/",
    manifestUrl: "https://peer.example/agents/agent-manifest.json"
  });
});
