# DineBook (`@agentmesh/restaurant`)

Full multi-page **Bengaluru restaurant registry & reservation website** featuring 8 real Indiranagar/Bengaluru venues (including *Saffron & Ember*, *Toit*, *Truffles*, *The Fatty Bao*, *Glen’s Bakehouse*, *Burma Burma*, *Chianti*, and *Vidyarthi Bhavan*), INR (`₹`) pricing, local photography, per-venue WWAW MVP 0.3 manifests, MCP JSON-RPC reservation tools, and an AgentMesh-powered AI Concierge (`POST /v1/execute`).

## Ports
- Frontend: `http://localhost:5181`
- Backend / WWAW / MCP: `http://localhost:6101`

## Setup
1. Copy `apps/restaurant/.env.example` → `apps/restaurant/.env` and fill `AGENTMESH_API_KEY`.
2. Start DineBook:
   ```powershell
   npm --workspace=@agentmesh/restaurant start
   ```
3. Open `http://localhost:5181` (pages: `/`, `/restaurants`, `/restaurants/:slug`, `/book/:slug`, `/profile`, `/concierge`).
