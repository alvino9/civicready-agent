# CivicReady Agent

CivicReady Agent is an open agentic website for household readiness during floods, heat, and power outages. A resident can ask the assistant to find listed public services, build a go-bag checklist, check whether the plan is complete, and create a local printable readiness plan.

The entry is a static browser bundle. It publishes a data-only agent network, runs the network in the visitor's browser, exposes real site actions, and supports optional bring-your-own-key inference through an OpenAI-compatible router. Without a key, local demo mode uses the same validated site actions so judges can test the page immediately.

## Run locally

```sh
node server.mjs 8087 127.0.0.1
```

Open `http://127.0.0.1:8087/`.

The local server sends CORS headers for the public agent artifacts: `agent-manifest.json`, `civic_ready.network.json`, `links.json`, `agent-mcp.json`, `.well-known/civic-ready.json`, and `bridge/agent-manifest.json`.

## Test

```sh
node --test "tests/*.test.mjs"
```

The tests validate the manifest/network pair, confirm the manifest action list matches the registered site actions, exercise search/checklist/plan actions, run the runtime in local mode, reject an invalid network, and check exact peer-network URL resolution.

## Public agent files

- `agent-manifest.json` — site manifest with network name, front agent, network definition path, router metadata, peer policy, and action list.
- `civic_ready.network.json` — resolved JSON agent network with `civic_ready_assistant`, `service_navigator`, and `readiness_planner`.
- `links.json` — peer-network link map. This entry imports no partner network by default.
- `agent-mcp.json` — static-bundle MCP discovery note. No public MCP facade is hosted.
- `runtime/agent-runtime.js` — browser runtime: validation, bounded tool execution, confirmations for write/irreversible actions, optional BYOK model calls, local demo mode, and consent-gated peer loading.
- `site-actions.js` — registered website actions: `get_site_state`, `search_services`, `set_household`, `add_to_go_bag`, `set_checklist_quantities`, `select_services`, `check_plan`, and `finalize_plan`.
- `bridge/action-bridge.html` — read-only bridge page for other agent sites. It shares only `get_site_state` and refuses non-allowlisted origins in this static demo.

## Network URL

After hosting, the network URL is the folder that contains `agent-manifest.json`, followed by `civic_ready`. For local testing, that is `http://127.0.0.1:8087/civic_ready`.

## Safety and limits

The dataset is a sample civic dataset for the hackathon demo. The assistant must not invent live availability. It cannot dispatch emergency services, book transport, reserve shelter beds, take payment, or guarantee that a listed service is open during a real incident. For emergencies, the page and agent direct visitors to call 112.

BYOK keys stay in the visitor's browser localStorage until deleted. The runtime sends a key only to the selected router. It does not place keys in URLs, manifests, network definitions, prompts, action arguments, traces, or peer requests.

## Hosting checklist

1. Host the folder over HTTPS.
2. Serve `agent-manifest.json`, `civic_ready.network.json`, `links.json`, `agent-mcp.json`, `.well-known/civic-ready.json`, and `bridge/agent-manifest.json` with `Access-Control-Allow-Origin: *` or an explicit caller allowlist.
3. Replace the sample dataset in `core.mjs` with verified city open data before production use.
4. Record the public demo video and add its YouTube URL to Devpost.
5. Submit the public site URL, screenshots, and text description on Devpost before 11 January 2027, 08:00 Pacific Time.
