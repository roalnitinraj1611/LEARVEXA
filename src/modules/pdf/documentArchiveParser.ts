import JSZip from 'jszip';

export type LibraryDocFormat = 'pdf' | 'pptx' | 'epub';

export type ParsedBlockKind = 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'quote' | 'table' | 'img';

export interface ParsedDocBlock {
  kind: ParsedBlockKind;
  text?: string;
  level?: number; // indentation level for bullet items
  rows?: string[][]; // for table blocks
  src?: string; // validated safe data:image/... URL
  alt?: string;
}

export interface ParsedDocSection {
  index: number; // 1-based slide or chapter number
  title: string;
  blocks: ParsedDocBlock[];
  notes?: string; // speaker notes for PPTX slides
  plainText: string; // searchable & TTS-friendly flat text
}

export interface ParsedStructuredDocument {
  format: 'pptx' | 'epub';
  title: string;
  sections: ParsedDocSection[];
}

const MAX_ZIP_ENTRIES = 600;
const MAX_XML_ENTRY_BYTES = 4 * 1024 * 1024; // 4 MB per XML/XHTML file
const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB per embedded image
const MAX_IMAGES_PER_SECTION = 6;
const MAX_TOTAL_SECTIONS = 400;

const SAFE_IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

const SAFE_IMAGE_MIMES = new Set(Object.values(SAFE_IMAGE_MIME_BY_EXT));

export function detectDocumentFormat(
  fileName: string,
  explicit?: LibraryDocFormat
): LibraryDocFormat {
  if (explicit === 'pdf' || explicit === 'pptx' || explicit === 'epub') {
    return explicit;
  }
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.pptx')) return 'pptx';
  if (lower.endsWith('.epub')) return 'epub';
  return 'pdf';
}

export function getDocumentMimeType(format: LibraryDocFormat): string {
  if (format === 'pptx') {
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  }
  if (format === 'epub') {
    return 'application/epub+zip';
  }
  return 'application/pdf';
}

export function isValidZipHeader(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 4) return false;
  const bytes = new Uint8Array(buffer, 0, 4);
  return (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))
  );
}

/**
 * Normalize an internal ZIP path safely and block any path traversal segments.
 */
function normalizeZipPath(basePath: string, relativeTarget: string): string | null {
  const cleanTarget = relativeTarget.split('#')[0].split('?')[0].trim();
  if (!cleanTarget) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleanTarget)) {
    // Reject external/URI schemes (http:, https:, javascript:, data:, etc.)
    return null;
  }

  let decoded = cleanTarget;
  try {
    decoded = decodeURIComponent(cleanTarget);
  } catch {
    decoded = cleanTarget;
  }

  const baseDir = basePath.includes('/')
    ? basePath.slice(0, basePath.lastIndexOf('/'))
    : '';
  const combined = decoded.startsWith('/')
    ? decoded.slice(1)
    : baseDir
    ? `${baseDir}/${decoded}`
    : decoded;

  const parts = combined.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (resolved.length === 0) return null; // traversal above archive root
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.length > 0 ? resolved.join('/') : null;
}

function getZipEntryCaseInsensitive(zip: JSZip, path: string): JSZip.JSZipObject | null {
  const direct = zip.file(path);
  if (direct) return direct;
  const lower = path.toLowerCase();
  for (const name of Object.keys(zip.files)) {
    if (name.toLowerCase() === lower && !zip.files[name].dir) {
      return zip.files[name];
    }
  }
  return null;
}

async function readSafeZipText(entry: JSZip.JSZipObject | null): Promise<string | null> {
  if (!entry || entry.dir) return null;
  const bytes = await entry.async('uint8array');
  if (bytes.byteLength > MAX_XML_ENTRY_BYTES) return null;
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

async function readSafeZipImageDataUrl(
  entry: JSZip.JSZipObject | null,
  mimeHint?: string
): Promise<string | null> {
  if (!entry || entry.dir) return null;
  const ext = entry.name.split('.').pop()?.toLowerCase() || '';
  const mime =
    mimeHint && SAFE_IMAGE_MIMES.has(mimeHint.toLowerCase())
      ? mimeHint.toLowerCase()
      : SAFE_IMAGE_MIME_BY_EXT[ext];
  if (!mime) return null; // Block SVGs, HTML, scripts, unknown types

  const bytes = await entry.async('uint8array');
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) return null;

  // Convert bytes to base64 in chunks to avoid stack overflow on large images
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function parseXmlDocument(xmlText: string): Document | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    if (doc.querySelector('parsererror')) return null;
    return doc;
  } catch {
    return null;
  }
}

