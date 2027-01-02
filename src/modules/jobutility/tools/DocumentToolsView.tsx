import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';

function sanitizeDocxNode(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  // Drop active or non-content tags entirely
  if (
    tag === 'script' ||
    tag === 'style' ||
    tag === 'iframe' ||
    tag === 'object' ||
    tag === 'embed' ||
    tag === 'svg' ||
    tag === 'math' ||
    tag === 'form' ||
    tag === 'input' ||
    tag === 'button'
  ) {
    return null;
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    sanitizeDocxNode(child, `${key}-${idx}`)
  );

  switch (tag) {
    case 'br':
      return <br key={key} />;
    case 'hr':
      return <hr key={key} className="my-3 border-slate-200" />;
    case 'p':
      return (
        <p key={key} className="mb-2 leading-relaxed">
          {children}
        </p>
      );
    case 'h1':
      return (
        <h1 key={key} className="text-xl font-bold mt-4 mb-2 text-slate-900">
          {children}
        </h1>
      );
    case 'h2':
      return (
        <h2 key={key} className="text-lg font-bold mt-3 mb-2 text-slate-900">
          {children}
        </h2>
      );
    case 'h3':
      return (
        <h3 key={key} className="text-base font-semibold mt-3 mb-1.5 text-slate-900">
          {children}
        </h3>
      );
    case 'h4':
    case 'h5':
    case 'h6':
      return (
        <h4 key={key} className="text-sm font-semibold mt-2.5 mb-1 text-slate-900">
          {children}
        </h4>
      );
    case 'strong':
    case 'b':
      return <strong key={key}>{children}</strong>;
    case 'em':
    case 'i':
      return <em key={key}>{children}</em>;
    case 'u':
      return <u key={key}>{children}</u>;
    case 's':
    case 'del':
      return <s key={key}>{children}</s>;
    case 'sup':
      return <sup key={key}>{children}</sup>;
    case 'sub':
      return <sub key={key}>{children}</sub>;
    case 'code':
      return (
        <code key={key} className="px-1 py-0.5 rounded bg-slate-100 text-xs font-mono">
          {children}
        </code>
      );
    case 'pre':
      return (
        <pre key={key} className="p-2.5 rounded-lg bg-slate-100 text-xs font-mono overflow-x-auto mb-2">
          {children}
        </pre>
      );
    case 'blockquote':
      return (
        <blockquote key={key} className="border-l-2 border-slate-300 pl-3 italic text-slate-700 my-2">
          {children}
        </blockquote>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc pl-5 mb-2 space-y-1">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal pl-5 mb-2 space-y-1">
          {children}
        </ol>
      );
    case 'li':
      return <li key={key}>{children}</li>;
    case 'table':
      return (
        <div key={key} className="overflow-x-auto my-3">
          <table className="min-w-full border-collapse border border-slate-300 text-xs">
            {children}
          </table>
        </div>
      );
    case 'thead':
      return <thead key={key} className="bg-slate-100">{children}</thead>;
    case 'tbody':
      return <tbody key={key}>{children}</tbody>;
    case 'tr':
      return <tr key={key}>{children}</tr>;
    case 'th':
      return (
        <th key={key} className="border border-slate-300 px-2 py-1 text-left font-semibold">
          {children}
        </th>
      );
    case 'td':
      return (
        <td key={key} className="border border-slate-300 px-2 py-1 align-top">
          {children}
        </td>
      );
    case 'a': {
      const href = el.getAttribute('href') || '';
      const isSafe = /^(https?:|mailto:)/i.test(href.trim());
      if (!isSafe) return <span key={key}>{children}</span>;
      return (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-600 underline"
        >
          {children}
        </a>
      );
    }
    case 'img': {
      const src = (el.getAttribute('src') || '').trim();
      const isSafeDataImg = /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src);
      if (!isSafeDataImg) return null;
      return (
        <img
          key={key}
          src={src}
          alt={el.getAttribute('alt') || 'Embedded document image'}
          className="max-w-full h-auto my-2 rounded"
        />
      );
    }
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

function renderSafeDocxPreview(html: string): React.ReactNode {
  if (!html || typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(doc.body.childNodes).map((node, idx) =>
    sanitizeDocxNode(node, `docx-${idx}`)
  );
}
import {
  Upload,
  Download,
  ArrowUp,
  ArrowDown,
  Trash2,
  Printer,
  Share2,
  FolderPlus,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { JobDocumentRecord } from '../../../core/types';
import {
  A4SheetConfig,
  DocxConversionResult,
  addPdfPageNumbers,
  addPdfWatermark,
  compressPdfBuffer,
  convertDocxToA4Pdf,
  convertPdfPagesToImages,
  deletePdfPages,
  exportA4SheetOutput,
  extractOrReorderPdfPages,
  formatBytesHuman,
  imagesToMultiPagePdf,
  mergePdfBuffers,
  parsePageSelection,
  renderA4SheetCanvas,
  rotatePdfPages,
  shareOrPrintPdfBytes,
  splitPdfIntoIndividualPages,
  triggerDownloadBytes,
} from '../../../core/jobUtilityEngine';
import { saveJobDocBlob } from '../../../core/storage';

interface DocumentToolsViewProps {
  mode: 'image-a4' | 'doc-to-pdf' | 'image-to-pdf' | 'pdf-tools';
  onSaveToJobDocs: (doc: JobDocumentRecord) => void;
}

type PdfUtilityOp =
  | 'merge'
  | 'split'
  | 'extract'
  | 'delete'
  | 'reorder'
  | 'rotate'
  | 'compress'
  | 'watermark'
  | 'page-numbers'
  | 'pdf-to-images';

export const DocumentToolsView: React.FC<DocumentToolsViewProps> = ({
  mode,
  onSaveToJobDocs,
}) => {
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Image A4 & Multi-Image PDF shared image list
  const [imageFiles, setImageFiles] = useState<Array<{ id: string; file: File; url: string }>>([]);
  const imageUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = imageUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  const [a4Config, setA4Config] = useState<A4SheetConfig>({
    orientation: 'portrait',
    arrangement: 'vertical',
    marginMm: 12,
    spacingMm: 10,
    imageScalePct: 92,
  });
  const [a4PreviewUrl, setA4PreviewUrl] = useState('');
  const [fitMode, setFitMode] = useState<'contain' | 'cover' | 'original'>('contain');
  const [pdfMarginPt, setPdfMarginPt] = useState(24);
  const [multiPdfBytes, setMultiPdfBytes] = useState<Uint8Array | null>(null);

  // DOCX Converter state
  const [docxFile, setDocxFile] = useState<File | null>(null);
  const [docxResult, setDocxResult] = useState<DocxConversionResult | null>(null);

  // PDF Utilities state
  const [pdfOp, setPdfOp] = useState<PdfUtilityOp>('merge');
  const [pdfInputs, setPdfInputs] = useState<
    Array<{ id: string; name: string; buffer: ArrayBuffer; pageCount: number }>
  >([]);
  const [pageRangeInput, setPageRangeInput] = useState('1');
  const [reorderInput, setReorderInput] = useState('');
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [compressMode, setCompressMode] = useState<
    'lossless' | 'raster_medium' | 'raster_compact'
  >('lossless');
  const [compressAfterMerge, setCompressAfterMerge] = useState(false);
  const [watermarkText, setWatermarkText] = useState('SELF ATTESTED');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.22);
  const [pageNumberPos, setPageNumberPos] = useState<
    'bottom-center' | 'bottom-right' | 'top-right'
  >('bottom-right');
  const [imgFormat, setImgFormat] = useState<'png' | 'jpg'>('png');
  const [pdfOutputName, setPdfOutputName] = useState('processed_document.pdf');
  const [pdfOutputBytes, setPdfOutputBytes] = useState<Uint8Array | null>(null);
  const [splitPagesOut, setSplitPagesOut] = useState<
    Array<{ pageNumber: number; bytes: Uint8Array }>
  >([]);
  const [pdfImagesOut, setPdfImagesOut] = useState<
    Array<{ pageNumber: number; blob: Blob; dataUrl: string }>
  >([]);

  useEffect(() => {
    setErrorMsg('');
    setStatusMsg('');
  }, [mode, pdfOp]);

  // Live A4 sheet preview for Two Photos / Image to A4
  useEffect(() => {
    if (mode !== 'image-a4' || imageFiles.length === 0) {
      setA4PreviewUrl('');
      return;
    }
    let cancelled = false;
    renderA4SheetCanvas(
      imageFiles.map((f) => f.file),
      a4Config
    )
      .then((canvas) => {
        if (!cancelled) setA4PreviewUrl(canvas.toDataURL('image/jpeg', 0.85));
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err instanceof Error ? err.message : 'Preview failed.');
      });
    return () => {
      cancelled = true;
    };
  }, [mode, imageFiles, a4Config]);

  const handleAddImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const valid = files.filter((f) => f.type.startsWith('image/'));
    if (valid.length < files.length) {
      setErrorMsg('Some unsupported non-image files were skipped.');
    } else {
      setErrorMsg('');
    }
    const items = valid.map((file) => {
      const url = URL.createObjectURL(file);
      imageUrlsRef.current.add(url);
      return {
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        file,
        url,
      };
    });
    setImageFiles((prev) => [...prev, ...items]);
    setMultiPdfBytes(null);
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= imageFiles.length) return;
    const copy = [...imageFiles];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setImageFiles(copy);
    setMultiPdfBytes(null);
  };

  const savePdfToVault = async (bytes: Uint8Array, fileName: string) => {
    const docId = `jdoc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await saveJobDocBlob(
      docId,
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
    );
    const nowIso = new Date().toISOString();
    onSaveToJobDocs({
      id: docId,
      title: fileName.replace(/\.pdf$/i, ''),
      fileName,
      mimeType: 'application/pdf',
      fileSizeBytes: bytes.byteLength,
      category: 'Other Documents',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setStatusMsg(`Saved "${fileName}" to Job Documents Manager.`);
  };

  // DOCX Selection & Conversion
  const handleSelectDocx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setStatusMsg('');
    setDocxResult(null);
    setDocxFile(file);

    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const converted = await convertDocxToA4Pdf(file.name, buf);
      setDocxResult(converted);
      setStatusMsg(`Converted "${file.name}" into ${converted.pageCount}-page A4 PDF.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'DOCX conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  // PDF Selection for PDF Utilities
  const handleAddPdfInputs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    setErrorMsg('');
    setStatusMsg('');
    setPdfOutputBytes(null);
    setSplitPagesOut([]);
    setPdfImagesOut([]);

    const added: typeof pdfInputs = [];
    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const header = String.fromCharCode(...new Uint8Array(buf.slice(0, 5)));
        if (!header.startsWith('%PDF-')) {
          setErrorMsg(`"${file.name}" is not a valid PDF file.`);
          continue;
        }
        const loaded = await PDFDocument.load(buf.slice(0));
        const count = loaded.getPageCount();
        added.push({
          id: `pdfin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          buffer: buf,
          pageCount: count,
        });
      } catch {
        setErrorMsg(`Failed to read "${file.name}". Encrypted or corrupted PDFs cannot be modified.`);
      }
    }
    if (added.length > 0) {
      if (pdfOp === 'merge') {
        setPdfInputs((prev) => [...prev, ...added]);
      } else {
        setPdfInputs([added[0]]);
        setReorderInput(
          Array.from({ length: added[0].pageCount }, (_, i) => i + 1).join(', ')
        );
        setPageRangeInput(`1-${Math.min(2, added[0].pageCount)}`);
        setPdfOutputName(added[0].name.replace(/\.pdf$/i, '_updated.pdf'));
      }
    }
  };

  const runPdfUtility = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setPdfOutputBytes(null);
    setSplitPagesOut([]);
    setPdfImagesOut([]);
    setBusy(true);
    try {
      if (pdfOp === 'merge') {
        const merged = await mergePdfBuffers(pdfInputs.map((p) => p.buffer.slice(0)));
        if (compressAfterMerge) {
          const mergedCopy = merged.slice().buffer as ArrayBuffer;
          const comp = await compressPdfBuffer(mergedCopy, 'lossless');
          setPdfOutputBytes(comp.bytes);
          setStatusMsg(
            `Merged ${pdfInputs.length} PDFs & optimized (${formatBytesHuman(comp.compressedBytes)}).`
          );
        } else {
          setPdfOutputBytes(merged);
          setStatusMsg(`Merged ${pdfInputs.length} PDFs (${formatBytesHuman(merged.byteLength)}).`);
        }
      } else {
        const first = pdfInputs[0];
        if (!first) throw new Error('Select a PDF file first.');
        if (pdfOp === 'split') {
          const pages = await splitPdfIntoIndividualPages(first.buffer.slice(0));
          setSplitPagesOut(pages);
          setStatusMsg(`Split into ${pages.length} individual PDF page(s).`);
        } else if (pdfOp === 'extract') {
          const order = parsePageSelection(pageRangeInput, first.pageCount);
          const bytes = await extractOrReorderPdfPages(first.buffer.slice(0), order);
          setPdfOutputBytes(bytes);
          setStatusMsg(`Extracted ${order.length} page(s).`);
        } else if (pdfOp === 'delete') {
          const toDelete = parsePageSelection(pageRangeInput, first.pageCount);
          const bytes = await deletePdfPages(first.buffer.slice(0), toDelete);
          setPdfOutputBytes(bytes);
          setStatusMsg(`Deleted ${toDelete.length} page(s).`);
        } else if (pdfOp === 'reorder') {
          const order = parsePageSelection(reorderInput, first.pageCount);
          const bytes = await extractOrReorderPdfPages(first.buffer.slice(0), order);
          setPdfOutputBytes(bytes);
          setStatusMsg(`Reordered ${order.length} page(s).`);
        } else if (pdfOp === 'rotate') {
          const pages = pageRangeInput.trim()
            ? parsePageSelection(pageRangeInput, first.pageCount)
            : undefined;
          const bytes = await rotatePdfPages(first.buffer.slice(0), rotateAngle, pages);
          setPdfOutputBytes(bytes);
          setStatusMsg(`Rotated pages by ${rotateAngle}°.`);
        } else if (pdfOp === 'watermark') {
          const bytes = await addPdfWatermark(
            first.buffer.slice(0),
            watermarkText,
            watermarkOpacity
          );
          setPdfOutputBytes(bytes);
          setStatusMsg(`Added watermark "${watermarkText.trim()}" to all pages.`);
        } else if (pdfOp === 'page-numbers') {
          const bytes = await addPdfPageNumbers(first.buffer.slice(0), pageNumberPos);
          setPdfOutputBytes(bytes);
          setStatusMsg(`Stamped page numbers on ${first.pageCount} page(s).`);
        } else if (pdfOp === 'compress') {
          const res = await compressPdfBuffer(first.buffer.slice(0), compressMode);
          setPdfOutputBytes(res.bytes);
          setStatusMsg(
            `${formatBytesHuman(res.originalBytes)} → ${formatBytesHuman(
              res.compressedBytes
            )}. ${res.note}`
          );
        } else if (pdfOp === 'pdf-to-images') {
          const imgs = await convertPdfPagesToImages(first.buffer.slice(0), imgFormat);
          setPdfImagesOut(imgs);
          setStatusMsg(`Converted ${imgs.length} page(s) to ${imgFormat.toUpperCase()} images.`);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF operation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-400 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/30 px-4 py-3 text-xs text-[#00D68F] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* TOOL: IMAGE TO A4 / TWO PHOTOS TO ONE A4 PAGE */}
      {(mode === 'image-a4' || mode === 'image-to-pdf') && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#F5F7F7]">
                {mode === 'image-a4'
                  ? 'Select Two or More Photos (Front/Back ID, Documents) for Single A4 Page'
                  : 'Select Multiple Images to Combine Into Multi-Page A4 PDF'}
              </p>
              <p className="text-xs text-[#929B9B] mt-0.5">
                {imageFiles.length} image(s) queued · Reorder or adjust layout below.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4" />
                Add Images
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleAddImages}
                  className="hidden"
                />
              </label>
              {imageFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    imageFiles.forEach((x) => {
                      URL.revokeObjectURL(x.url);
                      imageUrlsRef.current.delete(x.url);
                    });
                    setImageFiles([]);
                    setMultiPdfBytes(null);
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#929B9B]"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
              {/* Queued images order list */}
              {imageFiles.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#929B9B]">Image Order</p>
                  {imageFiles.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#0D1012] border border-white/[0.06]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={item.url}
                          alt={item.file.name}
                          className="w-9 h-9 rounded object-cover shrink-0"
                        />
                        <span className="text-xs text-[#F5F7F7] truncate">
                          {idx + 1}. {item.file.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          className="p-1.5 text-[#929B9B] hover:text-[#F5F7F7]"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          className="p-1.5 text-[#929B9B] hover:text-[#F5F7F7]"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            URL.revokeObjectURL(item.url);
                            imageUrlsRef.current.delete(item.url);
                            setImageFiles((prev) => prev.filter((x) => x.id !== item.id));
                          }}
                          className="p-1.5 text-[#929B9B] hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">A4 Orientation</label>
                  <select
                    value={a4Config.orientation}
                    onChange={(e) =>
                      setA4Config({
                        ...a4Config,
                        orientation: e.target.value as 'portrait' | 'landscape',
                      })
                    }
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  >
                    <option value="portrait">A4 Portrait</option>
                    <option value="landscape">A4 Landscape</option>
                  </select>
                </div>

                {mode === 'image-a4' ? (
                  <div>
                    <label className="block text-xs text-[#929B9B] mb-1">Arrangement</label>
                    <select
                      value={a4Config.arrangement}
                      onChange={(e) =>
                        setA4Config({
                          ...a4Config,
                          arrangement: e.target.value as 'vertical' | 'horizontal',
                        })
                      }
                      className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                    >
                      <option value="vertical">Vertical Stack</option>
                      <option value="horizontal">Horizontal Side-by-Side</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs text-[#929B9B] mb-1">Image Fit</label>
                    <select
                      value={fitMode}
                      onChange={(e) =>
                        setFitMode(e.target.value as 'contain' | 'cover' | 'original')
                      }
                      className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                    >
                      <option value="contain">Fit Inside Page</option>
                      <option value="cover">Fill Page</option>
                      <option value="original">Original Size</option>
                    </select>
                  </div>
                )}
              </div>

              {mode === 'image-a4' ? (
                <div className="space-y-2 text-xs text-[#929B9B]">
                  <label className="block">
                    <span>Image Scale: {a4Config.imageScalePct}%</span>
                    <input
                      type="range"
                      min={45}
                      max={100}
                      value={a4Config.imageScalePct}
                      onChange={(e) =>
                        setA4Config({ ...a4Config, imageScalePct: Number(e.target.value) })
                      }
                      className="w-full accent-[#00D68F]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span>Margin (mm)</span>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={a4Config.marginMm}
                        onChange={(e) =>
                          setA4Config({ ...a4Config, marginMm: Number(e.target.value) })
                        }
                        className="mt-1 w-full min-h-[36px] rounded-lg bg-[#0D1012] border border-white/[0.08] px-2.5 text-xs font-mono text-[#F5F7F7]"
                      />
                    </label>
                    <label className="block">
                      <span>Spacing (mm)</span>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={a4Config.spacingMm}
                        onChange={(e) =>
                          setA4Config({ ...a4Config, spacingMm: Number(e.target.value) })
                        }
                        className="mt-1 w-full min-h-[36px] rounded-lg bg-[#0D1012] border border-white/[0.08] px-2.5 text-xs font-mono text-[#F5F7F7]"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      disabled={busy || imageFiles.length === 0}
                      onClick={async () => {
                        setBusy(true);
                        setErrorMsg('');
                        try {
                          const bytes = await exportA4SheetOutput(
                            imageFiles.map((f) => f.file),
                            a4Config,
                            'pdf'
                          );
                          triggerDownloadBytes(bytes, 'A4_Photo_Sheet.pdf', 'application/pdf');
                          setStatusMsg('Exported print-ready A4 PDF.');
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'Failed to export A4 PDF.'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#00D68F] text-[#050607] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5" /> Export A4 PDF
                    </button>
                    <button
                      type="button"
                      disabled={busy || imageFiles.length === 0}
                      onClick={async () => {
                        setBusy(true);
                        setErrorMsg('');
                        try {
                          const bytes = await exportA4SheetOutput(
                            imageFiles.map((f) => f.file),
                            a4Config,
                            'jpg'
                          );
                          triggerDownloadBytes(bytes, 'A4_Photo_Sheet.jpg', 'image/jpeg');
                          setStatusMsg('Exported print-ready A4 JPG.');
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'Failed to export A4 JPG.'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-[#F5F7F7] disabled:opacity-40"
                    >
                      JPG
                    </button>
                    <button
                      type="button"
                      disabled={busy || imageFiles.length === 0}
                      onClick={async () => {
                        setBusy(true);
                        setErrorMsg('');
                        try {
                          const bytes = await exportA4SheetOutput(
                            imageFiles.map((f) => f.file),
                            a4Config,
                            'png'
                          );
                          triggerDownloadBytes(bytes, 'A4_Photo_Sheet.png', 'image/png');
                          setStatusMsg('Exported print-ready A4 PNG.');
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'Failed to export A4 PNG.'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="min-h-[42px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-[#F5F7F7] disabled:opacity-40"
                    >
                      PNG
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block text-xs text-[#929B9B]">
                    Page Margin (pt): {pdfMarginPt}
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={pdfMarginPt}
                      onChange={(e) => setPdfMarginPt(Number(e.target.value))}
                      className="w-full accent-[#00D68F]"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy || imageFiles.length === 0}
                    onClick={async () => {
                      setBusy(true);
                      setErrorMsg('');
                      try {
                        const bytes = await imagesToMultiPagePdf(
                          imageFiles.map((f) => f.file),
                          {
                            orientation: a4Config.orientation,
                            marginPt: pdfMarginPt,
                            fitMode,
                          }
                        );
                        setMultiPdfBytes(bytes);
                        setStatusMsg(
                          `Generated ${imageFiles.length}-page A4 PDF (${formatBytesHuman(
                            bytes.byteLength
                          )}).`
                        );
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'PDF generation failed.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-40"
                  >
                    {busy ? 'Creating PDF...' : 'Create Multi-Page A4 PDF'}
                  </button>
                  {multiPdfBytes && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownloadBytes(multiPdfBytes, 'Images_Combined.pdf', 'application/pdf')
                        }
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-[#00D68F]/40 text-xs font-medium text-[#00D68F]"
                      >
                        Download PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => savePdfToVault(multiPdfBytes, 'Images_Combined.pdf')}
                        className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#438BFF]"
                      >
                        Save to Docs
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Live Page Preview */}
            <div className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-5">
              <p className="text-xs font-medium text-[#929B9B] mb-3">
                {mode === 'image-a4'
                  ? 'Live White A4 Print Sheet Preview'
                  : 'Multi-Page Image Sequence Preview'}
              </p>
              <div className="rounded-xl bg-[#050607] border border-white/[0.06] min-h-[380px] flex items-center justify-center p-4">
                {mode === 'image-a4' ? (
                  a4PreviewUrl ? (
                    <img
                      src={a4PreviewUrl}
                      alt="A4 sheet preview"
                      className="max-h-[460px] w-auto object-contain rounded shadow-lg"
                    />
                  ) : (
                    <p className="text-xs text-[#929B9B]">
                      Add 2 or more images to preview them arranged on a white A4 sheet.
                    </p>
                  )
                ) : imageFiles.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full">
                    {imageFiles.map((item, idx) => (
                      <div key={item.id} className="bg-white rounded-lg p-2 text-center">
                        <img
                          src={item.url}
                          alt={item.file.name}
                          className="h-32 w-full object-contain mx-auto"
                        />
                        <p className="mt-1 text-[10px] font-mono text-slate-700">
                          Page {idx + 1}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#929B9B]">
                    Select multiple images to arrange pages before exporting PDF.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOOL: DOC / DOCX TO PDF CONVERTER */}
      {mode === 'doc-to-pdf' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#F5F7F7]">
                {docxFile ? docxFile.name : 'Select a .DOCX (or check .DOC compatibility)'}
              </p>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Offline Mammoth OOXML parser → multi-page A4 PDF renderer. Legacy binary .doc files require Word/Docs conversion to .docx.
              </p>
            </div>
            <label className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4" />
              {busy ? 'Converting...' : 'Select .DOCX File'}
              <input
                type="file"
                accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
                onChange={handleSelectDocx}
                className="hidden"
              />
            </label>
          </div>

          {docxResult && (
            <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#929B9B] font-mono tabular-nums">
                  {docxResult.pageCount} A4 page(s) · {formatBytesHuman(docxResult.pdfBytes.byteLength)}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownloadBytes(
                        docxResult.pdfBytes,
                        (docxFile?.name || 'document').replace(/\.docx?$/i, '.pdf'),
                        'application/pdf'
                      )
                    }
                    className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Save PDF
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      savePdfToVault(
                        docxResult.pdfBytes,
                        (docxFile?.name || 'document').replace(/\.docx?$/i, '.pdf')
                      )
                    }
                    className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#438BFF] inline-flex items-center gap-1.5"
                  >
                    <FolderPlus className="w-3.5 h-3.5" /> Save to Docs
                  </button>
                  <button
                    type="button"
                    onClick={() => shareOrPrintPdfBytes(docxResult.pdfBytes, docxFile?.name || 'DOCX', 'print')}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7] inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                  <button
                    type="button"
                    onClick={() => shareOrPrintPdfBytes(docxResult.pdfBytes, docxFile?.name || 'DOCX', 'share')}
                    className="min-h-[40px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#F5F7F7] inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share
                  </button>
                </div>
              </div>

              {docxResult.warnings.length > 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-400 space-y-1">
                  <p className="font-semibold">Formatting Notes:</p>
                  {docxResult.warnings.slice(0, 5).map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                </div>
              )}

              <div className="rounded-xl bg-white text-slate-900 border border-slate-200 p-6 max-h-[460px] overflow-y-auto text-sm">
                {renderSafeDocxPreview(docxResult.htmlPreview)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL: PDF UTILITY TOOLS */}
      {mode === 'pdf-tools' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'merge', label: 'Merge PDFs' },
                { id: 'split', label: 'Split Pages' },
                { id: 'extract', label: 'Extract Pages' },
                { id: 'delete', label: 'Delete Pages' },
                { id: 'reorder', label: 'Reorder Pages' },
                { id: 'rotate', label: 'Rotate Pages' },
                { id: 'compress', label: 'Compress PDF' },
                { id: 'watermark', label: 'Watermark' },
                { id: 'page-numbers', label: 'Page Numbers' },
                { id: 'pdf-to-images', label: 'PDF to Images' },
              ] as const
            ).map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => {
                  setPdfOp(op.id);
                  setPdfOutputBytes(null);
                  setSplitPagesOut([]);
                  setPdfImagesOut([]);
                }}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border whitespace-nowrap ${
                  pdfOp === op.id
                    ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                    : 'bg-[#121719] border-white/[0.08] text-[#929B9B] hover:text-[#F5F7F7]'
                }`}
              >
                {op.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#F5F7F7]">
                  {pdfOp === 'merge'
                    ? 'Select 2 or more PDFs to merge in order'
                    : 'Select a PDF file from device storage'}
                </p>
                <p className="text-xs text-[#929B9B]">
                  {pdfInputs.length > 0
                    ? pdfInputs.map((p) => `${p.name} (${p.pageCount}p)`).join(' · ')
                    : 'Zero server uploads — all PDF processing runs locally.'}
                </p>
              </div>
              <label className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4" />
                {pdfOp === 'merge' ? 'Add PDFs' : 'Select PDF'}
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple={pdfOp === 'merge'}
                  onChange={handleAddPdfInputs}
                  className="hidden"
                />
              </label>
            </div>

            {pdfInputs.length > 0 && pdfOp === 'merge' && (
              <div className="space-y-2">
                {pdfInputs.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#0D1012] border border-white/[0.06] text-xs"
                  >
                    <span className="text-[#F5F7F7] truncate">
                      {idx + 1}. {p.name} ({p.pageCount} pages)
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (idx === 0) return;
                          const copy = [...pdfInputs];
                          [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                          setPdfInputs(copy);
                        }}
                        className="p-1 text-[#929B9B] hover:text-[#F5F7F7]"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPdfInputs((prev) => prev.filter((x) => x.id !== p.id))
                        }
                        className="p-1 text-[#929B9B] hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {pdfOp === 'merge' && (
                <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs text-[#F5F7F7]">
                  <input
                    type="checkbox"
                    checked={compressAfterMerge}
                    onChange={(e) => setCompressAfterMerge(e.target.checked)}
                    className="accent-[#00D68F]"
                  />
                  Optimize &amp; compress size automatically after merging
                </label>
              )}

              {(pdfOp === 'extract' || pdfOp === 'delete' || pdfOp === 'rotate') && (
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">
                    {pdfOp === 'rotate'
                      ? 'Pages to Rotate (blank = all, e.g. 1,3-4)'
                      : pdfOp === 'delete'
                      ? 'Pages to Delete (e.g. 2, 4-5)'
                      : 'Pages to Extract (e.g. 1, 3-5)'}
                  </label>
                  <input
                    type="text"
                    value={pageRangeInput}
                    onChange={(e) => setPageRangeInput(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                  />
                </div>
              )}

              {pdfOp === 'watermark' && (
                <>
                  <div className="space-y-2">
                    <label className="block text-xs text-[#929B9B]">Watermark Text</label>
                    <input
                      type="text"
                      value={watermarkText}
                      onChange={(e) => setWatermarkText(e.target.value)}
                      placeholder="e.g. SELF ATTESTED"
                      className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {['SELF ATTESTED', 'COPY', 'DRAFT', 'CONFIDENTIAL'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setWatermarkText(preset)}
                          className="px-2 py-1 rounded-md bg-[#0D1012] border border-white/[0.08] text-[10px] text-[#929B9B] hover:text-[#00D68F]"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-[#929B9B] mb-1">
                      Opacity: {Math.round(watermarkOpacity * 100)}%
                    </label>
                    <input
                      type="range"
                      min={10}
                      max={55}
                      value={Math.round(watermarkOpacity * 100)}
                      onChange={(e) => setWatermarkOpacity(Number(e.target.value) / 100)}
                      className="w-full accent-[#00D68F] mt-2"
                    />
                  </div>
                </>
              )}

              {pdfOp === 'page-numbers' && (
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Number Position</label>
                  <select
                    value={pageNumberPos}
                    onChange={(e) =>
                      setPageNumberPos(
                        e.target.value as 'bottom-center' | 'bottom-right' | 'top-right'
                      )
                    }
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-center">Bottom Center</option>
                    <option value="top-right">Top Right</option>
                  </select>
                </div>
              )}

              {pdfOp === 'reorder' && (
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">
                    New Page Sequence (comma-separated, e.g. 3, 1, 2)
                  </label>
                  <input
                    type="text"
                    value={reorderInput}
                    onChange={(e) => setReorderInput(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                  />
                </div>
              )}

              {pdfOp === 'rotate' && (
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Rotation Angle</label>
                  <select
                    value={rotateAngle}
                    onChange={(e) => setRotateAngle(Number(e.target.value) as 90 | 180 | 270)}
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  >
                    <option value={90}>90° Clockwise</option>
                    <option value={180}>180° Flip</option>
                    <option value={270}>270° (90° Counter-Clockwise)</option>
                  </select>
                </div>
              )}

              {pdfOp === 'compress' && (
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Compression Method</label>
                  <select
                    value={compressMode}
                    onChange={(e) =>
                      setCompressMode(
                        e.target.value as 'lossless' | 'raster_medium' | 'raster_compact'
                      )
                    }
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  >
                    <option value="lossless">Lossless Stream Optimization (Vector Safe)</option>
                    <option value="raster_medium">Balanced Raster Recompression (72% JPEG)</option>
                    <option value="raster_compact">Compact Raster Recompression (48% JPEG)</option>
                  </select>
                </div>
              )}

              {pdfOp === 'pdf-to-images' && (
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Image Format</label>
                  <select
                    value={imgFormat}
                    onChange={(e) => setImgFormat(e.target.value as 'png' | 'jpg')}
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  >
                    <option value="png">PNG (Lossless Sharp Text)</option>
                    <option value="jpg">JPG (Smaller Size)</option>
                  </select>
                </div>
              )}

              {pdfOp !== 'split' && pdfOp !== 'pdf-to-images' && (
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Output Filename</label>
                  <input
                    type="text"
                    value={pdfOutputName}
                    onChange={(e) => setPdfOutputName(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  />
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busy || pdfInputs.length === 0}
              onClick={runPdfUtility}
              className="min-h-[42px] px-5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-40"
            >
              {busy ? 'Processing PDF...' : 'Run Tool'}
            </button>

            {pdfOutputBytes && (
              <div className="pt-3 border-t border-white/[0.06] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerDownloadBytes(
                      pdfOutputBytes,
                      pdfOutputName.endsWith('.pdf') ? pdfOutputName : `${pdfOutputName}.pdf`,
                      'application/pdf'
                    )
                  }
                  className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    savePdfToVault(
                      pdfOutputBytes,
                      pdfOutputName.endsWith('.pdf') ? pdfOutputName : `${pdfOutputName}.pdf`
                    )
                  }
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs text-[#438BFF] inline-flex items-center gap-1.5"
                >
                  <FolderPlus className="w-3.5 h-3.5" /> Save to Docs
                </button>
              </div>
            )}

            {splitPagesOut.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-white/[0.06]">
                {splitPagesOut.map((sp) => (
                  <button
                    key={sp.pageNumber}
                    type="button"
                    onClick={() =>
                      triggerDownloadBytes(
                        sp.bytes,
                        `page_${sp.pageNumber}.pdf`,
                        'application/pdf'
                      )
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.08] text-xs text-[#F5F7F7] hover:border-[#00D68F]"
                  >
                    Page {sp.pageNumber} ({formatBytesHuman(sp.bytes.byteLength)})
                  </button>
                ))}
              </div>
            )}

            {pdfImagesOut.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/[0.06]">
                {pdfImagesOut.map((img) => (
                  <div
                    key={img.pageNumber}
                    className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-2.5 space-y-2 text-center"
                  >
                    <img
                      src={img.dataUrl}
                      alt={`Page ${img.pageNumber}`}
                      className="h-32 w-full object-contain rounded bg-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const bytes = new Uint8Array(await img.blob.arrayBuffer());
                        triggerDownloadBytes(
                          bytes,
                          `page_${img.pageNumber}.${imgFormat}`,
                          imgFormat === 'png' ? 'image/png' : 'image/jpeg'
                        );
                      }}
                      className="w-full min-h-[40px] sm:min-h-[32px] rounded-lg bg-[#00D68F]/15 text-[#00D68F] text-[11px] font-medium"
                    >
                      Save Page {img.pageNumber}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
