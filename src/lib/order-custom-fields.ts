export interface OrderCustomFieldEntry {
  product?: string;
  label: string;
  value: string;
}

export interface ExtractedOrderCustomDetails {
  customFields: OrderCustomFieldEntry[];
  targetUrl: string;
  notes: string;
  hasAny: boolean;
}

/**
 * Safely resolves an external HTTP(S) URL for anchor rendering.
 * Accepts explicit `http://` or `https://` URLs, and optionally normalizes
 * bare domain URLs (e.g. `facebook.com/mypage`, `www.instagram.com/user`)
 * while strictly blocking `javascript:`, `data:`, `vbscript:`, etc.
 */
export function toSafeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048 || /\s/.test(trimmed)) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.href;
      }
    } catch {
      return null;
    }
    return null;
  }

  // Reject any explicit non-http scheme (e.g. javascript:, data:, mailto:, tel:)
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;

  // Bare domain like facebook.com/page or www.youtube.com/@handle
  if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i.test(trimmed)) {
    try {
      const parsed = new URL(`https://${trimmed}`);
      if (parsed.protocol === "https:") return parsed.href;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Collects all customer-submitted custom field answers from both
 * `order.fulfillment.customFields` and `order.items[].customFieldAnswers`,
 * deduplicating cleanly so mixed, legacy, and multi-item orders never miss data.
 */
export function extractOrderCustomFields(order: any): ExtractedOrderCustomDetails {
  const customFields: OrderCustomFieldEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (entry: { product?: string; label?: string; value?: string }) => {
    const label = String(entry?.label || "").trim();
    const value = String(entry?.value || "").trim();
    if (!label || !value) return;
    const product = entry?.product ? String(entry.product).trim() : undefined;
    const dedupeKey = `${(product || "").toLowerCase()}::${label.toLowerCase()}::${value}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    customFields.push(product ? { product, label, value } : { label, value });
  };

  if (Array.isArray(order?.fulfillment?.customFields)) {
    for (const f of order.fulfillment.customFields) {
      pushEntry(f);
    }
  }

  if (Array.isArray(order?.items)) {
    for (const item of order.items) {
      if (Array.isArray(item?.customFieldAnswers)) {
        for (const ans of item.customFieldAnswers) {
          pushEntry({
            product: item.name || undefined,
            label: ans?.label,
            value: ans?.value,
          });
        }
      }
    }
  }

  const targetUrl = String(order?.fulfillment?.targetUrl || "").trim();
  const notes = String(order?.fulfillment?.notes || "").trim();

  return {
    customFields,
    targetUrl,
    notes,
    hasAny: customFields.length > 0 || Boolean(targetUrl) || Boolean(notes),
  };
}
