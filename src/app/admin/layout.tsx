import React from "react";
import type { Metadata, Viewport } from "next";
import AdminClientLayout from "@/components/admin/AdminClientLayout";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#000000",
};

export const metadata: Metadata = {
  title: {
    default: "Afra Tech Admin",
    template: "%s | Afra Tech Admin",
  },
  description: "Manage Afra Tech Point orders, products, inventory, and customers.",
  manifest: "/api/manifest/admin",
  icons: {
    icon: "/icons/admin-icon-192.png?v=2",
    apple: "/icons/admin-icon-192.png?v=2",
  },
  appleWebApp: {
    capable: true,
    title: "Afra Admin",
    statusBarStyle: "black-translucent",
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminClientLayout>{children}</AdminClientLayout>;
}
