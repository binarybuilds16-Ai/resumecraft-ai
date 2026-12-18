import React, { useEffect, useState } from 'react';
import { fetchPublicMetaConfig, type PublicMetaConfig } from '../services/platformClient';

interface AdSlotProps {
  placement: 'dashboard' | 'templates';
  userIsAdFree?: boolean;
  className?: string;
}

/**
 * Policy-safe, feature-flagged Google AdSense slot.
 * - Disabled by default until enabled in Admin Panel AND publisher/slot IDs are set.
 * - Automatically hidden for Pro / Ad-Free accounts.
 * - Never mounted near resume canvas, editor forms, or export buttons.
 */
export const AdSlot: React.FC<AdSlotProps> = ({ placement, userIsAdFree = false, className = '' }) => {
  const [config, setConfig] = useState<PublicMetaConfig | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicMetaConfig().then((meta) => {
      if (active) setConfig(meta);
    });
    return () => {
      active = false;
    };
  }, []);

  if (userIsAdFree || !config?.featureFlags.adsEnabled) {
    return null;
  }

  const publisherId = config.featureFlags.adsensePublisherId?.trim() || '';
  const slotId =
    (placement === 'dashboard'
      ? config.featureFlags.adsenseSlotDashboard
      : config.featureFlags.adsenseSlotTemplates)?.trim() || '';

  if (!/^ca-pub-\d{10,20}$/.test(publisherId) || !/^\d{6,20}$/.test(slotId)) {
    return null;
  }

  return (
    <aside
      aria-label="Sponsored content"
      className={`rounded-2xl border border-[var(--line)] bg-[var(--surface)]/70 p-3 text-center ${className}`}
    >
      <div className="mb-1 text-[10px] font-medium tracking-[0.08em] text-[var(--muted)] uppercase">
        Sponsored
      </div>
      <ins
        className="adsbygoogle block min-h-[90px]"
        data-ad-client={publisherId}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
};
