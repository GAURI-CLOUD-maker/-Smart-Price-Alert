import { ArrowRight, Bell, LineChart, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage } from '../types/models';

interface HomePageProps {
  onNavigate: (page: AppPage) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { user } = useAuth();

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-semibold text-[#4F46E5] mb-3">
              Your Shopping Price Tracker
            </p>
            <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] font-bold tracking-[-0.03em] text-[#0F172A] mb-5">
              Never miss a real price drop on products you love.
            </h1>
            <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-xl mb-8">
              Paste links from Meesho, Amazon, Flipkart, or Myntra. Smart Price Alert monitors price changes, keeps a clear price history, and sends one timely alert the moment a price decreases.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate(user ? 'add-product' : 'register')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#4F46E5] hover:bg-[#3730A3] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {user ? 'Track a Product' : 'Start Tracking Free'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate(user ? 'dashboard' : 'login')}
                className="px-5 py-3 text-sm font-semibold text-[#0F172A] hover:text-[#4F46E5] border border-[#E5E7F0] hover:border-[#C7D2FE] rounded-lg transition-colors cursor-pointer"
              >
                {user ? 'Open Dashboard' : 'Sign In'}
              </button>
            </div>
            <p className="text-xs text-[#64748B] mt-6">
              Supports Meesho · Amazon · Flipkart · Myntra · Other retail stores
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden bg-[#F7F8FC] border border-[#E5E7F0]">
              <img
                src="/src/assets/images/hero_price_tracking.jpg"
                alt="Curated shopping essentials displayed on clean white architectural plinths with subtle indigo prism light"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width value strip below hero */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 mt-14 pt-10 border-t border-[#E5E7F0]">
          <div>
            <p className="font-display text-sm font-semibold text-[#0F172A] mb-1">Automatic & Manual Tracking</p>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Extracts real prices where permitted, with instant manual fallback when stores block automated access.
            </p>
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-[#0F172A] mb-1">No Fake Prices</p>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Every figure in your dashboard reflects a verified store lookup or a price you entered yourself.
            </p>
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-[#0F172A] mb-1">Deduplicated Alerts</p>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Built-in duplicate protection ensures you receive one alert per price drop across web, email, and WhatsApp.
            </p>
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-[#0F172A] mb-1">Complete Price History</p>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Compare current prices against previous highs, lows, and your desired target using clear charts.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works + Illustrative Alert Preview */}
      <section className="bg-[#F7F8FC] border-y border-[#E5E7F0] py-16 lg:py-24">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-7">
              <p className="text-sm font-semibold text-[#4F46E5] mb-2">How It Works</p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0F172A] mb-10">
                Simple, honest monitoring from link to alert.
              </h2>

              <div className="space-y-8 divide-y divide-[#E5E7F0]">
                <div className="flex gap-5 pt-0">
                  <div className="w-10 h-10 rounded-lg bg-white border border-[#E5E7F0] flex items-center justify-center shrink-0 text-[#4F46E5]">
                    <LineChart className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A] mb-1.5">
                      01. Paste a product link & set your target
                    </h3>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Drop a link from Meesho, Amazon, Flipkart, or Myntra. Smart Price Alert fetches the title, product image, and current price where permitted—or prompts you for the exact price you see on your screen.
                    </p>
                  </div>
                </div>

                <div className="flex gap-5 pt-8">
                  <div className="w-10 h-10 rounded-lg bg-white border border-[#E5E7F0] flex items-center justify-center shrink-0 text-[#2563EB]">
                    <RefreshCw className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A] mb-1.5">
                      02. Monitor prices and calculate exact discounts
                    </h3>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Check prices on demand or on a recurring interval. Every check compares the current price against your previous record, updates your price history chart, and calculates exact savings and percentage drops.
                    </p>
                  </div>
                </div>

                <div className="flex gap-5 pt-8">
                  <div className="w-10 h-10 rounded-lg bg-white border border-[#E5E7F0] flex items-center justify-center shrink-0 text-[#6D28D9]">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A] mb-1.5">
                      03. Receive clear, one-time drop notifications
                    </h3>
                    <p className="text-sm text-[#475569] leading-relaxed">
                      Get notified inside the website dashboard immediately, plus optional Email SMTP and WhatsApp Cloud API delivery when configured on your deployment.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Clean Illustrative Alert Example Card */}
            <div className="lg:col-span-5">
              <div className="bg-white border border-[#E5E7F0] rounded-2xl overflow-hidden">
                <div className="aspect-[4/3] bg-[#F0F2FA] overflow-hidden">
                  <img
                    src="/src/assets/images/product_womens_kurti.jpg"
                    alt="Illustrative women's indigo cotton kurti example"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6">
                  <p className="text-xs font-medium text-[#64748B] mb-2">
                    Illustrative alert preview · Sample format
                  </p>
                  <h3 className="text-lg font-bold text-[#0F172A] mb-1">
                    Price Drop Alert!
                  </h3>
                  <p className="text-sm text-[#475569] mb-5">
                    Your tracked product price has decreased.
                  </p>
                  <dl className="space-y-2.5 text-sm border-y border-[#E5E7F0] py-4">
                    <div className="flex items-center justify-between">
                      <dt className="text-[#64748B]">Product</dt>
                      <dd className="font-medium text-[#0F172A]">Women&apos;s Kurti</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#64748B]">Previous Price</dt>
                      <dd className="font-mono text-[#64748B] line-through tabular-nums">₹999</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#64748B]">Current Price</dt>
                      <dd className="font-mono font-bold text-emerald-700 tabular-nums">₹699</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#64748B]">Price Drop</dt>
                      <dd className="font-mono font-semibold text-[#0F172A] tabular-nums">₹300</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#64748B]">Discount</dt>
                      <dd className="font-mono font-semibold text-[#4F46E5] tabular-nums">30%</dd>
                    </div>
                  </dl>
                  <p className="text-xs text-[#64748B] mt-4">
                    Real alerts are created exclusively from your tracked products.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories Showcase */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 lg:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-sm font-semibold text-[#4F46E5] mb-2">Across Every Category</p>
            <h2 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A]">
              Track fashion, audio, footwear, and daily essentials.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(user ? 'add-product' : 'register')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4F46E5] hover:text-[#3730A3] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add your first link
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="border border-[#E5E7F0] rounded-2xl overflow-hidden bg-white">
            <div className="aspect-[4/3] bg-[#F0F2FA] overflow-hidden">
              <img
                src="/src/assets/images/product_womens_kurti.jpg"
                alt="Women's ethnic fashion category example"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B] mb-1">Meesho · Myntra · Flipkart</p>
              <h3 className="text-base font-semibold text-[#0F172A]">Fashion & Apparel</h3>
              <p className="text-sm text-[#475569] mt-1">
                Wait for seasonal markdowns and festive sales before purchasing kurtis, dresses, and ethnic wear.
              </p>
            </div>
          </div>

