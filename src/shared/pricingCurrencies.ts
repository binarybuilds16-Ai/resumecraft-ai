/**
 * Global Multi-Currency Pricing & Auto Location Detection Catalog
 *
 * Anchored on regional Purchasing Power Parity (PPP) & standard global SaaS pricing:
 * India (`INR`) = ₹499/mo · Global Tier-1 (`USD`, `EUR`, `GBP`, etc.) tailored per market.
 * Zero DOM dependencies so it runs identically in Express (Node 22), React/Vite, and scripts.
 */

export const SUPPORTED_CURRENCY_CODES = [
  'USD',
  'EUR',
  'INR',
  'GBP',
  'CAD',
  'AUD',
  'SGD',
  'AED',
  'JPY',
  'CHF',
] as const;

export type SupportedCurrencyCode = (typeof SUPPORTED_CURRENCY_CODES)[number];

export interface CurrencySpec {
  code: SupportedCurrencyCode;
  name: string;
  symbol: string;
  regionLabel: string;
  /** Number of decimal digits in ISO 4217 / Razorpay minor units (0 for JPY, 2 for others). */
  decimals: 0 | 2;
  /** Authoritative Pro Monthly price when base INR is ₹499. */
  proMonthlyAmount: number;
  /** Locale used for clean Intl currency formatting. */
  intlLocale: string;
}

export const CURRENCY_CATALOG: Record<SupportedCurrencyCode, CurrencySpec> = {
  INR: {
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    regionLabel: 'India',
    decimals: 2,
    proMonthlyAmount: 499,
    intlLocale: 'en-IN',
  },
  USD: {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    regionLabel: 'United States & Global',
    decimals: 2,
    proMonthlyAmount: 9,
    intlLocale: 'en-US',
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    regionLabel: 'Eurozone (EU)',
    decimals: 2,
    proMonthlyAmount: 9,
    intlLocale: 'de-DE',
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    regionLabel: 'United Kingdom',
    decimals: 2,
    proMonthlyAmount: 7,
    intlLocale: 'en-GB',
  },
  CAD: {
    code: 'CAD',
    name: 'Canadian Dollar',
    symbol: 'CA$',
    regionLabel: 'Canada',
    decimals: 2,
    proMonthlyAmount: 12,
    intlLocale: 'en-CA',
  },
  AUD: {
    code: 'AUD',
    name: 'Australian Dollar',
    symbol: 'A$',
    regionLabel: 'Australia & NZ',
    decimals: 2,
    proMonthlyAmount: 14,
    intlLocale: 'en-AU',
  },
  SGD: {
    code: 'SGD',
    name: 'Singapore Dollar',
    symbol: 'S$',
    regionLabel: 'Singapore',
    decimals: 2,
    proMonthlyAmount: 12,
    intlLocale: 'en-SG',
  },
  AED: {
    code: 'AED',
    name: 'UAE Dirham',
    symbol: 'AED',
    regionLabel: 'UAE & Gulf',
    decimals: 2,
    proMonthlyAmount: 33,
    intlLocale: 'en-AE',
  },
  JPY: {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    regionLabel: 'Japan',
    decimals: 0,
    proMonthlyAmount: 1200,
    intlLocale: 'ja-JP',
  },
  CHF: {
    code: 'CHF',
    name: 'Swiss Franc',
    symbol: 'CHF',
    regionLabel: 'Switzerland',
    decimals: 2,
    proMonthlyAmount: 9,
    intlLocale: 'de-CH',
  },
};

export const TOP_CURRENCIES_LIST: CurrencySpec[] = SUPPORTED_CURRENCY_CODES.map(
  (code) => CURRENCY_CATALOG[code]
);

/** Direct ISO-3166-1 alpha-2 country code -> Currency mapping. */
const COUNTRY_TO_CURRENCY: Record<string, SupportedCurrencyCode> = {
  IN: 'INR',
  US: 'USD',
  PR: 'USD',
  GB: 'GBP',
  UK: 'GBP',
  GG: 'GBP',
  JE: 'GBP',
  IM: 'GBP',
  CA: 'CAD',
  AU: 'AUD',
  NZ: 'AUD',
  SG: 'SGD',
  AE: 'AED',
  SA: 'AED',
  QA: 'AED',
  KW: 'AED',
  BH: 'AED',
  OM: 'AED',
  JP: 'JPY',
  CH: 'CHF',
  LI: 'CHF',
  // Eurozone (20 members + microstates)
  AT: 'EUR',
  BE: 'EUR',
  CY: 'EUR',
  DE: 'EUR',
  EE: 'EUR',
  ES: 'EUR',
  FI: 'EUR',
  FR: 'EUR',
  GR: 'EUR',
  HR: 'EUR',
  IE: 'EUR',
  IT: 'EUR',
  LT: 'EUR',
  LU: 'EUR',
  LV: 'EUR',
  MT: 'EUR',
  NL: 'EUR',
  PT: 'EUR',
  SI: 'EUR',
  SK: 'EUR',
  AD: 'EUR',
  MC: 'EUR',
  SM: 'EUR',
  VA: 'EUR',
};

