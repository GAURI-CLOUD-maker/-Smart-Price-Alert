import React, { useEffect, useState } from 'react';
import { Bell, Check, ExternalLink, Mail, MessageSquare, Trash2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { saveUserPrivateSettings } from '../lib/data-service';
import { formatCurrency, formatDate, PLATFORM_LABELS, safeExternalHref } from '../lib/format';
import type { ChannelAvailability, PriceNotification } from '../types/models';

interface NotificationsPageProps {
  notifications: PriceNotification[];
  channels: ChannelAvailability;
  onMarkRead: (id: string, read: boolean) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const DELIVERY_LABELS: Record<string, string> = {
  sent: 'Sent',
  not_configured: 'Server not configured',
  disabled: 'Off',
  failed: 'Delivery failed',
  skipped: 'Duplicate skipped'
};

export function NotificationsPage({
  notifications,
  channels,
  onMarkRead,
  onMarkAllRead,
  onDelete
}: NotificationsPageProps) {
  const { user, settings, refreshSettings } = useAuth();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const [email, setEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [whatsappAlerts, setWhatsappAlerts] = useState(false);
  const [webAlerts, setWebAlerts] = useState(true);
  const [intervalMinutes, setIntervalMinutes] = useState('60');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    if (settings) {
      setEmail(settings.email || user?.email || '');
      setWhatsappNumber(settings.whatsappNumber || '');
      setEmailAlerts(settings.emailAlertsEnabled);
      setWhatsappAlerts(settings.whatsappAlertsEnabled);
      setWebAlerts(settings.webAlertsEnabled);
      setIntervalMinutes(String(settings.checkIntervalMinutes || 60));
    } else if (user?.email) {
      setEmail(user.email);
    }
  }, [settings, user?.email]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSettingsError('');
    setSavedNotice('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setSettingsError('Please enter a valid alert email address.');
      return;
    }
    if (whatsappNumber.trim() && !/^\+?[0-9\s\-]{7,20}$/.test(whatsappNumber.trim())) {
      setSettingsError('Enter a valid WhatsApp phone number including country code (e.g., +919876543210).');
      return;
    }

    setSaving(true);
    try {
      await saveUserPrivateSettings(user.uid, {
        email: email.trim(),
        whatsappNumber: whatsappNumber.trim(),
        emailAlertsEnabled: emailAlerts,
        whatsappAlertsEnabled: whatsappAlerts,
        webAlertsEnabled: webAlerts,
        checkIntervalMinutes: Number.parseInt(intervalMinutes, 10) || 60
      });
      await refreshSettings();
      setSavedNotice('Notification preferences saved.');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const visible = notifications.filter((n) => (filter === 'unread' ? !n.read : true));
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-8 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0F172A]">
            Notifications
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Review price drop alerts and configure email, WhatsApp, and website notifications.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#4F46E5] bg-white border border-[#C7D2FE] hover:bg-[#EEF2FF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Mark all read ({unreadCount})
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Alert Feed */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 p-1 bg-[#F0F2FA] rounded-lg">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  filter === 'all' ? 'bg-white text-[#0F172A]' : 'text-[#475569]'
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  filter === 'unread' ? 'bg-white text-[#0F172A]' : 'text-[#475569]'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="bg-white border border-[#E5E7F0] rounded-2xl p-12 text-center">
              <Bell className="w-7 h-7 text-[#94A3B8] mx-auto mb-3" />
              <p className="text-base font-semibold text-[#0F172A] mb-1">
                {filter === 'unread' ? 'You are all caught up' : 'No price drop alerts yet'}
              </p>
              <p className="text-sm text-[#64748B]">
                Whenever a tracked product decreases in price, a single alert appears here without duplicates.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visible.map((alert) => (
                <article
                  key={alert.id}
                  className={`bg-white border rounded-2xl p-5 transition-colors ${
                    alert.read ? 'border-[#E5E7F0]' : 'border-[#C7D2FE]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <p className="text-xs text-[#64748B]">
                        {PLATFORM_LABELS[alert.platform]} · {formatDate(alert.createdAt)}
                        {!alert.read ? ' · Unread' : ''}
                      </p>
                      <h2 className="text-base font-bold text-[#0F172A] mt-0.5">
                        Price Drop Alert — {alert.productName}
                      </h2>
                    </div>
                    <span className="font-mono text-sm font-bold text-emerald-700 shrink-0 tabular-nums">
                      -{alert.discountPercent}%
                    </span>
                  </div>

                  <p className="text-sm text-[#475569] mb-4">
                    Your tracked product price has decreased.
                  </p>

                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-[#E5E7F0] text-xs mb-4">
                    <div>
                      <dt className="text-[#64748B]">Previous Price</dt>
                      <dd className="font-mono text-sm text-[#64748B] line-through tabular-nums mt-0.5">
                        {formatCurrency(alert.previousPrice)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Current Price</dt>
                      <dd className="font-mono text-sm font-bold text-emerald-700 tabular-nums mt-0.5">
                        {formatCurrency(alert.currentPrice)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Price Drop</dt>
                      <dd className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums mt-0.5">
                        {formatCurrency(alert.dropAmount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Discount</dt>
                      <dd className="font-mono text-sm font-semibold text-[#4F46E5] tabular-nums mt-0.5">
                        {alert.discountPercent}%
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#64748B]">
                      Email: {DELIVERY_LABELS[alert.emailStatus] || alert.emailStatus} · WhatsApp:{' '}
                      {DELIVERY_LABELS[alert.whatsappStatus] || alert.whatsappStatus}
                    </p>
                    <div className="flex items-center gap-3 text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => onMarkRead(alert.id, !alert.read)}
                        className="text-[#4F46E5] hover:text-[#3730A3] cursor-pointer"
                      >
                        {alert.read ? 'Mark unread' : 'Mark read'}
                      </button>
                      <a
                        href={safeExternalHref(alert.productUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#0F172A] hover:text-[#4F46E5]"
                      >
                        Check product
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDelete(alert.id)}
                        aria-label="Delete notification"
                        className="text-[#64748B] hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Channel Preferences */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7F0] rounded-2xl p-6">
          <h2 className="text-base font-semibold text-[#0F172A] mb-1">Alert Channels</h2>
          <p className="text-xs text-[#64748B] mb-5">
            Stored privately in your account settings.
          </p>

          {settingsError && (
            <div className="flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2.5 mb-4">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{settingsError}</span>
            </div>
          )}
          {savedNotice && (
            <div className="flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2.5 mb-4">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <form onSubmit={handleSaveSettings} className="space-y-5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={webAlerts}
                onChange={(e) => setWebAlerts(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-[#CBD5E1] text-[#4F46E5]"
              />
              <div>
                <p className="text-sm font-medium text-[#0F172A]">Website Notifications</p>
                <p className="text-xs text-[#64748B]">Instant drop alerts inside your dashboard inbox.</p>
              </div>
            </label>

            <div className="pt-4 border-t border-[#E5E7F0] space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailAlerts}
                  onChange={(e) => setEmailAlerts(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-[#CBD5E1] text-[#4F46E5]"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F172A]">
                      <Mail className="w-3.5 h-3.5 text-[#4F46E5]" />
                      Email Alerts (SMTP)
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      {channels.emailConfigured ? 'Ready' : 'Not configured'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {channels.emailConfigured
                      ? 'Server SMTP relay is configured and active.'
                      : 'Add SMTP_HOST, SMTP_USER, and SMTP_PASS on the server to enable email sending.'}
                  </p>
                </div>
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2 border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
              />
            </div>

            <div className="pt-4 border-t border-[#E5E7F0] space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappAlerts}
                  onChange={(e) => setWhatsappAlerts(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-[#CBD5E1] text-[#4F46E5]"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F172A]">
                      <MessageSquare className="w-3.5 h-3.5 text-[#2563EB]" />
                      WhatsApp Cloud API
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      {channels.whatsappConfigured ? 'Ready' : 'Not configured'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {channels.whatsappConfigured
                      ? 'WhatsApp Business Cloud API is configured.'
                      : 'Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to enable delivery.'}
                  </p>
                </div>
              </label>

              <input
                type="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2 border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
              />
            </div>

            <div className="pt-4 border-t border-[#E5E7F0]">
              <label htmlFor="default-interval" className="block text-xs font-medium text-[#334155] mb-1.5">
                Default Auto-Check Interval
              </label>
              <select
                id="default-interval"
                value={intervalMinutes}
                onChange={(e) => setIntervalMinutes(e.target.value)}
                className="w-full px-3.5 py-2 border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30"
              >
                <option value="15">Every 15 minutes</option>
                <option value="30">Every 30 minutes</option>
                <option value="60">Every 1 hour</option>
                <option value="360">Every 6 hours</option>
                <option value="1440">Daily</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 bg-[#4F46E5] hover:bg-[#3730A3] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Notification Settings'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
