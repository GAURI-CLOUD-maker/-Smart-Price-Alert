import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import dns from 'dns/promises';
import net from 'net';
import nodemailer from 'nodemailer';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Initialize Firebase Admin solely for stateless ID token verification (requires zero IAM)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// Security headers suitable for iframe preview
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------------- Rate Limiter ----------------
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt < now) rateBuckets.delete(k);
    }
  }
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

// ---------------- Auth Middleware ----------------
interface AuthedRequest extends Request {
  user?: DecodedIdToken;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

// ---------------- Platform & URL Safety Helpers ----------------
type Platform = 'amazon' | 'flipkart' | 'meesho' | 'myntra' | 'other';

function detectPlatform(hostname: string): Platform {
  const host = hostname.toLowerCase();
  if (host.includes('amazon.') || host.includes('amzn.')) return 'amazon';
  if (host.includes('flipkart.') || host.includes('fkrt.')) return 'flipkart';
  if (host.includes('meesho.')) return 'meesho';
  if (host.includes('myntra.')) return 'myntra';
  return 'other';
}

function isPrivateOrBlockedIp(ip: string): boolean {
  if (!net.isIP(ip)) return true;

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // Carrier-grade NAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
  if (lower.startsWith('fe80')) return true; // Link-local
  if (lower.startsWith('::ffff:')) {
    const v4 = lower.slice('::ffff:'.length);
    if (net.isIPv4(v4)) return isPrivateOrBlockedIp(v4);
  }
  return false;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata'
]);

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid product URL starting with https:// or http://.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS shopping URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not permitted.');
  }
  const port = parsed.port;
  if (port && port !== '80' && port !== '443') {
    throw new Error('Only standard web ports (80/443) are supported.');
  }
  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Internal or local URLs cannot be tracked.');
  }
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      throw new Error('Private network addresses cannot be tracked.');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
    throw new Error('This URL resolves to a restricted network address.');
  }
  return parsed;
}

function sanitizeImageUrl(candidate: string | undefined | null, baseUrl: string): string {
  if (!candidate || typeof candidate !== 'string') return '';
  try {
    const resolved = new URL(candidate.trim(), baseUrl);
    if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') return '';
    return resolved.toString().slice(0, 1000);
  } catch {
    return '';
  }
}

function parsePriceNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw <= 10000000) {
    return Math.round(raw * 100) / 100;
  }
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/,/g, '')
    .replace(/[^\d.]/g, ' ')
    .trim();
  const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const val = Number.parseFloat(match[1]);
  if (!Number.isFinite(val) || val <= 0 || val > 10000000) return null;
  return Math.round(val * 100) / 100;
}

function inferNameFromUrl(url: URL, platform: Platform): string {
  const segments = url.pathname
    .split('/')
    .map((s) => decodeURIComponent(s).trim())
    .filter((s) => s.length > 3 && !/^(dp|p|buy|product|item|itm|gp|s)$/i.test(s) && !/^[A-Z0-9]{8,}$/.test(s));
  if (segments.length > 0) {
    const candidate = segments[0]
      .replace(/[-_+]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (candidate.length >= 3 && candidate.length <= 160) {
      return candidate.replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
  }
  const labels: Record<Platform, string> = {
    amazon: 'Amazon Product',
    flipkart: 'Flipkart Product',
    meesho: 'Meesho Product',
    myntra: 'Myntra Product',
    other: 'Tracked Product'
  };
  return labels[platform];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x20B9;|&#8377;/gi, '₹')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]{0,500}>/g, ' '));
}

function getTitleText(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]{0,400}?)<\/title>/i);
  return match ? stripTags(match[1]) : '';
}

function getMetaContent(html: string, key: string): string {
  const metaRegex = /<meta\s+([^>]{0,1200})>/gi;
  const target = key.toLowerCase();
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = match[1];
    const propMatch = attrs.match(/(?:property|name|itemprop)\s*=\s*["']([^"']{1,120})["']/i);
    if (!propMatch || propMatch[1].toLowerCase() !== target) continue;
    const contentMatch = attrs.match(/content\s*=\s*["']([^"']{0,1000})["']/i);
    if (contentMatch) return decodeHtmlEntities(contentMatch[1]);
  }
  return '';
}

function extractByIdText(html: string, id: string): string {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`id\\s*=\\s*["']${escaped}["'][^>]*>([\\s\\S]{0,400}?)<\\/`, 'i');
  const match = html.match(regex);
  return match ? stripTags(match[1]) : '';
}

