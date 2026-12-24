import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Link2, Loader2, ArrowLeft } from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { detectPlatformClient, PLATFORM_LABELS } from '../lib/format';
import { inspectProductUrlApi } from '../lib/data-service';
import type {
  AppPage,
  CurrencyCode,
  ExtractionMode,
  InspectResult,
  Platform
} from '../types/models';

interface AddProductPageProps {
  onAddProduct: (input: {
    name: string;
    url: string;
    platform: Platform;
    imageUrl?: string;
    category?: string;
    currentPrice: number;
    targetPrice: number;
    currency: CurrencyCode;
    extractionMode: ExtractionMode;
    checkIntervalMinutes: number;
    lastExtractionNote?: string;
  }) => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function AddProductPage({ onAddProduct, onNavigate }: AddProductPageProps) {
  const [url, setUrl] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [inspectResult, setInspectResult] = useState<InspectResult | null>(null);
  const [inspectError, setInspectError] = useState('');

  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [platform, setPlatform] = useState<Platform>('amazon');
  const [category, setCategory] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [currentPrice, setCurrentPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [checkInterval, setCheckInterval] = useState('60');
  const [extractionMode, setExtractionMode] = useState<ExtractionMode>('auto');
  const [extractionNote, setExtractionNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const normalizeUrl = (raw: string): string => {
    const t = raw.trim();
    if (!t) return '';
    return /^https?:\/\//i.test(t) ? t : `https://${t}`;
  };

  const handleInspect = async () => {
    setInspectError('');
    setFormError('');
    const trimmed = normalizeUrl(url);
    if (!trimmed) {
      setInspectError('Please paste a valid shopping product URL.');
      return;
    }
    try {
      new URL(trimmed);
    } catch {
      setInspectError('Please paste a valid product URL (e.g., https://www.amazon.in/dp/...).');
      return;
    }
    setUrl(trimmed);

    setInspecting(true);
    try {
      const result = await inspectProductUrlApi(trimmed);
      setInspectResult(result);
      setPlatform(result.platform);
      setCurrency(result.currency);
      setName(result.name || '');
      setImageUrl(result.imageUrl || '');
      setExtractionNote(result.reason || '');

      if (result.extractionAvailable && result.extractedPrice !== null) {
        setCurrentPrice(String(result.extractedPrice));
        const suggestedTarget = Math.max(1, Math.round(result.extractedPrice * 0.9));
        if (!targetPrice) setTargetPrice(String(suggestedTarget));
        setExtractionMode('auto');
      } else {
        // Honest fallback: never pre-fill a fake price
        setCurrentPrice('');
        setExtractionMode('manual');
      }
    } catch (err) {
      setPlatform(detectPlatformClient(trimmed));
      setInspectResult(null);
      setInspectError(
        err instanceof Error
          ? err.message
          : 'Automatic inspection is unavailable for this link. You can still enter the details manually below.'
      );
      setExtractionMode('manual');
    } finally {
      setInspecting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanUrl = normalizeUrl(url);
    try {
      const parsed = new URL(cleanUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('bad');
    } catch {
      setFormError('Enter a valid product URL starting with https:// or http://.');
      return;
    }
    if (name.trim().length < 2) {
      setFormError('Please enter the product name.');
      return;
    }
    const priceNum = Number.parseFloat(currentPrice);
    const targetNum = Number.parseFloat(targetPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > 10000000) {
      setFormError('Please enter the exact current price shown on the store (greater than 0).');
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum < 0 || targetNum > 10000000) {
      setFormError('Please enter a valid desired target price.');
      return;
    }

    const detected = detectPlatformClient(cleanUrl);
    const finalPlatform = inspectResult?.url === cleanUrl ? inspectResult.platform : detected !== 'other' ? detected : platform;

    setSaving(true);
    try {
      await onAddProduct({
        name: name.trim(),
        url: cleanUrl,
        platform: finalPlatform,
        imageUrl: imageUrl.trim(),
        category: category.trim(),
        currentPrice: priceNum,
        targetPrice: targetNum,
        currency,
        extractionMode,
        checkIntervalMinutes: Number.parseInt(checkInterval, 10) || 60,
        lastExtractionNote: extractionNote
      });
      onNavigate('products');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save tracked product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl animate-enter">
      <button
        type="button"
        onClick={() => onNavigate('dashboard')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#0F172A] mb-4 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Dashboard
      </button>

      <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0F172A] mb-2">
        Add Product to Track
      </h1>
      <p className="text-sm text-[#64748B] mb-8">
        Paste a link from Meesho, Amazon, Flipkart, Myntra, or another shopping site. We fetch real details where permitted and fall back cleanly to manual entry otherwise.
      </p>

      {/* Step 1: URL Inspection */}
      <div className="bg-white border border-[#E5E7F0] rounded-2xl p-6 mb-6">
        <label htmlFor="product-url-input" className="block text-sm font-semibold text-[#0F172A] mb-2">
          1. Product URL
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Link2 className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="product-url-input"
              type="url"
              placeholder="https://www.amazon.in/dp/... or Flipkart / Meesho / Myntra link"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (e.target.value.startsWith('http')) {
                  setPlatform(detectPlatformClient(e.target.value));
                }
              }}
              className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>
          <button
            type="button"
            disabled={inspecting || !url.trim()}
            onClick={handleInspect}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#4F46E5] hover:bg-[#3730A3] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {inspecting && <Loader2 className="w-4 h-4 animate-spin" />}
            {inspecting ? 'Fetching...' : 'Fetch Details'}
          </button>
        </div>

        <p className="text-xs text-[#64748B] mt-2.5">
          Detected platform: <span className="font-medium text-[#334155]">{PLATFORM_LABELS[platform]}</span>
        </p>

        {inspectError && (
          <div className="mt-4 flex items-start gap-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-3">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{inspectError}</span>
          </div>
        )}

        {inspectResult && (
          <div
            className={`mt-4 flex items-start gap-2.5 text-xs rounded-lg px-3.5 py-3 border ${
              inspectResult.extractionAvailable
                ? 'text-emerald-900 bg-emerald-50 border-emerald-200'
                : 'text-amber-900 bg-amber-50 border-amber-200'
            }`}
          >
            {inspectResult.extractionAvailable ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            )}
            <span>{inspectResult.reason}</span>
          </div>
        )}
      </div>

      {/* Step 2: Confirm Details & Target Price */}
      <form onSubmit={handleSubmit} className="bg-white border border-[#E5E7F0] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E7F0]">
          <h2 className="text-sm font-semibold text-[#0F172A]">2. Product Details & Target Price</h2>
          <div className="w-14 h-14 rounded-lg overflow-hidden border border-[#E5E7F0] shrink-0">
            <ProductImage src={imageUrl} alt={name || 'Product preview'} platform={platform} />
          </div>
        </div>

        {formError && (
          <div className="flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-3">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{formError}</span>
          </div>
        )}

        <div>
          <label htmlFor="product-name" className="block text-xs font-medium text-[#334155] mb-1.5">
            Product Name
          </label>
          <input
            id="product-name"
            type="text"
            required
            maxLength={200}
            placeholder="e.g., Women's Cotton Embroidered Kurti"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
          />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="product-currency" className="block text-xs font-medium text-[#334155] mb-1.5">
              Currency
            </label>
            <select
              id="product-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>

          <div>
            <label htmlFor="product-current-price" className="block text-xs font-medium text-[#334155] mb-1.5">
              Current Price ({currency === 'USD' ? '$' : '₹'})
            </label>
            <input
              id="product-current-price"
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="Enter exact price"
              value={currentPrice}
              onChange={(e) => setCurrentPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>

          <div>
            <label htmlFor="product-target-price" className="block text-xs font-medium text-[#334155] mb-1.5">
              Desired Target Price ({currency === 'USD' ? '$' : '₹'})
            </label>
            <input
              id="product-target-price"
              type="number"
              step="0.01"
              min="0"
              required
              placeholder="Notify when at or below"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="product-category" className="block text-xs font-medium text-[#334155] mb-1.5">
              Category (optional)
            </label>
            <input
              id="product-category"
              type="text"
              maxLength={80}
              placeholder="Fashion, Electronics, Footwear..."
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>

          <div>
            <label htmlFor="product-interval" className="block text-xs font-medium text-[#334155] mb-1.5">
              Check Interval
            </label>
            <select
              id="product-interval"
              value={checkInterval}
              onChange={(e) => setCheckInterval(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            >
              <option value="15">Every 15 minutes</option>
              <option value="30">Every 30 minutes</option>
              <option value="60">Every 1 hour</option>
              <option value="360">Every 6 hours</option>
              <option value="720">Every 12 hours</option>
              <option value="1440">Once a day</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="product-image-url" className="block text-xs font-medium text-[#334155] mb-1.5">
            Product Image URL (optional)
          </label>
          <input
            id="product-image-url"
            type="url"
            maxLength={1000}
            placeholder="https://..."
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-[#64748B]">
            Tracking mode:{' '}
            <span className="font-medium text-[#334155]">
              {extractionMode === 'auto' ? 'Automatic price checks' : 'Manual fallback enabled'}
            </span>
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-4 py-2.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F2FA] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-[#4F46E5] hover:bg-[#3730A3] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Start Tracking Product'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
