# Hackathon Demo Sample Websites & Real Datasets Plan

This document outlines **5 standalone sample websites** designed to showcase every major capability of **AgentMesh** during a hackathon demo—using **real, public dummy data** sourced from **Kaggle** and **Hugging Face** (trimmed into lightweight JSON fixtures).

> **Why sample websites matter:** Judges understand AgentMesh instantly when they watch *ordinary websites* publish a `/.well-known/agent-manifest.json`, delegate to another website across origins with user consent, run free in the browser (BYOK), or meter usage through the Hosted Paid runtime.

---

## 1. Recommended Flagship Combo (Best for a 3-Minute Pitch)

If you only have time to build **1–2 sites**, build this pair:

1. **Site A — `ShopMesh` (E-Commerce Storefront)** — `http://localhost:6101`
   - Hosts a **public WWAW network** (`shopmesh-concierge`) with product search, review summaries, and order lookup.
   - Runs **free in the browser** using the caller's own key (BYOK).
2. **Site B — `TicketFlow` (Support & Warranty Desk)** — `http://localhost:6102`
   - Hosts a **cross-origin partner network** (`ticketflow-triage`) and a mock **MCP write tool** (`create_support_ticket`) that requires explicit confirmation + idempotency key.
   - Demonstrates **cross-origin consent**, **`sly_data` stripping** (customer emails/tokens never cross origins), and **delegation trace**.

Then run one **Hosted Paid** agent directly on AgentMesh (`http://127.0.0.1:4100`) to show **Mesh Credits metering**, **subscription allowances**, and **creator earnings**.

---

## 2. The 5 Sample Website Concepts

### 1. ShopMesh — E-Commerce Storefront & Review Analyst
- **Best for:** Flagship demo, public browser-local WWAW agents, MCP write actions.
- **What it proves:**
  - `/.well-known/agent-manifest.json` live discovery with CORS
  - Multi-agent delegation (`front_man` → `catalog_finder` → `review_analyst` → `returns_helper`)
  - Cross-origin handoff to `TicketFlow` when an item is damaged/missing