function extractLandingImageSrc(html: string): string {
  const match = html.match(/<img[^>]{0,1200}id\s*=\s*["']landingImage["'][^>]{0,1200}>/i);
  if (!match) return '';
  const srcMatch = match[0].match(/(?:data-old-hires|src)\s*=\s*["'](https?:\/\/[^"']{1,900})["']/i);
  return srcMatch ? srcMatch[1] : '';
}

function extractPriceByPatterns(html: string): number | null {
  const patterns: RegExp[] = [
    // Amazon offscreen & whole price
    /class\s*=\s*["'][^"']*\ba-offscreen\b[^"']*["'][^>]*>\s*([^<]{1,40})</i,
    /class\s*=\s*["'][^"']*\ba-price-whole\b[^"']*["'][^>]*>\s*([\d,]{1,15})/i,
    // Flipkart
    /class\s*=\s*["'][^"']*\bNx9bqj\b[^"']*["'][^>]*>\s*([^<]{1,40})</i,
    /class\s*=\s*["'][^"']*\b_30jeq3\b[^"']*["'][^>]*>\s*([^<]{1,40})</i,
    // Myntra
    /class\s*=\s*["'][^"']*\bpdp-price\b[^"']*["'][^>]*>[\s\S]{0,120}?([₹$]\s?[\d,]+(?:\.\d{1,2})?)/i,
    // Generic microdata / data-testid
    /itemprop\s*=\s*["']price["'][^>]*>\s*([^<]{1,40})</i,
    /data-testid\s*=\s*["']product-price["'][^>]*>\s*([^<]{1,40})</i,
    // Embedded retail JSON state (Meesho __NEXT_DATA__, Flipkart, Myntra pdpData)
    /"(?:finalPrice|sellingPrice|discountedPrice|specialPrice|min_catalog_price|min_product_price|offerPrice)"\s*:\s*\{?\s*(?:"value"\s*:\s*)?(\d+(?:\.\d{1,2})?)/i,
    /"price"\s*:\s*\{\s*"discounted"\s*:\s*(\d+(?:\.\d{1,2})?)/i
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (!match) continue;
    const parsed = parsePriceNumber(decodeHtmlEntities(match[1]));
    if (parsed) return parsed;
  }
  return null;
}

function extractFromJsonLdHtml(html: string): {
  name?: string;
  price?: number | null;
  currency?: string;
  imageUrl?: string;
} {
  const result: { name?: string; price?: number | null; currency?: string; imageUrl?: string } = {};

  function scanObject(obj: unknown, depth = 0) {
    if (!obj || typeof obj !== 'object' || depth > 8) return;
    if (Array.isArray(obj)) {
      for (const item of obj.slice(0, 40)) scanObject(item, depth + 1);
      return;
    }
    const rec = obj as Record<string, unknown>;
    const typeVal = Array.isArray(rec['@type']) ? rec['@type'].join(' ') : String(rec['@type'] || '');
    if (/product/i.test(typeVal)) {
      if (!result.name && typeof rec.name === 'string') {
        result.name = rec.name.trim().slice(0, 180);
      }
      if (!result.imageUrl) {
        if (typeof rec.image === 'string') result.imageUrl = rec.image;
        else if (Array.isArray(rec.image) && typeof rec.image[0] === 'string') result.imageUrl = rec.image[0];
      }
      const offers = rec.offers;
      const offerList = Array.isArray(offers) ? offers : offers ? [offers] : [];
      for (const o of offerList.slice(0, 10)) {
        if (!o || typeof o !== 'object') continue;
        const oRec = o as Record<string, unknown>;
        const candidatePrice = parsePriceNumber(oRec.price ?? oRec.lowPrice);
        if (candidatePrice && !result.price) {
          result.price = candidatePrice;
          if (typeof oRec.priceCurrency === 'string') result.currency = oRec.priceCurrency.toUpperCase();
        }
      }
    }
    if (rec['@graph']) scanObject(rec['@graph'], depth + 1);
  }

  const ldRegex = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]{0,120000}?)<\/script>/gi;
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = ldRegex.exec(html)) !== null && count < 10) {
    count += 1;
    try {
      const parsed = JSON.parse(match[1].trim());
      scanObject(parsed);
    } catch {
      // ignore malformed JSON-LD blocks
    }
  }

  return result;
}

interface InspectionResult {
  success: boolean;
  url: string;
  platform: Platform;
  extractionAvailable: boolean;
  name: string;
  imageUrl: string;
  extractedPrice: number | null;
  currency: 'INR' | 'USD';
  reason: string;
  checkedAt: string;
}

async function inspectProductUrl(rawUrl: string): Promise<InspectionResult> {
  const normalizedInput = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
  const initialUrl = await validateExternalUrl(normalizedInput);
  let platform = detectPlatform(initialUrl.hostname);
  const checkedAt = new Date().toISOString();

  let currentUrl = initialUrl;
  let response: globalThis.Response | null = null;
  const maxRedirects = 4;

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        response = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-IN,en;q=0.9'
          }
        });
      } finally {
        clearTimeout(timeout);
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location || hop === maxRedirects) {
          return {
            success: true,
            url: initialUrl.toString(),
            platform,
            extractionAvailable: false,
            name: inferNameFromUrl(initialUrl, platform),
            imageUrl: '',
            extractedPrice: null,
            currency: currentUrl.hostname.endsWith('.com') && platform === 'amazon' ? 'USD' : 'INR',
            reason: 'The retailer redirected too many times. Enter the current price manually to start tracking.',
            checkedAt
          };
        }
        const nextRaw = new URL(location, currentUrl.toString()).toString();
        currentUrl = await validateExternalUrl(nextRaw);
        const resolvedPlatform = detectPlatform(currentUrl.hostname);
        if (resolvedPlatform !== 'other') platform = resolvedPlatform;
        continue;
      }
      break;
    }

    if (!response || !response.ok) {
      const statusCode = response?.status ?? 0;
      return {
        success: true,
        url: initialUrl.toString(),
        platform,
        extractionAvailable: false,
        name: inferNameFromUrl(initialUrl, platform),
        imageUrl: '',
        extractedPrice: null,
        currency: 'INR',
        reason:
          statusCode === 403 || statusCode === 429 || statusCode === 503
            ? `${platform.charAt(0).toUpperCase() + platform.slice(1)} blocked automated access (HTTP ${statusCode}). Please enter the current price manually.`
            : `Automatic price fetch was unavailable (HTTP ${statusCode || 'network error'}). Please enter the current price manually.`,
        checkedAt
      };
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('html') && !contentType.includes('xml')) {
      return {
        success: true,
        url: initialUrl.toString(),
        platform,
        extractionAvailable: false,
        name: inferNameFromUrl(initialUrl, platform),
        imageUrl: '',
        extractedPrice: null,
        currency: 'INR',
        reason: 'This link did not return a product webpage. Please enter the product details and current price manually.',
        checkedAt
      };
    }

    // Limit HTML body read size to 1.5 MB
    const rawHtml = (await response.text()).slice(0, 1_500_000);

    // Detect bot-check / CAPTCHA pages honestly
    const pageTitle = getTitleText(rawHtml);
    const looksLikeCaptcha = /robot check|captcha|access denied|attention required|verify you are human/i.test(pageTitle);
    if (looksLikeCaptcha) {
      return {
        success: true,
        url: initialUrl.toString(),
        platform,
        extractionAvailable: false,
        name: inferNameFromUrl(initialUrl, platform),
        imageUrl: '',
        extractedPrice: null,
        currency: 'INR',
        reason: `This store requested human verification (CAPTCHA). Automatic extraction is unavailable right now — enter the exact current price manually.`,
        checkedAt
      };
    }

    const jsonLd = extractFromJsonLdHtml(rawHtml);
    const ogTitle = getMetaContent(rawHtml, 'og:title') || getMetaContent(rawHtml, 'twitter:title');
    const rawName =
      jsonLd.name ||
      extractByIdText(rawHtml, 'productTitle') ||
      ogTitle ||
      pageTitle.replace(/\s*[:|-]\s*(Amazon|Flipkart|Meesho|Myntra).*$/i, '').trim() ||
      inferNameFromUrl(initialUrl, platform);

    const ogImage =
      jsonLd.imageUrl ||
      getMetaContent(rawHtml, 'og:image') ||
      getMetaContent(rawHtml, 'twitter:image') ||
      extractLandingImageSrc(rawHtml);

    const metaPrice =
      getMetaContent(rawHtml, 'product:price:amount') ||
      getMetaContent(rawHtml, 'og:price:amount') ||
      getMetaContent(rawHtml, 'price');

    const extractedPrice: number | null =
      jsonLd.price ?? parsePriceNumber(metaPrice) ?? extractPriceByPatterns(rawHtml);

    const currencyRaw =
      jsonLd.currency ||
      getMetaContent(rawHtml, 'product:price:currency') ||
      getMetaContent(rawHtml, 'og:price:currency') ||
      (currentUrl.hostname.endsWith('.com') && !/flipkart|meesho|myntra/i.test(currentUrl.hostname) ? 'USD' : 'INR');
    const currency: 'INR' | 'USD' = currencyRaw === 'USD' ? 'USD' : 'INR';

    return {
      success: true,
      url: initialUrl.toString(),
      platform,
      extractionAvailable: extractedPrice !== null,
      name: rawName.slice(0, 180) || inferNameFromUrl(initialUrl, platform),
      imageUrl: sanitizeImageUrl(ogImage, currentUrl.toString()),
      extractedPrice,
      currency,
      reason:
        extractedPrice !== null
          ? 'Product details and current price extracted directly from the store page.'
          : 'Product page loaded, but the store renders its price dynamically or restricts price parsing. Enter the exact current price manually to track it accurately.',
      checkedAt
    };
  } catch (err) {
    const message = err instanceof Error && err.name === 'AbortError'
      ? 'The store page took too long to respond. Enter the current price manually to continue.'
      : 'Could not reach the store page automatically. Enter the current price manually to track it accurately.';
    return {
      success: true,
      url: initialUrl.toString(),
      platform,
      extractionAvailable: false,
      name: inferNameFromUrl(initialUrl, platform),
      imageUrl: '',
      extractedPrice: null,
      currency: 'INR',
      reason: message,
      checkedAt
    };
  }
}

