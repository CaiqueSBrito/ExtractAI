# ExtractAI — document evidence studio

ExtractAI is a browser-first invoice and receipt review bench. It reads selectable text from PDFs and uses a locally hosted Tesseract.js English worker for image documents and scanned PDF pages. Extracted values remain editable beside the original paper proof; flagged or incomplete results can be corrected before JSON or CSV export.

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

Open the local Vite URL, then use **Add document** to select a PDF, PNG, JPEG, WebP, or TIFF, or **Load sample** to return to the built-in invoice. Edit fields in the right-hand panel and use **Export JSON** or **Export CSV**. No account, API key, server, or upload is involved.

```sh
npm test
npm run build
```

## Safeguards and limitations

The interface rejects empty/unsupported files and files larger than 20 MB. Images are capped at 40 megapixels and PDFs at eight pages. Files are processed in-browser and are not uploaded. The English OCR language is bundled locally; other languages are not supported. Handwriting, unusual layouts, low-resolution scans, ambiguous date formats, and locale-specific number formats can produce incorrect or missing fields. Field extraction is heuristic, not a validated tax/accounting decision; always compare extracted values with the source before export. A PDF preview shows its first page; OCR/text extraction checks all pages within the cap. TIFF support depends on the browser's image decoding support.

Project: [CaiqueSBrito/ExtractAI](https://github.com/CaiqueSBrito/ExtractAI) · [Live project](https://caiquesbrito.github.io/ExtractAI/)
