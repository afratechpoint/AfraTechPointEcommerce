"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Clock,
  Package,
  CheckCircle2,
  XCircle,
  RotateCcw,
  ShoppingBag,
  Copy,
  ChevronRight,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Zap,
  Truck,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { authenticatedFetch } from "@/lib/api-helper";
import { useSettings } from "@/components/SettingsProvider";
import { copyText } from "@/lib/clipboard";
import { extractOrderCustomFields, toSafeExternalUrl } from "@/lib/order-custom-fields";
import { cn } from "@/lib/utils";
import PremiumLoader from "@/components/PremiumLoader";

type OrderFilter = "all" | "active" | "completed" | "cancelled" | "returned";
type MainTab = "orders" | "products";

interface CustomerProfile {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  phone: string;
  address: string;
  division: string;
  district: string;
  upazila: string;
  bio: string;
  photoURL: string;
  role: string;
  createdAt: string | null;
  lastSignInTime: string | null;
  disabled: boolean;
}

interface CustomerStats {
  totalOrders: number;
  completedOrders: number;
  activeOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  refundedOrders: number;
  physicalOrders: number;
  virtualOrders: number;
  totalSpent: number;
  confirmedSpent: number;
  cancelledAmount: number;
  refundedAmount: number;
  deliverySuccessRate: number | null;
}

interface OrderedProductSummary {
  key: string;
  productId: string;
  name: string;
  variantName: string | null;
  image: string;
  productKind: string;
  totalQty: number;
  deliveredQty: number;
  activeQty: number;
  cancelledQty: number;
  returnedQty: number;
  totalAmount: number;
  lastOrderedAt: string;
}

interface CustomerOrder {
  id: string;
  createdAt: string;
  totalAmount: number;
  subtotal: number;
  deliveryCharge: number;
  paymentStatus: string;
  orderStatus: string;
  category: "completed" | "active" | "cancelled" | "returned";
  isVirtual: boolean;
  isCourierReturned: boolean;
  isRefunded: boolean;
  cancellationReason?: string;
  courier?: string;
  courierTrackingCode?: string;
  courierStatus?: string;
  payment?: { method?: string; senderNumber?: string; transactionId?: string };
  shippingAddress?: { fullName?: string; phone?: string; address?: string };
  fulfillment?: {
    targetUrl?: string;
    notes?: string;
    customFields?: { product?: string; label: string; value: string }[];
  } | null;
  items: Array<{
    productId?: string;
    name: string;
    price: number;
    quantity: number;
    image?: string;
    variantName?: string | null;
    productKind?: string;
    customFieldAnswers?: { label: string; value: string }[];
  }>;
}

interface CustomerDetailPayload {
  customer: CustomerProfile;
  stats: CustomerStats;
  orderedProducts: OrderedProductSummary[];
  orders: CustomerOrder[];
}

function formatDate(raw?: string | null, withTime = false): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

function getCategoryBadge(order: CustomerOrder) {
  if (order.category === "returned") {
    return {
      label: order.isCourierReturned && order.isRefunded
        ? "Returned & Refunded"
        : order.isCourierReturned
        ? "Returned"
        : "Refunded",
      cls: "bg-purple-50 text-purple-700 border-purple-200",
      dot: "bg-purple-500",
    };
  }
  if (order.category === "cancelled") {
    return {
      label: "Cancelled",
      cls: "bg-red-50 text-red-600 border-red-200",
      dot: "bg-red-500",
    };
  }
  if (order.category === "completed") {
    return {
      label: order.isVirtual ? "Completed" : "Delivered",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
      dot: "bg-emerald-500",
    };
  }
  const st = String(order.orderStatus || "pending").toLowerCase();
  if (st === "shipped") {
    return {
      label: "Shipped",
      cls: "bg-blue-50 text-blue-700 border-blue-200",
      dot: "bg-blue-500",
    };
  }
  if (st === "processing") {
    return {
      label: order.isVirtual ? "In Progress" : "Processing",
      cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
      dot: "bg-indigo-500",
    };
  }
  return {
    label: "Pending",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
  };
}

