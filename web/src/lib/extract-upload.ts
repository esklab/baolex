import type { RawPageInput } from "./legal-chunker";

export const MAX_LEGAL_FILE_BYTES = 15 * 1024 * 1024; // 15 Mo

export interface ExtractedUploadResult {
  pages: RawPageInput[];
  sourceFile: string;
  pageCount: number;
  totalChars: number;
  isScannedPdf: boolean;
  thirdPartyWatermark: string | null;
}

/**
 * Extrait le texte propre d'un document juridique (.pdf, .docx, .txt, .md)
 * avec détection automatique des PDF scannés (images pures) et filigranes tiers (F15).
 */
export async function extractUploadPages(
  file: File | null,
  rawText: string
): Promise<ExtractedUploadResult> {
  if (file && file.size > 0) {
    if (file.size > MAX_LEGAL_FILE_BYTES) {
      throw new Error("Le fichier dépasse la limite autorisée de 15 Mo.");
    }

    const fileName = file.name.toLowerCase();

    if (fileName.endsWith(".txt") || fileName.endsWith(".md")) {
      const text = await file.text();
      return analyzeExtractedPages(
        [{ pageNumber: null, text }],
        file.name,
        false
      );
    }

    if (fileName.endsWith(".docx")) {
      const mammoth = await import("mammoth");
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({
        buffer: Buffer.from(arrayBuffer),
      });
      const text = result.value ?? "";
      return analyzeExtractedPages(
        [{ pageNumber: null, text }],
        file.name,
        false
      );
    }

    if (fileName.endsWith(".pdf")) {
      const { extractText } = await import("unpdf");
      const arrayBuffer = await file.arrayBuffer();
      const result = await extractText(new Uint8Array(arrayBuffer), {
        mergePages: false,
      });

      const pageTexts = Array.isArray(result.text)
        ? result.text
        : [String(result.text ?? "")];

      const pages: RawPageInput[] = pageTexts.map((text, idx) => ({
        pageNumber: idx + 1,
        text,
      }));
      return analyzeExtractedPages(pages, file.name, true);
    }

    throw new Error(
      "Format non pris en charge. Déposez un fichier PDF (.pdf), Word (.docx) ou texte (.txt, .md)."
    );
  }

  if (rawText.trim().length > 0) {
    return analyzeExtractedPages(
      [{ pageNumber: null, text: rawText }],
      "saisie-juriste.txt",
      false
    );
  }

  throw new Error(
    "Veuillez déposer un fichier (PDF ou Word .docx) ou coller le texte juridique."
  );
}

function analyzeExtractedPages(
  pages: RawPageInput[],
  sourceFile: string,
  isPdf: boolean
): ExtractedUploadResult {
  const combined = pages.map((p) => p.text).join("\n");
  const totalChars = combined.replace(/\s+/g, "").length;
  const pageCount = pages.length;

  // Un PDF multi-pages avec quasiment aucun caractère extractible est un scan image pur
  const avgCharsPerPage = pageCount > 0 ? totalChars / pageCount : totalChars;
  const isScannedPdf =
    isPdf && (totalChars < 120 || (pageCount >= 2 && avgCharsPerPage < 45));

  let thirdPartyWatermark: string | null = null;
  if (/droit[-‐]afrique\.com/i.test(combined)) {
    thirdPartyWatermark = "www.droit-afrique.com";
  } else if (/ohada\.com/i.test(combined)) {
    thirdPartyWatermark = "ohada.com";
  }

  return {
    pages,
    sourceFile,
    pageCount,
    totalChars,
    isScannedPdf,
    thirdPartyWatermark,
  };
}
