# Demo Video Script (<2 minutes)

Target runtime: 100-115 seconds. Record the browser window. The entrant should narrate in English.

## 0:00-0:12 — Problem

“This is CivicReady Agent, an open agentic website for households preparing for floods, heat, and power outages. The problem is simple: people need nearby public services and a practical checklist before a disruption hits.”

Show the hero, household form, and service cards.

## 0:12-0:30 — Open agentic files

“The site publishes an agent manifest and a JSON agent network. The front agent delegates to a service navigator and a readiness planner. The browser runtime validates that network before it runs.”

Briefly show `agent-manifest.json` and `civic_ready.network.json` in browser tabs.

## 0:30-1:05 — Agent acts on the page

“I’ll ask it to build a go-bag checklist for three people in Riverside and finalize the plan. The runtime calls real site actions, and I confirm the writes before they run.”

Type the prompt, confirm the dialogs, and show the checklist filling and services being selected.

## 1:05-1:25 — Result and limits

“The plan is now complete with a local plan ID. This does not dispatch help or reserve anything. If I ask for an ambulance or a shelter booking, the assistant declines and points emergencies to 112.”

Show the completed plan, then ask the decline prompt.

## 1:25-1:45 — BYOK and interoperability

“Visitors can bring their own OpenAI-compatible key, or use local demo mode. After hosting, other agent websites can address this network by URL, while the bridge shares only a read-only state action.”

Show AI model settings without revealing a real key, then return to the completed plan.

## Closing line

“CivicReady turns a static civic page into an inspectable, browser-run agent network that helps residents prepare without giving up control of their model or keys.”
