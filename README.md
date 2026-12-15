# Zirt — Bioluminescent Society Simulation

Interactive 3D agent-based society simulation built with WebGL2 and vanilla JavaScript. Explore six terrain-elevated cities with unique architectural City Halls, political coalitions, faiths, wealth dynamics, family lineages, live conversation balloons with multi-voice speech synthesis, world shocks, and a guided voice Demo tour.

## Live Demo
Play directly in your browser:
https://ozlphrt.github.io/Zirt/

## Local Run
```bash
node server.js
```
Then open http://127.0.0.1:8090 in Chrome or Edge.

## Observing a run

The simulation advances in fixed 50 ms ticks while the page is visible. The five event cameras and Director read existing activity. Conversations originate in the simulation, even when the camera is far away. The audio prompt appears if automatic playback is blocked.

In Stats → Rules, save a scenario, select recordings A and B, and open **Replay and compare city history**. The replay shows up to 180 civic samples per recording. A and B start at their first retained sample. Refresh history to include newer live data. Loading a saved configuration applies rules to the current population. Replay is a read-only city map and does not restore an earlier world.

The city ledger includes sector, work, production, consumption, trade and shortages. Goods are abstract units of household essentials. Trade balances supply across cities. Residents without a city are independent of city inventories. Recent changes and relationships appear on individual profiles.

## Reproducible checks

Run `node --test` for the complete suite or `node --test society.test.js` for clock, residency, trend, replay and performance checks. The performance test reports CPU simulation time per tick. GPU rendering and browser audio are separate checks.

Use `new SocietySim({seed: 137})` and supply the same policy inputs at the same simulation ticks to repeat a run. Pass elapsed seconds to `advance`. The app chooses a random starting preset separately.

- `community.js` handles work, goods, city memory and social ties.
- `conversations.js` generates exchanges and records speakers.
- `balloons.js` projects and draws conversations.
- `director.js` selects scenes and measured reports.
- `replay.js` displays and compares saved history.
