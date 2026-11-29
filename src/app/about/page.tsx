export const dynamic = "force-dynamic";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ShieldCheck,
  Truck,
  Headphones,
  CheckCircle2,
  CreditCard,
  PackageCheck,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { storage } from "@/lib/storage";

const HIGHLIGHTS = [
  { value: "2024", label: "Founded in Dhaka" },
  { value: "100%", label: "Quality Checked" },
  { value: "64 Districts", label: "Nationwide Delivery" },
  { value: "7 Days", label: "Easy Return Policy" },
];

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    title: "Honest Pricing",
    description:
      "Clear prices in BDT with zero hidden fees, whether you are ordering a single accessory or a full setup.",
  },
  {
    icon: Truck,
    title: "Reliable Delivery",
    description:
      "Fast courier shipping within 2–3 days inside Dhaka, 3–5 days nationwide, and instant digital fulfillment.",
  },
  {
    icon: Headphones,
    title: "Real Support",
    description:
      "Direct, responsive customer care before and after your purchase so you are never left guessing.",
  },
];

export default async function AboutPage() {
  let storeName = "Afra Tech Point";
  let contactAddress = "Dhaka, Bangladesh";
  let contactEmail = "afratechpoint@gmail.com";

  try {
    const settings = await storage.getSettings();
    if (settings?.storeName) storeName = settings.storeName;
    if (settings?.contactAddress) contactAddress = settings.contactAddress;
    if (settings?.contactEmail) contactEmail = settings.contactEmail;
  } catch {
    // Use clean defaults if settings lookup fails
  }

  return (
    <div className="flex flex-col w-full min-h-screen bg-white">
      <Navbar searchEnabled={false} />

      <main className="w-full max-w-[1040px] mx-auto px-4 sm:px-6 md:px-8 py-12 sm:py-16 md:py-20 flex-1 space-y-16 sm:space-y-20">
        {/* Hero */}
        <section className="max-w-2xl space-y-5">
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-gray-100 text-gray-700 text-[11px] font-semibold tracking-wide">
            About {storeName}
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-950 tracking-tight leading-[1.12]">
            Everyday tech, curated with care and delivered across Bangladesh.
          </h1>
          <p className="text-gray-600 text-base sm:text-lg leading-relaxed">
            {storeName} is a {contactAddress}-based online store built to make buying
            authentic gadgets, smart accessories, and digital essentials simple,
            transparent, and dependable.
          </p>
        </section>

        {/* Key Facts Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-8 border-y border-gray-100">
          {HIGHLIGHTS.map((item) => (
            <div key={item.label} className="space-y-1">
              <p className="text-2xl sm:text-3xl font-bold text-gray-950 tracking-tight">
                {item.value}
              </p>
              <p className="text-xs sm:text-sm text-gray-500 font-medium">
                {item.label}
              </p>
            </div>
          ))}
        </section>

        {/* Story & How We Work */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-12 items-start">
          <div className="md:col-span-6 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-400">
              Our Story
            </h2>
            <h3 className="text-2xl sm:text-3xl font-bold text-gray-950 tracking-tight leading-snug">
              Built for shoppers who want quality without the guesswork.
            </h3>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Shopping for tech online shouldn&apos;t feel risky. We started {storeName}{" "}
              in 2024 with a straightforward goal: bring reliable everyday devices—from
              wireless audio and smartwatches to power accessories and digital
              products—into one clean store you can actually trust.
            </p>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Every item we list is carefully selected for practical value, checked
              before shipping, and backed by clear communication from order placement
              to doorstep delivery.
            </p>
          </div>

          <div className="md:col-span-6 bg-gray-50/80 border border-gray-100 rounded-2xl p-6 sm:p-8 space-y-6">
            <h3 className="text-sm font-semibold text-gray-950">
              How we keep shopping simple
            </h3>

            <div className="space-y-5">
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white border border-gray-200/80 flex items-center justify-center shrink-0 text-gray-900">
                  <PackageCheck size={17} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-gray-900">
                    Inspected before dispatch
                  </p>
                  <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                    Every physical order is verified and securely packed before it
                    leaves our hands.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white border border-gray-200/80 flex items-center justify-center shrink-0 text-gray-900">
                  <CreditCard size={17} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-gray-900">
                    Flexible local payments
                  </p>
                  <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                    Pay with Cash on Delivery, bKash, Nagad, or Rocket with clear
                    confirmation.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white border border-gray-200/80 flex items-center justify-center shrink-0 text-gray-900">
                  <CheckCircle2 size={17} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-gray-900">
                    Straightforward returns
                  </p>
                  <p className="text-xs sm:text-sm text-gray-500 leading-relaxed">
                    7-day return and replacement support for unused physical items in
                    original packaging.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Principles */}
        <section className="space-y-8">
          <div className="space-y-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-400">
              Why {storeName}
            </h2>
            <p className="text-2xl font-bold text-gray-950 tracking-tight">
              What you can always expect from us
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {PRINCIPLES.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-2xl border border-gray-100 bg-white p-6 space-y-3 hover:border-gray-200 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-900">
                  <Icon size={18} />
                </div>
                <h3 className="text-base font-semibold text-gray-950">{title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Minimal CTA */}
        <section className="rounded-2xl bg-gray-950 text-white p-7 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-lg">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              Ready to explore our collection?
            </h2>
            <p className="text-sm text-gray-400">
              Browse the latest arrivals or reach out anytime at{" "}
              <a
                href={`mailto:${contactEmail}`}
                className="text-white underline underline-offset-4 hover:opacity-80"
              >
                {contactEmail}
              </a>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/shop"
              className="h-11 px-5 rounded-xl bg-white text-gray-950 hover:bg-gray-100 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              Browse Shop <ArrowRight size={15} />
            </Link>
            <Link
              href="/contact"
              className="h-11 px-5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 text-sm font-semibold inline-flex items-center transition-colors"
            >
              Contact Us
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
