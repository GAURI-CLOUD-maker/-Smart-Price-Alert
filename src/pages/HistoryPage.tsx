import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Plus } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { loadPriceHistory } from '../lib/data-service';
import { formatCurrency, formatDate, PLATFORM_LABELS, safeExternalHref } from '../lib/format';
import type { AppPage, PriceHistoryEntry, TrackedProduct } from '../types/models';

interface HistoryPageProps {
  products: TrackedProduct[];
  selectedProductId: string | null;
  onSelectProduct: (id: string) => void;
  onManualUpdate: (product: TrackedProduct) => void;
  onNavigate: (page: AppPage) => void;
}

export function HistoryPage({
  products,
  selectedProductId,
  onSelectProduct,
  onManualUpdate,
  onNavigate
}: HistoryPageProps) {
  const { user } = useAuth();
  const [entries, setEntries] = useState<PriceHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const product = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0] || null,
    [products, selectedProductId]
  );

  useEffect(() => {
    if (!user || !product) {
      setEntries([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    loadPriceHistory(user.uid, product.id)
      .then((rows) => {
        if (!cancelled) setEntries(rows);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, product?.id, product?.updatedAt?.toMillis?.()]);

  const chartData = useMemo(
    () =>
      entries.map((entry, idx) => ({
        index: idx + 1,
        label: entry.recordedAt
          ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(entry.recordedAt.toDate())
          : `#${idx + 1}`,
        price: entry.price,
        source: entry.source
      })),
    [entries]
  );

  if (!products.length) {
    return (
      <div className="bg-white border border-[#E5E7F0] rounded-2xl p-12 text-center animate-enter">
        <h1 className="text-xl font-bold text-[#0F172A] mb-2">No price history yet</h1>
        <p className="text-sm text-[#64748B] mb-6">
          Add a product to start recording verified price checks and visualize historical drops.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('add-product')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#4F46E5] hover:bg-[#3730A3] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0F172A]">
            Price History
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Inspect every recorded price check and compare trends against your desired target.
          </p>
        </div>

        <select
          aria-label="Select product"
          value={product?.id || ''}
          onChange={(e) => onSelectProduct(e.target.value)}
          className="px-3.5 py-2.5 bg-white border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] max-w-sm focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
        >
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {PLATFORM_LABELS[p.platform]} — {p.name}
            </option>
          ))}
        </select>
      </div>

      {product && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5E7F0] rounded-xl p-5">
              <p className="text-xs text-[#64748B] mb-1.5">Current Price</p>
              <p className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
                {formatCurrency(product.currentPrice, product.currency)}
              </p>
            </div>
            <div className="bg-white border border-[#E5E7F0] rounded-xl p-5">
              <p className="text-xs text-[#64748B] mb-1.5">Lowest Recorded</p>
              <p className="font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                {formatCurrency(product.lowestPrice, product.currency)}
              </p>
            </div>
            <div className="bg-white border border-[#E5E7F0] rounded-xl p-5">
              <p className="text-xs text-[#64748B] mb-1.5">Highest Recorded</p>
              <p className="font-mono text-xl font-semibold text-[#475569] tabular-nums">
                {formatCurrency(product.highestPrice, product.currency)}
              </p>
            </div>
            <div className="bg-white border border-[#E5E7F0] rounded-xl p-5">
              <p className="text-xs text-[#64748B] mb-1.5">Target Price</p>
              <p className="font-mono text-xl font-semibold text-[#4F46E5] tabular-nums">
                {formatCurrency(product.targetPrice, product.currency)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E5E7F0] rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">{product.name}</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {PLATFORM_LABELS[product.platform]} · {entries.length} recorded check{entries.length === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onManualUpdate(product)}
                  className="px-3.5 py-2 text-xs font-semibold text-[#4F46E5] border border-[#C7D2FE] rounded-lg hover:bg-[#EEF2FF] transition-colors cursor-pointer"
                >
                  Record New Price
                </button>
                <a
                  href={safeExternalHref(product.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#475569] border border-[#E5E7F0] rounded-lg hover:bg-[#F7F8FC]"
                >
                  Open Store
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {loading ? (
              <div className="h-72 bg-[#F7F8FC] rounded-xl animate-pulse" />
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="historyFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      width={68}
                      tickFormatter={(val: number) =>
                        product.currency === 'USD' ? `$${val}` : `₹${val}`
                      }
                    />
                    <Tooltip
                      formatter={(val: unknown) => [formatCurrency(Number(val), product.currency), 'Price']}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E5E7F0',
                        boxShadow: 'none',
                        fontSize: '12px'
                      }}
                    />
                    {product.targetPrice > 0 && (
                      <ReferenceLine
                        y={product.targetPrice}
                        stroke="#6D28D9"
                        strokeDasharray="4 4"
                        label={{
                          value: `Target ${formatCurrency(product.targetPrice, product.currency)}`,
                          position: 'insideTopRight',
                          fill: '#6D28D9',
                          fontSize: 11
                        }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="price"
                      stroke="#2563EB"
                      strokeWidth={2.4}
                      fill="url(#historyFill)"
                      dot={{ r: 4, fill: '#2563EB', strokeWidth: 0 }}
                      activeDot={{ r: 6, fill: '#4F46E5' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Audit Table */}
          <div className="bg-white border border-[#E5E7F0] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E7F0]">
              <h2 className="text-base font-semibold text-[#0F172A]">Recorded Check Log</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F8FC] text-xs font-medium text-[#64748B] border-b border-[#E5E7F0]">
                  <tr>
                    <th className="py-3 px-6">Recorded At</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4 text-right">Price</th>
                    <th className="py-3 px-4 text-right">Change</th>
                    <th className="py-3 px-6">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F0]">
                  {[...entries].reverse().map((row) => (
                    <tr key={row.id}>
                      <td className="py-3 px-6 text-[#334155] whitespace-nowrap">
                        {formatDate(row.recordedAt)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#475569] capitalize whitespace-nowrap">
                        {row.source}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatCurrency(row.price, product.currency)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                          row.changeAmount < 0
                            ? 'text-emerald-700 font-semibold'
                            : row.changeAmount > 0
                              ? 'text-rose-700 font-semibold'
                              : 'text-[#64748B]'
                        }`}
                      >
                        {row.changeAmount === 0
                          ? '—'
                          : `${row.changeAmount > 0 ? '+' : ''}${formatCurrency(row.changeAmount, product.currency)} (${row.changePercent}%)`}
                      </td>
                      <td className="py-3 px-6 text-xs text-[#64748B]">
                        {row.note || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