/** Zero-API client fallback mapping IANA timezones to ISO country codes. */
const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Delhi': 'IN',
  'Asia/Mumbai': 'IN',
  'Europe/London': 'GB',
  'Europe/Belfast': 'GB',
  'Europe/Zurich': 'CH',
  'Asia/Tokyo': 'JP',
  'Asia/Singapore': 'SG',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Asia/Qatar': 'QA',
  'Asia/Kuwait': 'KW',
  'Asia/Bahrain': 'BH',
  'Asia/Muscat': 'OM',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Australia/Adelaide': 'AU',
  'Australia/Hobart': 'AU',
  'Australia/Darwin': 'AU',
  'Pacific/Auckland': 'NZ',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/Edmonton': 'CA',
  'America/Winnipeg': 'CA',
  'America/Halifax': 'CA',
  'America/St_Johns': 'CA',
  'America/Montreal': 'CA',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'Europe/Berlin': 'DE',
  'Europe/Munich': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Vienna': 'AT',
  'Europe/Dublin': 'IE',
  'Europe/Lisbon': 'PT',
  'Europe/Helsinki': 'FI',
  'Europe/Athens': 'GR',
  'Europe/Luxembourg': 'LU',
  'Europe/Bratislava': 'SK',
  'Europe/Ljubljana': 'SI',
  'Europe/Tallinn': 'EE',
  'Europe/Riga': 'LV',
  'Europe/Vilnius': 'LT',
  'Europe/Zagreb': 'HR',
  'Europe/Malta': 'MT',
  'Asia/Nicosia': 'CY',
};

export function normalizeCurrencyCode(raw: string | null | undefined): SupportedCurrencyCode | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  return (SUPPORTED_CURRENCY_CODES as readonly string[]).includes(upper)
    ? (upper as SupportedCurrencyCode)
    : null;
}

export function normalizeCountryCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean) || clean === 'XX' || clean === 'T1') return null;
  return clean;
}

export function currencyForCountry(countryCode: string | null | undefined): SupportedCurrencyCode {
  const cc = normalizeCountryCode(countryCode);
  if (!cc) return 'USD';
  return COUNTRY_TO_CURRENCY[cc] || 'USD';
}

export function countryFromAcceptLanguage(headerVal: string | null | undefined): string | null {
  if (!headerVal) return null;
  // e.g. "en-IN,en-US;q=0.9,en;q=0.8" -> pick first explicit region subtag
  const parts = headerVal.split(',');
  for (const part of parts) {
    const tag = part.split(';')[0]?.trim();
    if (!tag) continue;
    const match = tag.match(/^[a-z]{2,3}[-_]([A-Za-z]{2})\b/);
    if (match) {
      const cc = normalizeCountryCode(match[1]);
      if (cc) return cc;
    }
  }
  return null;
}

export function detectClientCountryCode(): string | null {
  if (typeof Intl !== 'undefined') {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && TIMEZONE_TO_COUNTRY[tz]) {
        return TIMEZONE_TO_COUNTRY[tz];
      }
      // Generic regional prefix match
      if (tz?.startsWith('Australia/')) return 'AU';
      if (tz?.startsWith('Canada/')) return 'CA';
      if (tz?.startsWith('US/')) return 'US';
    } catch {
      // ignore
    }
  }

  if (typeof navigator !== 'undefined') {
    const langs = [...(navigator.languages || []), navigator.language].filter(Boolean);
    for (const lang of langs) {
      const match = lang.match(/^[a-z]{2,3}[-_]([A-Za-z]{2})\b/);
      if (match) {
        const cc = normalizeCountryCode(match[1]);
        if (cc) return cc;
      }
    }
  }
  return null;
}

/**
 * Authoritative server/client price computation for a pack in any of the 10 supported currencies.
 * If Admin adjusts `basePriceInr` away from default ₹499, other currencies scale proportionally.
 */
export function getProPriceForCurrency(
  currency: SupportedCurrencyCode,
  basePriceInr = 499
): {
  currency: SupportedCurrencyCode;
  amount: number;
  minorUnits: number;
  formatted: string;
  formattedFree: string;
  spec: CurrencySpec;
} {
  const spec = CURRENCY_CATALOG[currency] || CURRENCY_CATALOG.USD;
  let amount: number;
  if (currency === 'INR') {
    amount = Math.max(0, Math.round(basePriceInr));
  } else if (basePriceInr === 499) {
    amount = spec.proMonthlyAmount;
  } else {
    const ratio = basePriceInr / 499;
    amount = Math.max(1, Math.round(spec.proMonthlyAmount * ratio));
  }

  const multiplier = spec.decimals === 0 ? 1 : 100;
  const minorUnits = Math.round(amount * multiplier);

  return {
    currency: spec.code,
    amount,
    minorUnits,
    formatted: formatPriceDisplay(amount, spec.code),
    formattedFree: formatPriceDisplay(0, spec.code),
    spec,
  };
}

export function buildAllCurrencyPrices(
  basePriceInr = 499
): Record<SupportedCurrencyCode, { amount: number; minorUnits: number; formatted: string }> {
  const out = {} as Record<
    SupportedCurrencyCode,
    { amount: number; minorUnits: number; formatted: string }
  >;
  for (const code of SUPPORTED_CURRENCY_CODES) {
    const p = getProPriceForCurrency(code, basePriceInr);
    out[code] = { amount: p.amount, minorUnits: p.minorUnits, formatted: p.formatted };
  }
  return out;
}

export function formatPriceDisplay(amount: number, currency: SupportedCurrencyCode): string {
  const spec = CURRENCY_CATALOG[currency] || CURRENCY_CATALOG.USD;
  const rounded = Math.round(amount);
  if (spec.code === 'AED') return `AED ${rounded}`;
  if (spec.code === 'CHF') return `CHF ${rounded}`;
  if (spec.code === 'JPY') return `¥${rounded.toLocaleString('en-US')}`;
  if (spec.code === 'INR') return `₹${rounded.toLocaleString('en-IN')}`;
  return `${spec.symbol}${rounded}`;
}

export function formatMinorUnitsDisplay(
  minorUnits: number,
  rawCurrency: string | null | undefined
): string {
  const code = normalizeCurrencyCode(rawCurrency) || 'USD';
  const spec = CURRENCY_CATALOG[code];
  const divisor = spec.decimals === 0 ? 1 : 100;
  return formatPriceDisplay(minorUnits / divisor, code);
}
