"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Shield, Book, Bookmark, CreditCard, UserCheck, HelpCircle } from "lucide-react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

import { useUI } from "@/lib/ui";

export default function TermsPage() {
  
  const sections = [
    {
      id: "intro",
      icon: <Book size={20} className="text-blue-500" />,
      title: "Introduction",
      content: "Welcome to Afra Tech Point. These Terms & Conditions govern your use of our website and purchase of our premium tech products. By accessing this site, you agree to abide by these rules in full."
    },
    {
      id: "account",
      icon: <UserCheck size={20} className="text-purple-500" />,
      title: "User Accounts",
      content: "When you create an account with us, you must provide accurate and complete information. You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account."
    },
    {
      id: "payment",
      icon: <CreditCard size={20} className="text-green-500" />,
      title: "Payments & Pricing",
      content: "All prices are listed in Bangladeshi Taka (BDT / ৳). We reserve the right to update product prices and availability at any time without prior notice. Orders can be paid via Cash on Delivery (where eligible) or verified local mobile banking methods (such as bKash, Nagad, or Rocket). Applicable delivery charges are clearly shown at checkout before order confirmation."
    },
    {
      id: "intellectual",
      icon: <Shield size={20} className="text-red-500" />,
      title: "Intellectual Property",
      content: "The content on this website, including designs, logos, text, and product imagery, is owned by Afra Tech Point or its licensors. You may not reproduce, distribute, or create derivative works without explicit permission."
    },
    {
      id: "returns",
      icon: <Bookmark size={20} className="text-orange-500" />,
      title: "Returns, Refunds & Digital Delivery",
      content: "We offer a 7-day return and replacement policy for unused physical items in their original undamaged packaging with proof of purchase. Approved refunds are processed within 5-7 business days after inspection. Digital products, software licenses, and account/social services are non-refundable once delivered or fulfilled, except when a verified technical issue prevents delivery."
    },
    {
      id: "contact",
      icon: <HelpCircle size={20} className="text-teal-500" />,
      title: "Privacy, Support & Contact",
      content: "Your use of our store is also governed by our Privacy Policy (available at /privacy), which explains how we handle customer data, cookies, and third-party advertising. If you have any questions regarding these terms, please contact us at afratechpoint@gmail.com or through our Contact Us page."
    }
  ];

  return (
    <div className="flex flex-col w-full min-h-screen bg-white">
      <Navbar searchEnabled={false} />
      <div className="w-full max-w-[1800px] mx-auto flex flex-col relative px-4 sm:px-6 md:px-8 lg:px-12 flex-1">

        <main className="py-16 md:py-20 w-full">
          {/* Header */}
          <section className="mb-20 text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-block px-4 py-1.5 bg-gray-50 rounded-full text-black text-[10px] font-bold uppercase tracking-[0.2em] mb-6 border border-gray-100"
            >
              Legal Documents
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-5xl md:text-8xl font-black text-gray-900 tracking-tighter mb-6 uppercase"
            >
              TERMS & <br className="md:hidden" /> CONDITIONS.
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-gray-500 text-lg font-medium"
            >
              Last Updated: November 29, 2026
            </motion.p>
          </section>

          {/* Content Sections */}
          <div className="space-y-12">
            {sections.map((section, idx) => (
              <motion.section
                key={section.id}
                initial={{ opacity: 0, x: idx % 2 === 0 ? -20 : 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
                className="bg-gray-50/50 rounded-[2.5rem] p-10 md:p-14 border border-gray-100 hover:bg-white hover:border-black/5 hover:shadow-2xl hover:shadow-gray-100 transition-all duration-700"
              >
                <div className="flex flex-col md:flex-row gap-10 md:gap-14">
                  <div className="w-16 h-16 rounded-3xl bg-white shadow-sm flex items-center justify-center shrink-0 border border-gray-100">
                    {section.icon}
                  </div>
                  <div>
                    <h2 className="text-3xl font-black text-gray-900 mb-6 tracking-tight italic">
                      {idx + 1}. {section.title}
                    </h2>
                    <p className="text-gray-500 text-lg leading-[1.8] font-medium italic">
                      {section.content}
                    </p>
                  </div>
                </div>
              </motion.section>
            ))}
          </div>

          {/* Acceptance Box */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            className="mt-20 p-12 bg-black rounded-[3rem] text-center text-white"
          >
             <h3 className="text-3xl font-bold mb-6 tracking-tight">Ready to start shopping?</h3>
             <p className="text-gray-400 font-medium mb-10 max-w-md mx-auto italic">
                By continuing to browse our shop, you accept these terms and our premium service standards.
             </p>
             <Link 
              href="/shop" 
              className="inline-flex h-14 px-10 bg-white text-black rounded-2xl font-black text-xs uppercase tracking-widest items-center hover:scale-110 transition-transform"
             >
                Enter Shop
             </Link>
          </motion.div>
        </main>
      </div>

      <Footer />
    </div>
  );
}
