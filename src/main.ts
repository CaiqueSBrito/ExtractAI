import "./style.css";
import {
  parseInvoice,
  validateInvoice,
  validateFile,
  type Invoice,
} from "./parser";
import { previewDocument, readDocument } from "./ocr";
const app = document.querySelector<HTMLDivElement>("#app")!;
let current: Invoice | null = null,
  source = "./sample-invoice.svg",
  docName = "Northline invoice · sample",
  runId = 0,
  previewUrl: string | null = null;
app.innerHTML = `<header><a class="wordmark" href="#" aria-label="ExtractAI home"><span class="mark">E</span> extract<span>ai</span></a><span class="header-note">DOCUMENT EVIDENCE STUDIO <i></i> LOCAL PROCESSING</span></header><main><section class="intro"><div><div class="eyebrow">FIELD NOTE 01 <span> / </span> ACCOUNTS PAYABLE</div><h1>Read the paper.<br><em>Keep the proof.</em></h1></div><div class="intro-copy">A document extraction bench for invoices and receipts. Every field stays editable, every value stays tied to its source.</div></section><section class="toolbar"><div class="doc-label"><span class="live"></span><span id="docname">Northline invoice · sample</span></div><label class="upload">＋ Add document<input id="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,application/pdf,image/*"></label><button id="sample" class="quiet">Load sample</button><span class="local-tag">● ON-DEVICE OCR</span></section><section class="workspace"><article class="paper-panel"><div class="panel-heading"><div><span class="eyebrow">01 / SOURCE</span><h2>Document image</h2></div><span id="source-type" class="micro">RENDERED INVOICE</span></div><div class="paper-stage" id="paper"><img id="preview" src="./sample-invoice.svg" alt="Sample invoice from Northline Studio to Juniper House Cafe"></div><div class="paper-foot"><span>Original file · <span id="file-meta">SVG specimen</span></span><span>Review before export <b>↗</b></span></div></article><article class="extract-panel"><div class="panel-heading"><div><span class="eyebrow">02 / EXTRACTED RECORD</span><h2>Invoice details</h2></div><span id="confidence" class="confidence">READY</span></div><div class="status-line" id="status"><span class="status-dot"></span><span>Preparing sample…</span></div><div class="fields" id="fields"></div><div id="flags" class="flags"></div><div class="actions"><button id="json" disabled class="export">Export JSON <span>↗</span></button><button id="csv" disabled class="export secondary">Export CSV <span>↗</span></button></div><p class="privacy">Files are processed in this browser. Nothing is uploaded or retained after you leave.</p></article></section><footer><span>EXTRACTAI <span class="muted">/</span> PAPER TO STRUCTURE</span><span>PDF TEXT + TESSERACT OCR <span class="muted">·</span> ENGLISH MODEL</span></footer></main>`;
const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
function updateChecks(data: Invoice) {
  $("#confidence").textContent = `${data.confidence}% FIELD SCORE`;
  $("#confidence").className =
    `confidence ${data.confidence < 65 ? "low" : ""}`;
  $("#flags").innerHTML = data.flags.length
    ? `<div class="flag-title">CHECK THESE FIELDS <span>!</span></div>${data.flags.map((f) => `<div class="flag">${escapeHtml(f)}</div>`).join("")}`
    : '<div class="verified">✓ Required values look consistent</div>';
  const busy =
    !data.vendor && !data.date && !data.reference && data.total === null;
  for (const btn of document.querySelectorAll<HTMLButtonElement>(".export"))
    btn.disabled = busy;
}
function render(data: Invoice) {
  current = data;
  const fields: [keyof Invoice, string, string][] = [
    ["vendor", "Vendor", "text"],
    ["date", "Invoice date", "text"],
    ["reference", "Reference", "text"],
    ["currency", "Currency", "text"],
    ["subtotal", "Subtotal", "money"],
    ["tax", "Tax", "money"],
    ["total", "Total", "money"],
  ];
  $("#fields").innerHTML = fields
    .map(
      ([key, label, type]) =>
        `<label class="field"><span>${label}</span><input data-key="${key}" aria-label="${label}" value="${escapeHtml(String(data[key] ?? ""))}" ${type === "money" ? 'type="number" step="0.01" inputmode="decimal"' : ""}></label>`,
    )
    .join("");
  updateChecks(data);
  $("#fields")
    .querySelectorAll<HTMLInputElement>("input")
    .forEach((i) =>
      i.addEventListener("input", () => {
        if (!current) return;
        const key = i.dataset.key as keyof Invoice;
        let value: string | number | null = i.value;
        if (["subtotal", "tax", "total"].includes(key))
          value = i.value === "" ? null : Number(i.value);
        (current[key] as string | number | null) = value;
        current = validateInvoice(current);
        updateChecks(current);
      }),
    );
}
function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
async function sample() {
  const sampleRun = ++runId;
  source = "./sample-invoice.svg";
  docName = "Northline invoice · sample";
  $<HTMLImageElement>("#preview").src = source;
  $<HTMLImageElement>("#preview").alt =
    "Sample invoice from Northline Studio to Juniper House Cafe";
  $("#docname").textContent = docName;
  $("#file-meta").textContent = "SVG specimen · self-authored";
  $("#source-type").textContent = "RENDERED INVOICE";
  const image = new Image();
  image.src = source;
  await image.decode();
  if (sampleRun !== runId) return;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.drawImage(image, 0, 0);
  const { promise, resolve } = Promise.withResolvers<Blob | null>();
  canvas.toBlob(resolve, "image/png");
  const blob = await promise;
  canvas.width = canvas.height = 0;
  if (blob && sampleRun === runId)
    await handleFile(
      new File([blob], "northline-sample.png", { type: "image/png" }),
    );
}
async function handleFile(file: File) {
  const run = ++runId;
  const issue = validateFile(file);
  if (issue) {
    $("#status").innerHTML =
      `<span class="status-dot error"></span><span>${escapeHtml(issue)}</span>`;
    render({
      vendor: "",
      date: "",
      reference: "",
      currency: "",
      subtotal: null,
      tax: null,
      total: null,
      confidence: 0,
      flags: [issue],
    });
    return;
  }
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  docName = file.name;
  $("#docname").textContent = docName;
  $("#file-meta").textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB`;
  $("#source-type").textContent =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
      ? "PDF DOCUMENT"
      : "IMAGE DOCUMENT";
  $("#status").innerHTML =
    '<span class="status-dot"></span><span>Preparing document…</span>';
  render({
    vendor: "",
    date: "",
    reference: "",
    currency: "",
    subtotal: null,
    tax: null,
    total: null,
    confidence: 0,
    flags: ["Extracting fields…"],
  });
  try {
    source = await previewDocument(file);
    if (run !== runId) {
      if (source.startsWith("blob:")) URL.revokeObjectURL(source);
      return;
    }
    if (source.startsWith("blob:")) previewUrl = source;
    $<HTMLImageElement>("#preview").src = source;
    $<HTMLImageElement>("#preview").alt = `Preview of ${file.name}`;
    const text = await readDocument(file, (message, p) => {
      if (run === runId)
        $("#status").innerHTML =
          `<span class="status-dot"></span><span>${escapeHtml(message)}${p ? ` · ${p}%` : ""}</span>`;
    });
    if (run !== runId) return;
    render(parseInvoice(text));
    $("#status").innerHTML =
      `<span class="status-dot"></span><span>Extraction complete · ${text.trim().length.toLocaleString()} characters read</span>`;
  } catch (err) {
    if (run !== runId) return;
    render({
      vendor: "",
      date: "",
      reference: "",
      currency: "",
      subtotal: null,
      tax: null,
      total: null,
      confidence: 0,
      flags: ["Extraction failed"],
    });
    $("#status").innerHTML =
      `<span class="status-dot error"></span><span>${escapeHtml(err instanceof Error ? err.message : "Could not read this document.")}</span>`;
  }
}
sample();
$("#sample").addEventListener("click", sample);
$("#file").addEventListener("change", (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) void handleFile(file);
  (e.target as HTMLInputElement).value = "";
});
function exportData(kind: "json" | "csv") {
  if (!current) return;
  const keys = [
    "vendor",
    "date",
    "reference",
    "currency",
    "subtotal",
    "tax",
    "total",
  ] as const;
  let content = "",
    mime = "",
    ext = "";
  if (kind === "json") {
    content = JSON.stringify(current, null, 2);
    mime = "application/json";
    ext = "json";
  } else {
    content =
      "field,value\n" +
      keys
        .map((k) => {
          const value = current![k];
          const raw = String(value ?? "");
          const safe =
            typeof value === "string" && /^\s*[=+@-]/.test(raw)
              ? `'${raw}`
              : raw;
          return `${k},"${safe.replaceAll('"', '""')}"`;
        })
        .join("\n");
    mime = "text/csv";
    ext = "csv";
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = `extractai-${docName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}.${ext}`;
  a.click();
  URL.revokeObjectURL(a.href);
}
$("#json").addEventListener("click", () => exportData("json"));
$("#csv").addEventListener("click", () => exportData("csv"));
