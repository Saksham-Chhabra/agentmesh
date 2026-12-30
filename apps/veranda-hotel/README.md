# Palm Courtyard Hotel (`@agentmesh/veranda-hotel`)

Standalone flagship boutique hotel website (**Indiranagar, Bengaluru**) with warm stone-ivory editorial styling, coordinating directly across origins with **DineBook** (`:6101`) and **Saffron & Ember** via AgentMesh & WWAW MVP 0.3.

## Ports
- Frontend: `http://localhost:5183`
- Backend / WWAW / MCP: `http://localhost:6103`

## Setup
1. Copy `.env.example` → `.env` and fill `AGENTMESH_API_KEY`.
2. Start DineBook first, then Palm Courtyard Hotel:
   ```powershell
   npm --workspace=@agentmesh/restaurant start
   npm --workspace=@agentmesh/veranda-hotel start
   ```
3. Visit `http://localhost:5183/dining` to book a real table onto DineBook via MCP while keeping `roomNumber` and `folioId` private in `sly_data`.
