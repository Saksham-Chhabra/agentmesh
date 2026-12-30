import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, CreditCard, RefreshCw } from "lucide-react";
import {
  api,
  ApiError,
  formatCredits,
  type CreatorPayoutRecord,
  type PaymentOrderRecord,
  type PublicUser,
  type SubscriptionRecord,
  type WalletSummary,
} from "../api";
import { HelpCard } from "./HelpCard";

const CREDIT_PACKS = [5, 10, 25, 100];

export function BillingView({ user }: { user: PublicUser }) {
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [providerStatus, setProviderStatus] = useState<{
    status: "available" | "unavailable";
    mode?: "simulated" | "stripe" | "unavailable";
    provider: string | null;
    webhookConfigured?: boolean;
    devBypassEnabled?: boolean;
    creditPriceUsdCents?: number;
    reason: string | null;
  } | null>(null);
  const [selectedCredits, setSelectedCredits] = useState(10);
  const [checkingOut, setCheckingOut] = useState(false);
  const [devToppingUp, setDevToppingUp] = useState(false);
  const [orders, setOrders] = useState<PaymentOrderRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [payouts, setPayouts] = useState<CreatorPayoutRecord[]>([]);
  const [payoutCredits, setPayoutCredits] = useState(5);
  const [payoutMethod, setPayoutMethod] = useState<"stripe_connect" | "bank_wire" | "manual">("stripe_connect");
  const [payoutDest, setPayoutDest] = useState("");
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [transactions, setTransactions] = useState<
    Array<{
      id: string;
      txType: string;
      amountMicrocredits: number;
      balanceAfterMicrocredits: number;
      referenceType: string | null;
      createdAt: string;
    }>
  >([]);
  const [earnings, setEarnings] = useState<{
    totals: { grossMicrocredits: number; platformFeeMicrocredits: number; netMicrocredits: number };
    items: Array<{
      id: string;
      executionId: string;
      grossMicrocredits: number;
      platformFeeMicrocredits: number;
      netMicrocredits: number;
      createdAt: string;
    }>;
  } | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [verifyingSessionId, setVerifyingSessionId] = useState<string | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(() => {
    const sp = new URLSearchParams(window.location.search);
    const status = sp.get("checkout");
    if (status === "success") {
      return "Verifying your Stripe payment...";
    }
    if (status === "canceled") {
      return "Stripe checkout was canceled. No charges were made.";
    }
    return null;
  });

  async function load() {
    try {
      const [wRes, tRes, oRes, sRes] = await Promise.all([
        api.billingWallet(),
        api.billingTransactions(),
        api.billingOrders().catch(() => ({ orders: [] })),
        api.billingSubscriptions().catch(() => ({ subscriptions: [] })),
      ]);
      setWallet(wRes.wallet);
      setProviderStatus(wRes.paymentProvider);
      setTransactions(tRes.items);
      setOrders(oRes.orders);
      setSubscriptions(sRes.subscriptions);
      if (user.role === "developer" || user.role === "admin") {
        try {
          const [eRes, pRes] = await Promise.all([
            api.billingEarnings(),
            api.billingPayouts().catch(() => ({ payouts: [] })),
          ]);
          setEarnings(eRes);
          setPayouts(pRes.payouts);
        } catch {
          // ignore
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setCheckoutError("Your session is missing or expired. Please sign in again and retry.");
      } else {
        setCheckoutError(err instanceof Error ? err.message : "Failed to load billing details.");
      }
    }
  }

  async function confirmOrderSession(sessionId: string) {
    setCheckoutError(null);
    setVerifyingSessionId(sessionId);
    try {
      const res = await api.billingConfirmCheckout(sessionId);
      if (res.status === "completed") {
        setCheckoutNotice(
          res.applied
            ? `Payment verified! +${res.amountCredits ?? ""} MESH credits added to your balance.`
            : `Order already verified and credited.`,
        );
      } else if (res.status === "expired") {
        setCheckoutNotice("This Stripe checkout session expired without payment.");
      } else {
        setCheckoutNotice(
          `Stripe reports payment status: ${res.paymentStatus ?? "unpaid"}. Credits are added once paid.`,
        );
      }
      await load();
    } catch (err) {
      setCheckoutError(err instanceof ApiError ? err.message : "Failed to verify Stripe checkout.");
    } finally {
      setVerifyingSessionId(null);
    }
  }

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const status = sp.get("checkout");
    const sessionId = sp.get("session_id");
    if (status === "success" && sessionId) {
      sp.delete("checkout");
      sp.delete("session_id");
      const nextQs = sp.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${nextQs ? `?${nextQs}` : ""}`);
      void confirmOrderSession(sessionId);
      return;
    }
    void load();
  }, [user.id]);

  const unitCents = providerStatus?.creditPriceUsdCents ?? 100;
  const totalUsd = ((selectedCredits * unitCents) / 100).toFixed(2);

  async function startStripeCheckout() {
    setCheckoutError(null);
    setCheckoutNotice(null);
    setCheckingOut(true);
    try {
      const res = await api.billingCheckout(selectedCredits);
      if (res.simulated) {
        setCheckoutNotice(
          `Simulated hackathon checkout complete: +${selectedCredits} MESH credits added (order ${res.orderId.slice(0, 8)}).`,
        );
        await load();
        return;
      }
      if (res.url) {
        let safeUrl: URL;
        try {
          safeUrl = new URL(res.url);
        } catch {
          throw new Error("Invalid checkout redirect URL.");
        }
        if (safeUrl.protocol !== "https:") {
          throw new Error("Checkout redirect URL must use HTTPS.");
        }
        window.location.href = safeUrl.toString();
        return;
      }
      setCheckoutNotice(`Checkout session ${res.sessionId} created.`);
    } catch (err) {
      setCheckoutError(err instanceof ApiError ? err.message : "Payment provider unavailable.");
    } finally {
      setCheckingOut(false);
    }
  }

  async function runDevTestTopup() {
    setCheckoutError(null);
    setCheckoutNotice(null);
    setDevToppingUp(true);
    try {
      await api.devTestTopup(selectedCredits);
      setCheckoutNotice(`DEV TEST TOP-UP: added ${selectedCredits} MESH credits (non-production only).`);
      await load();
    } catch (err) {
      setCheckoutError(err instanceof ApiError ? err.message : "Dev test top-up failed.");
    } finally {
      setDevToppingUp(false);
    }
  }

  return (
    <div className="animate-view-in space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Usage & Billing</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            Backend-authoritative Mesh Credits ledger powered by Stripe Checkout & verified webhooks.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </header>

      {providerStatus?.mode === "simulated" && (
        <div
          className="flex items-start gap-2.5 rounded-xl px-4 py-3 text-[13px] text-[#b6d0e6]"
          style={{
            backgroundColor: "rgba(141, 179, 209, 0.08)",
            boxShadow: "0 0 0 1px rgba(141, 179, 209, 0.28)",
          }}
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8db3d1]" />
          <div>
            <strong className="font-medium text-[#f1f3f5]">Hackathon Simulated Payment Mode active.</strong>{" "}
            Checkouts instantly credit your backend wallet ledger without charging a real card. (Hard-disabled when{" "}
            <code className="font-mono text-[12px]">NODE_ENV=production</code>.)
          </div>
        </div>
      )}

      {providerStatus?.status === "unavailable" && (
        <div
          className="flex items-start gap-2.5 rounded-xl px-4 py-3 text-[13px] text-[#e7c489]"
          style={{
            backgroundColor: "rgba(216, 167, 86, 0.08)",
            boxShadow: "0 0 0 1px rgba(216, 167, 86, 0.25)",
          }}
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#d8a75c]" />
          <div>
            <strong className="font-medium text-[#f1f3f5]">Stripe gateway unavailable.</strong>{" "}
            {providerStatus.reason}
          </div>
        </div>
      )}

      {checkoutNotice && (
        <div
          className="flex items-start gap-2.5 rounded-xl px-4 py-3 text-[13px] text-[#8be0ad]"
          style={{
            backgroundColor: "rgba(92, 214, 141, 0.08)",
            boxShadow: "0 0 0 1px rgba(92, 214, 141, 0.25)",
          }}
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#5cd68d]" />
          <span>{checkoutNotice}</span>
        </div>
      )}

      {checkoutError && (
        <div
          role="alert"
          className="rounded-xl px-4 py-3 text-[13px] text-[#e8a3a3]"
          style={{
            backgroundColor: "rgba(226, 125, 125, 0.08)",
            boxShadow: "0 0 0 1px rgba(226, 125, 125, 0.25)",
          }}
        >
          {checkoutError}
        </div>
      )}

      <section className="panel overflow-hidden rounded-xl">
        <div className="grid divide-y divide-white/[0.06] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-4">
            <div className="flex items-center gap-1.5 text-[12px] text-[#8b93a1]">
              <span>Available balance</span>
              <HelpCard
                title="Mesh Credits & Reservations"
                badge="Ledger"
                body="1 MESH equals 1,000,000 integer microcredits to avoid floating-point drift. Before a paid hosted run starts, an atomic hold is moved to Reserved; if the run fails, unused holds are released automatically."
                example="1 MESH = 1,000,000 µMESH"
              />
            </div>
            <div className="mt-1.5 font-mono text-[22px] font-medium tabular-nums text-[#f1f3f5]">
              {formatCredits(wallet?.availableMicrocredits ?? 0)}{" "}
              <span className="text-[13px] text-[#8b93a1]">MESH</span>
            </div>
            <div className="mt-1 font-mono text-[12px] tabular-nums text-[#8b93a1]">
              Reserved holds: {formatCredits(wallet?.reservedMicrocredits ?? 0)} MESH
            </div>
          </div>
          <div className="space-y-3 px-5 py-4">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-[#8b93a1]">Buy credits (Stripe Checkout)</span>
              <span className="font-mono text-[12px] text-[#b4bac4]">
                ${totalUsd} USD ({selectedCredits} MESH)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CREDIT_PACKS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setSelectedCredits(amt)}
                  className={`rounded-md px-3 py-1.5 font-mono text-[12px] font-medium transition-colors ${
                    selectedCredits === amt
                      ? "bg-[#f1f3f5] text-[#0b0c0e]"
                      : "bg-[#171a20] text-[#b4bac4] hover:text-[#f1f3f5]"
                  }`}
                >
                  {amt} MESH
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={checkingOut}
                onClick={() => void startStripeCheckout()}
                className="btn-primary disabled:opacity-50"
              >
                <CreditCard className="h-3.5 w-3.5" />
                {checkingOut
                  ? "Processing…"
                  : providerStatus?.mode === "simulated"
                    ? "Simulate Checkout (Hackathon)"
                    : "Checkout with Stripe"}
              </button>
              {providerStatus?.devBypassEnabled && (
                <button
                  type="button"
                  disabled={devToppingUp}
                  onClick={() => void runDevTestTopup()}
                  className="btn-secondary text-[#e7c489] disabled:opacity-50"
                >
                  {devToppingUp ? "Adding…" : "Dev Test Top-Up"}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {earnings && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Creator Earnings & Payouts</h2>
            <HelpCard
              title="Creator Payouts"
              badge="Settlement"
              body="Net earnings reflect gross hosted-run charges minus the platform commission configured by admins. Submitting a payout atomically debits your wallet; if an admin rejects the request, credits are refunded automatically."
            />
          </div>
          <div className="panel grid divide-y divide-white/[0.06] overflow-hidden rounded-xl sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-4">
              <div className="text-[12px] text-[#8b93a1]">Gross revenue</div>
              <div className="mt-1 font-mono text-[16px] tabular-nums text-[#f1f3f5]">
                {formatCredits(earnings.totals.grossMicrocredits)} MESH
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[12px] text-[#8b93a1]">Platform commission</div>
              <div className="mt-1 font-mono text-[16px] tabular-nums text-[#8b93a1]">
                {formatCredits(earnings.totals.platformFeeMicrocredits)} MESH
              </div>
            </div>
            <div className="px-5 py-4">
              <div className="text-[12px] text-[#8b93a1]">Net earnings</div>
              <div className="mt-1 font-mono text-[16px] tabular-nums text-[#5cd68d]">
                {formatCredits(earnings.totals.netMicrocredits)} MESH
              </div>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!payoutDest.trim()) return;
              setPayoutBusy(true);
              setCheckoutError(null);
              setCheckoutNotice(null);
              try {
                await api.requestPayout({
                  amountCredits: payoutCredits,
                  payoutMethod,
                  destinationLabel: payoutDest.trim(),
                });
                setPayoutDest("");
                setCheckoutNotice(`Payout request for ${payoutCredits} MESH submitted for admin review.`);
                await load();
              } catch (err) {
                setCheckoutError(err instanceof ApiError ? err.message : "Payout request failed.");
              } finally {
                setPayoutBusy(false);
              }
            }}
            className="panel grid gap-3 rounded-xl p-4 sm:grid-cols-4 sm:items-end"
          >
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Amount (MESH)</span>
              <input
                type="number"
                min={1}
                value={payoutCredits}
                onChange={(e) => setPayoutCredits(Math.max(1, Number(e.target.value)))}
                className="field-input font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Method</span>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value as typeof payoutMethod)}
                className="field-input"
              >
                <option value="stripe_connect">Stripe Connect</option>
                <option value="bank_wire">Bank Wire</option>
                <option value="manual">Manual</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Destination label / account</span>
              <input
                required
                minLength={3}
                value={payoutDest}
                onChange={(e) => setPayoutDest(e.target.value)}
                placeholder="acct_... or last 4 digits"
                className="field-input font-mono"
              />
            </label>
            <button type="submit" disabled={payoutBusy} className="btn-secondary min-h-[38px] disabled:opacity-50">
              {payoutBusy ? "Submitting…" : "Request payout"}
            </button>
          </form>

          {payouts.length > 0 && (
            <div className="panel overflow-x-auto rounded-xl">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Requested</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Amount</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Method</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Destination</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {payouts.map((p) => (
                    <tr key={p.id} className="row-hover">
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12px] text-[#8b93a1]">
                        {new Date(p.requestedAt).toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px] tabular-nums text-[#f1f3f5]">
                        {formatCredits(p.amountMicrocredits)} MESH (${(p.amountCents / 100).toFixed(2)})
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px] text-[#b4bac4]">
                        {p.payoutMethod}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px] text-[#8b93a1]">
                        {p.destinationLabel}
                      </td>
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12px] text-[#d8a75c]">
                        {p.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {subscriptions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Subscriptions</h2>
          <div className="panel divide-y divide-white/[0.06] overflow-hidden rounded-xl">
            {subscriptions.map((sub) => (
              <div key={sub.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[13px]">
                <div>
                  <div className="font-medium text-[#f1f3f5]">
                    {sub.networkSlug} · <span className="text-[#b4bac4]">{sub.planName}</span>
                  </div>
                  <div className="font-mono text-[12px] text-[#8b93a1]">
                    status: {sub.status} · allowance:{" "}
                    {sub.allowanceRemaining === null ? "unlimited" : `${sub.allowanceRemaining} left`} · renews{" "}
                    {new Date(sub.currentPeriodEnd).toLocaleDateString()}
                  </div>
                </div>
                {sub.status === "active" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.cancelSubscription(sub.id);
                      setCheckoutNotice(`Canceled subscription to ${sub.networkSlug}.`);
                      await load();
                    }}
                    className="btn-secondary min-h-[30px] px-2.5 text-[12px]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {orders.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Checkout Orders</h2>
          <div className="panel overflow-hidden rounded-xl">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Created</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Provider</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Credits</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Amount</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {orders.map((ord) => (
                    <tr key={ord.id} className="row-hover">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-[#8b93a1]">
                        {new Date(ord.createdAt).toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#f1f3f5]">
                        {ord.provider}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-[#f1f3f5]">
                        {ord.amountCredits} MESH
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-[#b4bac4]">
                        ${(ord.amountCents / 100).toFixed(2)} {ord.currency.toUpperCase()}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-[#b4bac4]">
                        <div className="flex items-center gap-2">
                          <span>{ord.status}</span>
                          {ord.provider === "stripe" && ord.status === "pending" && ord.providerSessionId && (
                            <button
                              type="button"
                              disabled={verifyingSessionId === ord.providerSessionId}
                              onClick={() => void confirmOrderSession(ord.providerSessionId!)}
                              className="btn-secondary min-h-[24px] px-2 text-[11px]"
                            >
                              {verifyingSessionId === ord.providerSessionId ? "Checking..." : "Verify"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Transaction Ledger</h2>
        <div className="panel overflow-hidden rounded-xl">
          {transactions.length === 0 ? (
            <div className="px-5 py-6 text-[13px] text-[#8b93a1]">No credit transactions recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[12px] text-[#8b93a1]">
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Timestamp</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Type</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Amount</th>
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Balance after</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="row-hover">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-[#8b93a1]">
                        {new Date(tx.createdAt).toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-[#f1f3f5]">
                        {tx.txType}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums ${
                          tx.amountMicrocredits >= 0 ? "text-[#5cd68d]" : "text-[#e27d7d]"
                        }`}
                      >
                        {tx.amountMicrocredits >= 0 ? "+" : ""}
                        {formatCredits(tx.amountMicrocredits)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-[12px] tabular-nums text-[#b4bac4]">
                        {formatCredits(tx.balanceAfterMicrocredits)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