function localName(el: Element): string {
  return el.localName || el.nodeName.split(':').pop() || el.nodeName;
}

function childrenByLocalName(parent: Element | Document, name: string): Element[] {
  const result: Element[] = [];
  const children = parent.children;
  for (let i = 0; i < children.length; i++) {
    if (localName(children[i]) === name) result.push(children[i]);
  }
  return result;
}

function descendantsByLocalName(parent: Element | Document, name: string): Element[] {
  const all = parent.getElementsByTagName('*');
  const result: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    if (localName(all[i]) === name) result.push(all[i]);
  }
  return result;
}

function extractParagraphTextFromDrawingML(pEl: Element): { text: string; level: number; isBullet: boolean } {
  const pPr = childrenByLocalName(pEl, 'pPr')[0];
  let level = 0;
  let isBullet = false;
  if (pPr) {
    const lvlAttr = pPr.getAttribute('lvl');
    if (lvlAttr) {
      const parsed = Number.parseInt(lvlAttr, 10);
      if (!Number.isNaN(parsed)) level = Math.min(4, Math.max(0, parsed));
    }
    const hasBuNone = childrenByLocalName(pPr, 'buNone').length > 0;
    const hasBuChar =
      childrenByLocalName(pPr, 'buChar').length > 0 ||
      childrenByLocalName(pPr, 'buAutoNum').length > 0;
    isBullet = !hasBuNone && (hasBuChar || level > 0);
  }

  const parts: string[] = [];
  const children = pEl.children;
  for (let i = 0; i < children.length; i++) {
    const ch = children[i];
    const name = localName(ch);
    if (name === 'r' || name === 'fld') {
      const tNodes = childrenByLocalName(ch, 't');
      for (const t of tNodes) {
        if (t.textContent) parts.push(t.textContent);
      }
    } else if (name === 'br') {
      parts.push(' ');
    }
  }
  const text = parts.join('').replace(/\s+/g, ' ').trim();
  return { text, level, isBullet };
}

function parseRelationshipMap(relsXml: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!relsXml) return map;
  const doc = parseXmlDocument(relsXml);
  if (!doc) return map;
  const rels = descendantsByLocalName(doc, 'Relationship');
  for (const rel of rels) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    const mode = rel.getAttribute('TargetMode');
    if (mode && mode.toLowerCase() === 'external') continue;
    if (id && target) {
      map.set(id, target);
    }
  }
  return map;
}

function getNumericSlideOrder(path: string): number {
  const m = path.match(/slide(\d+)\.xml$/i);
  return m ? Number.parseInt(m[1], 10) : 99999;
}

async function safeLoadZip(buffer: ArrayBuffer): Promise<JSZip> {
  if (!isValidZipHeader(buffer)) {
    throw new Error('This file is not a valid .pptx or .epub archive.');
  }
  const zip = await JSZip.loadAsync(buffer);
  const entryCount = Object.keys(zip.files).length;
  if (entryCount > MAX_ZIP_ENTRIES) {
    throw new Error('This file contains too many internal entries to open safely on mobile.');
  }
  return zip;
}

/**
 * Parse a .pptx PowerPoint deck completely offline into structured slides
 * (titles, bullets, tables, safe embedded images, and speaker notes).
 */
