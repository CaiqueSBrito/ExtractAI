# ExtractAI — Invoice review desk

ExtractAI is a browser-first invoice and receipt review bench. It reads selectable text from PDFs and uses a locally hosted Tesseract.js English worker for image documents and scanned PDF pages. Extracted values remain editable beside the original paper proof; flagged or incomplete results can be corrected before JSON or CSV export.

[Try local OCR without signing in](https://caiquesbrito.github.io/ExtractAI/) · [Gemini 2.5 Flash Lite via OpenRouter](https://caiquesbrito-ai.higgsfield.app/ExtractAI/) (Higgsfield sign-in)

The hosted demos share a quota of 100 requests per UTC day and 12 per minute. The model only receives the first page after you confirm. Use the included sample, not a real invoice with personal or financial data.

![Demo](demo.png)

## Measured accuracy

Twelve synthetic invoices and receipts, each as a clean, noisy, rotated and low-resolution image: 48 images with 308 printed fields and 28 fields deliberately left out. Local OCR uses the app's bundled Tesseract model and parser. The vision column is one run of Gemini 2.5 Flash Lite on December 30, 2026.

| Images | Local: fields right | Local: OCR character errors | Vision: fields right |
| --- | ---: | ---: | ---: |
| Clean | 60/77 | 3.9% | 77/77 |
| Rotated 3 to 6 degrees | 46/77 | 7.8% | 77/77 |
| Low resolution | 30/77 | 25.6% | 76/77 |
| Noisy | 1/77 | 66.5% | 77/77 |
| **All** | **137/308** | | **307/308** |

**The vision model filled in fields the document did not have.** It invented 13 of the 28 missing values: it copied the total into an absent subtotal (8 times) and put the date or the word “INVOICE” into an absent reference (5 times). Local OCR invented none. The prompt says to leave missing fields empty, so review those fields even when everything else looks right.

Local OCR fails in two different ways. On clean images the text is mostly right, but the parser does not recognize dates such as "27 May 2026" or a receipt date without a label. On noisy images the text itself is unusable.

The median image took 215 ms locally and 1.3 s through the API. All 48 vision requests cost $0.0034. These are generated layouts with standard fonts, not photographs of real paper, and the vision request skips the app's own JPEG compression.

```sh
npm run eval                      # recompute the table from saved outputs, offline
node evaluation/run.mjs ocr       # repeat local OCR
node evaluation/run.mjs vision    # new paid run; move evaluation/vision.json away first
```

[Images](evaluation/images) · [Labels](evaluation/manifest.json) · [Raw OCR](evaluation/ocr.json) · [Raw vision responses](evaluation/vision.json) · [Summary](evaluation/summary.json)

## Architecture

- **Vite + TypeScript** serves a static single-page app. `base: './'` keeps asset paths compatible with GitHub Pages project paths.
- **PDF.js** extracts embedded text when available and rasterizes image-only pages for OCR.
- **Tesseract.js** worker, English traineddata, and SIMD/LSTM WASM runtime are copied from npm dependencies into `public/ocr` by `postinstall`, so the OCR assets are same-origin and require no remote model request. The initial app itself requires a network connection to load; OCR can run offline once the page and assets are cached/loaded by the browser.
- `src/parser.ts` checks missing values and subtotal + tax against the total, including after edits. The field score (`confidence` in JSON) subtracts 16 points per warning and 8 for missing currency. It is a consistency check, not a probability that the OCR is correct.
- The initial specimen is a self-authored SVG invoice in `public/sample-invoice.svg`; **Load sample** rasterizes it and runs the same OCR and parsing path as an uploaded image.

## Run locally

```sh
npm install
npm run dev
```

Open the local Vite URL, then use **Add document** to select a PDF, PNG, JPEG, WebP, or TIFF, or **Load sample** to return to the built-in invoice. Edit fields in the right-hand panel and use **Export JSON** or **Export CSV**. Local OCR always runs on load/upload; without `VITE_AI_URL`, the app stays local-only and Gemini extraction is disabled.

When `VITE_AI_URL` is configured, **Extract with Gemini** is an optional second pass. The app asks for confirmation before sending a JPEG of only the current document's first page to that full endpoint as multipart `task=extract` and `image` fields. The JPEG is limited to 1,500,000 bytes. Successful structured results replace the editable fields and use the same validation and export flow; errors leave the local OCR result intact. The endpoint receives document data, so only opt in when appropriate. For the deployed Pages build, set the GitHub Actions repository variable `VITE_AI_URL`; it is injected at build time. A blank variable leaves remote extraction disabled.

```sh
npm test
npm run build
```

## Safeguards and limitations

The interface rejects empty/unsupported files and files larger than 20 MB. Images are capped at 40 megapixels and PDFs at eight pages. Files are processed in-browser by default; the optional Gemini action uploads only a compressed first-page JPEG after confirmation. The English OCR language is bundled locally; other languages are not supported. Handwriting, unusual layouts, low-resolution scans, ambiguous date formats, and locale-specific number formats can produce incorrect or missing fields. Field extraction is heuristic, not a validated tax/accounting decision; always compare extracted values with the source before export. A PDF preview shows its first page; OCR/text extraction checks all pages within the cap. TIFF support depends on the browser's image decoding support.

