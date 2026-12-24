import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Mail, MessageSquare, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { saveContactMessage, submitContactApi } from '../lib/data-service';

export function ContactPage() {
  const { user, emailVerified } = useAuth();
  const [name, setName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (subject.trim().length < 2 || message.trim().length < 5) {
      setError('Please include a subject and a short message.');
      return;
    }

    setSubmitting(true);
    try {
      await submitContactApi({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim()
      });
      if (user && emailVerified) {
        try {
          await saveContactMessage(user.uid, {
            name: name.trim(),
            email: email.trim(),
            subject: subject.trim(),
            message: message.trim()
          });
        } catch {
          // Server endpoint already accepted the submission
        }
      }
      setSent(true);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F7F8FC] min-h-[calc(100vh-4rem)] py-12 lg:py-20 px-4 sm:px-6">
      <div className="max-w-[1000px] mx-auto grid lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5">
          <p className="text-sm font-semibold text-[#4F46E5] mb-2">Contact Us</p>
          <h1 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A] mb-4">
            We&apos;re here to help with your price alerts.
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed mb-8">
            Reach out if a shopping platform link fails to parse, you need help configuring Email SMTP or WhatsApp Cloud API delivery, or you want to request support for another store.
          </p>

          <div className="space-y-5 border-t border-[#E5E7F0] pt-6 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-[#4F46E5] mt-1 shrink-0" />
              <div>
                <p className="font-semibold text-[#0F172A]">Support Inquiries</p>
                <p className="text-[#64748B] mt-0.5">Use the form to submit feedback or store requests.</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MessageSquare className="w-4 h-4 text-[#2563EB] mt-1 shrink-0" />
              <div>
                <p className="font-semibold text-[#0F172A]">Notification Setup</p>
                <p className="text-[#64748B] mt-0.5">
                  Check the Notifications page inside your dashboard to see live Email and WhatsApp readiness.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-white border border-[#E5E7F0] rounded-2xl p-6 sm:p-8">
            {sent ? (
              <div className="text-center py-8">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold text-[#0F172A] mb-2">Message received</h2>
                <p className="text-sm text-[#475569] max-w-sm mx-auto mb-6">
                  Thank you for contacting Smart Price Alert. Your note has been recorded successfully.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="px-4 py-2 text-sm font-semibold text-[#4F46E5] border border-[#C7D2FE] rounded-lg hover:bg-[#EEF2FF] transition-colors cursor-pointer"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="flex items-center gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-3">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-medium text-[#334155] mb-1.5">
                      Your Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-medium text-[#334155] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      maxLength={200}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-subject" className="block text-xs font-medium text-[#334155] mb-1.5">
                    Subject
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    required
                    maxLength={140}
                    placeholder="e.g., Store URL issue or alert setup question"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5]"
                  />
                </div>

                <div>
                  <label htmlFor="contact-message" className="block text-xs font-medium text-[#334155] mb-1.5">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    required
                    maxLength={2000}
                    placeholder="Tell us how we can help..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#E5E7F0] rounded-lg text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/30 focus:border-[#4F46E5] resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4F46E5] hover:bg-[#3730A3] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