export async function parsePptxDocument(
  buffer: ArrayBuffer,
  fallbackTitle = 'Presentation'
): Promise<ParsedStructuredDocument> {
  const zip = await safeLoadZip(buffer);

  // Determine slide order via presentation.xml + rels
  const slidePaths: string[] = [];
  const presXml = await readSafeZipText(getZipEntryCaseInsensitive(zip, 'ppt/presentation.xml'));
  const presRelsXml = await readSafeZipText(
    getZipEntryCaseInsensitive(zip, 'ppt/_rels/presentation.xml.rels')
  );
  const presRels = parseRelationshipMap(presRelsXml);

  if (presXml) {
    const presDoc = parseXmlDocument(presXml);
    if (presDoc) {
      const sldIds = descendantsByLocalName(presDoc, 'sldId');
      for (const sldId of sldIds) {
        const rid =
          sldId.getAttribute('r:id') ||
          sldId.getAttributeNS(
            'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
            'id'
          );
        if (!rid) continue;
        const target = presRels.get(rid);
        if (!target) continue;
        const norm = normalizeZipPath('ppt/presentation.xml', target);
        if (norm && getZipEntryCaseInsensitive(zip, norm)) {
          slidePaths.push(norm);
        }
      }
    }
  }

  // Fallback: list ppt/slides/slideN.xml sorted numerically
  if (slidePaths.length === 0) {
    const found = Object.keys(zip.files)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/i.test(n) && !zip.files[n].dir)
      .sort((a, b) => getNumericSlideOrder(a) - getNumericSlideOrder(b));
    slidePaths.push(...found);
  }

  if (slidePaths.length === 0) {
    throw new Error('No readable slides found in this .pptx file.');
  }

  const cappedSlides = slidePaths.slice(0, MAX_TOTAL_SECTIONS);
  const sections: ParsedDocSection[] = [];

  for (let i = 0; i < cappedSlides.length; i++) {
    const slidePath = cappedSlides[i];
    const slideXml = await readSafeZipText(getZipEntryCaseInsensitive(zip, slidePath));
    if (!slideXml) continue;
    const slideDoc = parseXmlDocument(slideXml);
    if (!slideDoc) continue;

    // Load slide relationships for embedded images & speaker notes
    const fileName = slidePath.split('/').pop() || '';
    const dirName = slidePath.slice(0, Math.max(0, slidePath.lastIndexOf('/')));
    const relsPath = `${dirName}/_rels/${fileName}.rels`;
    const slideRels = parseRelationshipMap(
      await readSafeZipText(getZipEntryCaseInsensitive(zip, relsPath))
    );

    const blocks: ParsedDocBlock[] = [];
    let slideTitle = '';
    const textForSearch: string[] = [];

    // 1. Extract shapes (titles + bullets/paragraphs)
    const shapes = descendantsByLocalName(slideDoc, 'sp');
    for (const sp of shapes) {
      const ph = descendantsByLocalName(sp, 'ph')[0];
      const phType = ph?.getAttribute('type')?.toLowerCase() || '';
      const isTitleShape = phType === 'title' || phType === 'ctrtitle';
      const isSubtitle = phType === 'subtitle';

      const txBody = childrenByLocalName(sp, 'txBody')[0];
      if (!txBody) continue;
      const pEls = childrenByLocalName(txBody, 'p');

      for (const pEl of pEls) {
        const { text, level, isBullet } = extractParagraphTextFromDrawingML(pEl);
        if (!text) continue;

        textForSearch.push(text);
        if (isTitleShape && !slideTitle) {
          slideTitle = text;
          blocks.push({ kind: 'h1', text });
        } else if (isSubtitle) {
          blocks.push({ kind: 'h2', text });
        } else if (isBullet) {
          blocks.push({ kind: 'li', text, level });
        } else {
          blocks.push({ kind: 'p', text });
        }
      }
    }

    // 2. Extract tables
    const tables = descendantsByLocalName(slideDoc, 'tbl');
    for (const tbl of tables) {
      const trEls = childrenByLocalName(tbl, 'tr');
      const rows: string[][] = [];
      for (const tr of trEls) {
        const tcEls = childrenByLocalName(tr, 'tc');
        const cells = tcEls.map((tc) => {
          const ps = descendantsByLocalName(tc, 'p');
          return ps
            .map((p) => extractParagraphTextFromDrawingML(p).text)
            .filter(Boolean)
            .join(' ');
        });
        if (cells.some(Boolean)) {
          rows.push(cells);
          textForSearch.push(cells.join(' '));
        }
      }
      if (rows.length > 0) {
        blocks.push({ kind: 'table', rows });
      }
    }

    // 3. Extract safe embedded images (png/jpg/webp/gif only)
    const picEls = descendantsByLocalName(slideDoc, 'pic');
    let imgCount = 0;
    for (const pic of picEls) {
      if (imgCount >= MAX_IMAGES_PER_SECTION) break;
      const blip = descendantsByLocalName(pic, 'blip')[0];
      if (!blip) continue;
      const rEmbed =
        blip.getAttribute('r:embed') ||
        blip.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'embed'
        );
      if (!rEmbed) continue;
      const target = slideRels.get(rEmbed);
      if (!target) continue;
      const normImgPath = normalizeZipPath(slidePath, target);
      if (!normImgPath) continue;
      const imgEntry = getZipEntryCaseInsensitive(zip, normImgPath);
      const dataUrl = await readSafeZipImageDataUrl(imgEntry);
      if (dataUrl) {
        const cNvPr = descendantsByLocalName(pic, 'cNvPr')[0];
        const alt = cNvPr?.getAttribute('descr') || cNvPr?.getAttribute('name') || `Slide ${i + 1} image`;
        blocks.push({ kind: 'img', src: dataUrl, alt });
        imgCount += 1;
      }
    }

    // 4. Extract speaker notes if linked
    let notesText = '';
    for (const [, target] of slideRels.entries()) {
      if (!/notesSlide\d+\.xml$/i.test(target)) continue;
      const notesPath = normalizeZipPath(slidePath, target);
      if (!notesPath) continue;
      const notesXml = await readSafeZipText(getZipEntryCaseInsensitive(zip, notesPath));
      if (!notesXml) continue;
      const notesDoc = parseXmlDocument(notesXml);
      if (!notesDoc) continue;
      const noteParagraphs: string[] = [];
      for (const sp of descendantsByLocalName(notesDoc, 'sp')) {
        const ph = descendantsByLocalName(sp, 'ph')[0];
        const phType = ph?.getAttribute('type')?.toLowerCase() || '';
        if (phType === 'sldimg' || phType === 'sldnum') continue;
        for (const pEl of descendantsByLocalName(sp, 'p')) {
          const { text } = extractParagraphTextFromDrawingML(pEl);
          if (text) noteParagraphs.push(text);
        }
      }
      if (noteParagraphs.length > 0) {
        notesText = noteParagraphs.join('\n');
        textForSearch.push(notesText);
      }
      break;
    }

    sections.push({
      index: i + 1,
      title: slideTitle || `Slide ${i + 1}`,
      blocks,
      notes: notesText || undefined,
      plainText: textForSearch.join('\n'),
    });
  }

  return {
    format: 'pptx',
    title: fallbackTitle,
    sections,
  };
}

