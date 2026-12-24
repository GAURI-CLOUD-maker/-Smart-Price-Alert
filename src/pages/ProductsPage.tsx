import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  LineChart,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2
} from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import {
  calculatePriceChange,
  formatCurrency,
  formatDate,
  PLATFORM_LABELS,
  safeExternalHref,
  STATUS_LABELS
} from '../lib/format';
import type { AppPage, Platform, TrackedProduct } from '../types/models';

interface ProductsPageProps {
  products: TrackedProduct[];
  checkingId: string | null;
  onCheckSingle: (product: TrackedProduct) => Promise<void>;
  onManualUpdate: (product: TrackedProduct) => void;
  onEdit: (product: TrackedProduct) => void;
  onDelete: (product: TrackedProduct) => void;
  onNavigate: (page: AppPage, productId?: string) => void;
}

export function ProductsPage({
  products,
  checkingId,
  onCheckSingle,
  onManualUpdate,
  onEdit,
  onDelete,
  onNavigate
}: ProductsPageProps) {
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<'all' | Platform>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'drops' | 'increases' | 'manual' | 'target'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'price-low' | 'price-high' | 'discount'>('recent');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (platformFilter !== 'all' && p.platform !== platformFilter) return false;
        if (statusFilter === 'drops' && !(p.currentPrice < p.previousPrice)) return false;
        if (statusFilter === 'increases' && !(p.currentPrice > p.previousPrice)) return false;
        if (statusFilter === 'manual' && p.extractionMode !== 'manual') return false;
        if (statusFilter === 'target' && !(p.targetPrice > 0 && p.currentPrice <= p.targetPrice)) return false;
        if (q) {
          const hay = `${p.name} ${p.category || ''} ${PLATFORM_LABELS[p.platform]}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-low') return a.currentPrice - b.currentPrice;
        if (sortBy === 'price-high') return b.currentPrice - a.currentPrice;
        if (sortBy === 'discount') {
          const da = calculatePriceChange(a.previousPrice, a.currentPrice).percent;
          const db = calculatePriceChange(b.previousPrice, b.currentPrice).percent;
          return db - da;
        }
        return (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0);
      });
  }, [products, search, platformFilter, statusFilter, sortBy]);

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0F172A]">
            My Tracked Products
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            {products.length} product{products.length === 1 ? '' : 's'} in your personal watchlist.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('add-product')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#3730A3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-[#E5E7F0] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Search by product name, category, or store..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-3.5 py-2 bg-[#F7F8FC] border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
            />
          </div>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3.5 py-2 bg-[#F7F8FC] border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
          >
            <option value="recent">Sort: Recently updated</option>
            <option value="price-low">Sort: Lowest price</option>
            <option value="price-high">Sort: Highest price</option>
            <option value="discount">Sort: Largest change %</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Interactive Platform Filter Segmented Control */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F0F2FA] rounded-lg">
            {(['all', 'amazon', 'flipkart', 'meesho', 'myntra', 'other'] as const).map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  platformFilter === plat
                    ? 'bg-white text-[#0F172A]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {plat === 'all' ? 'All Stores' : PLATFORM_LABELS[plat]}
              </button>
            ))}
          </div>

          {/* Interactive Status Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All'],
                ['drops', 'Price drops'],
                ['increases', 'Increased'],
                ['target', 'Target met'],
                ['manual', 'Manual']
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#3730A3]'
                    : 'bg-white border-[#E5E7F0] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E7F0] rounded-2xl p-12 text-center">
          <p className="text-base font-semibold text-[#0F172A] mb-1">
            {products.length === 0 ? 'Your watchlist is empty' : 'No matching products'}
          </p>
          <p className="text-sm text-[#64748B] mb-5">
            {products.length === 0
              ? 'Add a product URL to start monitoring prices.'
              : 'Try adjusting your search or filter selections.'}
          </p>
          {products.length === 0 && (
            <button
              type="button"
              onClick={() => onNavigate('add-product')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#4F46E5] hover:bg-[#3730A3] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Product
            </button>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((product) => {
            const change = calculatePriceChange(product.previousPrice, product.currentPrice);
            const isChecking = checkingId === product.id;
            return (
              <article
                key={product.id}
                className="bg-white border border-[#E5E7F0] rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-[#F0F2FA] overflow-hidden border-b border-[#E5E7F0]">
                  <ProductImage src={product.imageUrl} alt={product.name} platform={product.platform} />
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] mb-1.5">
                    <span>
                      {PLATFORM_LABELS[product.platform]}
                      {product.category ? ` · ${product.category}` : ''}
                    </span>
                    <span
                      className={`font-medium shrink-0 inline-flex items-center gap-0.5 ${
                        product.status === 'price_drop' || product.status === 'target_reached'
                          ? 'text-emerald-700'
                          : product.status === 'price_increase'
                            ? 'text-rose-700'
                            : product.status === 'manual_only'
                              ? 'text-amber-700'
                              : 'text-[#475569]'
                      }`}
                    >
                      {change.isDrop && <ArrowDownRight className="w-3.5 h-3.5" />}
                      {change.isIncrease && <ArrowUpRight className="w-3.5 h-3.5" />}
                      {STATUS_LABELS[product.status]}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-[#0F172A] line-clamp-2 mb-4 leading-snug">
                    {product.name}
                  </h3>

                  <div className="grid grid-cols-3 gap-2 py-3 border-y border-[#E5E7F0] mb-4">
                    <div>
                      <p className="text-[11px] text-[#64748B]">Current</p>
                      <p className="font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                        {formatCurrency(product.currentPrice, product.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#64748B]">Previous</p>
                      <p className="font-mono text-sm text-[#64748B] tabular-nums">
                        {formatCurrency(product.previousPrice, product.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#64748B]">Target</p>
                      <p className="font-mono text-sm font-semibold text-[#4F46E5] tabular-nums">
                        {formatCurrency(product.targetPrice, product.currency)}
                      </p>
                    </div>
                  </div>

                  {change.isDrop && (
                    <p className="text-xs font-medium text-emerald-700 mb-3 font-mono tabular-nums">
                      Dropped {formatCurrency(change.dropAmount, product.currency)} ({change.percent}% off)
                    </p>
                  )}

                  {product.lastExtractionNote && product.extractionMode === 'manual' && (
                    <p className="text-xs text-[#64748B] mb-3 line-clamp-2">
                      {product.lastExtractionNote}
                    </p>
                  )}

                  <p className="text-[11px] text-[#64748B] mb-4 mt-auto">
                    Checked {formatDate(product.lastCheckedAt)} · Every {product.checkIntervalMinutes}m
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E5E7F0]">
                    <button
                      type="button"
                      onClick={() => onManualUpdate(product)}
                      className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#3730A3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Update Price
                    </button>
                    <button
                      type="button"
                      disabled={isChecking}
                      onClick={() => onCheckSingle(product)}
                      title="Check price now"
                      aria-label="Check price now"
                      className="p-2 text-[#475569] hover:text-[#4F46E5] hover:bg-[#EEF2FF] border border-[#E5E7F0] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('history', product.id)}
                      title="View price history"
                      aria-label="View price history"
                      className="p-2 text-[#475569] hover:text-[#4F46E5] hover:bg-[#EEF2FF] border border-[#E5E7F0] rounded-lg transition-colors cursor-pointer"
                    >
                      <LineChart className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(product)}
                      title="Edit target & interval"
                      aria-label="Edit target and interval"
                      className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F0F2FA] border border-[#E5E7F0] rounded-lg transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={safeExternalHref(product.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open product page"
                      aria-label="Open product page"
                      className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F0F2FA] border border-[#E5E7F0] rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onDelete(product)}
                      title="Remove product"
                      aria-label="Remove product"
                      className="p-2 text-[#64748B] hover:text-rose-700 hover:bg-rose-50 border border-[#E5E7F0] rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
