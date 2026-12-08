# ExtractAI — document evidence studio

ExtractAI is a browser-first invoice and receipt review bench. It reads selectable text from PDFs and uses a locally hosted Tesseract.js English worker for image documents and scanned PDF pages. Extracted values remain editable beside the original paper proof; flagged or incomplete results can be corrected before JSON or CSV export.

[Try local OCR without signing in](https://caiquesbrito.github.io/ExtractAI/) · [Gemini 2.5 Flash Lite via OpenRouter](https://caiquesbrito-ai.higgsfield.app/ExtractAI/) (Higgsfield sign-in)

The hosted demos share a quota of 100 requests per UTC day and 12 per minute. The model only receives the first page after you confirm. Use the included sample, not a real invoice with personal or financial data.

![Demo](demo.png)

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

