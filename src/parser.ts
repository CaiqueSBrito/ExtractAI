export type Invoice = {
  vendor: string;
  date: string;
  reference: string;
  currency: string;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  confidence: number;
  flags: string[];
};
const amount = (s: string): number | null => {
  const v = s.replace(/,/g, "").replace(/\s/g, "");
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};
function pick(text: string, patterns: RegExp[]): string {
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) return m[1].trim();
  }
  return "";
}
export function parseInvoice(text: string): Invoice {
  const normalized = text.replace(/\r/g, "");
  const vendor = pick(normalized, [
    /^(?:vendor|supplier|seller)\s*:\s*([^\n]{2,60})$/im,
    /^\s*([^\n]{2,60})\s*$/m,
  ]);
  const date = pick(normalized, [
    /(?:invoice\s*date|date|issued)\s*[:#-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2})/i,
    /(?:invoice\s*date|date|issued)\s*[:#-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i,
  ]);
  const reference = pick(normalized, [
    /(?:invoice\s*(?:number|no\b|#)|receipt\s*(?:number|no\b|#)|reference)\s*\.?\s*[:#-]?\s*([A-Z0-9-]*\d[A-Z0-9-]*)/i,
  ]);
  const money = (label: RegExp) => {
    const m = normalized.match(
      new RegExp(
        label.source +
          String.raw`(?:\s*\([\d.]+%\))?[ :\t-]*([$€£])?\s*([\d,]+\.\d{2})`,
        "i",
      ),
    );
    return m ? { value: amount(m[2]), symbol: m[1] || "" } : null;
  };
  const totalMatch = money(
      /\b(?:grand\s+total|amount\s+due|balance\s*due|total(?:\s*due)?)\b/i,
    ),
    sub = money(/\b(?:subtotal|sub-total)\b/i),
    tax = money(/\b(?:sales\s+tax|tax|vat)\b/i);
  const symbol = totalMatch?.symbol || sub?.symbol || "";
  const currency =
    symbol === "$"
      ? "USD"
      : symbol === "€"
        ? "EUR"
        : symbol === "£"
          ? "GBP"
          : "";
  return validateInvoice({
    vendor,
    date,
    reference,
    currency,
    subtotal: sub?.value ?? null,
    tax: tax?.value ?? null,
    total: totalMatch?.value ?? null,
  });
}
export function validateInvoice(
  fields: Omit<Invoice, "confidence" | "flags">,
): Invoice {
  const { vendor, date, reference, currency, subtotal, tax, total } = fields;
  const flags: string[] = [];
  if (!vendor.trim()) flags.push("Vendor not detected");
  if (!date.trim()) flags.push("Date not detected");
  if (!reference.trim()) flags.push("Reference not detected");
  if (total == null) flags.push("Total not detected");
  if (
    subtotal != null &&
    tax != null &&
    total != null &&
    Math.abs(
      Math.round(subtotal * 100) +
        Math.round(tax * 100) -
        Math.round(total * 100),
    ) > 2
  )
    flags.push("Subtotal + tax does not match total");
  const confidence = Math.max(0, 100 - flags.length * 16 - (currency ? 0 : 8));
  return { ...fields, confidence, flags };
}
export function validateFile(
  file: Pick<File, "name" | "type" | "size">,
): string | null {
  const ext = file.name.toLowerCase().split(".").pop();
  if (!["pdf", "png", "jpg", "jpeg", "webp", "tif", "tiff"].includes(ext || ""))
    return "Choose a PDF, PNG, JPEG, WebP or TIFF document.";
  if (file.size > 20 * 1024 * 1024)
    return "File is larger than the 20 MB limit.";
  if (file.size === 0) return "This file is empty.";
  return null;
}
