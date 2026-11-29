export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import {
  ShieldCheck,
  Database,
  Cookie,
  Lock,
  Share2,
  UserCheck,
  Mail,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { storage } from "@/lib/storage";
import { getAppUrl } from "@/lib/app-url";

export const metadata: Metadata = {
  title: "Privacy Policy & Cookie Policy",
  description:
    "Read the Privacy Policy and Cookie Policy of Afra Tech Point, including how we protect customer data and how Google AdSense advertising cookies work.",
  alternates: {
    canonical: "/privacy",
  },
};

export default async function PrivacyPolicyPage() {
  let storeName = "Afra Tech Point";
  let contactEmail = "afratechpoint@gmail.com";
  let contactPhone = "+880 1974-722102";
  let contactAddress = "Dhaka, Bangladesh";

  try {
    const settings = await storage.getSettings();
    if (settings?.storeName) storeName = settings.storeName;
    if (settings?.contactEmail) contactEmail = settings.contactEmail;
    if (settings?.contactPhone) contactPhone = settings.contactPhone;
    if (settings?.contactAddress) contactAddress = settings.contactAddress;
  } catch {
    // Fallback to default brand info
  }

  const shopUrl = getAppUrl();

  return (
    <div className="flex flex-col w-full min-h-screen bg-white">
      <Navbar searchEnabled={false} />

      <div className="w-full max-w-[1200px] mx-auto flex flex-col relative px-4 sm:px-6 md:px-8 lg:px-12 flex-1">
        <main className="py-12 md:py-16 w-full">
          {/* Header */}
          <section className="mb-12 md:mb-16 text-center">
            <div className="inline-block px-4 py-1.5 bg-gray-50 rounded-full text-black text-[10px] font-bold uppercase tracking-[0.2em] mb-5 border border-gray-100">
              Legal &amp; Privacy
            </div>
            <h1 className="text-4xl md:text-6xl font-black text-gray-900 tracking-tight mb-4 uppercase">
              Privacy Policy
            </h1>
            <p className="text-gray-500 text-sm md:text-base font-medium max-w-2xl mx-auto">
              Effective Date: March 17, 2026 &middot; Last Updated: November 29, 2026
            </p>
            <p className="text-gray-500 text-sm md:text-base leading-relaxed max-w-2xl mx-auto mt-4">
              At <strong className="text-gray-900">{storeName}</strong> ({shopUrl}), we
              respect your privacy and are committed to protecting your personal data.
              This policy explains what information we collect, how we use it, and how
              cookies and third-party advertising services such as Google AdSense
              operate on our website.
            </p>
          </section>

          {/* Policy Sections */}
          <div className="space-y-6">
            {/* 1. Information We Collect */}
            <section className="bg-gray-50/70 rounded-3xl p-6 sm:p-8 md:p-10 border border-gray-100">
              <div className="flex items-start gap-4 sm:gap-6">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center shrink-0 border border-gray-100">
                  <Database size={20} className="text-blue-600" />
                </div>
                <div className="space-y-3">
                  <h2 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
                    1. Information We Collect
                  </h2>
                  <p className="text-gray-600 text-sm md:text-base leading-relaxed">
                    When you browse our store, create an account, or place an order, we
                    may collect the following categories of information:
                  </p>
                  <ul className="list-disc pl-5 space-y-2 text-gray-600 text-sm md:text-base leading-relaxed">
                    <li>
                      <strong className="text-gray-900">Account &amp; Profile Details:</strong>{" "}
                      Your name, email address, phone number, and shipping address (division,
                      district, upazila, and street address).
                    </li>
                    <li>
                      <strong className="text-gray-900">Order &amp; Payment Verification Data:</strong>{" "}
                      Purchased items, delivery details, mobile banking sender numbers,
                      and transaction reference IDs (TrxID) submitted for payment
                      verification. We never collect or store bank passwords or mobile
                      wallet PINs.
                    </li>
                    <li>
                      <strong className="text-gray-900">Device &amp; Account Security Data:</strong>{" "}
                      Browser type, operating system, IP address, and approximate city/area
                      location used to help you monitor active login sessions and protect
                      your account from unauthorized access.
                    </li>
                    <li>
                      <strong className="text-gray-900">Support &amp; Communication:</strong>{" "}
                      Messages submitted via our Contact Us form and customer support
                      inquiries.
                    </li>
                  </ul>
                </div>
              </div>
            </section>

            {/* 2. How We Use Information */}
            <section className="bg-gray-50/70 rounded-3xl p-6 sm:p-8 md:p-10 border border-gray-100">
              <div className="flex items-start gap-4 sm:gap-6">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center shrink-0 border border-gray-100">
                  <ShieldCheck size={20} className="text-emerald-600" />
                </div>
                <div className="space-y-3">
                  <h2 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
                    2. How We Use Your Information
                  </h2>
                  <ul className="list-disc pl-5 space-y-2 text-gray-600 text-sm md:text-base leading-relaxed">
                    <li>Process, confirm, and deliver your physical and digital orders.</li>
                    <li>Send order confirmations, shipping updates, invoices, and security OTP verification emails.</li>
                    <li>Prevent fraud, duplicate transaction abuse, and unauthorized account logins.</li>
                    <li>Improve product recommendations, website performance, and customer support quality.</li>
                    <li>Comply with applicable legal and tax obligations in Bangladesh.</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* 3. Cookies & Google AdSense Advertising */}
            <section
              id="cookies"
              className="scroll-mt-24 bg-gray-50/70 rounded-3xl p-6 sm:p-8 md:p-10 border border-gray-100"
            >
              <div className="flex items-start gap-4 sm:gap-6">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center shrink-0 border border-gray-100">
                  <Cookie size={20} className="text-amber-600" />
                </div>
                <div className="space-y-3">
                  <h2 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
                    3. Cookies &amp; Google AdSense Advertising
                  </h2>
                  <p className="text-gray-600 text-sm md:text-base leading-relaxed">
                    We use essential browser cookies and local storage to keep you signed
                    in, preserve your shopping cart, remember site preferences, and secure
                    your session.
                  </p>
                  <p className="text-gray-600 text-sm md:text-base leading-relaxed">
                    We also partner with <strong className="text-gray-900">Google AdSense</strong>{" "}
                    to display advertisements on public storefront pages of our website:
                  </p>
                  <ul className="list-disc pl-5 space-y-2 text-gray-600 text-sm md:text-base leading-relaxed">
                    <li>
                      Third-party vendors, including Google, use cookies to serve ads based
                      on a user&apos;s prior visits to our website or other websites on the
                      Internet.
                    </li>
                    <li>
                      Google&apos;s use of advertising cookies enables it and its partners
                      to serve ads to our visitors based on their visit to {storeName} and/or
                      other sites across the web.
                    </li>
                    <li>
                      You may opt out of personalized advertising at any time by visiting{" "}
                      <a
                        href="https://adssettings.google.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-black font-semibold underline underline-offset-2"
                      >
                        Google Ads Settings
                      </a>
                      . You can also opt out of a third-party vendor&apos;s use of cookies
                      for personalized advertising by visiting{" "}
                      <a
                        href="https://www.aboutads.info/choices/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-black font-semibold underline underline-offset-2"
                      >
                        www.aboutads.info
                      </a>
                      .
                    </li>
                    <li>
                      To learn more about how Google uses data from sites that use its
                      services, please review{" "}
                      <a
                        href="https://policies.google.com/technologies/ads"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-black font-semibold underline underline-offset-2"
                      >
                        Google&apos;s Advertising &amp; Privacy Policies
                      </a>
                      .
                    </li>
                  </ul>
                  <p className="text-gray-600 text-sm md:text-base leading-relaxed">
                    You can also disable or clear cookies at any time through your browser
                    settings. Please note that disabling essential cookies may affect cart
                    and login functionality.
                  </p>
                </div>
              </div>
            </section>

            {/* 4. Third-Party Services & Data Sharing */}
            <section className="bg-gray-50/70 rounded-3xl p-6 sm:p-8 md:p-10 border border-gray-100">
              <div className="flex items-start gap-4 sm:gap-6">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center shrink-0 border border-gray-100">
                  <Share2 size={20} className="text-violet-600" />
                </div>
                <div className="space-y-3">
                  <h2 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
                    4. Third-Party Services &amp; Data Sharing
                  </h2>
                  <p className="text-gray-600 text-sm md:text-base leading-relaxed">
                    We do not sell your personal information. We only share necessary data
                    with trusted service providers required to operate our store:
                  </p>
                  <ul className="list-disc pl-5 space-y-2 text-gray-600 text-sm md:text-base leading-relaxed">
                    <li>
                      <strong className="text-gray-900">Courier &amp; Delivery Partners</strong>{" "}
                      (such as Steadfast Courier): recipient name, phone number, and
                      delivery address to fulfill physical shipments.
                    </li>
                    <li>
                      <strong className="text-gray-900">Cloud &amp; Authentication Infrastructure</strong>{" "}
                      (Google Firebase &amp; Vercel): secure authentication, encrypted
                      database hosting, and transactional email delivery.
                    </li>
                    <li>
                      <strong className="text-gray-900">Advertising Partners</strong>{" "}
                      (Google AdSense): non-personal advertising cookies strictly on public
                      browsing pages, subject to your ad preferences.
                    </li>
                  </ul>
                </div>
              </div>
            </section>

            {/* 5. Data Security */}
            <section className="bg-gray-50/70 rounded-3xl p-6 sm:p-8 md:p-10 border border-gray-100">
              <div className="flex items-start gap-4 sm:gap-6">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center shrink-0 border border-gray-100">
                  <Lock size={20} className="text-rose-600" />
                </div>
                <div className="space-y-3">
                  <h2 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
                    5. Data Security &amp; Retention
                  </h2>
                  <p className="text-gray-600 text-sm md:text-base leading-relaxed">
                    All traffic on {storeName} is protected with HTTPS/TLS encryption,
                    strict security headers, server-side authentication verification, and
                    per-device session management. You can inspect active login devices and
                    sign out unfamiliar devices anytime from your{" "}
                    <Link
                      href="/account"
                      className="text-black font-semibold underline underline-offset-2"
                    >
                      Account Settings
                    </Link>
                    . We retain order records only as long as necessary to fulfill warranty,
                    support, and legal accounting obligations.
                  </p>
                </div>
              </div>
            </section>

            {/* 6. Your Rights & Children's Privacy */}
            <section className="bg-gray-50/70 rounded-3xl p-6 sm:p-8 md:p-10 border border-gray-100">
              <div className="flex items-start gap-4 sm:gap-6">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center shrink-0 border border-gray-100">
                  <UserCheck size={20} className="text-indigo-600" />
                </div>
                <div className="space-y-3">
                  <h2 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
                    6. Your Privacy Rights &amp; Children&apos;s Privacy
                  </h2>
                  <p className="text-gray-600 text-sm md:text-base leading-relaxed">
                    You have the right to access, update, or request deletion of your
                    account and personal information at any time by contacting us directly.
                    Our services are not directed to children under the age of 13, and we do
                    not knowingly collect personal information from children.
                  </p>
                </div>
              </div>
            </section>

            {/* 7. Contact Us */}
            <section className="bg-gray-50/70 rounded-3xl p-6 sm:p-8 md:p-10 border border-gray-100">
              <div className="flex items-start gap-4 sm:gap-6">
                <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center shrink-0 border border-gray-100">
                  <Mail size={20} className="text-teal-600" />
                </div>
                <div className="space-y-3">
                  <h2 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight">
                    7. Contact Information
                  </h2>
                  <p className="text-gray-600 text-sm md:text-base leading-relaxed">
                    If you have any questions about this Privacy Policy, cookie usage, or
                    your personal data, please contact us:
                  </p>
                  <div className="text-sm text-gray-700 space-y-1 pt-1">
                    <p>
                      <strong className="text-gray-900">Store:</strong> {storeName}
                    </p>
                    <p>
                      <strong className="text-gray-900">Email:</strong>{" "}
                      <a
                        href={`mailto:${contactEmail}`}
                        className="text-black font-semibold underline underline-offset-2"
                      >
                        {contactEmail}
                      </a>
                    </p>
                    <p>
                      <strong className="text-gray-900">Phone:</strong> {contactPhone}
                    </p>
                    <p>
                      <strong className="text-gray-900">Address:</strong> {contactAddress}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-3 text-xs font-bold">
                    <Link
                      href="/contact"
                      className="text-black underline underline-offset-4 hover:opacity-75"
                    >
                      Visit Contact Us Page &rarr;
                    </Link>
                    <Link
                      href="/terms"
                      className="text-black underline underline-offset-4 hover:opacity-75"
                    >
                      Read Terms of Service &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}