function extractSafeHtmlBlocks(
  root: Element,
  basePath: string,
  zip: JSZip,
  manifestMimeByPath: Map<string, string>
): Promise<{ blocks: ParsedDocBlock[]; firstHeading: string; plainParts: string[] }> {
  return (async () => {
    const blocks: ParsedDocBlock[] = [];
    const plainParts: string[] = [];
    let firstHeading = '';
    let imgCount = 0;

    async function walk(node: Element) {
      const tag = node.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'head' || tag === 'noscript' || tag === 'svg') {
        return;
      }

      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) {
          if (!firstHeading) firstHeading = text;
          blocks.push({ kind: tag === 'h1' ? 'h1' : tag === 'h2' ? 'h2' : 'h3', text });
          plainParts.push(text);
        }
        return;
      }

      if (tag === 'blockquote') {
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) {
          blocks.push({ kind: 'quote', text });
          plainParts.push(text);
        }
        return;
      }

      if (tag === 'li') {
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) {
          blocks.push({ kind: 'li', text, level: 0 });
          plainParts.push(text);
        }
        return;
      }

      if (tag === 'table') {
        const rows: string[][] = [];
        const trs = Array.from(node.querySelectorAll('tr'));
        for (const tr of trs) {
          const cells = Array.from(tr.querySelectorAll('th, td')).map((c) =>
            (c.textContent || '').replace(/\s+/g, ' ').trim()
          );
          if (cells.some(Boolean)) {
            rows.push(cells);
            plainParts.push(cells.join(' '));
          }
        }
        if (rows.length > 0) {
          blocks.push({ kind: 'table', rows });
        }
        return;
      }

      if (tag === 'img') {
        if (imgCount < MAX_IMAGES_PER_SECTION) {
          const rawSrc = node.getAttribute('src') || '';
          const normImg = normalizeZipPath(basePath, rawSrc);
          if (normImg) {
            const entry = getZipEntryCaseInsensitive(zip, normImg);
            const dataUrl = await readSafeZipImageDataUrl(
              entry,
              manifestMimeByPath.get(normImg.toLowerCase())
            );
            if (dataUrl) {
              blocks.push({
                kind: 'img',
                src: dataUrl,
                alt: node.getAttribute('alt') || 'Illustration',
              });
              imgCount += 1;
            }
          }
        }
        return;
      }

      if (tag === 'p') {
        // Handle paragraphs that contain images inside them safely
        const imgs = Array.from(node.querySelectorAll('img'));
        for (const im of imgs) {
          await walk(im);
        }
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) {
          blocks.push({ kind: 'p', text });
          plainParts.push(text);
        }
        return;
      }

      // Container elements: walk child elements cleanly
      const childEls = Array.from(node.children);
      if (childEls.length === 0) {
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (text) {
          blocks.push({ kind: 'p', text });
          plainParts.push(text);
        }
        return;
      }
      for (const ch of childEls) {
        await walk(ch);
      }
    }

    await walk(root);
    return { blocks, firstHeading, plainParts };
  })();
}

