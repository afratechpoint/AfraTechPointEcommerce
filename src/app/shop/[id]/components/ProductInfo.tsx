"use client";

// ── ProductInfo Component ─────────────────────────────────────
// Displays product metadata: name, pricing, variant selector,
// quantity picker, and the "About this item" summary.
// Delegates cart button to AddToCartButton for separation of concerns.

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Star, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { getAvailableStock, isProductOutOfStock } from "@/lib/inventory";
import { Product, Variant } from "../types";
import AddToCartButton from "./AddToCartButton";

interface ProductInfoProps {
  product: Product;
  selectedVariant: Variant | null;
  onVariantChange: (variant: Variant | null) => void;
  quantity: number;
  onQuantityChange: (qty: number) => void;
  activePrice: number;
  displayRegularPrice: number;
  displaySalePrice?: number;
  displayImage: string;
  currencySymbol?: string;
  onReviewsClick?: () => void;
}

export default function ProductInfo({
  product,
  selectedVariant,
  onVariantChange,
  quantity,
  onQuantityChange,
  activePrice,
  displayRegularPrice,
  displaySalePrice,
  displayImage,
  currencySymbol = "৳",
  onReviewsClick,
}: ProductInfoProps) {
  const hasVariants = Boolean(product.variants && product.variants.length > 0);
  const customFields = product.virtualType === "social"
    ? (product.virtualConfig?.customFields || [])
    : [];
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  const availableStock = getAvailableStock(product as any, selectedVariant?.name || null);
  const outOfStock =
    hasVariants && !selectedVariant
      ? isProductOutOfStock(product as any)
      : isProductOutOfStock(product as any, selectedVariant?.name || null);

  useEffect(() => {
    if (availableStock !== null && availableStock > 0 && quantity > availableStock) {
      onQuantityChange(availableStock);
    }
  }, [availableStock, quantity, onQuantityChange]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="lg:col-span-7 flex flex-col pt-2 md:pt-0"
    >
      {/* ── Header: category badge + rating + name + price ── */}
      <div className="mb-3 md:mb-4 lg:mb-6">
        {/* Badges row */}
        <div className="flex flex-wrap items-center gap-2 mb-2 md:mb-3">
          <span className="px-3 py-1 bg-black text-white rounded-full text-[8px] md:text-[9px] font-bold uppercase tracking-widest">
            {product.category}
          </span>
          {product.productKind === "virtual" && (
            <span className="px-3 py-1 bg-violet-100 text-violet-700 rounded-full text-[8px] md:text-[9px] font-black uppercase tracking-widest">
              {product.virtualType === "social" ? "Page URL required" :
               product.virtualType === "account" ? "Account delivery" :
               product.virtualType === "license" ? "License key" :
               product.virtualType === "software" ? "Digital download" : "Virtual"}
            </span>
          )}
          <button
            type="button"
            onClick={onReviewsClick}
            className="flex items-center gap-1.5 px-3 py-1 bg-gray-50 hover:bg-gray-100 rounded-full border border-gray-100 transition-colors cursor-pointer"
            title="View customer reviews"
          >
            {Number(product.reviewCount) > 0 && Number(product.rating) > 0 ? (
              <>
                <Star size={10} className="text-amber-500 fill-amber-500" />
                <span className="text-[8px] md:text-[9px] font-bold text-black tabular-nums">
                  {Number(product.rating).toFixed(1)} / 5.0
                </span>
                <span className="text-[8px] md:text-[9px] text-gray-500 font-semibold">
                  ({product.reviewCount} {product.reviewCount === 1 ? "review" : "reviews"})
                </span>
              </>
            ) : (
              <>
                <Star size={10} className="text-gray-400" />
                <span className="text-[8px] md:text-[9px] font-bold text-gray-500">
                  No reviews yet
                </span>
              </>
            )}
          </button>
          <span
            className={cn(
              "px-2.5 py-1 rounded-full text-[8px] md:text-[9px] font-bold uppercase tracking-wider border",
              outOfStock
                ? "bg-red-50 text-red-600 border-red-200"
                : availableStock !== null && availableStock <= 5
                ? "bg-amber-50 text-amber-700 border-amber-200"
                : "bg-emerald-50 text-emerald-700 border-emerald-200"
            )}
          >
            {outOfStock
              ? "Stock Out"
              : availableStock !== null && availableStock <= 5
              ? `Only ${availableStock} left`
              : "In Stock"}
          </span>
        </div>

        {/* Product name */}
        <h1 className="text-xl lg:text-2xl font-bold text-gray-900 mb-2 tracking-tight uppercase leading-tight">
          {product.name}
        </h1>
        {product.brand && (
          <p className="text-[10px] text-gray-400 font-medium uppercase tracking-widest mb-2">
            by {product.brand}
          </p>
        )}
      </div>


      {/* ── Purchase actions card ── */}
      <div className="space-y-3 md:space-y-4 p-3 md:p-5 bg-gray-50/50 rounded-[1.2rem] md:rounded-[1.5rem] border border-gray-100 mb-4 md:mb-6">
        
        {/* Variant selector */}
        {hasVariants && (
          <div className="space-y-2 pb-3 md:pb-4 border-b border-gray-100">
            <div className="flex flex-wrap justify-between items-center gap-1.5">
              <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Select Variant</p>
              <span className="text-[8px] md:text-[9px] font-bold text-black bg-white px-2 py-1 rounded-md border border-gray-100 max-w-full truncate">
                Selected: {selectedVariant ? selectedVariant.name : "Choose an option"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.variants!.map((v) => {
                const variantOut = isProductOutOfStock(product as any, v.name);
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={variantOut}
                    onClick={() => {
                      if (!variantOut) onVariantChange(v);
                    }}
                    className={cn(
                      "px-4 md:px-5 py-2 rounded-xl text-[8px] md:text-[9px] font-bold uppercase tracking-widest transition-all",
                      variantOut
                        ? "bg-gray-100 text-gray-400 border border-gray-200/70 cursor-not-allowed"
                        : selectedVariant?.id === v.id
                        ? "bg-black text-white shadow-sm scale-105"
                        : "bg-white text-gray-500 hover:text-black hover:border-black border border-gray-100"
                    )}
                  >
                    {v.name}
                    {variantOut ? " · Stock Out" : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Quantity + subtotal */}
        <div className="flex items-center justify-between mt-2 md:mt-3">
          <div>
            <p className="text-[7px] md:text-[8px] font-black text-gray-400 uppercase tracking-widest mb-1.5">Quantity</p>
            <div className="flex items-center bg-white border border-gray-100 rounded-lg md:rounded-xl p-0.5 shadow-sm">
              <button
                onClick={() => onQuantityChange(Math.max(1, quantity - 1))}
                className="w-6 h-6 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-black rounded-md transition-all"
              >
                <Minus size={12} />
              </button>
              <span className="w-6 md:w-8 text-center font-black text-[10px] md:text-[11px]">{quantity}</span>
              <button
                onClick={() =>
                  onQuantityChange(
                    Math.min(
                      quantity + 1,
                      availableStock !== null ? Math.max(1, availableStock) : 99
                    )
                  )
                }
                disabled={outOfStock || (availableStock !== null && quantity >= availableStock)}
                className="w-6 h-6 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-black rounded-md transition-all disabled:opacity-30"
              >
                <Plus size={12} />
              </button>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[7px] md:text-[8px] font-black text-gray-400 uppercase tracking-widest mb-1.5">Subtotal</p>
            {hasVariants && !selectedVariant ? (
              <p className="text-sm md:text-base font-bold text-gray-300">—</p>
            ) : (
              <p className="text-sm md:text-base font-black text-black">
                {currencySymbol}{(activePrice * quantity).toFixed(2)}
              </p>
            )}
          </div>
        </div>

        {/* Admin-defined required fields for Social Growth products */}
        {customFields.length > 0 && (
          <div className="space-y-2 pb-3 md:pb-4 border-b border-gray-100">
            <p className="text-[9px] font-bold uppercase tracking-widest text-gray-400">Required details</p>
            {customFields.map((field) => (
              <div key={field.id} className="space-y-1">
                <label className="text-[9px] font-black uppercase tracking-widest text-gray-600">
                  {field.label} <span className="text-red-500">*</span>
                </label>
                <input
                  value={customValues[field.id] || ""}
                  onChange={(e) => setCustomValues(prev => ({ ...prev, [field.id]: e.target.value }))}
                  placeholder={field.placeholder}
                  required
                  className="w-full h-10 px-3 rounded-xl bg-white border border-gray-200 outline-none text-xs font-medium focus:border-gray-900 transition-all"
                />
              </div>
            ))}
          </div>
        )}

        {/* Cart + Buy Now buttons */}
        <AddToCartButton
          productId={product.id}
          productName={product.name}
          activePrice={activePrice}
          displayImage={displayImage}
          selectedVariant={selectedVariant}
          hasVariants={hasVariants}
          quantity={quantity}
          currencySymbol={currencySymbol}
          productKind={product.productKind}
          virtualType={product.virtualType}
          customFields={customFields}
          customFieldValues={customValues}
          isOutOfStock={outOfStock}
          maxStock={availableStock}
        />
      </div>

      {/* ── About this item ── */}
      {product.aboutItem && (
        <div className="mb-6 md:mb-8">
          <div className="w-8 h-1 bg-gray-200 mb-4" />
          <h3 className="text-xs md:text-sm font-bold text-gray-900 uppercase tracking-widest mb-3">
            About This Item
          </h3>
          <p className="text-gray-500 text-xs md:text-sm leading-relaxed font-medium max-w-xl whitespace-pre-line">
            {product.aboutItem}
          </p>
        </div>
      )}
    </motion.div>
  );
}
