import { describe, expect, it } from "vitest";
import { parseInvoice, validateFile, validateInvoice } from "./parser";
describe("invoice extraction", () => {
  it("parses labeled totals and currency from a realistic invoice", () => {
    const result = parseInvoice(
      "NORTHLINE STUDIO\nINVOICE NO. NS-2026-0418\nINVOICE DATE 2026-04-18\nSubtotal $1,225.00\nSales tax (8.875%) $108.72\nTOTAL DUE $1,333.72",
    );
    expect(result.vendor).toBe("NORTHLINE STUDIO");
    expect(result.reference).toBe("NS-2026-0418");
    expect(result.date).toBe("2026-04-18");
    expect(result.currency).toBe("USD");
    expect(result.total).toBe(1333.72);
    expect(result.flags).toEqual([]);
  });
  it("flags absent required fields and inconsistent math", () => {
    const result = parseInvoice(
      "Acme\nSubtotal $100.00\nTax $5.00\nTotal $106.00",
    );
    expect(result.flags).toContain("Date not detected");
    expect(result.flags).toContain("Subtotal + tax does not match total");
  });
});
it("reads joined OCR labels and refreshes arithmetic after corrections", () => {
  const result = parseInvoice(
    "Studio\nINVOICE NO.\nJuniper House NS-42\nInvoice date 2026-04-18\nSubtotal $100.00\nSales tax (8.875%) $8.88\nTOTALDUE $108.88\nPlease include invoice reference NS-42",
  );
  expect(result.reference).toBe("NS-42");
  expect(result.total).toBe(108.88);
  expect(result.flags).toEqual([]);
  const edited = validateInvoice({ ...result, total: 110 });
  expect(edited.flags).toContain("Subtotal + tax does not match total");
  expect(validateInvoice({ ...edited, total: 108.88 }).flags).toEqual([]);
});
describe("document validation", () => {
  it("accepts supported non-empty documents within size limit", () =>
    expect(
      validateFile({ name: "scan.pdf", type: "application/pdf", size: 100 }),
    ).toBeNull());
  it("rejects unsupported, empty, and oversized files", () => {
    expect(
      validateFile({ name: "notes.txt", type: "text/plain", size: 100 }),
    ).toMatch(/Choose a PDF/);
    expect(
      validateFile({ name: "scan.pdf", type: "application/pdf", size: 0 }),
    ).toMatch(/empty/);
    expect(
      validateFile({
        name: "huge.pdf",
        type: "application/pdf",
        size: 20 * 1024 * 1024 + 1,
      }),
    ).toMatch(/20 MB/);
  });
});
