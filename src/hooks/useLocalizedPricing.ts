import { useCallback, useEffect, useState } from 'react';
import {
  CURRENCY_CATALOG,
  currencyForCountry,
  detectClientCountryCode,
  getProPriceForCurrency,
  normalizeCurrencyCode,
  type SupportedCurrencyCode,
} from '../shared/pricingCurrencies';
import { fetchPublicMetaConfig } from '../services/platformClient';

const STORAGE_KEY = 'rc_preferred_currency';
const CURRENCY_EVENT = 'rc-currency-change';

function getSavedOverride(): SupportedCurrencyCode | null {
  if (typeof window === 'undefined') return null;
  try {
    return normalizeCurrencyCode(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function resolveInitialAutoCurrency(): {
  currency: SupportedCurrencyCode;
  countryCode: string | null;
} {
  const cc = detectClientCountryCode();
  return {
    countryCode: cc,
    currency: cc ? currencyForCountry(cc) : 'USD',
  };
}

export function useLocalizedPricing(basePriceInr = 499) {
  const [manualCurrency, setManualCurrency] = useState<SupportedCurrencyCode | null>(() =>
    getSavedOverride()
  );
  const [autoState, setAutoState] = useState<{
    currency: SupportedCurrencyCode;
    countryCode: string | null;
    source: 'cdn_header' | 'timezone_locale' | 'default';
  }>(() => {
    const initial = resolveInitialAutoCurrency();
    return {
      currency: initial.currency,
      countryCode: initial.countryCode,
      source: initial.countryCode ? 'timezone_locale' : 'default',
    };
  });

  useEffect(() => {
    let active = true;
    void fetchPublicMetaConfig().then((meta) => {
      if (!active || !meta?.detectedGeo) return;
      const geo = meta.detectedGeo;
      const serverCurrency = normalizeCurrencyCode(geo.currency);
      // Trust server CDN IP geo (Cloudflare / GCP / CloudFront) over browser timezone heuristic
      if (geo.source === 'cdn_header' && serverCurrency) {
        setAutoState({
          currency: serverCurrency,
          countryCode: geo.countryCode || null,
          source: 'cdn_header',
        });
        return;
      }
      // If browser timezone/locale failed to detect a country, accept Accept-Language geo
      setAutoState((prev) => {
        if (prev.countryCode) return prev;
        if (geo.countryCode && serverCurrency) {
          return {
            currency: serverCurrency,
            countryCode: geo.countryCode,
            source: 'timezone_locale',
          };
        }
        return prev;
      });
    });

    const onSync = () => {
      setManualCurrency(getSavedOverride());
    };
    window.addEventListener(CURRENCY_EVENT, onSync);
    window.addEventListener('storage', onSync);
    return () => {
      active = false;
      window.removeEventListener(CURRENCY_EVENT, onSync);
      window.removeEventListener('storage', onSync);
    };
  }, []);

  const setPreferredCurrency = useCallback((code: SupportedCurrencyCode | null) => {
    try {
      if (code) {
        localStorage.setItem(STORAGE_KEY, code);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage failure
    }
    setManualCurrency(code);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CURRENCY_EVENT));
    }
  }, []);

  const activeCurrency: SupportedCurrencyCode = manualCurrency || autoState.currency || 'USD';
  const priced = getProPriceForCurrency(activeCurrency, basePriceInr);
  const spec = CURRENCY_CATALOG[activeCurrency] || CURRENCY_CATALOG.USD;

  return {
    currency: activeCurrency,
    isAutoDetected: manualCurrency === null,
    detectedCountryCode: autoState.countryCode,
    detectionSource: autoState.source,
    proPriceFormatted: priced.formatted,
    proAmount: priced.amount,
    freePriceFormatted: priced.formattedFree,
    spec,
    setPreferredCurrency,
  };
}
