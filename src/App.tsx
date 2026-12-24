import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import {
  DeleteProductModal,
  EditProductModal,
  ManualPriceModal
} from './components/PriceModals';
import { HomePage } from './pages/HomePage';
import { AuthPage } from './pages/AuthPages';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { DashboardPage } from './pages/DashboardPage';
import { AddProductPage } from './pages/AddProductPage';
import { ProductsPage } from './pages/ProductsPage';
import { HistoryPage } from './pages/HistoryPage';
import { NotificationsPage } from './pages/NotificationsPage';
import {
  addTrackedProduct,
  checkProductPriceApi,
  deleteNotification,
  deleteTrackedProduct,
  fetchChannelAvailability,
  loadNotifications,
  loadPriceHistory,
  loadProducts,
  markNotificationRead,
  recordProductPriceUpdate,
  updateProductPreferences
} from './lib/data-service';
import { extractUserErrorMessage } from './lib/error-handler';
import { formatCurrency } from './lib/format';
import type {
  AppPage,
  ChannelAvailability,
  CurrencyCode,
  ExtractionMode,
  Platform,
  PriceHistoryEntry,
  PriceNotification,
  ProductStatus,
  TrackedProduct
} from './types/models';

const PROTECTED_PAGES = new Set<AppPage>([
  'dashboard',
  'add-product',
  'products',
  'history',
  'notifications'
]);

const VALID_PAGES = new Set<AppPage>([
  'home',
  'login',
  'register',
  'dashboard',
  'add-product',
  'products',
  'history',
  'notifications',
  'about',
  'contact'
]);

