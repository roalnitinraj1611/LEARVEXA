import { OcrLanguage } from './scannerTypes';

export interface OcrProgressUpdate {
  status: string;
  progress: number; // 0..100
}

export const OCR_LANGUAGE_OPTIONS: Array<{
  value: OcrLanguage;
  label: string;
  note: string;
}> = [
  { value: 'eng', label: 'English', note: 'Fastest & smallest model' },
  { value: 'hin', label: 'Hindi (हिन्दी)', note: 'Devanagari script model' },
  { value: 'eng+hin', label: 'English + Hindi', note: 'Bilingual notes & forms' },
];

/**
 * Runs genuine on-device OCR using Tesseract.js WebAssembly.
 * Documents NEVER leave the user's device; only Tesseract language traineddata
 * may be downloaded once into the browser cache on the first run for a language.
 */
export async function runLocalOcr(
  imageDataUrl: string,
  language: OcrLanguage,
  onProgress?: (update: OcrProgressUpdate) => void,
  signal?: AbortSignal
): Promise<{ text: string; confidence: number }> {
  if (signal?.aborted) {
    throw new Error('OCR cancelled.');
  }

  onProgress?.({ status: 'Starting on-device OCR engine…', progress: 5 });

  let tesseractMod: typeof import('tesseract.js');
  try {
    tesseractMod = await import('tesseract.js');
  } catch {
    throw new Error('Could not load local OCR engine.');
  }

  let worker: import('tesseract.js').Worker | null = null;
  const abortHandler = () => {
    if (worker) {
      worker.terminate().catch(() => {});
      worker = null;
    }
  };
  signal?.addEventListener('abort', abortHandler, { once: true });

  try {
    worker = await tesseractMod.createWorker(language, 1, {
      logger: (msg) => {
        if (!onProgress) return;
        const pct = Math.max(0, Math.min(100, Math.round((msg.progress || 0) * 100)));
        const rawStatus = (msg.status || '').toLowerCase();
        let friendly = 'Processing image…';
        if (rawStatus.includes('loading tesseract')) friendly = 'Loading OCR runtime…';
        else if (rawStatus.includes('loading language'))
          friendly = `Loading ${language === 'hin' ? 'Hindi' : language === 'eng+hin' ? 'English + Hindi' : 'English'} language data…`;
        else if (rawStatus.includes('initializing api')) friendly = 'Preparing text recognizer…';
        else if (rawStatus.includes('recognizing text')) friendly = 'Recognizing text locally…';
        onProgress({ status: friendly, progress: pct });
      },
    });

    if (signal?.aborted) {
      throw new Error('OCR cancelled.');
    }

    const result = await worker.recognize(imageDataUrl);
    const cleaned = (result.data?.text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return {
      text: cleaned,
      confidence: Math.round(result.data?.confidence || 0),
    };
  } catch (err) {
    if (signal?.aborted) {
      throw new Error('OCR cancelled.');
    }
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    if (
      /fetch|network|failed to load|traineddata|offline/i.test(rawMsg)
    ) {
      throw new Error(
        `Could not download the ${language === 'hin' ? 'Hindi' : language === 'eng+hin' ? 'English + Hindi' : 'English'} OCR language model. Check your internet connection once so the browser can cache it for offline use.`
      );
    }
    throw new Error(rawMsg || 'OCR failed on this page.');
  } finally {
    signal?.removeEventListener('abort', abortHandler);
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
}
