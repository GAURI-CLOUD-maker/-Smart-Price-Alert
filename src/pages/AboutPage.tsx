import { CheckCircle2, Lock, RefreshCw, Scale } from 'lucide-react';
import type { AppPage } from '../types/models';

export function AboutPage({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  return (
    <div className="bg-white">
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 lg:py-20">
        <div className="grid lg:grid-cols-12 gap-10 items-stretch mb-16">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-semibold text-[#4F46E5] mb-2">About Us</p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#0F172A] mb-5">
              Built for honest, stress-free online shopping.
            </h1>
            <p className="text-base text-[#475569] leading-relaxed mb-4">
              Online prices fluctuate daily across Meesho, Amazon, Flipkart, and Myntra. Smart Price Alert gives shoppers a single, calm workspace to keep track of their favorite items and wait for genuine price drops instead of refreshing tabs every hour.
            </p>
            <p className="text-base text-[#475569] leading-relaxed">
              We never guess or fabricate prices. Whenever a retailer restricts automated reading or renders prices dynamically behind bot checks, the app tells you plainly and lets you record the exact price you see with one click.
            </p>
          </div>
          <div className="lg:col-span-6">
            <div className="h-full min-h-[260px] rounded-2xl overflow-hidden border border-[#E5E7F0] bg-[#F7F8FC]">
              <img
                src="/src/assets/images/about_smart_shopping.jpg"
                alt="Sunlit minimalist workspace with a laptop and wrapped parcel"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-8 pt-12 border-t border-[#E5E7F0]">
          <div>
            <Scale className="w-5 h-5 text-[#4F46E5] mb-3" />
            <h2 className="text-base font-semibold text-[#0F172A] mb-2">Real Data Integrity</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Every historical chart point comes from either a real store page lookup or your verified manual update. Discount percentages are calculated directly from recorded numbers.
            </p>
          </div>
          <div>
            <RefreshCw className="w-5 h-5 text-[#2563EB] mb-3" />
            <h2 className="text-base font-semibold text-[#0F172A] mb-2">Duplicate-Free Alerts</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Each unique price transition generates a single deterministic notification key so you never receive repeated alerts for the same drop.
            </p>
          </div>
          <div>
            <Lock className="w-5 h-5 text-[#6D28D9] mb-3" />
            <h2 className="text-base font-semibold text-[#0F172A] mb-2">Private by Default</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Your tracked watchlist, price history, email address, and WhatsApp preferences are isolated strictly to your authenticated account.
            </p>
          </div>
        </div>

        <div className="mt-16 bg-[#F7F8FC] border border-[#E5E7F0] rounded-2xl p-8">
          <h2 className="text-xl font-bold text-[#0F172A] mb-4">Supported Shopping Platforms</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm text-[#334155]">
            {['Meesho (with manual fallback)', 'Amazon (India & Global)', 'Flipkart', 'Myntra & other HTTPS stores'].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#4F46E5] shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
          <div className="mt-6 pt-6 border-t border-[#E5E7F0] flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[#64748B]">
              Have a question about notifications or adding a new store?
            </p>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#3730A3] rounded-lg transition-colors cursor-pointer"
            >
              Contact Us
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