// ---------------- Notification Providers ----------------
function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isWhatsappConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const dispatchedAlerts = new Set<string>();

function createTransporter() {
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

// ---------------- API Routes ----------------

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/config/channels', (_req: Request, res: Response) => {
  res.json({
    emailConfigured: isSmtpConfigured(),
    whatsappConfigured: isWhatsappConfigured()
  });
});

app.post('/api/products/inspect', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.user?.uid || req.ip || 'anon';
  if (!checkRateLimit(`inspect:${uid}`, 20, 60_000)) {
    res.status(429).json({ error: 'Too many inspection requests. Please wait a minute and try again.' });
    return;
  }
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  if (!url || url.length > 1000) {
    res.status(400).json({ error: 'Please provide a valid shopping product URL.' });
    return;
  }
  try {
    const result = await inspectProductUrl(url);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to inspect this product URL.' });
  }
});

app.post('/api/products/check-price', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.user?.uid || req.ip || 'anon';
  if (!checkRateLimit(`check:${uid}`, 30, 60_000)) {
    res.status(429).json({ error: 'Price check limit reached. Please wait a moment.' });
    return;
  }
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  if (!url || url.length > 1000) {
    res.status(400).json({ error: 'Valid product URL is required.' });
    return;
  }
  try {
    const result = await inspectProductUrl(url);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to check product price.' });
  }
});

