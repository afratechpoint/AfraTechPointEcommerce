import { isProductOutOfStock, sanitizePublicProduct } from "@/lib/inventory";

export const STORE_FAQS = [
  {
    q: "How long does shipping usually take?",
    a: "Our standard delivery takes 2-3 business days within Dhaka, and 3-5 days outside Dhaka. You will receive a tracking link as soon as your order ships.",
  },
  {
    q: "What is your return policy?",
    a: "We offer a hassle-free 7-day return policy for unused items in their original packaging. Please contact our support team to initiate a return request.",
  },
  {
    q: "Do you offer international shipping?",
    a: "Currently, we only operate within Bangladesh, but we are actively working on expanding our delivery network internationally.",
  },
  {
    q: "How can I track my order?",
    a: "You can track your order directly from your account page under the 'Orders' tab, or by clicking the tracking link sent to your email.",
  },
] as const;

function cleanText(input: unknown, maxLen = 400): string {
  return String(input || "")
    .replace(/\r\n/g, "\n")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function resolvePrice(product: any): { regular: number; sale?: number; active: number } {
  const regular = Number(product?.regularPrice ?? product?.price ?? 0) || 0;
  const sale = product?.salePrice ? Number(product.salePrice) : undefined;
  const active = sale && sale > 0 ? sale : regular;
  return { regular, sale: sale && sale > 0 ? sale : undefined, active };
}

function resolvePaymentSummary(settings: any): string {
  const methods: string[] = [];
  if (settings?.codEnabled !== false) {
    methods.push("Cash on Delivery (COD)");
  }
  if (Array.isArray(settings?.paymentMethods)) {
    for (const m of settings.paymentMethods) {
      if (m?.enabled && m?.name) {
        methods.push(String(m.name).trim());
      }
    }
  }
  return methods.length > 0 ? methods.join(", ") : "Cash on Delivery, bKash, Nagad, Rocket";
}

/**
 * Generates a concise, llmstxt.org-compliant `/llms.txt` Markdown directory
 * for ChatGPT Search, Perplexity, Claude, Gemini, and AI shopping assistants.
 */
export function buildLlmsTxt(
  settings: any,
  rawProducts: any[],
  shopUrl: string
): string {
  const storeName = cleanText(settings?.storeName || "Afra Tech Point", 120);
  const shortDesc = cleanText(
    settings?.shortDescription ||
      "Bangladesh's trusted online tech and gadget shop offering authentic smartwatches, wireless earbuds, power banks, electronic accessories, and instant digital products with nationwide delivery.",
    360
  );
  const currency = cleanText(settings?.currencySymbol || "৳", 8);
  const contactEmail = cleanText(settings?.contactEmail || "afratechpoint@gmail.com", 120);
  const contactPhone = cleanText(settings?.contactPhone || "+880 1974-722102", 40);
  const contactAddress = cleanText(settings?.contactAddress || "Dhaka, Bangladesh", 200);
  const deliveryCharge = Number(settings?.deliveryCharge || 0);
  const paymentSummary = resolvePaymentSummary(settings);

  const products = Array.isArray(rawProducts)
    ? rawProducts.map((p) => sanitizePublicProduct(p))
    : [];

  const categoryCounts = new Map<string, number>();
  for (const p of products) {
    const cat = cleanText(p?.category, 80);
    if (cat) {
      categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
    }
  }

  const socialLinks = Array.isArray(settings?.socialLinks)
    ? settings.socialLinks
        .filter((s: any) => s?.platform && /^https?:\/\//i.test(String(s?.url || "").trim()))
        .map((s: any) => `- ${cleanText(s.platform, 40)}: ${String(s.url).trim()}`)
    : [];

  const lines: string[] = [
    `# ${storeName}`,
    "",
    `> ${shortDesc}`,
    "",
    "## Store Overview",
    `- Website: ${shopUrl}`,
    `- Location & Service Area: ${contactAddress} (Nationwide delivery across Bangladesh)`,
    `- Currency: Bangladeshi Taka (BDT / ${currency})`,
    `- Delivery Time: 2-3 business days within Dhaka, 3-5 business days outside Dhaka; instant delivery for digital products`,
    `- Standard Delivery Fee: ${deliveryCharge > 0 ? `${currency}${deliveryCharge} BDT` : "Free delivery"}`,
    `- Payment Methods: ${paymentSummary}`,
    `- Return Policy: 7-day return & replacement policy for unused physical products in original packaging`,
    `- Support Email: ${contactEmail}`,
    `- Support Phone: ${contactPhone}`,
    "",
    "## Key Pages",
    `- [Home](${shopUrl}): Featured tech deals, banners, and full product showcase`,
    `- [All Products / Shop](${shopUrl}/shop): Browse and filter all physical gadgets and digital products`,
    `- [About Us](${shopUrl}/about): Company story, mission, and authenticity promise`,
    `- [Contact & FAQ](${shopUrl}/contact): Customer support, shipping details, and frequently asked questions`,
    `- [Privacy & Cookie Policy](${shopUrl}/privacy): Customer privacy, security, and advertising disclosures`,
    `- [Terms of Service](${shopUrl}/terms): Pricing in BDT, payment, return, and refund policies`,
    `- [Full Product Catalog for LLMs](${shopUrl}/llms-full.txt): Complete product catalog with specifications, variants, pricing, and FAQs`,
    `- [XML Sitemap](${shopUrl}/sitemap.xml): Machine-readable index of all public pages and product URLs`,
  ];

  if (socialLinks.length > 0) {
    lines.push("", "## Official Social Profiles", ...socialLinks);
  }

  if (categoryCounts.size > 0) {
    lines.push("", "## Product Categories");
    for (const [cat, count] of Array.from(categoryCounts.entries())) {
      lines.push(
        `- [${cat}](${shopUrl}/shop?category=${encodeURIComponent(cat)}): ${count} ${count === 1 ? "product" : "products"}`
      );
    }
  }

  if (products.length > 0) {
    lines.push("", `## Featured Products (${products.length} total)`);
    for (const p of products.slice(0, 60)) {
      const { active } = resolvePrice(p);
      const stockLabel = isProductOutOfStock(p) ? "Out of Stock" : "In Stock";
      const kind = p.productKind === "virtual" ? "Digital" : "Physical";
      const desc = cleanText(p.description, 140);
      lines.push(
        `- [${cleanText(p.name, 140)}](${shopUrl}/shop/${p.id}) — ${currency}${active} BDT | ${cleanText(p.category || "Gadgets", 60)} | ${kind} | ${stockLabel}${desc ? ` — ${desc}` : ""}`
      );
    }
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Generates an expanded `/llms-full.txt` Markdown catalog with full descriptions,
 * specifications, variants, availability, and store FAQs for deep AI retrieval.
 */
export function buildLlmsFullTxt(
  settings: any,
  rawProducts: any[],
  shopUrl: string
): string {
  const storeName = cleanText(settings?.storeName || "Afra Tech Point", 120);
  const currency = cleanText(settings?.currencySymbol || "৳", 8);
  const products = Array.isArray(rawProducts)
    ? rawProducts.map((p) => sanitizePublicProduct(p))
    : [];

  const header = buildLlmsTxt(settings, [], shopUrl).trimEnd();
  const lines: string[] = [header, "", "## Frequently Asked Questions"];

  for (const faq of STORE_FAQS) {
    lines.push(`### ${faq.q}`, faq.a, "");
  }

  lines.push(`## Complete Product Catalog (${products.length} items)`, "");

  for (const p of products) {
    const { regular, sale, active } = resolvePrice(p);
    const outOfStock = isProductOutOfStock(p);
    const priceText =
      sale && regular > sale
        ? `${currency}${sale} BDT (Sale, Regular ${currency}${regular} BDT)`
        : `${currency}${active} BDT`;

    lines.push(`### ${cleanText(p.name, 180)}`);
    lines.push(`- URL: ${shopUrl}/shop/${p.id}`);
    lines.push(`- Category: ${cleanText(p.category || "Tech Gadgets", 80)}`);
    lines.push(`- Price: ${priceText}`);
    lines.push(`- Availability: ${outOfStock ? "Out of Stock" : "In Stock"}`);
    lines.push(
      `- Type: ${p.productKind === "virtual" ? "Digital Product (Instant Delivery)" : "Physical Product (Bangladesh Courier Delivery)"}`
    );

    if (p.description) {
      lines.push(`- Description: ${cleanText(p.description, 800)}`);
    }

    if (Array.isArray(p.variants) && p.variants.length > 0) {
      const variantStr = p.variants
        .slice(0, 20)
        .map((v: any) => {
          const vPrice = Number(v?.salePrice || v?.regularPrice || active);
          return `${cleanText(v?.name, 60)} (${currency}${vPrice} BDT)`;
        })
        .join(", ");
      if (variantStr) {
        lines.push(`- Variants: ${variantStr}`);
      }
    }

    if (Array.isArray(p.specifications) && p.specifications.length > 0) {
      lines.push("- Specifications:");
      for (const spec of p.specifications.slice(0, 25)) {
        if (spec?.label && spec?.value) {
          lines.push(`  - ${cleanText(spec.label, 80)}: ${cleanText(spec.value, 200)}`);
        }
      }
    }

    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}