          <div className="border border-[#E5E7F0] rounded-2xl overflow-hidden bg-white">
            <div className="aspect-[4/3] bg-[#F0F2FA] overflow-hidden">
              <img
                src="/src/assets/images/product_wireless_headphones.jpg"
                alt="Wireless audio electronics category example"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B] mb-1">Amazon · Flipkart</p>
              <h3 className="text-base font-semibold text-[#0F172A]">Audio & Electronics</h3>
              <p className="text-sm text-[#475569] mt-1">
                Compare lightning deals against historical highs and lows so you know when a discount is genuine.
              </p>
            </div>
          </div>

          <div className="border border-[#E5E7F0] rounded-2xl overflow-hidden bg-white">
            <div className="aspect-[4/3] bg-[#F0F2FA] overflow-hidden">
              <img
                src="/src/assets/images/product_running_sneakers.jpg"
                alt="Running sneakers footwear category example"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5">
              <p className="text-xs text-[#64748B] mb-1">Myntra · Amazon · Other Stores</p>
              <h3 className="text-base font-semibold text-[#0F172A]">Footwear & Fitness</h3>
              <p className="text-sm text-[#475569] mt-1">
                Set your exact target budget and get alerted when running shoes or gear fall into your price range.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Conversion Strip */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-20">
        <div className="bg-[#EEF2FF] border border-[#C7D2FE]/70 rounded-2xl px-6 py-10 sm:px-10 sm:py-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#3730A3] mb-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Private personal workspace</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#0F172A]">
              Build your personal price watchlist in under a minute.
            </h2>
            <p className="text-sm text-[#475569] mt-2 leading-relaxed">
              Your tracked products, price history, and alert preferences stay private to your account.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(user ? 'dashboard' : 'register')}
            className="px-6 py-3 bg-[#4F46E5] hover:bg-[#3730A3] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {user ? 'Go to Dashboard' : 'Create Free Account'}
          </button>
        </div>
      </section>
    </div>
  );
}
