# AgentMesh

Open agent marketplace and hosting infrastructure platform aligned with the **Worldwide Agentic Web (WWAW) MVP 0.3 specification**, **Neuro SAN** HOCON agent networks, **nsDeploy** browser runtime principles, and **MCP**.

> **Current Status:** **Phase 1 Complete** — Architecture, database schemas & migrations (SQLite runtime + PostgreSQL DDL), authentication, revocable sessions, RBAC (`consumer`, `developer`, `admin`), provider-independent model router status (`deepseek-flash`, `openai/gpt-oss-120b`, BYOK), dark-first developer infrastructure UI shell, isolated runtime boundaries, and automated tests.

## Documentation

- [Architecture & API Contracts](docs/ARCHITECTURE.md)
- [Reference Spec Research & nsDeploy Reuse Matrix](docs/NSDEPLOY_REUSE.md)
- [9-Phase Implementation Plan](docs/IMPLEMENTATION_PLAN.md)

## Quick Start

Requires **Node.js >= 22.0.0** (uses built-in `node:sqlite` for zero-setup local dev and tests).

```bash
# 1. Install workspace dependencies
npm install

# 2. Configure environment (optional; leave model keys blank to see explicit unavailable states)
cp .env.example .env

# 3. Build all packages, services, and frontend
npm run build

# 4. Run database migrations
npm run db:migrate

# 5. Run automated tests
npm test

# 6. Start Control Plane API (port 4000) and Web UI (port 5173) in separate terminals
npm run dev:api
npm run dev:web
```

## Security Guarantees

- Password hashing via Node `crypto.scrypt` with random per-user 16-byte salts and constant-time `timingSafeEqual`.
- Opaque 256-bit session tokens stored only as SHA-256 hashes in DB (`HttpOnly; SameSite=Lax; Secure` in production).
- Self-registration rejects `admin` role elevation at the schema boundary.
- Public WWAW discovery (`/.well-known/agent-manifest.json`) uses `Access-Control-Allow-Origin: *`, while authenticated API routes enforce `CORS_ALLOWED_ORIGINS`.
- Model credentials stay strictly server-side; unconfigured providers explicitly report `status: "unavailable"`.
