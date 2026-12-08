import "./style.css";
import {
  parseInvoice,
  validateInvoice,
  validateFile,
  type Invoice,
} from "./parser";
import { firstPageJpeg, previewDocument, readDocument } from "./ocr";
const app = document.querySelector<HTMLDivElement>("#app")!;
let current: Invoice | null = null,
  source = "./sample-invoice.svg",
  docName = "Northline invoice · sample",
  runId = 0,
  previewUrl: string | null = null,
  visionRun = 0,
  visionController: AbortController | null = null,
  visionReady = false;
app.innerHTML = `<header><a class="wordmark" href="#" aria-label="ExtractAI home"><span class="mark">E</span> extract<span>ai</span></a><span class="header-note">DOCUMENT EVIDENCE STUDIO <i></i> LOCAL PROCESSING</span></header><main><section class="intro"><div><div class="eyebrow">FIELD NOTE 01 <span> / </span> ACCOUNTS PAYABLE</div><h1>Read the paper.<br><em>Keep the proof.</em></h1></div><div class="intro-copy">A document extraction bench for invoices and receipts. Every field stays editable, every value stays tied to its source.</div></section><section class="toolbar"><div class="doc-label"><span class="live"></span><span id="docname">Northline invoice · sample</span></div><label class="upload">＋ Add document<input id="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,application/pdf,image/*"></label><button id="sample" class="quiet">Load sample</button><span class="local-tag">● ON-DEVICE OCR</span></section><section class="workspace"><article class="paper-panel"><div class="panel-heading"><div><span class="eyebrow">01 / SOURCE</span><h2>Document image</h2></div><span id="source-type" class="micro">RENDERED INVOICE</span></div><div class="paper-stage" id="paper"><img id="preview" src="./sample-invoice.svg" alt="Sample invoice from Northline Studio to Juniper House Cafe"></div><div class="paper-foot"><span>Original file · <span id="file-meta">SVG specimen</span></span><span>Review before export <b>↗</b></span></div></article><article class="extract-panel"><div class="panel-heading"><div><span class="eyebrow">02 / EXTRACTED RECORD</span><h2>Invoice details</h2></div><span id="confidence" class="confidence">READY</span></div><div class="status-line" id="status"><span class="status-dot"></span><span>Preparing sample…</span></div><div class="fields" id="fields"></div><div id="flags" class="flags"></div><div class="actions"><button id="vision" class="export vision">Extract with Gemini</button><button id="json" disabled class="export">Export JSON <span>↗</span></button><button id="csv" disabled class="export secondary">Export CSV <span>↗</span></button></div><p class="privacy">Files stay on this device unless you choose Gemini extraction. That sends a JPEG of this document’s first page to the configured OpenRouter endpoint.</p></article></section><footer><span>EXTRACTAI <span class="muted">/</span> PAPER TO STRUCTURE</span><span>PDF TEXT + TESSERACT OCR <span class="muted">·</span> ENGLISH MODEL</span></footer></main>`;
const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
const visionUrl = import.meta.env.VITE_AI_URL as string | undefined;
const visionButton = $<HTMLButtonElement>("#vision");
visionButton.disabled = !visionUrl || !visionReady;
if (visionUrl) {
  visionButton.title = "Send only this document's first page to Gemini through OpenRouter";
} else {
  const link = document.createElement("a");
  link.className = "export vision";
  link.href = "https://caiquesbrito-ai.higgsfield.app/ExtractAI/";
  link.textContent = "Open Gemini version (sign in)";
  visionButton.replaceWith(link);
  $(".privacy").textContent = "OCR runs on this device. If you open the Gemini version, select your document again there. No files transfer between sites.";
}
function updateChecks(data: Invoice) {
  $("#confidence").textContent = `${data.confidence}% FIELD SCORE`;
  $("#confidence").className =
    `confidence ${data.confidence < 65 ? "low" : ""}`;
  $("#flags").innerHTML = data.flags.length
    ? `<div class="flag-title">CHECK THESE FIELDS <span>!</span></div>${data.flags.map((f) => `<div class="flag">${escapeHtml(f)}</div>`).join("")}`
    : '<div class="verified">✓ Required values look consistent</div>';
  const busy =
    !data.vendor && !data.date && !data.reference && data.total === null;
  for (const btn of document.querySelectorAll<HTMLButtonElement>("#csv, #json"))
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
async function extractWithGemini() {
  if (!visionUrl || !current) return;
  if (
    !window.confirm(
      "Gemini extraction sends a JPEG image of this document's first page to OpenRouter. Continue?",
    )
  )
    return;

  const documentRun = runId;
  visionController?.abort();
  visionController = new AbortController();
  const controller = visionController;
  const requestRun = ++visionRun;
  visionButton.disabled = true;
  $("#status").innerHTML =
    '<span class="status-dot"></span><span>Preparing first page for Gemini…</span>';
  try {
    const image = await firstPageJpeg(source);
    if (documentRun !== runId || requestRun !== visionRun) return;
    const form = new FormData();
    form.append("task", "extract");
    form.append("image", image, "first-page.jpg");
    const response = await fetch(visionUrl, {
      method: "POST",
      body: form,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]),
    });
    if (!response.ok) throw new Error(`Gemini request failed (${response.status}).`);
    const payload: unknown = await response.json();
    if (
      !payload ||
      typeof payload !== "object" ||
      !("result" in payload) ||
      !payload.result ||
      typeof payload.result !== "object"
    )
      throw new Error("Gemini returned an invalid response.");
    const result = payload.result as Record<string, unknown>;
    const stringKeys = ["vendor", "date", "reference", "currency"] as const;
    const numberKeys = ["subtotal", "tax", "total"] as const;
    if (
      stringKeys.some((key) => typeof result[key] !== "string") ||
      numberKeys.some(
        (key) =>
          result[key] !== null &&
          (typeof result[key] !== "number" || !Number.isFinite(result[key])),
      )
    )
      throw new Error("Gemini returned invalid invoice fields.");
    if (documentRun !== runId || requestRun !== visionRun) return;
    const data = validateInvoice({
      vendor: result.vendor as string,
      date: result.date as string,
      reference: result.reference as string,
      currency: result.currency as string,
      subtotal: result.subtotal as number | null,
      tax: result.tax as number | null,
      total: result.total as number | null,
    });
    render(data);
    const model = "model" in payload && typeof payload.model === "string" ? payload.model : "Gemini";
    const cost = "cost_usd" in payload && typeof payload.cost_usd === "number" ? ` · $${payload.cost_usd.toFixed(7)}` : "";
    $("#status").innerHTML =
      `<span class="status-dot"></span><span>Gemini extraction complete · ${escapeHtml(model + cost)}</span>`;
  } catch (err) {
    if (documentRun !== runId || requestRun !== visionRun) return;
    $("#status").innerHTML =
      `<span class="status-dot error"></span><span>${escapeHtml(err instanceof Error ? err.message : "Gemini extraction failed. Local results are unchanged.")}</span>`;
  } finally {
    if (documentRun === runId && requestRun === visionRun)
      visionButton.disabled = !visionUrl || !visionReady;
  }
}
async function sample() {
  visionRun++;
  visionController?.abort();
  visionReady = false;
  visionButton.disabled = true;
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
  visionRun++;
  visionController?.abort();
  visionReady = false;
  visionButton.disabled = true;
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
    const preview = await previewDocument(file);
    if (run !== runId) {
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
      return;
    }
    source = preview;
    visionReady = true;
    if (source.startsWith("blob:")) previewUrl = source;
    $<HTMLImageElement>("#preview").src = source;
    $<HTMLImageElement>("#preview").alt = `Preview of ${file.name}`;
    const text = await readDocument(file, (message, p) => {
      if (run === runId)
        $("#status").innerHTML =
          `<span class="status-dot"></span><span>${escapeHtml(message)}${p ? ` · ${p}%` : ""}</span>`;
    });
    if (run !== runId) return;
    visionButton.disabled = !visionUrl;
    render(parseInvoice(text));
    $("#status").innerHTML =
      `<span class="status-dot"></span><span>Extraction complete · ${text.trim().length.toLocaleString()} characters read</span>`;
  } catch (err) {
    if (run !== runId) return;
    visionButton.disabled = !visionUrl || !visionReady;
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
visionButton.addEventListener("click", () => void extractWithGemini());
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