- **Real Public Datasets:**
  - **Kaggle — Brazilian E-Commerce Public Dataset by Olist:** [kaggle.com/datasets/olistbr/brazilian-ecommerce](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) (orders, products, categories, freight, customer reviews)
  - **Kaggle — Women's E-Commerce Clothing Reviews:** [kaggle.com/datasets/nicapotato/womens-ecommerce-clothing-reviews](https://www.kaggle.com/datasets/nicapotato/womens-ecommerce-clothing-reviews) (real review text, ratings, titles, departments)
  - **Hugging Face — Product Catalog:** [huggingface.co/datasets/pkghf/ecom-product-catalog](https://huggingface.co/datasets/pkghf/ecom-product-catalog)
  - **Hugging Face — Amazon Berkeley Objects (optional images/metadata):** [huggingface.co/datasets/huggingface/amazon-berkeley-objects](https://huggingface.co/datasets/huggingface/amazon-berkeley-objects)
  - **Hugging Face — Customer Support Intents:** [huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset](https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset)
- **Trim to:** `40` products, `120` reviews, `30` sample orders (`data/fixtures/shopmesh.json`).
- **Simple UI Pages:** Product catalog grid, order lookup bar, embedded "Ask ShopMesh" button opening AgentMesh Playground.
- **Judge Demo Prompts:**
  - *"Find the top-rated jacket under \$100 and summarize the top 3 complaints in reviews."*
  - *"My order arrived damaged—check eligibility and open a support ticket with TicketFlow."*

---

### 2. TicketFlow — IT Helpdesk & Support Triage Portal
- **Best for:** Cross-origin delegation partner, MCP tool calling, write confirmation safety.
- **What it proves:**
  - Intent routing & priority classification across specialist agents (`triage_front` → `billing_queue` / `tech_queue` / `sla_checker`)
  - Safe **MCP write tool** (`create_ticket`, `escalate_ticket`) requiring user confirmation + `idempotencyKey`
  - **`sly_data` privacy boundary** (internal requester metadata stripped on cross-origin calls)
- **Real Public Datasets:**
  - **Hugging Face — Customer Support Tickets:** [huggingface.co/datasets/Tobi-Bueck/customer-support-tickets](https://huggingface.co/datasets/Tobi-Bueck/customer-support-tickets) (emails, replies, priorities, department queues, tags)
  - **Hugging Face — ITSM Help Desk Tickets:** [huggingface.co/datasets/mindweave/help-desk-tickets](https://huggingface.co/datasets/mindweave/help-desk-tickets) (multi-table tickets, agents, threaded comments, SLA tracking)
  - **Hugging Face — Structured Support Tickets:** [huggingface.co/datasets/gorkemsevinc/customer_support_tickets](https://huggingface.co/datasets/gorkemsevinc/customer_support_tickets) (channels, product categories, issue types)
- **Trim to:** `60` tickets across 4 queues (`billing`, `technical`, `returns`, `security`) + SLA rules JSON.
- **Simple UI Pages:** Ticket queue board, SLA health summary, "Test WWAW Triage Agent" button.
- **Judge Demo Prompts:**
  - *"Triage this incoming message: 'SSO login fails with 403 for our whole team since 9am.' Assign queue, priority, and draft the reply."*
  - *"Create a high-priority ticket for order #1042 and show me the confirmation gate before writing."*

---

### 3. RoamGrid — Travel Itinerary & Hotel Concierge
- **Best for:** Visual wow factor, multi-step planning, budget constraints, restaurant pairing.
- **What it proves:**
  - Multi-agent constraint solving (`trip_planner` → `hotel_matcher` → `dining_scout` → `budget_guard`)
  - `maxSteps` / `maxDelegationDepth` / `maxTokens` execution budgets in action
  - Streaming SSE responses with rich Markdown itineraries in the redesigned Playground
- **Real Public Datasets:**
  - **Hugging Face — TravelPlanner Benchmark:** [huggingface.co/datasets/osunlp/TravelPlanner](https://huggingface.co/datasets/osunlp/TravelPlanner) (multi-day travel itineraries, budgets, logistics)
  - **Hugging Face — Hotel Reservations:** [huggingface.co/datasets/mindweave/hotel-reservations](https://huggingface.co/datasets/mindweave/hotel-reservations) (structured booking data)
  - **Hugging Face — TripAdvisor Hotel Reviews:** [huggingface.co/datasets/argilla/tripadvisor-hotel-reviews](https://huggingface.co/datasets/argilla/tripadvisor-hotel-reviews)
  - **Hugging Face — Booking.com Reviews:** [huggingface.co/datasets/crawlfeeds/Booking-Hotel-Reviews-Dataset](https://huggingface.co/datasets/crawlfeeds/Booking-Hotel-Reviews-Dataset)
  - **Hugging Face — Travel Chatbot Intents:** [huggingface.co/datasets/bitext/Bitext-travel-llm-chatbot-training-dataset](https://huggingface.co/datasets/bitext/Bitext-travel-llm-chatbot-training-dataset)
  - **Hugging Face — Restaurant Reviews (multi-aspect):** [huggingface.co/datasets/blinoff/restaurants_reviews](https://huggingface.co/datasets/blinoff/restaurants_reviews) (food, service, interior sentiment)
- **Trim to:** `3` cities, `15` hotels, `20` restaurants, `60` reviews (`data/fixtures/roamgrid.json`).
- **Simple UI Pages:** Destination cards, hotel filter table, "Plan Trip via AgentMesh" drawer.
- **Judge Demo Prompts:**
  - *"Plan a 3-day trip under \$900 with a quiet hotel rated 4.5+ and two great dinner spots."*
  - *"Compare the top two hotels strictly on cleanliness and noise complaints from guest reviews."*

---

### 4. FinPulse — Retail Banking & Policy Assistant
- **Best for:** **Hosted Paid** runtime showcase, private data protection, paid subscriptions.
- **What it proves:**
  - **Hosted Paid execution** (`http://127.0.0.1:4100/v1/execute`) with atomic credit hold/capture/release
  - **Subscription allowance** & **creator commission split** visible in Usage & Billing
  - Clear refusal/escalation for regulated queries (`policy_router` → `banking_faq` / `insurance_claims` / `compliance_guard`)
- **Real Public Datasets:**
  - **Hugging Face — Retail Banking Chatbot Dataset:** [huggingface.co/datasets/bitext/Bitext-retail-banking-llm-chatbot-training-dataset](https://huggingface.co/datasets/bitext/Bitext-retail-banking-llm-chatbot-training-dataset) (card activation, balances, transfers, intents)
  - **Hugging Face — Insurance Chatbot Dataset:** [huggingface.co/datasets/bitext/Bitext-insurance-llm-chatbot-training-dataset](https://huggingface.co/datasets/bitext/Bitext-insurance-llm-chatbot-training-dataset) (policy management, claims, coverage)
  - **Kaggle — Search Financial News / Personal Finance CSVs:** Browse [kaggle.com/datasets](https://www.kaggle.com/datasets) for *"Financial News Dataset (FinSen)"*, *"Indian Personal Finance and Spending Habits"*, or *"US Consumer Finance Complaints"* if adding spending summaries or market briefs.
- **Trim to:** `50` banking/insurance Q&A policy records + `20` anonymized mock spending rows.
- **Simple UI Pages:** Policy lookup cards, monthly spending breakdown, "Subscribe & Ask (Hosted Paid)" CTA.
- **Judge Demo Prompts:**
  - *"My debit card was lost while traveling—walk me through locking it and dispute windows."*
  - *"Does my standard policy cover accidental water damage? Cite the exact rule and fee."*

---

### 5. TalentBridge — Recruiting & Resume Fit Screener
- **Best for:** Structured JSON output, **Schema Builder** showcase, developer-focused SaaS demo.
- **What it proves:**
  - Structured input/output schemas (built in AgentMesh Studio's **Schema Builder**)
  - Multi-agent rubric scoring (`recruiter_lead` → `resume_parser` → `fit_scorer` → `interview_planner`)
  - Side-by-side comparison using **Browser Local** vs **Hosted Paid** (`primary` / `premium`)
- **Real Public Datasets:**
  - **Hugging Face — Resume & Job Description Fit:** [huggingface.co/datasets/cnamuangtoun/resume-job-description-fit](https://huggingface.co/datasets/cnamuangtoun/resume-job-description-fit) (8k labeled pairs)
  - **Hugging Face — Resumes (JSON):** [huggingface.co/datasets/datasetmaster/resumes](https://huggingface.co/datasets/datasetmaster/resumes) (normalized real + synthetic JSON resumes)
  - **Hugging Face — Job Descriptions (English):** [huggingface.co/datasets/lang-uk/recruitment-dataset-job-descriptions-english](https://huggingface.co/datasets/lang-uk/recruitment-dataset-job-descriptions-english)
  - **Hugging Face — Candidate Profiles (English):** [huggingface.co/datasets/lang-uk/candidate-profiles-english](https://huggingface.co/datasets/lang-uk/candidate-profiles-english)
- **Trim to:** `8` anonymized job postings + `20` synthetic/anonymized candidate profiles (`data/fixtures/talentbridge.json`).
- **Simple UI Pages:** Job board list, candidate fit scorecard preview, "Screen Candidate via AgentMesh" action.
- **Judge Demo Prompts:**
  - *"Score these 3 candidates against the Senior Backend Engineer role and explain the missing skills."*
  - *"Generate 5 targeted technical interview questions based on candidate #4's gaps."*

---

## 3. Quick Pick Matrix

| Sample Website | Effort | Visual Wow | Best AgentMesh Features Shown | Recommended Mode |
| --- | --- | --- | --- | --- |
| **ShopMesh** (E-Commerce) | Low | High | WWAW discovery, BYOK, cross-origin delegation | Browser Local (`free_local`) |
| **TicketFlow** (Helpdesk) | Low | Medium-High | Cross-origin consent, `sly_data` stripping, MCP write gate | Browser Local + MCP |
| **RoamGrid** (Travel) | Medium | Very High | Multi-agent budgets, SSE streaming, Markdown output | Hybrid (`public` + paid) |
| **FinPulse** (Banking/Policy) | Low | Medium | Hosted Paid metering, subscriptions, creator payouts | Hosted Paid |
| **TalentBridge** (Recruiting) | Medium | High | Studio Schema Builder, structured JSON scoring | Hosted Paid / Hybrid |

> **Recommendation:** Pair **ShopMesh** + **TicketFlow** for live cross-origin delegation, and optionally keep **FinPulse** published inside AgentMesh as your **Hosted Paid** showcase.

---

## 4. How to Download & Trim Real Datasets

Never commit multi-hundred-MB CSVs or Parquet files to git. Pull only a small, clean slice (`20–100` rows) into static JSON fixtures and strip any personally identifiable fields.

### Option A — Kaggle CLI
```powershell
pip install kaggle
# Place your kaggle.json token in %USERPROFILE%\.kaggle\kaggle.json (never commit it)

kaggle datasets download -d olistbr/brazilian-ecommerce -p ./tmp-data --unzip
kaggle datasets download -d nicapotato/womens-ecommerce-clothing-reviews -p ./tmp-data --unzip
```

### Option B — Hugging Face `datasets` (Python)
```python
import json
from datasets import load_dataset

# Example 1: Support tickets for TicketFlow
tickets = load_dataset("Tobi-Bueck/customer-support-tickets", split="train[:60]")
with open("ticketflow-fixtures.json", "w", encoding="utf-8") as f:
    json.dump(list(tickets), f, indent=2, ensure_ascii=False)

# Example 2: Retail banking intents for FinPulse
banking = load_dataset(
    "bitext/Bitext-retail-banking-llm-chatbot-training-dataset",
    split="train[:50]",
)
with open("finpulse-fixtures.json", "w", encoding="utf-8") as f:
    json.dump(list(banking), f, indent=2, ensure_ascii=False)

# Example 3: Resume-to-job fit pairs for TalentBridge
fit = load_dataset("cnamuangtoun/resume-job-description-fit", split="train[:25]")
with open("talentbridge-fixtures.json", "w", encoding="utf-8") as f:
    json.dump(list(fit), f, indent=2, ensure_ascii=False)
```

### Data Hygiene Rules
- **Check each dataset's license** on its Kaggle/Hugging Face card before bundling any slice in a public repo.
- **Anonymize names/emails/IDs** before saving JSON fixtures.
- **Keep fixture files under ~100 KB each** so demo pages load instantly even on hackathon Wi-Fi.
- **Pre-cache locally**—never depend on live Hugging Face/Kaggle downloads during the live judge demo!

---

## 5. Minimum WWAW Structure for Each Sample Site

Every demo website only needs **3 tiny endpoints** (or static files with CORS enabled) to join AgentMesh:

```text
sample-site/
├── index.html                           # Simple UI showing the real fixture data
├── data/fixtures.json                   # Trimmed Kaggle / Hugging Face slice
├── .well-known/agent-manifest.json      # WWAW MVP 0.3 discovery manifest
├── networks/<slug>.json                 # Compiled Neuro SAN-compatible network
└── networks/<slug>.links.json           # Optional cross-origin peer links
```

Required HTTP headers on `/.well-known/agent-manifest.json` and `/networks/*.json`:
```http
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, OPTIONS
Content-Type: application/json
```

Minimal manifest example for **ShopMesh**:
```json
{
  "wwaw_version": "0.3",
  "origin": "http://localhost:6101",
  "name": "ShopMesh Demo Store",
  "networks": [
    {
      "name": "shopmesh-concierge",
      "description": "Product discovery, review synthesis, and order help using real e-commerce fixture data.",
      "url": "http://localhost:6101/networks/shopmesh-concierge.json",
      "links_url": "http://localhost:6101/networks/shopmesh-concierge.links.json",
      "visibility": "public"
    }
  ]
}
```

---

## 6. Suggested 3-Minute Live Demo Script

1. **0:00–0:30 — Problem & Promise:** Open the AgentMesh landing page. Explain that today's AI agents are walled gardens; AgentMesh lets any website publish an agent network anyone can run locally or monetize.
2. **0:30–1:15 — Live Discovery & Browser-Local Run:** Open **ShopMesh** (`:6101`), show its `/.well-known/agent-manifest.json`, jump to **Playground**, pick `shopmesh-concierge` in **Browser** mode, and run a product + review summary prompt (**0 Mesh Credits**, BYOK key stays in memory).
3. **1:15–2:00 — Cross-Origin Delegation & Privacy:** Ask ShopMesh to escalate a damaged order to **TicketFlow** (`:6102`). Highlight the **Origin Consent modal**, open **Execution trace** to show multi-agent hops, and note that `sly_data` (private context) and API keys are **never** forwarded across origins.
4. **2:00–2:35 — Hosted Paid Monetization:** Switch Playground to **Hosted** mode, run **FinPulse** (`research-mesh` or `finpulse-policy`) using your signed-in account (no manual token copy-paste!), and show the credit charge + account-synced `/playground/<threadId>` URL surviving a refresh.
5. **2:35–3:00 — Creator Economics & Studio:** Open **Usage & Billing** (or **Developer Dashboard**) to show the credit ledger and creator commission split, then briefly flash **Studio** drag-on-canvas graph + **Archify** interactive architecture docs in `docs/archify/`.
