import { useMemo } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  ExternalLink,
  Plus,
  RefreshCw,
  TrendingDown
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { ProductImage } from '../components/ProductImage';
import {
  calculatePriceChange,
  formatCurrency,
  formatDate,
  PLATFORM_LABELS,
  safeExternalHref,
  STATUS_LABELS
} from '../lib/format';
import type { AppPage, PriceHistoryEntry, PriceNotification, TrackedProduct } from '../types/models';

interface DashboardPageProps {
  products: TrackedProduct[];
  notifications: PriceNotification[];
  recentHistory: PriceHistoryEntry[];
  loading: boolean;
  checkingAll: boolean;
  checkSummary: string;
  onCheckAll: () => Promise<void>;
  onCheckSingle: (product: TrackedProduct) => Promise<void>;
  onManualUpdate: (product: TrackedProduct) => void;
  onNavigate: (page: AppPage, productId?: string) => void;
}

export function DashboardPage({
  products,
  notifications,
  recentHistory,
  loading,
  checkingAll,
  checkSummary,
  onCheckAll,
  onCheckSingle,
  onManualUpdate,
  onNavigate
}: DashboardPageProps) {
  const stats = useMemo(() => {
    let drops = 0;
    let increases = 0;
    let totalSavings = 0;
    let activeCount = 0;

    for (const p of products) {
      if (p.status !== 'paused') activeCount += 1;
      const diff = p.currentPrice - p.previousPrice;
      if (diff < 0) {
        drops += 1;
        totalSavings += Math.abs(diff);
      } else if (diff > 0) {
        increases += 1;
      } else if (p.highestPrice > p.currentPrice) {
        totalSavings += p.highestPrice - p.currentPrice;
      }
    }

    return {
      total: products.length,
      drops,
      increases,
      totalSavings: Math.round(totalSavings * 100) / 100,
      activeCount,
      unreadAlerts: notifications.filter((n) => !n.read).length
    };
  }, [products, notifications]);

  const primaryProduct = useMemo(() => {
    if (!products.length) return null;
    return products.find((p) => p.currentPrice < p.previousPrice) || products[0];
  }, [products]);

  const chartData = useMemo(() => {
    if (!recentHistory.length) return [];
    return recentHistory.map((entry, idx) => ({
      label: entry.recordedAt
        ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(entry.recordedAt.toDate())
        : `#${idx + 1}`,
      price: entry.price
    }));
  }, [recentHistory]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-white border border-[#E5E7F0] rounded-xl" />
          ))}
        </div>
        <div className="h-72 bg-white border border-[#E5E7F0] rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-enter">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0F172A]">
            Price Monitoring Overview
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Track real store prices, review savings, and manage price drop alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {products.length > 0 && (
            <button
              type="button"
              disabled={checkingAll}
              onClick={onCheckAll}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F172A] bg-white border border-[#E5E7F0] hover:border-[#C7D2FE] hover:bg-[#F7F8FC] rounded-lg transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 text-[#4F46E5] ${checkingAll ? 'animate-spin' : ''}`} />
              {checkingAll ? 'Checking...' : 'Check Prices Now'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('add-product')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#3730A3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {checkSummary && (
        <div className="bg-[#EEF2FF] border border-[#C7D2FE] rounded-xl px-4 py-3 text-sm text-[#312E81]">
          {checkSummary}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E7F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B] mb-2">Total Tracked Products</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] tabular-nums">
            {stats.total}
          </p>
          <p className="text-xs text-[#64748B] mt-1.5">
            {stats.activeCount} active · {stats.total - stats.activeCount} paused
          </p>
        </div>

        <div className="bg-white border border-[#E5E7F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B] mb-2">Price Drop Products</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-emerald-700 tabular-nums">
            {stats.drops}
          </p>
          <p className="text-xs text-[#64748B] mt-1.5">
            {stats.unreadAlerts} unread alert{stats.unreadAlerts === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B] mb-2">Price Increases</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-rose-700 tabular-nums">
            {stats.increases}
          </p>
          <p className="text-xs text-[#64748B] mt-1.5">
            Above previous check
          </p>
        </div>

        <div className="bg-white border border-[#E5E7F0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#64748B] mb-2">Total Savings Detected</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#4F46E5] tabular-nums">
            {formatCurrency(stats.totalSavings, 'INR')}
          </p>
          <p className="text-xs text-[#64748B] mt-1.5">
            From recorded price highs
          </p>
        </div>
      </div>

      {/* Empty State for New Users */}
      {products.length === 0 ? (
        <div className="bg-white border border-[#E5E7F0] rounded-2xl p-10 sm:p-14 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center mx-auto mb-4">
            <TrendingDown className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-[#0F172A] mb-2">No products tracked yet</h2>
          <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed mb-6">
            Paste a product URL from Meesho, Amazon, Flipkart, or Myntra to record its real price, set your target budget, and receive instant alerts when the price drops.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('add-product')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4F46E5] hover:bg-[#3730A3] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Track Your First Product
          </button>
        </div>
      ) : (
        <>
          {/* Chart + Recent Alerts Split */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white border border-[#E5E7F0] rounded-2xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                <div>
                  <h2 className="text-base font-semibold text-[#0F172A]">Price History Snapshot</h2>
                  <p className="text-xs text-[#64748B] mt-0.5 line-clamp-1">
                    {primaryProduct ? `${PLATFORM_LABELS[primaryProduct.platform]} · ${primaryProduct.name}` : 'Recorded check history'}
                  </p>
                </div>
                {primaryProduct && (
                  <button
                    type="button"
                    onClick={() => onNavigate('history', primaryProduct.id)}
                    className="text-xs font-semibold text-[#4F46E5] hover:text-[#3730A3] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View full chart
                  </button>
                )}
              </div>

              {chartData.length > 0 ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="dashPriceFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.18} />
                          <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7F0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 12, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                        width={64}
                        tickFormatter={(val: number) =>
                          primaryProduct?.currency === 'USD' ? `$${val}` : `₹${val}`
                        }
                      />
                      <Tooltip
                        formatter={(value: unknown) => [
                          formatCurrency(Number(value), primaryProduct?.currency || 'INR'),
                          'Recorded Price'
                        ]}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #E5E7F0',
                          boxShadow: 'none',
                          fontSize: '12px'
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="price"
                        stroke="#4F46E5"
                        strokeWidth={2.2}
                        fill="url(#dashPriceFill)"
                        dot={{ r: 3.5, fill: '#4F46E5', strokeWidth: 0 }}
                        activeDot={{ r: 5, fill: '#3730A3' }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-60 flex items-center justify-center text-sm text-[#64748B]">
                  Price history points appear after your first check.
                </div>
              )}
            </div>

            <div className="lg:col-span-4 bg-white border border-[#E5E7F0] rounded-2xl p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-[#0F172A]">Recent Alerts</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('notifications')}
                  className="text-xs font-semibold text-[#4F46E5] hover:text-[#3730A3] cursor-pointer"
                >
                  View all
                </button>
              </div>

              {notifications.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                  <Bell className="w-6 h-6 text-[#94A3B8] mb-2" />
                  <p className="text-sm font-medium text-[#334155]">No drop alerts yet</p>
                  <p className="text-xs text-[#64748B] mt-1">
                    When a tracked product decreases in price, your alert appears here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7F0]">
                  {notifications.slice(0, 4).map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => onNavigate('notifications')}
                      className="w-full text-left py-3.5 first:pt-0 last:pb-0 hover:bg-[#F7F8FC]/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className={`text-sm line-clamp-1 ${alert.read ? 'text-[#475569]' : 'font-semibold text-[#0F172A]'}`}>
                          {alert.productName}
                        </p>
                        <span className="font-mono text-xs font-semibold text-emerald-700 shrink-0 tabular-nums">
                          -{alert.discountPercent}%
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums">
                        {formatCurrency(alert.previousPrice)} → {formatCurrency(alert.currentPrice)}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tracked Products Table */}
          <div className="bg-white border border-[#E5E7F0] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E7F0] flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-[#0F172A]">Tracked Products Status</h2>
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="text-xs font-semibold text-[#4F46E5] hover:text-[#3730A3] cursor-pointer"
              >
                Manage all ({products.length})
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F8FC] text-xs font-medium text-[#64748B] border-b border-[#E5E7F0]">
                  <tr>
                    <th className="py-3 px-6">Product</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Current</th>
                    <th className="py-3 px-4 text-right">Previous</th>
                    <th className="py-3 px-4 text-right">Target</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F0]">
                  {products.slice(0, 8).map((product) => {
                    const change = calculatePriceChange(product.previousPrice, product.currentPrice);
                    return (
                      <tr key={product.id} className="hover:bg-[#F7F8FC]/70 transition-colors">
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div className="w-10 h-10 rounded-lg overflow-hidden border border-[#E5E7F0] shrink-0">
                              <ProductImage src={product.imageUrl} alt={product.name} platform={product.platform} />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-[#0F172A] truncate max-w-[240px]">
                                {product.name}
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {PLATFORM_LABELS[product.platform]} · {formatDate(product.lastCheckedAt)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`text-xs font-medium inline-flex items-center gap-1 ${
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
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                          {formatCurrency(product.currentPrice, product.currency)}
                          {change.isDrop && (
                            <span className="block text-[11px] font-medium text-emerald-700">
                              -{change.percent}%
                            </span>
                          )}
                          {change.isIncrease && (
                            <span className="block text-[11px] font-medium text-rose-700">
                              +{change.percent}%
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatCurrency(product.previousPrice, product.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-[#4F46E5] tabular-nums whitespace-nowrap">
                          {formatCurrency(product.targetPrice, product.currency)}
                        </td>
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3 text-xs font-medium">
                            <button
                              type="button"
                              onClick={() => onManualUpdate(product)}
                              className="text-[#4F46E5] hover:text-[#3730A3] cursor-pointer"
                            >
                              Update price
                            </button>
                            <button
                              type="button"
                              onClick={() => onCheckSingle(product)}
                              className="text-[#475569] hover:text-[#0F172A] cursor-pointer"
                            >
                              Check
                            </button>
                            <a
                              href={safeExternalHref(product.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${product.name} on store`}
                              className="text-[#64748B] hover:text-[#0F172A]"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
