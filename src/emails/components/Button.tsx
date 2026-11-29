import { Button as ReactEmailButton } from "@react-email/components";
import * as React from "react";

interface ButtonProps {
  href: string;
  children: React.ReactNode;
  color?: string;
  textColor?: string;
  fullWidth?: boolean;
}

export function PrimaryButton({
  href,
  children,
  color = "#111827",
  textColor = "#ffffff",
  fullWidth = false,
}: ButtonProps) {
  return (
    <ReactEmailButton
      href={href}
      style={{
        backgroundColor: color,
        color: textColor,
        borderRadius: "8px",
        fontWeight: "600",
        fontSize: "14px",
        lineHeight: "20px",
        padding: "12px 24px",
        textDecoration: "none",
        display: "inline-block",
        textAlign: "center" as const,
        ...(fullWidth ? { width: "100%", boxSizing: "border-box" as const } : {}),
      }}
    >
      {children}
    </ReactEmailButton>
  );
}

export function SecondaryButton({
  href,
  children,
  color = "#111827",
}: Omit<ButtonProps, "textColor" | "fullWidth">) {
  return (
    <ReactEmailButton
      href={href}
      style={{
        backgroundColor: "#ffffff",
        color,
        border: "1px solid #d4d4d8",
        borderRadius: "8px",
        fontWeight: "600",
        fontSize: "13px",
        lineHeight: "18px",
        padding: "10px 18px",
        textDecoration: "none",
        display: "inline-block",
        textAlign: "center" as const,
      }}
    >
      {children}
    </ReactEmailButton>
  );
}
