# Dynamic Mesh Credits Pricing Plan

AgentMesh now prices every **hosted** execution dynamically based on the **model used**, **actual token & tool usage**, and **task complexity**, with a built-in **cost-plus-margin floor** so the platform stays profitable on every call.

Implementation lives in [pricing.ts](file:///c:/Users/schha/agentic-web/packages/shared/src/pricing.ts) and is executed atomically inside [hosted-runtime/src/app.ts](file:///c:/Users/schha/agentic-web/apps/backend/hosted-runtime/src/app.ts) and [billing.repository.ts](file:///c:/Users/schha/agentic-web/apps/backend/db/src/repositories/billing.repository.ts).

---

## 1. Unit Conversion

- **`1 MESH` = `1,000,000 microcredits`**, default platform rate **`$1.00 USD = 10,000,000 microcredits` (`10 MESH`, i.e. `$0.10 / MESH`)**, matching `platform_settings.microcredits_per_usd` in `002_spec_entities.sql` (configurable by admin).
- All ledger balances and calculations use integer **microcredits** to prevent floating-point drift.

---

## 2. Model Rate Cards (Direct Provider + Infra Cost)

| Tier | Model Class | Input Cost (`/ 1M tok`) | Output Cost (`/ 1M tok`) | Fixed Infra Overhead | Min Platform Compute Floor |
| --- | --- | ---: | ---: | ---: | ---: |
| `primary` | `deepseek-flash` | `$0.28` (`280,000` μUSD) | `$0.42` (`420,000` μUSD) | `$0.0005` (`500` μUSD) | `800` μcredits (`0.0008 MESH`) |
| `premium` | `openai/gpt-oss-120b` | `$1.50` (`1,500,000` μUSD) | `$4.50` (`4,500,000` μUSD) | `$0.0010` (`1,000` μUSD) | `2,500` μcredits (`0.0025 MESH`) |
| `byok` | Caller's own key | `$0.00` | `$0.00` | `$0.0002` (`200` μUSD) | `200` μcredits (`0.0002 MESH`) |

*(Browser Local runs execute entirely in the user's tab with their own key and always cost **`0 MESH`**.)*

---

## 3. Task Complexity Multiplier

Computed deterministically per execution and clamped to **`[1.00×, 2.00×]`**:

| Factor | Surcharge |
| --- | --- |
| Base task | `1.00×` |
| Multi-agent network (`agentCount > 1`) | `+0.05×` per extra agent (cap `+0.50×`) |
| Large prompt (`> 800` input tokens) | `+0.10×` |
| Very large prompt (`> 4,000` input tokens) | `+0.15×` additional |
| High-output generation (`> 1,000` output tokens) | `+0.10×` |
| External tool calls | `+0.08×` per call (cap `+0.40×`) |

---

## 4. Profit Margin Guard & Split Formula

1. **Direct Cost (`totalDirectCostMicrousd`)**
   ```text
   rawProviderCost = ceil((inputTokens × inputRate + outputTokens × outputRate) / 1,000,000)
   totalDirectCost = rawProviderCost + infraOverhead
   ```
2. **Platform Compute Fee (guaranteed profit)**
   - Default markup multiplier: **`1.45×`** (**45% markup / ~31% gross margin**; configurable via `PLATFORM_MARGIN_MULTIPLIER` or `platform_settings.platform_margin_multiplier`, hard floor `1.05×`).
   ```text
   platformComputeFee = max(
     minComputeFeeMicrocredits,
     ceil(directCostMicrocredits × marginMultiplier × complexityMultiplier),
     ceil(directCostMicrocredits × 1.05)
   )
   ```
   - **Always charged on every hosted execution** — including owner self-use and hosted `byok` routing — so neither owners nor subscribers can run up server or LLM bills at a loss. (Use **Browser Local** mode for `0 MESH` free iteration with your own key.)
3. **Creator Fee**
   - Uses the network's active `pricing_plans` (`usage_based` / `per_invocation`: `base + per_1k_input + per_1k_output + tool_call_fee`) if present, otherwise `network.priceMicrocredits`.
   - Waived for owners, `free_local` networks, or callers covered by an active monthly subscription allowance.
4. **Revenue Split**
   ```text
   creatorCommission = floor(creatorFee × commissionBps / 10,000)   // default 15%
   creatorNet        = creatorFee − creatorCommission
   totalCharged      = platformComputeFee + creatorFee
   totalPlatformFee  = platformComputeFee + creatorCommission
   ```
   **Invariant:** `totalPlatformFee + creatorNet === totalCharged` and `totalPlatformFee >= directCostMicrocredits`.

---

## 5. Reserve-Max → Capture-Actual → Refund-Unused

1. Before calling the LLM, `estimateMaxReservation()` calculates a conservative worst-case hold using prompt tokens + network `max_tokens`.
2. `reserveCredits()` locks that hold atomically (`402 INSUFFICIENT_CREDITS` if the wallet can't cover it).
3. If the LLM provider fails or times out, the entire hold is released (`0` charged).
4. On success, `captureReservation()` deducts only the **actual** dynamic cost, credits the creator's net share, records `provider_cost_microusd` in `token_usage_records`, and **immediately refunds the unused hold** back to the user's available balance.