export default function AdminCustomerDetailPage() {
  const { uid } = useParams() as { uid: string };
  const settings = useSettings() as any;
  const currency = settings?.currencySymbol ?? "৳";

  const [data, setData] = useState<CustomerDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mainTab, setMainTab] = useState<MainTab>("orders");
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [fraudData, setFraudData] = useState<any>(null);
  const [checkingFraud, setCheckingFraud] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`/api/admin/customers/${encodeURIComponent(uid)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Failed to load customer details.");
      }
      setData(json);
    } catch (err: any) {
      setError(err?.message || "Customer not found.");
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleCopy = async (val: string, label: string) => {
    const ok = await copyText(val);
    if (ok) toast.success(`${label} copied`);
    else toast.error("Could not copy");
  };

  const handleFraudCheck = async () => {
    const rawPhone = data?.customer?.phone || "";
    const digits = rawPhone.replace(/\D/g, "").slice(-11);
    if (digits.length < 11) {
      toast.error("Valid 11-digit phone number is required for courier fraud check.");
      return;
    }
    setCheckingFraud(true);
    setFraudData(null);
    try {
      const res = await authenticatedFetch(`/api/admin/courier/steadfast/fraud-check/${digits}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Fraud check failed");
      setFraudData(json.data);
      toast.success("Courier delivery history loaded");
    } catch (err: any) {
      toast.error(err?.message || "Fraud check failed");
    } finally {
      setCheckingFraud(false);
    }
  };

  const filteredOrders = useMemo(() => {
    if (!data?.orders) return [];
    if (orderFilter === "all") return data.orders;
    return data.orders.filter((o) => o.category === orderFilter);
  }, [data, orderFilter]);

  if (loading) return <PremiumLoader />;

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200/80 p-10 text-center space-y-3">
        <p className="text-sm font-bold text-gray-800">{error || "Customer not found"}</p>
        <Link
          href="/admin/customers"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-black underline"
        >
          <ArrowLeft size={14} /> Back to Customers
        </Link>
      </div>
    );
  }

  const { customer, stats, orderedProducts, orders } = data;
  const initials = (customer.displayName || customer.email || "C")[0].toUpperCase();
  const fullAddress = [customer.address, customer.upazila, customer.district, customer.division]
    .filter(Boolean)
    .join(", ");
  const hasValidPhone = customer.phone.replace(/\D/g, "").length >= 11;

  return (
    <div className="w-full min-w-0 space-y-5 pb-12">
      {/* ── Top Back Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/customers"
          className="inline-flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-black transition-colors"
        >
          <ArrowLeft size={15} /> Back to Customers
        </Link>

        <div className="flex items-center gap-2">
          {hasValidPhone && (
            <button
              type="button"
              disabled={checkingFraud}
              onClick={handleFraudCheck}
              className="h-9 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {checkingFraud ? (
                <RefreshCw size={13} className="animate-spin" />
              ) : (
                <AlertTriangle size={13} />
              )}
              Check Steadfast History
            </button>
          )}
          <button
            type="button"
            onClick={fetchDetail}
            className="h-9 px-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {/* ── Customer Profile Header Card ── */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {customer.photoURL ? (
              <img
                src={customer.photoURL}
                alt={customer.displayName}
                className="w-14 h-14 rounded-2xl object-cover border border-gray-200 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-gray-950 text-white font-black text-xl flex items-center justify-center shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold text-gray-900 truncate">
                  {customer.displayName}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold capitalize">
                  {customer.role.replace("_", " ")}
                </span>
                {customer.emailVerified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                    <ShieldCheck size={11} /> Verified
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-gray-500">
                {customer.email && (
                  <button
                    type="button"
                    onClick={() => handleCopy(customer.email, "Email")}
                    className="inline-flex items-center gap-1.5 hover:text-black cursor-pointer"
                  >
                    <Mail size={12} /> <span className="break-all">{customer.email}</span>
                    <Copy size={11} className="opacity-60" />
                  </button>
                )}
                {customer.phone && (
                  <button
                    type="button"
                    onClick={() => handleCopy(customer.phone, "Phone")}
                    className="inline-flex items-center gap-1.5 font-mono hover:text-black cursor-pointer"
                  >
                    <Phone size={12} /> {customer.phone}
                    <Copy size={11} className="opacity-60" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-gray-500 md:text-right border-t md:border-t-0 pt-3 md:pt-0 border-gray-100 shrink-0">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 flex items-center md:justify-end gap-1">
                <Calendar size={11} /> Joined
              </p>
              <p className="font-semibold text-gray-800 mt-0.5">{formatDate(customer.createdAt)}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 flex items-center md:justify-end gap-1">
                <Clock size={11} /> Last Active
              </p>
              <p className="font-semibold text-gray-800 mt-0.5">
                {formatDate(customer.lastSignInTime, true)}
              </p>
            </div>
          </div>
        </div>

        {/* Saved Address / Bio strip */}
        {(fullAddress || customer.bio) && (
          <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {fullAddress && (
              <div className="flex items-start gap-2 text-gray-600">
                <MapPin size={14} className="text-gray-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                    Address
                  </span>
                  <p className="font-medium text-gray-800 mt-0.5">{fullAddress}</p>
                </div>
              </div>
            )}
            {customer.bio && (
              <div className="text-gray-600">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                  Bio / Note
                </span>
                <p className="font-medium text-gray-800 mt-0.5">{customer.bio}</p>
              </div>
            )}
          </div>
        )}

        {/* Steadfast Courier Fraud Check Result */}
        {fraudData && (
          <div
            className={cn(
              "mt-4 p-4 rounded-xl border space-y-2.5",
              fraudData.fraudReports > 0
                ? "bg-red-50 border-red-200"
                : "bg-gray-50 border-gray-200"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-gray-800">
                Steadfast Nationwide Delivery History ({customer.phone})
              </h3>
              {fraudData.fraudReports > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                  <AlertTriangle size={11} /> {fraudData.fraudReports} Fraud Reports
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-white p-2.5 rounded-lg border border-gray-100">
                <p className="text-[10px] text-gray-400 font-semibold">Total Parcels</p>
                <p className="text-sm font-black text-gray-900">{fraudData.totalParcels}</p>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-gray-100">
                <p className="text-[10px] text-gray-400 font-semibold">Success Rate</p>
                <p
                  className={cn(
                    "text-sm font-black",
                    fraudData.successRate > 80 ? "text-emerald-600" : "text-amber-600"
                  )}
                >
                  {fraudData.successRate}%
                </p>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-gray-100">
                <p className="text-[10px] text-gray-400 font-semibold">Cancelled</p>
                <p className="text-sm font-black text-red-600">{fraudData.cancelled}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── 6 KPI Analytics Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4">
          <p className="text-[11px] font-semibold text-gray-500">Total Orders</p>
          <p className="text-2xl font-black text-gray-900 mt-1 tabular-nums">{stats.totalOrders}</p>
          <p className="text-[10px] text-gray-400 mt-1">
            {stats.physicalOrders} physical · {stats.virtualOrders} virtual
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-4">
          <p className="text-[11px] font-semibold text-gray-500">Total Spent</p>
          <p className="text-2xl font-black text-gray-900 mt-1 tabular-nums">
            {currency}
            {stats.totalSpent.toLocaleString("en-US", { maximumFractionDigits: 0 })}
          </p>
          <p className="text-[10px] text-gray-400 mt-1">
            Confirmed: {currency}
            {stats.confirmedSpent.toLocaleString("en-US", { maximumFractionDigits: 0 })}
          </p>
        </div>

        <div className="bg-emerald-50/50 rounded-2xl border border-emerald-200/80 p-4">
          <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
            <CheckCircle2 size={12} /> Completed
          </p>
          <p className="text-2xl font-black text-emerald-800 mt-1 tabular-nums">
            {stats.completedOrders}
          </p>
          <p className="text-[10px] text-emerald-700/80 mt-1">
            {stats.deliverySuccessRate !== null
              ? `${stats.deliverySuccessRate}% success rate`
              : "No resolved orders"}
          </p>
        </div>

        <div className="bg-amber-50/50 rounded-2xl border border-amber-200/80 p-4">
          <p className="text-[11px] font-semibold text-amber-800 flex items-center gap-1">
            <Clock size={12} /> Active
          </p>
          <p className="text-2xl font-black text-amber-900 mt-1 tabular-nums">
            {stats.activeOrders}
          </p>
          <p className="text-[10px] text-amber-700/80 mt-1">Pending / Processing</p>
        </div>

        <div className="bg-red-50/50 rounded-2xl border border-red-200/80 p-4">
          <p className="text-[11px] font-semibold text-red-700 flex items-center gap-1">
            <XCircle size={12} /> Cancelled
          </p>
          <p className="text-2xl font-black text-red-700 mt-1 tabular-nums">
            {stats.cancelledOrders}
          </p>
          <p className="text-[10px] text-red-600/80 mt-1">
            {currency}
            {stats.cancelledAmount.toLocaleString("en-US", { maximumFractionDigits: 0 })} value
          </p>
        </div>

        <div className="bg-purple-50/50 rounded-2xl border border-purple-200/80 p-4">
          <p className="text-[11px] font-semibold text-purple-700 flex items-center gap-1">
            <RotateCcw size={12} /> Returned / Refund
          </p>
          <p className="text-2xl font-black text-purple-800 mt-1 tabular-nums">
            {stats.returnedOrders}
          </p>
          <p className="text-[10px] text-purple-700/80 mt-1">
            Refunded: {currency}
            {stats.refundedAmount.toLocaleString("en-US", { maximumFractionDigits: 0 })}
          </p>
        </div>
      </div>

      {/* ── Main Section Switcher: Orders History vs Ordered Products Breakdown ── */}
      <div className="bg-white rounded-2xl border border-gray-200/80 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMainTab("orders")}
              className={cn(
                "h-9 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer",
                mainTab === "orders"
                  ? "bg-gray-950 text-white"
                  : "bg-gray-100 text-gray-600 hover:text-black"
              )}
            >
              <ShoppingBag size={14} /> Order History ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setMainTab("products")}
              className={cn(
                "h-9 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer",
                mainTab === "products"
                  ? "bg-gray-950 text-white"
                  : "bg-gray-100 text-gray-600 hover:text-black"
              )}
            >
              <Package size={14} /> Products Breakdown ({orderedProducts.length})
            </button>
          </div>

          {mainTab === "orders" && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: "all", label: "All", count: orders.length },
                  { id: "completed", label: "Completed", count: stats.completedOrders },
                  { id: "active", label: "Active", count: stats.activeOrders },
                  { id: "cancelled", label: "Cancelled", count: stats.cancelledOrders },
                  { id: "returned", label: "Returned / Refunded", count: stats.returnedOrders },
                ] as Array<{ id: OrderFilter; label: string; count: number }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={cn(
                    "h-8 px-3 rounded-lg text-[11px] font-semibold border whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                    orderFilter === f.id
                      ? "bg-black text-white border-black"
                      : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                  )}
                >
                  {f.label}
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[10px] font-bold leading-none tabular-nums",
                      orderFilter === f.id ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"
                    )}
                  >
                    {f.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── TAB 1: ORDER HISTORY ── */}
        {mainTab === "orders" && (
          <div className="divide-y divide-gray-100">
            {filteredOrders.length === 0 ? (
              <div className="py-14 px-6 text-center">
                <ShoppingBag size={24} className="mx-auto text-gray-300 mb-2" />
                <p className="text-sm font-semibold text-gray-700">No orders in this category</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  Orders matching this filter will appear here.
                </p>
              </div>
            ) : (
              filteredOrders.map((order) => {
                const badge = getCategoryBadge(order);
                const submitted = extractOrderCustomFields(order);
                return (
                  <div key={order.id} className="p-4 sm:p-5 hover:bg-gray-50/50 transition-colors space-y-3">
                    {/* Order Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="text-xs sm:text-sm font-black font-mono text-gray-900 hover:underline"
                        >
                          #{order.id.slice(0, 10).toUpperCase()}
                        </Link>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border",
                            badge.cls
                          )}
                        >
                          <span className={cn("w-1.5 h-1.5 rounded-full", badge.dot)} />
                          {badge.label}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px] font-bold">
                          {order.isVirtual ? <Zap size={10} /> : <Package size={10} />}
                          {order.isVirtual ? "Virtual" : "Physical"}
                        </span>
                        <span className="text-xs text-gray-400">
                          {formatDate(order.createdAt, true)}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-sm font-black text-gray-900 tabular-nums">
                            {currency}
                            {order.totalAmount.toFixed(2)}
                          </p>
                          <p className="text-[10px] text-gray-500">
                            {order.payment?.method || "—"}
                            {order.payment?.transactionId ? ` · ${order.payment.transactionId}` : ""}
                          </p>
                        </div>
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="h-8 px-3 rounded-lg bg-gray-950 hover:bg-gray-800 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                        >
                          Order <ChevronRight size={13} />
                        </Link>
                      </div>
                    </div>

                    {/* Products inside this order */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {order.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2.5 p-2.5 rounded-xl bg-gray-50 border border-gray-100"
                        >
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-10 h-10 rounded-lg object-contain bg-white border border-gray-100 p-0.5 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-white border border-gray-100 flex items-center justify-center text-gray-300 shrink-0">
                              <Package size={15} />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-gray-900 truncate">{item.name}</p>
                            <p className="text-[11px] text-gray-500 truncate">
                              {item.variantName ? `${item.variantName} · ` : ""}Qty {item.quantity} ×{" "}
                              {currency}
                              {Number(item.price || 0).toFixed(0)}
                            </p>
                          </div>
                          <p className="text-xs font-bold text-gray-900 tabular-nums shrink-0">
                            {currency}
                            {(Number(item.price || 0) * Number(item.quantity || 1)).toFixed(0)}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Custom Fields / Courier / Cancellation Reason notices */}
                    <div className="flex flex-wrap gap-2">
                      {order.courierTrackingCode && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-100 text-[11px] font-semibold text-blue-800">
                          <Truck size={12} />
                          {order.courier || "Courier"}: {order.courierTrackingCode}
                          {order.courierStatus ? ` (${order.courierStatus.replace(/_/g, " ")})` : ""}
                        </span>
                      )}

                      {order.cancellationReason && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700">
                          <XCircle size={12} /> Reason: {order.cancellationReason}
                        </span>
                      )}

                      {submitted.customFields.map((cf, cfIdx) => {
                        const safeHref = toSafeExternalUrl(cf.value);
                        return (
                          <span
                            key={cfIdx}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50 border border-violet-200 text-[11px] text-violet-900 max-w-full"
                          >
                            <span className="font-semibold text-violet-600 shrink-0">
                              {cf.label}:
                            </span>
                            {safeHref ? (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-bold underline truncate inline-flex items-center gap-0.5"
                              >
                                <span className="truncate max-w-[200px]">{cf.value}</span>
                                <ExternalLink size={10} className="shrink-0" />
                              </a>
                            ) : (
                              <span className="font-bold truncate max-w-[200px]">{cf.value}</span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ── TAB 2: ORDERED PRODUCTS BREAKDOWN ── */}
        {mainTab === "products" && (
          <div className="divide-y divide-gray-100">
            {orderedProducts.length === 0 ? (
              <div className="py-14 px-6 text-center">
                <Package size={24} className="mx-auto text-gray-300 mb-2" />
                <p className="text-sm font-semibold text-gray-700">No products ordered yet</p>
              </div>
            ) : (
              orderedProducts.map((prod) => (
                <div
                  key={prod.key}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {prod.image ? (
                      <img
                        src={prod.image}
                        alt={prod.name}
                        className="w-11 h-11 rounded-xl object-contain bg-gray-50 border border-gray-100 p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-gray-100 flex items-center justify-center text-gray-400 shrink-0">
                        <Package size={17} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-900 truncate">{prod.name}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {prod.variantName ? `${prod.variantName} · ` : ""}
                        Last ordered {formatDate(prod.lastOrderedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-800">
                      Total: {prod.totalQty}
                    </span>
                    {prod.deliveredQty > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Delivered: {prod.deliveredQty}
                      </span>
                    )}
                    {prod.activeQty > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                        Active: {prod.activeQty}
                      </span>
                    )}
                    {prod.cancelledQty > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200">
                        Cancelled: {prod.cancelledQty}
                      </span>
                    )}
                    {prod.returnedQty > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200">
                        Returned: {prod.returnedQty}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
