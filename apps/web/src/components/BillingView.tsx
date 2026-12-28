import { useEffect, useState } from "react";
import { AlertCircle, CreditCard, RefreshCw } from "lucide-react";
import { api, ApiError, formatCredits, type PublicUser, type WalletSummary } from "../api";

export function BillingView({ user }: { user: PublicUser }) {
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [providerStatus, setProviderStatus] = useState<{
    status: "available" | "unavailable";
    provider: string | null;
    reason: string | null;
  } | null>(null);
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

  async function load() {
    const [wRes, tRes] = await Promise.all([api.billingWallet(), api.billingTransactions()]);
    setWallet(wRes.wallet);
    setProviderStatus(wRes.paymentProvider);
    setTransactions(tRes.items);
    if (user.role === "developer" || user.role === "admin") {
      try {
        setEarnings(await api.billingEarnings());
      } catch {
        // ignore
      }
    }
  }

  useEffect(() => {
    void load();
  }, [user.id]);

  async function tryCheckout() {
    setCheckoutError(null);
    try {
      await api.billingCheckout(10);
    } catch (err) {
      setCheckoutError(err instanceof ApiError ? err.message : "Payment provider unavailable.");
    }
  }

  return (
    <div className="animate-view-in space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Usage & Billing</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            Backend-authoritative Mesh Credits ledger. Client balances are never trusted.
          </p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-secondary">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </header>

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
            <strong className="font-medium text-[#f1f3f5]">Payment gateway unavailable.</strong>{" "}
            {providerStatus.reason}
          </div>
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
        <div className="grid divide-y divide-white/[0.06] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-4">
            <div className="text-[12px] text-[#8b93a1]">Available balance</div>
            <div className="mt-1.5 font-mono text-[20px] font-medium tabular-nums text-[#f1f3f5]">
              {formatCredits(wallet?.availableMicrocredits ?? 0)} <span className="text-[13px] text-[#8b93a1]">MESH</span>
            </div>
          </div>
          <div className="px-5 py-4">
            <div className="text-[12px] text-[#8b93a1]">Reserved holds</div>
            <div className="mt-1.5 font-mono text-[20px] font-medium tabular-nums text-[#b4bac4]">
              {formatCredits(wallet?.reservedMicrocredits ?? 0)} <span className="text-[13px] text-[#8b93a1]">MESH</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <div>
              <div className="text-[12px] text-[#8b93a1]">Credit checkout</div>
              <div className="mt-1 text-[13px] text-[#d8a75c]">
                {providerStatus?.status === "available" ? "Ready" : "Not configured"}
              </div>
            </div>
            <button type="button" onClick={() => void tryCheckout()} className="btn-secondary">
              <CreditCard className="h-3.5 w-3.5" /> Buy
            </button>
          </div>
        </div>
      </section>

      {earnings && (
        <section className="space-y-3">
          <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Creator Earnings</h2>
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
