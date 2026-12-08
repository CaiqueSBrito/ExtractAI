import { createWorker } from "tesseract.js";
import * as pdfjs from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
const MAX_PAGES = 8;
const assets = new URL("ocr/", document.baseURI);
const workerPath = new URL("worker.min.js", assets).href;
const langPath = new URL("lang", assets).href;
const corePath = new URL("tesseract-core-simd-lstm.wasm.js", assets).href;
export async function previewDocument(file: File): Promise<string> {
  if (
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  ) {
    const imageUrl = URL.createObjectURL(file);
    const image = new Image();
    image.src = imageUrl;
    try {
      await image.decode();
    } catch (error) {
      URL.revokeObjectURL(imageUrl);
      throw error;
    }
    if (image.naturalWidth * image.naturalHeight > 40_000_000) {
      URL.revokeObjectURL(imageUrl);
      throw new Error("Image dimensions exceed the 40 megapixel limit.");
    }
    return imageUrl;
  }
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() })
    .promise;
  try {
    const page = await pdf.getPage(1);
    const original = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(1.5, 1400 / Math.max(original.width, original.height)),
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the PDF preview.");
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const image = canvas.toDataURL("image/png");
    canvas.width = canvas.height = 0;
    return image;
  } finally {
    await pdf.destroy();
  }
}
export async function firstPageJpeg(source: string): Promise<Blob> {
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    image.src = source;
    await image.decode();
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the first page image.");

    const maxBytes = 1_500_000;
    let scale = Math.min(
      1,
      1800 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const { promise, resolve } = Promise.withResolvers<Blob | null>();
      canvas.toBlob(resolve, "image/jpeg", Math.max(0.35, 0.9 - attempt * 0.08));
      const blob = await promise;
      if (blob && blob.size <= maxBytes) return blob;
      scale *= 0.75;
    }
    throw new Error("Could not compress the first page below 1.5 MB.");
  } finally {
    canvas.width = canvas.height = 0;
    image.src = "";
  }
}
export async function readDocument(
  file: File,
  onProgress: (message: string, percent: number) => void,
): Promise<string> {
  if (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  ) {
    const pdf = await pdfjs.getDocument({
      data: await file.arrayBuffer(),
      useSystemFonts: false,
    }).promise;
    try {
      if (pdf.numPages > MAX_PAGES)
        throw new Error(
          `PDF has ${pdf.numPages} pages; the limit is ${MAX_PAGES}.`,
        );
      const chunks: string[] = [];
      let scanPages: number[] = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const content = await page.getTextContent();
        let previousY: number | null = null;
        const text = content.items
          .map((item) => {
            if (!("str" in item)) return "";
            const y = item.transform[5];
            const lineBreak = previousY !== null && Math.abs(y - previousY) > 3;
            previousY = y;
            return `${lineBreak ? "\n" : " "}${item.str}`;
          })
          .join("")
          .trim();
        if (text.length > 35) chunks[n - 1] = text;
        else scanPages.push(n);
      }
      if (!scanPages.length) return chunks.join("\n");
      const worker = await createWorker("eng", 1, {
        workerPath,
        langPath,
        corePath,
        logger: (m) => {
          if (m.status === "recognizing text")
            onProgress("Reading scanned page", Math.round(m.progress * 100));
        },
      });
      try {
        for (const n of scanPages) {
          onProgress(`Recognizing scanned page ${n} of ${pdf.numPages}`, 0);
          const page = await pdf.getPage(n);
          const original = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({
            scale: Math.min(
              2,
              2200 / Math.max(original.width, original.height),
            ),
          });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Could not prepare the PDF page for OCR.");
          await page.render({ canvas, canvasContext: ctx, viewport }).promise;
          const { data } = await worker.recognize(canvas);
          chunks[n - 1] = data.text;
          canvas.width = canvas.height = 0;
        }
        return chunks.join("\n");
      } finally {
        await worker.terminate();
      }
    } finally {
      await pdf.destroy();
    }
  }
  const worker = await createWorker("eng", 1, {
    workerPath,
    langPath,
    corePath,
    logger: (m) => {
      if (m.status === "recognizing text")
        onProgress("Recognizing document", Math.round(m.progress * 100));
    },
  });
  try {
    const { data } = await worker.recognize(file);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