app.post('/api/notifications/dispatch', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.user?.uid || 'anon';
  if (!checkRateLimit(`notify:${uid}`, 20, 60_000)) {
    res.status(429).json({ error: 'Alert dispatch rate limit reached.' });
    return;
  }

  const {
    dedupeKey,
    productName,
    productUrl,
    previousPrice,
    currentPrice,
    dropAmount,
    discountPercent,
    currency = 'INR',
    recipientEmail,
    whatsappNumber,
    sendEmail,
    sendWhatsapp
  } = req.body ?? {};

  if (
    typeof dedupeKey !== 'string' ||
    !/^[a-zA-Z0-9_\-]{1,128}$/.test(dedupeKey) ||
    typeof productName !== 'string' ||
    typeof productUrl !== 'string' ||
    !/^https?:\/\//i.test(productUrl) ||
    typeof previousPrice !== 'number' ||
    typeof currentPrice !== 'number' ||
    typeof dropAmount !== 'number' ||
    typeof discountPercent !== 'number'
  ) {
    res.status(400).json({ error: 'Invalid notification payload.' });
    return;
  }

  const serverDedupe = `${uid}:${dedupeKey}`;
  if (dispatchedAlerts.has(serverDedupe)) {
    res.json({
      duplicateSkipped: true,
      emailStatus: 'skipped',
      whatsappStatus: 'skipped'
    });
    return;
  }

  const sym = currency === 'USD' ? '$' : '₹';
  const plainText = [
    'PRICE DROP ALERT!',
    '',
    'Your tracked product price has decreased!',
    '',
    `Product: ${productName.slice(0, 200)}`,
    `Previous Price: ${sym}${previousPrice.toLocaleString('en-IN')}`,
    `Current Price: ${sym}${currentPrice.toLocaleString('en-IN')}`,
    `Price Drop: ${sym}${dropAmount.toLocaleString('en-IN')}`,
    `Discount: ${discountPercent}%`,
    '',
    `Check the product now: ${productUrl}`
  ].join('\n');

  let emailStatus: 'sent' | 'not_configured' | 'disabled' | 'failed' = 'disabled';
  let whatsappStatus: 'sent' | 'not_configured' | 'disabled' | 'failed' = 'disabled';

  if (sendEmail) {
    if (!isSmtpConfigured()) {
      emailStatus = 'not_configured';
    } else if (typeof recipientEmail === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      try {
        const transporter = createTransporter();
        const safeName = escapeHtml(productName.slice(0, 200));
        const safeUrl = escapeHtml(productUrl);
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: recipientEmail.trim(),
          subject: `Price Drop Alert: ${productName.slice(0, 80)} dropped ${discountPercent}%`,
          text: plainText,
          html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7f0;border-radius:12px;">
            <h2 style="color:#4f46e5;margin:0 0 12px;">Price Drop Alert!</h2>
            <p style="color:#334155;margin:0 0 16px;">Your tracked product price has decreased.</p>
            <table style="width:100%;border-collapse:collapse;font-size:14px;color:#0f172a;">
              <tr><td style="padding:6px 0;color:#64748b;">Product</td><td style="padding:6px 0;font-weight:600;text-align:right;">${safeName}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Previous Price</td><td style="padding:6px 0;text-decoration:line-through;text-align:right;">${sym}${previousPrice.toLocaleString('en-IN')}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Current Price</td><td style="padding:6px 0;font-weight:700;color:#047857;text-align:right;">${sym}${currentPrice.toLocaleString('en-IN')}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Price Drop</td><td style="padding:6px 0;font-weight:600;text-align:right;">${sym}${dropAmount.toLocaleString('en-IN')} (${discountPercent}% off)</td></tr>
            </table>
            <p style="margin:20px 0 0;"><a href="${safeUrl}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Check the Product Now</a></p>
          </div>`
        });
        emailStatus = 'sent';
      } catch (err) {
        console.error('SMTP email dispatch error:', err instanceof Error ? err.message : 'unknown');
        emailStatus = 'failed';
      }
    } else {
      emailStatus = 'failed';
    }
  }

  if (sendWhatsapp) {
    if (!isWhatsappConfigured()) {
      whatsappStatus = 'not_configured';
    } else if (typeof whatsappNumber === 'string' && /^\+?[1-9]\d{7,14}$/.test(whatsappNumber.replace(/[\s\-]/g, ''))) {
      try {
        const cleanTo = whatsappNumber.replace(/[\s\-+]/g, '');
        const apiVersion = process.env.WHATSAPP_API_VERSION || 'v21.0';
        const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
        const token = process.env.WHATSAPP_ACCESS_TOKEN;
        const waRes = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: cleanTo,
            type: 'text',
            text: { body: plainText }
          })
        });
        whatsappStatus = waRes.ok ? 'sent' : 'failed';
      } catch (err) {
        console.error('WhatsApp Cloud API error:', err instanceof Error ? err.message : 'unknown');
        whatsappStatus = 'failed';
      }
    } else {
      whatsappStatus = 'failed';
    }
  }

  if (dispatchedAlerts.size > 10000) dispatchedAlerts.clear();
  dispatchedAlerts.add(serverDedupe);

  res.json({
    duplicateSkipped: false,
    emailStatus,
    whatsappStatus
  });
});

app.post('/api/contact', async (req: Request, res: Response) => {
  const ip = req.ip || 'anon';
  if (!checkRateLimit(`contact:${ip}`, 5, 60_000)) {
    res.status(429).json({ error: 'Too many messages sent. Please wait a minute.' });
    return;
  }
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || subject.length < 2 || message.length < 5) {
    res.status(400).json({ error: 'Please complete all fields with a valid email address.' });
    return;
  }

  if (isSmtpConfigured() && process.env.SMTP_USER) {
    try {
      const transporter = createTransporter();
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: process.env.SMTP_USER,
        replyTo: email,
        subject: `[Smart Price Alert Contact] ${subject.slice(0, 120)}`,
        text: `From: ${name} <${email}>\n\n${message.slice(0, 2000)}`
      });
    } catch {
      // Do not fail submission if optional SMTP relay is temporarily unreachable
    }
  }

  res.json({
    success: true,
    deliveredByEmail: isSmtpConfigured()
  });
});

// ---------------- Static / Vite Middleware ----------------
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Price Alert server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
