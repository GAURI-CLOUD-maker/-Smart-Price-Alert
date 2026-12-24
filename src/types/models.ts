import type { Timestamp } from 'firebase/firestore';

export type Platform = 'amazon' | 'flipkart' | 'meesho' | 'myntra' | 'other';
export type ProductStatus =
  | 'active'
  | 'price_drop'
  | 'price_increase'
  | 'target_reached'
  | 'manual_only'
  | 'paused';
export type ExtractionMode = 'auto' | 'manual';
export type CurrencyCode = 'INR' | 'USD';
export type ChannelStatus = 'sent' | 'not_configured' | 'disabled' | 'failed' | 'skipped';

// Synchronized validation limits from firebase-blueprint.json
export const SCHEMA_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  displayNameMax: 100,
  productNameMin: 2,
  productNameMax: 200,
  urlMin: 10,
  urlMax: 1000,
  urlPattern: /^https?:\/\//i,
  categoryMax: 80,
  noteMax: 240,
  extractionNoteMax: 300,
  priceMin: 0,
  priceMax: 10000000,
  intervalMin: 5,
  intervalMax: 1440,
  whatsappPattern: /^\+?[0-9\s\-]{0,20}$/
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  photoUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateSettings {
  ownerId: string;
  email: string;
  whatsappNumber?: string;
  emailAlertsEnabled: boolean;
  whatsappAlertsEnabled: boolean;
  webAlertsEnabled: boolean;
  checkIntervalMinutes: number;
  updatedAt?: Timestamp;
}

export interface TrackedProduct {
  id: string;
  ownerId: string;
  name: string;
  url: string;
  platform: Platform;
  imageUrl?: string;
  category?: string;
  currentPrice: number;
  previousPrice: number;
  targetPrice: number;
  lowestPrice: number;
  highestPrice: number;
  currency: CurrencyCode;
  status: ProductStatus;
  extractionMode: ExtractionMode;
  checkIntervalMinutes: number;
  lastDropNotifiedPrice?: number;
  lastExtractionNote?: string;
  lastCheckedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PriceHistoryEntry {
  id: string;
  ownerId: string;
  productId: string;
  price: number;
  previousPrice: number;
  changeAmount: number;
  changePercent: number;
  source: 'initial' | 'auto' | 'manual';
  note?: string;
  recordedAt?: Timestamp;
}

export interface PriceNotification {
  id: string;
  ownerId: string;
  productId: string;
  productName: string;
  productUrl: string;
  platform: Platform;
  imageUrl?: string;
  previousPrice: number;
  currentPrice: number;
  targetPrice?: number;
  dropAmount: number;
  discountPercent: number;
  title: string;
  message: string;
  dedupeKey: string;
  channels: ('web' | 'email' | 'whatsapp')[];
  emailStatus: ChannelStatus;
  whatsappStatus: ChannelStatus;
  read: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChannelAvailability {
  emailConfigured: boolean;
  whatsappConfigured: boolean;
}

export type AppPage =
  | 'home'
  | 'login'
  | 'register'
  | 'dashboard'
  | 'add-product'
  | 'products'
  | 'history'
  | 'notifications'
  | 'about'
  | 'contact';

export interface InspectResult {
  success: boolean;
  url: string;
  platform: Platform;
  extractionAvailable: boolean;
  name: string;
  imageUrl: string;
  extractedPrice: number | null;
  currency: CurrencyCode;
  reason: string;
  checkedAt: string;
}