function readInitialPage(): AppPage {
  const hash = window.location.hash.replace(/^#\/?/, '').trim() as AppPage;
  return VALID_PAGES.has(hash) ? hash : 'home';
}

function AppContent() {
  const { user, authReady, emailVerified, settings } = useAuth();
  const [page, setPage] = useState<AppPage>(readInitialPage);
  const [products, setProducts] = useState<TrackedProduct[]>([]);
  const [notifications, setNotifications] = useState<PriceNotification[]>([]);
  const [recentHistory, setRecentHistory] = useState<PriceHistoryEntry[]>([]);
  const [selectedHistoryProductId, setSelectedHistoryProductId] = useState<string | null>(null);
  const [channels, setChannels] = useState<ChannelAvailability>({
    emailConfigured: false,
    whatsappConfigured: false
  });
  const [dataLoading, setDataLoading] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [toast, setToast] = useState('');

  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkSummary, setCheckSummary] = useState('');

  const [manualModalProduct, setManualModalProduct] = useState<TrackedProduct | null>(null);
  const [editModalProduct, setEditModalProduct] = useState<TrackedProduct | null>(null);
  const [deleteModalProduct, setDeleteModalProduct] = useState<TrackedProduct | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 4500);
  }, []);

  const navigate = useCallback(
    (target: AppPage, productId?: string) => {
      if (productId) setSelectedHistoryProductId(productId);
      if (PROTECTED_PAGES.has(target) && authReady && !user) {
        setPage('login');
        window.location.hash = '#/login';
        return;
      }
      setPage(target);
      window.location.hash = `#/${target}`;
      setGlobalError('');
    },
    [authReady, user]
  );

  // Keep hash navigation working with browser back/forward
  useEffect(() => {
    const onHash = () => {
      const next = readInitialPage();
      setPage(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Redirect unauthenticated users away from protected pages once auth resolves
  useEffect(() => {
    if (authReady && !user && PROTECTED_PAGES.has(page)) {
      setPage('login');
    }
  }, [authReady, user, page]);

  // Load server channel flags once
  useEffect(() => {
    fetchChannelAvailability().then(setChannels);
  }, []);

  const reloadUserData = useCallback(async () => {
    if (!user) {
      setProducts([]);
      setNotifications([]);
      setRecentHistory([]);
      return;
    }
    setDataLoading(true);
    setGlobalError('');
    try {
      const [prods, notifs] = await Promise.all([
        loadProducts(user.uid),
        loadNotifications(user.uid)
      ]);
      setProducts(prods);
      setNotifications(notifs);
      const focusProduct = prods.find((p) => p.currentPrice < p.previousPrice) || prods[0];
      if (focusProduct) {
        setSelectedHistoryProductId((prev) => prev || focusProduct.id);
        const hist = await loadPriceHistory(user.uid, focusProduct.id);
        setRecentHistory(hist);
      } else {
        setRecentHistory([]);
      }
    } catch (err) {
      setGlobalError(extractUserErrorMessage(err, 'Could not load your tracked products.'));
    } finally {
      setDataLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      reloadUserData();
    } else {
      setProducts([]);
      setNotifications([]);
      setRecentHistory([]);
    }
  }, [authReady, user?.uid, reloadUserData]);

  const handleAddProduct = async (input: {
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
  }) => {
    if (!user) throw new Error('Please sign in first.');
    if (!emailVerified) {
      throw new Error('Please verify your email address before adding products.');
    }
    await addTrackedProduct(user.uid, input);
    await reloadUserData();
    showToast(`Now tracking ${input.name}.`);
  };

  const handleManualPriceSave = async (price: number, note: string) => {
    if (!user || !manualModalProduct) return;
    const res = await recordProductPriceUpdate(
      user.uid,
      manualModalProduct,
      price,
      'manual',
      settings,
      { note }
    );
    await reloadUserData();
    if (res.dropped && !res.duplicateAlert) {
      showToast(
        `Price drop detected: saved ${formatCurrency(res.dropAmount, manualModalProduct.currency)} (${res.discountPercent}% off)! Alert created.`
      );
    } else if (res.dropped && res.duplicateAlert) {
      showToast('Price updated. Duplicate alert for this exact drop was skipped.');
    } else {
      showToast('Price updated and added to price history.');
    }
  };

  const handleCheckSingle = useCallback(
    async (product: TrackedProduct) => {
      if (!user || !emailVerified) {
        showToast('Verify your email to run live price checks.');
        return;
      }
      setCheckingId(product.id);
      setCheckSummary('');
      try {
        const result = await checkProductPriceApi(product.url);
        if (result.extractionAvailable && result.extractedPrice !== null) {
          const update = await recordProductPriceUpdate(
            user.uid,
            product,
            result.extractedPrice,
            'auto',
            settings,
            {
              note: 'Automatic price check verified from store',
              imageUrl: result.imageUrl || undefined,
              name: result.name || undefined,
              extractionMode: 'auto'
            }
          );
          await reloadUserData();
          if (update.dropped && !update.duplicateAlert) {
            showToast(
              `Price dropped on ${product.name}: ${formatCurrency(result.extractedPrice, product.currency)} (-${update.discountPercent}%).`
            );
          } else {
            showToast(
              `Checked ${product.name}: ${formatCurrency(result.extractedPrice, product.currency)}.`
            );
          }
        } else {
          setCheckSummary(
            `${product.name}: ${result.reason} Use "Update Price" to record it manually.`
          );
          setManualModalProduct(product);
        }
      } catch (err) {
        setGlobalError(extractUserErrorMessage(err, 'Unable to check product price right now.'));
      } finally {
        setCheckingId(null);
      }
    },
    [user, emailVerified, settings, reloadUserData, showToast]
  );

  const handleCheckAll = useCallback(async () => {
    if (!user || !emailVerified || !products.length) return;
    setCheckingAll(true);
    setCheckSummary('');
    let checked = 0;
    let drops = 0;
    let manualNeeded = 0;

    try {
      for (const product of products.filter((p) => p.status !== 'paused')) {
        try {
          const result = await checkProductPriceApi(product.url);
          if (result.extractionAvailable && result.extractedPrice !== null) {
            const res = await recordProductPriceUpdate(
              user.uid,
              product,
              result.extractedPrice,
              'auto',
              settings,
              {
                note: 'Scheduled automatic price check',
                imageUrl: result.imageUrl || undefined,
                extractionMode: 'auto'
              }
            );
            checked += 1;
            if (res.dropped) drops += 1;
          } else {
            manualNeeded += 1;
          }
        } catch {
          manualNeeded += 1;
        }
      }
      await reloadUserData();
      setCheckSummary(
        `Checked ${checked} product${checked === 1 ? '' : 's'} automatically · ${drops} price drop${drops === 1 ? '' : 's'} found` +
          (manualNeeded > 0 ? ` · ${manualNeeded} require manual update.` : '.')
      );
    } finally {
      setCheckingAll(false);
    }
  }, [user, emailVerified, products, settings, reloadUserData]);

  // Keep latest values in refs so the periodic monitoring timer does not reset on every update
  const productsRef = useRef<TrackedProduct[]>(products);
  const settingsRef = useRef(settings);
  const checkAllRef = useRef(handleCheckAll);
  const checkingAllRef = useRef(checkingAll);

  useEffect(() => {
    productsRef.current = products;
  }, [products]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    checkAllRef.current = handleCheckAll;
  }, [handleCheckAll]);
  useEffect(() => {
    checkingAllRef.current = checkingAll;
  }, [checkingAll]);

  // Lightweight periodic monitoring check while dashboard is open (respects user interval >= 5 min)
  useEffect(() => {
    if (!user?.uid || !emailVerified) return;
    const timer = window.setInterval(() => {
      const list = productsRef.current;
      const defaultMin = Math.max(5, settingsRef.current?.checkIntervalMinutes || 60);
      const hasDueAuto = list.some((p) => {
        if (p.extractionMode !== 'auto' || p.status === 'paused') return false;
        const lastMs = p.lastCheckedAt?.toMillis?.() ?? 0;
        return Date.now() - lastMs >= Math.max(5, p.checkIntervalMinutes || defaultMin) * 60_000;
      });
      if (hasDueAuto && !checkingAllRef.current) {
        checkAllRef.current();
      }
    }, 60_000 * 5);
    return () => window.clearInterval(timer);
  }, [user?.uid, emailVerified]);

  const handleEditSave = async (updates: {
    name: string;
    targetPrice: number;
    category: string;
    checkIntervalMinutes: number;
    status: ProductStatus;
    extractionMode: ExtractionMode;
  }) => {
    if (!editModalProduct) return;
    await updateProductPreferences(editModalProduct.id, updates);
    await reloadUserData();
    showToast('Tracking preferences updated.');
  };

  const handleDeleteConfirm = async () => {
    if (!user || !deleteModalProduct) return;
    await deleteTrackedProduct(user.uid, deleteModalProduct.id);
    await reloadUserData();
    showToast('Product removed from watchlist.');
  };

  const handleMarkRead = async (id: string, read: boolean) => {
    await markNotificationRead(id, read);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read } : n)));
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    await Promise.all(unread.map((n) => markNotificationRead(n.id, true)));
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showToast('All alerts marked as read.');
  };

  const handleDeleteNotification = async (id: string) => {
    await deleteNotification(id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FC] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#4F46E5] border-t-transparent rounded-full animate-spin" aria-label="Loading" />
      </div>
    );
  }

  return (
    <Layout currentPage={page} onNavigate={navigate} unreadCount={unreadCount}>
      {globalError && (
        <div className="mb-6 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-4">
          <span>{globalError}</span>
          <button
            type="button"
            onClick={() => setGlobalError('')}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {page === 'home' && <HomePage onNavigate={navigate} />}
      {page === 'login' && <AuthPage mode="login" onNavigate={navigate} />}
      {page === 'register' && <AuthPage mode="register" onNavigate={navigate} />}
      {page === 'about' && <AboutPage onNavigate={navigate} />}
      {page === 'contact' && <ContactPage />}

      {page === 'dashboard' && user && (
        <DashboardPage
          products={products}
          notifications={notifications}
          recentHistory={recentHistory}
          loading={dataLoading}
          checkingAll={checkingAll}
          checkSummary={checkSummary}
          onCheckAll={handleCheckAll}
          onCheckSingle={handleCheckSingle}
          onManualUpdate={(p) => setManualModalProduct(p)}
          onNavigate={navigate}
        />
      )}

      {page === 'add-product' && user && (
        <AddProductPage onAddProduct={handleAddProduct} onNavigate={navigate} />
      )}

      {page === 'products' && user && (
        <ProductsPage
          products={products}
          checkingId={checkingId}
          onCheckSingle={handleCheckSingle}
          onManualUpdate={(p) => setManualModalProduct(p)}
          onEdit={(p) => setEditModalProduct(p)}
          onDelete={(p) => setDeleteModalProduct(p)}
          onNavigate={navigate}
        />
      )}

      {page === 'history' && user && (
        <HistoryPage
          products={products}
          selectedProductId={selectedHistoryProductId}
          onSelectProduct={setSelectedHistoryProductId}
          onManualUpdate={(p) => setManualModalProduct(p)}
          onNavigate={navigate}
        />
      )}

      {page === 'notifications' && user && (
        <NotificationsPage
          notifications={notifications}
          channels={channels}
          onMarkRead={handleMarkRead}
          onMarkAllRead={handleMarkAllRead}
          onDelete={handleDeleteNotification}
        />
      )}

      <ManualPriceModal
        product={manualModalProduct}
        onClose={() => setManualModalProduct(null)}
        onSubmit={handleManualPriceSave}
      />

      <EditProductModal
        product={editModalProduct}
        onClose={() => setEditModalProduct(null)}
        onSubmit={handleEditSave}
      />

      <DeleteProductModal
        product={deleteModalProduct}
        onClose={() => setDeleteModalProduct(null)}
        onConfirm={handleDeleteConfirm}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#0F172A] text-white text-sm font-medium px-4 py-3 rounded-xl border border-slate-700 animate-enter"
        >
          {toast}
        </div>
      )}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}
