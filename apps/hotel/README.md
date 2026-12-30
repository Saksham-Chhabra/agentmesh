# StayFinder (`@agentmesh/hotel`)

Full multi-page **Bengaluru boutique & luxury hotel registry website** featuring 7 curated properties (*Palm Courtyard Hotel*, *The Oberoi*, *The Leela Palace*, *Conrad Bengaluru*, *The Paul*, *The Park*, *The Pentouz*), INR (`₹`) rates, local photography, AgentMesh-powered AI Concierge (`POST /v1/execute`), and **live cross-origin MCP table reservation booking** to **DineBook** (`:6101`).

## Ports
- Frontend: `http://localhost:5182`
- Backend / WWAW / MCP: `http://localhost:6102`

## Setup
1. Copy `apps/hotel/.env.example` → `apps/hotel/.env` and fill `AGENTMESH_API_KEY`.
2. Start DineBook (`:5181`/`:6101`) and StayFinder (`:5182`/`:6102`):
   ```powershell
   npm --workspace=@agentmesh/restaurant start
   npm --workspace=@agentmesh/hotel start
   ```
3. Open `http://localhost:5182` (pages: `/`, `/hotels`, `/hotels/:slug`, `/book/:slug`, `/profile`, `/concierge`).
