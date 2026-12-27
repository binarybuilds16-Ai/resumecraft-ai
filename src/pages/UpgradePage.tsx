import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Coins, CreditCard, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button, Card } from '../components/ui/Primitives';
import { useLocalizedPricing } from '../hooks/useLocalizedPricing';
import {
  createRazorpayOrderClient,
  fetchPublicMetaConfig,
  fetchWallet,
  type PublicMetaConfig,
  restorePurchasesClient,
  verifyRazorpayPaymentClient,
  type WalletResponse,
} from '../services/platformClient';
import { formatMinorUnitsDisplay } from '../shared/pricingCurrencies';
import { useAuthStore } from '../stores/useAuthStore';
import { useUiStore } from '../stores/useUiStore';

interface RazorpayCheckoutInstance {
  open: () => void;
  on?: (event: string, cb: (response: unknown) => void) => void;
}

interface WindowWithRazorpay extends Window {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckoutInstance;
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as WindowWithRazorpay).Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as WindowWithRazorpay).Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as WindowWithRazorpay).Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const UpgradePage: React.FC = () => {
  const navigate = useNavigate();
  const { isGuest, user, plan: storePlan, setPlan } = useAuthStore();
  const { addToast } = useUiStore();

  const [meta, setMeta] = useState<PublicMetaConfig | null>(null);
  const [walletData, setWalletData] = useState<WalletResponse | null>(null);
  const [busyPackId, setBusyPackId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const proPack =
    meta?.pricingPacks?.find((p) => p.type === 'subscription' || p.id === 'pro_monthly') || {
      id: 'pro_monthly',
      name: 'Pro Monthly',
      type: 'subscription' as const,
      priceInr: 499,
      creditsGranted: 100,
      durationDays: 30,
      active: true,
      description:
        'Watermark-free exports, unlocked editable Word (.docx), all 50 templates, batch JD bullet tailoring, matched PDF cover letters, Salary Negotiation Playbook & Public Portfolio.',
    };

  const {
    currency,
    proPriceFormatted,
    freePriceFormatted,
  } = useLocalizedPricing(proPack.priceInr);

  const loadBilling = useCallback(async () => {
    const [m, w] = await Promise.all([
      fetchPublicMetaConfig(true),
      !isGuest && user ? fetchWallet() : Promise.resolve(null),
    ]);
    if (m) setMeta(m);
    if (w) {
      setWalletData(w);
      if (w.plan) setPlan(w.plan);
    }
  }, [isGuest, user, setPlan]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const handleCheckoutPack = async (packId: string) => {
    if (isGuest || !user) {
      navigate('/signup');
      return;
    }
    setBusyPackId(packId);
    try {
      const res = await createRazorpayOrderClient(packId, currency);
      if (!res.ok) {
        addToast({ title: res.message || 'Could not start checkout', variant: 'error' });
        return;
      }
      if (res.mode === 'sandbox_unconfigured' || !res.keyId || !res.order) {
        addToast({
          title: 'Razorpay Test Order Created (Sandbox)',
          description: `Order ${res.order?.id || ''} logged for ${res.order?.displayAmount || proPriceFormatted} (${res.order?.currency || currency}). Add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET on the server to open Razorpay Checkout.`,
          variant: 'success',
        });
        await loadBilling();
        return;
      }

      const loaded = await loadRazorpayCheckoutScript();
      const RazorpayCtor = (window as WindowWithRazorpay).Razorpay;
      if (!loaded || !RazorpayCtor) {
        addToast({
          title: `Razorpay ${res.mode === 'live' ? 'Live' : 'Test'} Order Ready`,
          description: `Order ${res.order.id} created for ${res.order.displayAmount || formatMinorUnitsDisplay(res.order.amount, res.order.currency)}, but checkout script failed to load.`,
          variant: 'warning',
        });
        return;
      }

      const checkout = new RazorpayCtor({
        key: res.keyId,
        amount: res.order.amount,
        currency: res.order.currency,
        name: 'ResumeCraft AI',
        description: res.order.packName,
        order_id: res.order.id,
        prefill: {
          email: user.email || undefined,
          name: user.displayName || undefined,
        },
        theme: { color: '#0F6B4F' },
        handler: async (paymentResp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verified = await verifyRazorpayPaymentClient({
            orderId: paymentResp.razorpay_order_id,
            paymentId: paymentResp.razorpay_payment_id,
            signature: paymentResp.razorpay_signature,
          });
          if (verified.ok) {
            const unlockedPlan = verified.entitlements?.plan || 'pro';
            setPlan(unlockedPlan);
            addToast({
              title: 'Pro unlocked — export watermarks removed',
              description: `Plan: ${unlockedPlan.toUpperCase()} · Credits: ${verified.entitlements?.balance ?? 0}`,
              variant: 'success',
            });
            await loadBilling();
          } else {
            addToast({
              title: verified.message || 'Payment verification failed',
              variant: 'error',
            });
          }
        },
      });
      checkout.on?.('payment.failed', () => {
        addToast({ title: 'Payment was cancelled or failed', variant: 'warning' });
      });
      checkout.open();
    } finally {
      setBusyPackId(null);
    }
  };

  const handleRestore = async () => {
    if (isGuest || !user) return;
    setRestoring(true);
    try {
      const res = await restorePurchasesClient();
      if (res.ok) {
        if (res.entitlements?.plan) setPlan(res.entitlements.plan);
        addToast({
          title: 'Entitlements synced',
          description: `Plan: ${(res.entitlements?.plan || 'free').toUpperCase()} · Credits: ${res.entitlements?.balance ?? 0}`,
          variant: 'success',
        });
        await loadBilling();
      } else {
        addToast({ title: res.message || 'Could not restore purchases', variant: 'error' });
      }
    } finally {
      setRestoring(false);
    }
  };

  const activePlan = isGuest ? 'free' : walletData?.plan || storePlan || 'free';
  const creditBalance = walletData?.wallet?.balance ?? 0;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
            Plans &amp; Pro Suite
          </p>
          <h1 className="mt-2 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-4xl">
            Start free. Upgrade when you&apos;re ready.
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
            {activePlan === 'pro'
              ? 'Your Pro subscription is active. Enjoy watermark-free downloads, unlocked editable Word (.docx), all 50 layouts, and full AI career tools.'
              : 'Build and export ATS-ready resumes for free, or unlock the full executive career suite with Pro.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isGuest && user && (
            <Button variant="secondary" size="sm" disabled={restoring} onClick={() => void handleRestore()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {restoring ? 'Syncing...' : 'Restore purchases'}
            </Button>
          )}
        </div>
      </div>

      {/* Wallet & Current Entitlements */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="text-xs text-[var(--muted)]">Active Plan</div>
          <div className="mt-1 font-display text-2xl text-[var(--ink)]">
            {isGuest ? 'Guest Mode (Free)' : activePlan === 'pro' ? 'Pro Plan' : 'Free Plan'}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">
            {isGuest
              ? `${meta?.quotas.guestDailyLimit ?? 3} AI actions/day · Watermarked exports`
              : activePlan === 'pro'
                ? `${meta?.quotas.proDailyLimit ?? 100} AI actions/day · No watermark · Ad-Free`
                : `${meta?.quotas.freeDailyLimit ?? 20} AI actions/day · Watermarked exports`}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
            <Coins className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>AI Quota &amp; Credits</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[var(--ink)]">
            {creditBalance} credits
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">
            Automatically used only after your daily quota is reached.
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Payment Verification</span>
          </div>
          <div className="mt-1 font-display text-xl text-[var(--ink)]">
            {meta?.featureFlags.livePaymentsEnabled ? 'Razorpay Live' : 'Razorpay Test Mode'}
          </div>
          <div className="mt-1 text-xs text-[var(--muted)]">
            Server-side HMAC-SHA256 verification &amp; idempotent entitlement ledger.
          </div>
        </Card>
      </div>

      {/* Two Plans: Free & Pro Suite */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Free Plan */}
        <Card className="flex flex-col justify-between p-7">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
                Free Tier
              </span>
              {activePlan === 'free' && (
                <span className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--ink)]">
                  Current plan
                </span>
              )}
            </div>
            <h2 className="mt-2 font-display text-2xl font-medium text-[var(--ink)]">Free</h2>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-display text-4xl text-[var(--ink)] tabular-nums">
                {freePriceFormatted}
              </span>
              <span className="text-xs text-[var(--muted)]">/ month</span>
            </div>
            <ul className="mt-5 space-y-2.5 text-xs text-[var(--muted)]">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>36 core resume templates &amp; 14 ATS fonts</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>PDF, Word (.docx), Plain Text &amp; HTML exports (with subtle bottom-right logo)</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>Cloud drafts, version history &amp; 10-rule Resume Health check</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>{meta?.quotas.freeDailyLimit ?? 20} daily AI actions ({meta?.quotas.guestDailyLimit ?? 3}/day Guest)</span>
              </li>
            </ul>
          </div>

          <Button
            className="mt-6 w-full"
            variant="secondary"
            onClick={() => navigate('/app')}
          >
            Continue on Free Plan
          </Button>
        </Card>

        {/* Pro Plan */}
        <Card className="relative flex flex-col justify-between border-[#0F766E] p-7 ring-1 ring-[#0F766E]/15">
          <span className="absolute top-6 right-6 rounded-full bg-[#0F766E] px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-white uppercase">
            Most Popular
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tracking-[0.06em] text-[#0F766E] uppercase">
                Pro Suite
              </span>
              <span className="font-mono text-[11px] text-[var(--muted)]">
                {activePlan === 'pro' ? '· Active' : `· +${proPack.creditsGranted} credits`}
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-medium text-[var(--ink)]">
              Pro
            </h2>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-display text-4xl text-[var(--ink)] tabular-nums">
                {proPriceFormatted}
              </span>
              <span className="text-xs text-[var(--muted)]">/ month ({proPack.durationDays} days)</span>
            </div>
            <div className="mt-5 text-[11px] font-semibold tracking-[0.04em] text-[var(--ink)] uppercase">
              Everything in Free, plus:
            </div>
            <ul className="mt-3 space-y-2.5 text-xs text-[var(--muted)]">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                <span>Watermark-free PDF, Word (.docx), HTML &amp; Plain Text downloads</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                <span>Editable unlocked Word (.docx) files &amp; all 14 exclusive Pro layouts</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                <span>1-Click Batch JD Bullet Tailoring + Matched PDF Cover Letters &amp; Referral Kit</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                <span>Salary &amp; Offer Negotiation Playbook (emails, call scripts &amp; rebuttals)</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                <span>Daily AI quota ({meta?.quotas.proDailyLimit ?? 100}/day), Mock Interviews, Portfolio &amp; ad-free</span>
              </li>
            </ul>
          </div>

          <Button
            className="mt-6 w-full"
            variant="accent"
            disabled={busyPackId === proPack.id || activePlan === 'pro'}
            onClick={() => void handleCheckoutPack(proPack.id)}
          >
            <CreditCard className="h-4 w-4" />
            {activePlan === 'pro'
              ? 'Pro Active (Full Suite Unlocked)'
              : isGuest
                ? `Sign up to upgrade — ${proPriceFormatted}/mo`
                : busyPackId === proPack.id
                  ? 'Creating order...'
                  : meta?.featureFlags.livePaymentsEnabled
                    ? `Upgrade to Pro — ${proPriceFormatted}/mo`
                    : `Upgrade to Pro (Test) — ${proPriceFormatted}/mo`}
          </Button>
        </Card>
      </div>

      <p className="text-center text-xs text-[var(--muted)]">
        Review the total before paying. <a className="underline" href="/refunds">Refund policy</a>
      </p>

      {/* Recent Credit Ledger */}
      {!isGuest && walletData?.wallet && walletData.wallet.ledger.length > 0 && (
        <Card className="p-6">
          <h2 className="font-display text-xl text-[var(--ink)]">Credit Wallet Activity</h2>
          <div className="mt-3 space-y-2 text-xs">
            {walletData.wallet.ledger.slice(0, 10).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5"
              >
                <span className="text-[var(--ink)]">{entry.reason}</span>
                <div className="flex items-center gap-3 font-mono">
                  <span className={entry.delta >= 0 ? 'text-[var(--accent-ink)]' : 'text-[var(--danger)]'}>
                    {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                  </span>
                  <span className="text-[var(--muted)]">Bal: {entry.balanceAfter}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
