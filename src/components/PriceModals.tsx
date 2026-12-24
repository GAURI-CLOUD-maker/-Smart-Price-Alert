import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { formatCurrency, PLATFORM_LABELS } from '../lib/format';
import type { ExtractionMode, ProductStatus, TrackedProduct } from '../types/models';

interface ManualPriceModalProps {
  product: TrackedProduct | null;
  onClose: () => void;
  onSubmit: (price: number, note: string) => Promise<void>;
}

export function ManualPriceModal({ product, onClose, onSubmit }: ManualPriceModalProps) {
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (product) {
      setPrice(String(product.currentPrice));
      setNote('');
      setError('');
    }
  }, [product]);

  if (!product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(price);
    if (!Number.isFinite(num) || num <= 0 || num > 10000000) {
      setError('Enter a valid price greater than 0.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit(num, note.trim() || 'Manual price update verified on store');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update price.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4" role="dialog" aria-modal="true" aria-labelledby="manual-price-title">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white border border-[#E5E7F0] rounded-2xl p-6 animate-enter">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="manual-price-title" className="text-lg font-semibold text-[#0F172A]">
              Update Current Price
            </h2>
            <p className="text-xs text-[#64748B] mt-1 line-clamp-1">
              {PLATFORM_LABELS[product.platform]} · {product.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-2 -mt-2 text-[#64748B] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F2FA] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between py-3 px-4 bg-[#F7F8FC] rounded-xl text-sm mb-5">
          <span className="text-[#475569]">Recorded price</span>
          <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
            {formatCurrency(product.currentPrice, product.currency)}
          </span>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5 mb-4">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="manual-price-input" className="block text-xs font-medium text-[#334155] mb-1.5">
              New Current Price ({product.currency === 'USD' ? '$' : '₹'})
            </label>
            <input
              id="manual-price-input"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>

          <div>
            <label htmlFor="manual-note-input" className="block text-xs font-medium text-[#334155] mb-1.5">
              Note (optional)
            </label>
            <input
              id="manual-note-input"
              type="text"
              maxLength={240}
              placeholder="e.g., Festive sale price seen in app"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>

          <p className="text-xs text-[#64748B] leading-relaxed">
            If the new price is lower than {formatCurrency(product.currentPrice, product.currency)}, a price drop alert is generated automatically without duplicates.
          </p>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F2FA] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#3730A3] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Price'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface EditProductModalProps {
  product: TrackedProduct | null;
  onClose: () => void;
  onSubmit: (updates: {
    name: string;
    targetPrice: number;
    category: string;
    checkIntervalMinutes: number;
    status: ProductStatus;
    extractionMode: ExtractionMode;
  }) => Promise<void>;
}

export function EditProductModal({ product, onClose, onSubmit }: EditProductModalProps) {
  const [name, setName] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [category, setCategory] = useState('');
  const [interval, setIntervalVal] = useState('60');
  const [paused, setPaused] = useState(false);
  const [extractionMode, setExtractionMode] = useState<ExtractionMode>('auto');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (product) {
      setName(product.name);
      setTargetPrice(String(product.targetPrice));
      setCategory(product.category || '');
      setIntervalVal(String(product.checkIntervalMinutes || 60));
      setPaused(product.status === 'paused');
      setExtractionMode(product.extractionMode);
      setError('');
    }
  }, [product]);

  if (!product) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = Number.parseFloat(targetPrice);
    if (name.trim().length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum < 0 || targetNum > 10000000) {
      setError('Enter a valid target price.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const nextStatus: ProductStatus = paused
        ? 'paused'
        : targetNum > 0 && product.currentPrice <= targetNum
          ? 'target_reached'
          : extractionMode === 'manual'
            ? 'manual_only'
            : product.status === 'paused' || product.status === 'target_reached'
              ? 'active'
              : product.status;
      await onSubmit({
        name: name.trim(),
        targetPrice: targetNum,
        category: category.trim(),
        checkIntervalMinutes: Number.parseInt(interval, 10) || 60,
        status: nextStatus,
        extractionMode
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4" role="dialog" aria-modal="true" aria-labelledby="edit-product-title">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white border border-[#E5E7F0] rounded-2xl p-6 animate-enter">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="edit-product-title" className="text-lg font-semibold text-[#0F172A]">
            Manage Product Alert
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-2 text-[#64748B] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F2FA] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5 mb-4">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="edit-name" className="block text-xs font-medium text-[#334155] mb-1.5">
              Product Name
            </label>
            <input
              id="edit-name"
              type="text"
              maxLength={200}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-target" className="block text-xs font-medium text-[#334155] mb-1.5">
                Desired Price ({product.currency === 'USD' ? '$' : '₹'})
              </label>
              <input
                id="edit-target"
                type="number"
                step="0.01"
                min="0"
                required
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm font-mono tabular-nums text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label htmlFor="edit-interval" className="block text-xs font-medium text-[#334155] mb-1.5">
                Check Interval
              </label>
              <select
                id="edit-interval"
                value={interval}
                onChange={(e) => setIntervalVal(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
              >
                <option value="15">Every 15 min</option>
                <option value="30">Every 30 min</option>
                <option value="60">Every 1 hour</option>
                <option value="360">Every 6 hours</option>
                <option value="720">Every 12 hours</option>
                <option value="1440">Daily</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="edit-category" className="block text-xs font-medium text-[#334155] mb-1.5">
              Category
            </label>
            <input
              id="edit-category"
              type="text"
              maxLength={80}
              placeholder="Fashion, Electronics, Footwear..."
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>

          <div>
            <label htmlFor="edit-mode" className="block text-xs font-medium text-[#334155] mb-1.5">
              Tracking Mode
            </label>
            <select
              id="edit-mode"
              value={extractionMode}
              onChange={(e) => setExtractionMode(e.target.value as ExtractionMode)}
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            >
              <option value="auto">Automatic checks (with manual fallback)</option>
              <option value="manual">Manual price updates only</option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={paused}
              onChange={(e) => setPaused(e.target.checked)}
              className="w-4 h-4 rounded border-[#CBD5E1] text-[#4F46E5] focus:ring-[#4F46E5]"
            />
            <span>Pause price monitoring for this product</span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F2FA] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#3730A3] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteModalProps {
  product: TrackedProduct | null;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function DeleteProductModal({ product, onClose, onConfirm }: DeleteModalProps) {
  const [deleting, setDeleting] = useState(false);
  if (!product) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4" role="dialog" aria-modal="true" aria-labelledby="delete-product-title">
      <div className="w-full max-w-sm bg-white border border-[#E5E7F0] rounded-2xl p-6 animate-enter">
        <h2 id="delete-product-title" className="text-lg font-semibold text-[#0F172A] mb-2">
          Remove Tracked Product?
        </h2>
        <p className="text-sm text-[#475569] leading-relaxed mb-6">
          This removes <span className="font-medium text-[#0F172A]">{product.name}</span> and its recorded price history from your account.
        </p>
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F2FA] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              try {
                await onConfirm();
                onClose();
              } finally {
                setDeleting(false);
              }
            }}
            className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {deleting ? 'Removing...' : 'Remove Product'}
          </button>
        </div>
      </div>
    </div>
  );
}
