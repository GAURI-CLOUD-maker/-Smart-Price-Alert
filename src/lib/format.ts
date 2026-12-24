import type { Timestamp } from 'firebase/firestore';
import type { CurrencyCode, Platform, ProductStatus } from '../types/models';

export const PLATFORM_LABELS: Record<Platform, string> = {
  amazon: 'Amazon',
  flipkart: 'Flipkart',
  meesho: 'Meesho',
  myntra: 'Myntra',
  other: 'Store'
};

export const STATUS_LABELS: Record<ProductStatus, string> = {
  active: 'Monitoring',
  price_drop: 'Price dropped',
  price_increase: 'Price increased',
  target_reached: 'Target reached',
  manual_only: 'Manual update',
  paused: 'Paused'
};

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  if (!Number.isFinite(amount)) return currency === 'USD' ? '$0' : '₹0';
  const locale = currency === 'USD' ? 'en-US' : 'en-IN';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2
  }).format(amount);
}

export function formatDate(value?: Timestamp | Date | string | null): string {
  if (!value) return '—';
  let date: Date;
  if (typeof value === 'string') {
    date = new Date(value);
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value.toDate === 'function') {
    date = value.toDate();
  } else {
    return '—';
  }
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

export function formatShortDate(value?: Timestamp | Date | string | null): string {
  if (!value) return '';
  let date: Date;
  if (typeof value === 'string') date = new Date(value);
  else if (value instanceof Date) date = value;
  else if (typeof value.toDate === 'function') date = value.toDate();
  else return '';
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short'
  }).format(date);
}

export function calculatePriceChange(previousPrice: number, currentPrice: number) {
  const diff = Math.round((currentPrice - previousPrice) * 100) / 100;
  const percent = previousPrice > 0 ? Math.round((Math.abs(diff) / previousPrice) * 1000) / 10 : 0;
  const isDrop = diff < 0;
  const isIncrease = diff > 0;
  return {
    diff,
    dropAmount: isDrop ? Math.abs(diff) : 0,
    increaseAmount: isIncrease ? diff : 0,
    percent,
    isDrop,
    isIncrease
  };
}

export function safeExternalHref(url?: string | null): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '#';
}

export function buildDedupeKey(productId: string, previousPrice: number, currentPrice: number): string {
  const prev = String(Math.round(previousPrice * 100));
  const curr = String(Math.round(currentPrice * 100));
  const cleanProduct = productId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 60);
  return `drop_${cleanProduct}_${prev}_${curr}`.slice(0, 128);
}

export function formatAlertMessage(
  productName: string,
  previousPrice: number,
  currentPrice: number,
  dropAmount: number,
  discountPercent: number,
  currency: CurrencyCode = 'INR'
): string {
  return [
    'Your tracked product price has decreased!',
    `Product: ${productName}`,
    `Previous Price: ${formatCurrency(previousPrice, currency)}`,
    `Current Price: ${formatCurrency(currentPrice, currency)}`,
    `Price Drop: ${formatCurrency(dropAmount, currency)}`,
    `Discount: ${discountPercent}%`
  ].join('\n');
}

export function detectPlatformClient(url: string): Platform {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('amazon.') || host.includes('amzn.')) return 'amazon';
    if (host.includes('flipkart.') || host.includes('fkrt.')) return 'flipkart';
    if (host.includes('meesho.')) return 'meesho';
    if (host.includes('myntra.')) return 'myntra';
    return 'other';
  } catch {
    return 'other';
  }
}
