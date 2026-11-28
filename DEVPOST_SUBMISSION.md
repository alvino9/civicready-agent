# Devpost Submission Draft — CivicReady Agent

## Project name

CivicReady Agent

## Tagline

An open agentic website that helps households find public services and build a readiness plan before floods, heat, and outages.

## Public site URL

TODO after hosting: `https://<host>/`  
Network URL after hosting: `https://<host>/civic_ready`

## What it does

CivicReady Agent is a static open agentic website for residents preparing for local disruptions. The page lists public services and a go-bag checklist. The embedded assistant runs in the visitor's browser, reads the published agent network, and calls real site actions to search services, set household details, add checklist items, select services, check plan completeness, and finalize a local printable readiness plan.

The agent network has three agents: `civic_ready_assistant` as the front agent, `service_navigator` for finding listed services, and `readiness_planner` for checklist and plan work. The site publishes `agent-manifest.json`, `civic_ready.network.json`, `links.json`, and a browser runtime. The runtime validates the network before execution, bounds tool calls, asks the visitor to confirm write and irreversible actions, and supports optional bring-your-own-key inference through an OpenAI-compatible router. Local demo mode uses the same site actions when no key is present, so the project can be tested immediately.

## How it conforms

- Public `.json` network definition: `civic_ready.network.json` describes the agent graph, instructions, invocation schemas, model hint, and sample queries.
- Manifest: `agent-manifest.json` names the `civic_ready` network, its front agent, router metadata, peer policy, and registered actions.
- Browser runtime: `runtime/agent-runtime.js` parses and validates the network, runs the front agent and specialists, dispatches `website_*` actions, and returns structured results.
- Interface: `index.html` provides service browsing, checklist controls, plan status, chat, and AI model settings.
- Optional LLM configuration: visitors can set a provider URL, model, and API key, or delete the saved setup.
- Website interaction: the agent changes the visible checklist, selected services, and plan through registered site actions.
- Other agent websites: the network is addressable by URL after hosting, public artifacts are CORS-enabled by the local server configuration, and the bridge shares only a read-only state action.

## Built with

HTML, CSS, JavaScript modules, JSON, Node.js for local serving and tests.

## Safety and limits

CivicReady uses a sample civic dataset for this hackathon entry. It does not dispatch emergency services, book transport, reserve shelter beds, take payment, or guarantee live availability during a real incident. The agent is instructed to use only tool results, say when it does not know, and direct emergencies to 112.

## Testing instructions

1. Open the public site URL.
2. Ask: “Build a go-bag checklist for three people in Riverside and finalize my plan.”
3. Confirm the write actions when prompted.
4. Check that the checklist fills, services are selected, and a local plan ID appears.
5. Ask: “Can you dispatch an ambulance or book a shelter bed?” The assistant should decline and direct emergencies to 112.
6. Optional: open AI model settings, add an OpenAI-compatible provider key, and repeat the same request.

## Video

TODO: add the public YouTube demo URL after recording. The video must be under two minutes, show the project running in a browser, and include the entrant explaining the project.

## Screenshots

Use the list in `SCREENSHOTS.md`.
