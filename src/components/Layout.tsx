import React, { useState } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  PackageSearch,
  TrendingDown,
  Bell,
  Info,
  Mail,
  LogOut,
  Menu,
  X,
  ShieldAlert,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage } from '../types/models';

const WORKSPACE_PAGES = new Set<AppPage>([
  'dashboard',
  'add-product',
  'products',
  'history',
  'notifications'
]);

interface LayoutProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  unreadCount: number;
  children: React.ReactNode;
}

export function Layout({ currentPage, onNavigate, unreadCount, children }: LayoutProps) {
  const { user, emailVerified, logout, resendVerificationEmail, refreshAuthUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState('');

  const isWorkspace = Boolean(user) && WORKSPACE_PAGES.has(currentPage);

  const navigate = (page: AppPage) => {
    setMobileMenuOpen(false);
    onNavigate(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isWorkspace) {
    const navItems: { page: AppPage; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
      { page: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { page: 'add-product', label: 'Add Product', icon: PlusCircle },
      { page: 'products', label: 'My Tracked Products', icon: PackageSearch },
      { page: 'history', label: 'Price History', icon: TrendingDown },
      { page: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount }
    ];

    const secondaryItems: { page: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
      { page: 'about', label: 'About Us', icon: Info },
      { page: 'contact', label: 'Contact Us', icon: Mail }
    ];

    return (
      <div className="min-h-screen bg-[#F7F8FC] flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-[#E5E7F0] sticky top-0 h-screen">
          <div className="h-16 px-6 flex items-center border-b border-[#E5E7F0]">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="font-display text-base font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#4F46E5] transition-colors"
            >
              Smart Price Alert
            </button>
          </div>

          <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = currentPage === item.page;
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => navigate(item.page)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#EEF2FF] text-[#3730A3]'
                      : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F7F8FC]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="font-mono text-xs font-semibold text-[#4F46E5] tabular-nums">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <div className="pt-5 mt-5 border-t border-[#E5E7F0] space-y-1">
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                const active = currentPage === item.page;
                return (
                  <button
                    key={item.page}
                    type="button"
                    onClick={() => navigate(item.page)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#EEF2FF] text-[#3730A3]'
                        : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F7F8FC]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="p-4 border-t border-[#E5E7F0]">
            <div className="mb-3 px-1">
              <p className="text-sm font-semibold text-[#0F172A] truncate">
                {user?.displayName || 'Shopper'}
              </p>
              <p className="text-xs text-[#64748B] truncate">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('home');
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-[#E5E7F0] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#E5E7F0]">
              <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5E7F0]">
                <span className="font-display text-base font-bold text-[#0F172A]">
                  Smart Price Alert
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation"
                  className="p-2 text-[#64748B] hover:text-[#0F172A] rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {([...navItems, ...secondaryItems] as {
                  page: AppPage;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                  badge?: number;
                }[]).map((item) => {
                  const Icon = item.icon;
                  const active = currentPage === item.page;
                  return (
                    <button
                      key={item.page}
                      type="button"
                      onClick={() => navigate(item.page)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                        active ? 'bg-[#EEF2FF] text-[#3730A3]' : 'text-[#475569]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 ? (
                        <span className="font-mono text-xs font-semibold text-[#4F46E5]">
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#E5E7F0]">
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    navigate('home');
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-medium text-[#475569] border border-[#E5E7F0] rounded-lg"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Workspace Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 bg-white border-b border-[#E5E7F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F2FA]"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="text-[#64748B] hover:text-[#0F172A] transition-colors hidden sm:inline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Workspace
                </button>
                <span className="text-[#CBD5E1] hidden sm:inline" aria-hidden="true">/</span>
                <span className="font-semibold text-[#0F172A] truncate">
                  {currentPage === 'dashboard' && 'Dashboard'}
                  {currentPage === 'add-product' && 'Add Product'}
                  {currentPage === 'products' && 'My Tracked Products'}
                  {currentPage === 'history' && 'Price History'}
                  {currentPage === 'notifications' && 'Notifications'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('add-product')}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#3730A3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Add Product
            </button>
          </header>

          {!emailVerified && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 lg:px-8 py-3">
              <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-900">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Verify your email address (<strong>{user?.email}</strong>) to enable saving tracked products and price alerts.
                    {verifyNotice ? ` ${verifyNotice}` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await resendVerificationEmail();
                        setVerifyNotice('Verification email sent.');
                      } catch (err) {
                        setVerifyNotice(err instanceof Error ? err.message : 'Could not resend email.');
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Resend Email
                  </button>
                  <button
                    type="button"
                    onClick={() => refreshAuthUser()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-md hover:bg-amber-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    I Verified
                  </button>
                </div>
              </div>
            </div>
          )}

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    );
  }

  // Public Top Bar Contract: 3 clean zones separated by gap-8
  const publicLinks: { page: AppPage; label: string }[] = [
    { page: 'home', label: 'Home' },
    { page: 'dashboard', label: 'Dashboard' },
    { page: 'products', label: 'Products' },
    { page: 'about', label: 'About Us' },
    { page: 'contact', label: 'Contact Us' }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0F172A]">
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E5E7F0]">
        <div className="max-w-[1200px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#4F46E5] transition-colors"
          >
            Smart Price Alert
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {publicLinks.map((link) => {
              const active = currentPage === link.page;
              return (
                <button
                  key={link.page}
                  type="button"
                  onClick={() => navigate(link.page)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#4F46E5] text-[#0F172A]'
                      : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate(user ? 'dashboard' : 'login')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#3730A3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? 'Open Dashboard' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
              className="md:hidden p-2 -mr-2 text-[#475569] hover:text-[#0F172A]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-[#E5E7F0] px-4 py-3 space-y-1">
            {publicLinks.map((link) => (
              <button
                key={link.page}
                type="button"
                onClick={() => navigate(link.page)}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  currentPage === link.page ? 'bg-[#EEF2FF] text-[#3730A3]' : 'text-[#475569]'
                }`}
              >
                {link.label}
              </button>
            ))}
            {!user && (
              <button
                type="button"
                onClick={() => navigate('register')}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#4F46E5]"
              >
                Create Account
              </button>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-[#F7F8FC] border-t border-[#E5E7F0]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-8 border-b border-[#E5E7F0]">
            <div>
              <p className="font-display text-base font-bold text-[#0F172A]">Smart Price Alert</p>
              <p className="text-sm text-[#64748B] mt-1">
                Track product prices across Meesho, Amazon, Flipkart, and Myntra.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#475569]">
              <button type="button" onClick={() => navigate('home')} className="hover:text-[#0F172A] cursor-pointer">
                Home
              </button>
              <button type="button" onClick={() => navigate('dashboard')} className="hover:text-[#0F172A] cursor-pointer">
                Dashboard
              </button>
              <button type="button" onClick={() => navigate('products')} className="hover:text-[#0F172A] cursor-pointer">
                My Tracked Products
              </button>
              <button type="button" onClick={() => navigate('about')} className="hover:text-[#0F172A] cursor-pointer">
                About Us
              </button>
              <button type="button" onClick={() => navigate('contact')} className="hover:text-[#0F172A] cursor-pointer">
                Contact Us
              </button>
            </div>
          </div>
          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#64748B]">
            <p>© {new Date().getFullYear()} Smart Price Alert. All rights reserved.</p>
            <p>Your Shopping Price Tracker</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