/**
 * Parse an .epub eBook completely offline into clean, XSS-safe chapters
 * using DOMParser text extraction (zero raw HTML injection).
 */
export async function parseEpubDocument(
  buffer: ArrayBuffer,
  fallbackTitle = 'eBook'
): Promise<ParsedStructuredDocument> {
  const zip = await safeLoadZip(buffer);

  let bookTitle = fallbackTitle;
  let chapterPaths: string[] = [];
  const manifestMimeByPath = new Map<string, string>();

  const containerXml = await readSafeZipText(
    getZipEntryCaseInsensitive(zip, 'META-INF/container.xml')
  );
  if (containerXml) {
    const containerDoc = parseXmlDocument(containerXml);
    const rootfile = containerDoc ? descendantsByLocalName(containerDoc, 'rootfile')[0] : null;
    const opfPathRaw = rootfile?.getAttribute('full-path');
    const opfPath = opfPathRaw ? normalizeZipPath('', opfPathRaw) : null;

    if (opfPath) {
      const opfXml = await readSafeZipText(getZipEntryCaseInsensitive(zip, opfPath));
      if (opfXml) {
        const opfDoc = parseXmlDocument(opfXml);
        if (opfDoc) {
          const titleEl = descendantsByLocalName(opfDoc, 'title')[0];
          if (titleEl?.textContent?.trim()) {
            bookTitle = titleEl.textContent.trim();
          }

          const idToPath = new Map<string, string>();
          for (const item of descendantsByLocalName(opfDoc, 'item')) {
            const id = item.getAttribute('id');
            const href = item.getAttribute('href');
            const mediaType = item.getAttribute('media-type') || '';
            if (!id || !href) continue;
            const norm = normalizeZipPath(opfPath, href);
            if (!norm) continue;
            idToPath.set(id, norm);
            manifestMimeByPath.set(norm.toLowerCase(), mediaType);
          }

          for (const itemref of descendantsByLocalName(opfDoc, 'itemref')) {
            const idref = itemref.getAttribute('idref');
            if (!idref) continue;
            const path = idToPath.get(idref);
            if (!path) continue;
            const mime = manifestMimeByPath.get(path.toLowerCase()) || '';
            if (
              !mime ||
              mime.includes('xhtml') ||
              mime.includes('html') ||
              /\.(xhtml|html|htm)$/i.test(path)
            ) {
              if (getZipEntryCaseInsensitive(zip, path)) {
                chapterPaths.push(path);
              }
            }
          }
        }
      }
    }
  }

  // Fallback: scan html/xhtml files in natural order
  if (chapterPaths.length === 0) {
    chapterPaths = Object.keys(zip.files)
      .filter((n) => /\.(xhtml|html|htm)$/i.test(n) && !zip.files[n].dir)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  if (chapterPaths.length === 0) {
    throw new Error('No readable chapters found in this .epub file.');
  }

  const capped = chapterPaths.slice(0, MAX_TOTAL_SECTIONS);
  const sections: ParsedDocSection[] = [];
  const parser = new DOMParser();

  for (const chPath of capped) {
    const rawHtml = await readSafeZipText(getZipEntryCaseInsensitive(zip, chPath));
    if (!rawHtml) continue;

    // Parse inertly via DOMParser (no scripts run)
    const parsedDoc = parser.parseFromString(rawHtml, 'text/html');
    const body = parsedDoc.body;
    if (!body) continue;

    const { blocks, firstHeading, plainParts } = await extractSafeHtmlBlocks(
      body,
      chPath,
      zip,
      manifestMimeByPath
    );

    if (blocks.length === 0) continue;

    const docTitle = parsedDoc.title?.trim();
    const sectionTitle =
      firstHeading || docTitle || `Chapter ${sections.length + 1}`;

    sections.push({
      index: sections.length + 1,
      title: sectionTitle,
      blocks,
      plainText: plainParts.join('\n'),
    });
  }

  if (sections.length === 0) {
    throw new Error('This .epub file appears to be empty or DRM-protected.');
  }

  return {
    format: 'epub',
    title: bookTitle,
    sections,
  };
}
