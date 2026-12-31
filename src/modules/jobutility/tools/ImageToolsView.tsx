import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  RotateCw,
  FlipHorizontal2,
  Download,
  AlertTriangle,
  CheckCircle2,
  FolderPlus,
  Layers,
  Plus,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  GovtPhotoPreset,
  JobDocumentCategory,
  JobDocumentRecord,
} from '../../../core/types';
import {
  CompressionOutcome,
  EnhanceSettings,
  compressImageToTargetKb,
  enhanceImageFile,
  formatBytesHuman,
  loadImageElement,
  transformImageFile,
  triggerDownloadBytes,
} from '../../../core/jobUtilityEngine';
import { saveJobDocBlob } from '../../../core/storage';

interface ImageToolsViewProps {
  mode: 'photo-resize' | 'photo-compress' | 'photo-enhance' | 'signature-resize';
  presets: GovtPhotoPreset[];
  onSavePreset: (preset: GovtPhotoPreset) => void;
  onDeletePreset: (id: string) => void;
  onSaveToJobDocs: (doc: JobDocumentRecord) => void;
}

export const ImageToolsView: React.FC<ImageToolsViewProps> = ({
  mode,
  presets,
  onSavePreset,
  onDeletePreset,
  onSaveToJobDocs,
}) => {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Resize & Signature controls
  const [widthPx, setWidthPx] = useState(mode === 'signature-resize' ? 140 : 413);
  const [heightPx, setHeightPx] = useState(mode === 'signature-resize' ? 60 : 531);
  const [lockAspect, setLockAspect] = useState(false);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [cropW, setCropW] = useState(100);
  const [cropH, setCropH] = useState(100);
  const [outputFormat, setOutputFormat] = useState<'JPG' | 'JPEG' | 'PNG'>('JPG');
  const [whiteBg, setWhiteBg] = useState(mode === 'signature-resize');
  const [enableInlineCompress, setEnableInlineCompress] = useState(true);
  const [addNameDate, setAddNameDate] = useState(false);
  const [stripName, setStripName] = useState('');
  const [stripDate, setStripDate] = useState(() => {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `DOP: ${dd}-${mm}-${d.getFullYear()}`;
  });
  const [showQuickEnhance, setShowQuickEnhance] = useState(false);
  const [applyInlineEnhance, setApplyInlineEnhance] = useState(false);
  const [resizedResult, setResizedResult] = useState<{
    blob: Blob;
    dataUrl: string;
    width: number;
    height: number;
    mime: 'image/jpeg' | 'image/png';
    compressed?: CompressionOutcome;
  } | null>(null);

  // Compressor controls
  const [targetKb, setTargetKb] = useState<number>(mode === 'signature-resize' ? 20 : 50);
  const [allowScaleDown, setAllowScaleDown] = useState(false);
  const [compressOutcome, setCompressOutcome] = useState<CompressionOutcome | null>(null);

  // Enhancer controls
  const [enhance, setEnhance] = useState<EnhanceSettings>({
    brightness: 4,
    contrast: 8,
    sharpness: 25,
    noiseReduction: 15,
    clarity: 20,
    colorCorrection: 5,
  });
  const [enhancedResult, setEnhancedResult] = useState<{
    blob: Blob;
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [showOriginalInCompare, setShowOriginalInCompare] = useState(false);

  // Editable Presets Editor
  const [editingPreset, setEditingPreset] = useState<GovtPhotoPreset | null>(null);

  // Batch Multi-Photo Resize & Compress
  interface BatchPhotoItem {
    id: string;
    name: string;
    originalBytes: number;
    status: 'pending' | 'processing' | 'done' | 'error';
    outputBytes?: number;
    outputBlob?: Blob;
    outputMime?: 'image/jpeg' | 'image/png';
    outputExt?: 'jpg' | 'jpeg' | 'png';
    width?: number;
    height?: number;
    previewUrl?: string;
    meetsTarget?: boolean;
    error?: string;
  }
  const [batchItems, setBatchItems] = useState<BatchPhotoItem[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchDoneCount, setBatchDoneCount] = useState(0);
  const batchUrlsRef = useRef<string[]>([]);

  const revokeBatchUrls = () => {
    for (const url of batchUrlsRef.current) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore already-revoked object URLs
      }
    }
    batchUrlsRef.current = [];
  };

  const sourcePreviewUrlRef = useRef<string | null>(null);
  sourcePreviewUrlRef.current = sourcePreviewUrl;

  useEffect(() => {
    return () => {
      revokeBatchUrls();
      if (sourcePreviewUrlRef.current) {
        try {
          URL.revokeObjectURL(sourcePreviewUrlRef.current);
        } catch {
          // Ignore already-revoked object URLs
        }
        sourcePreviewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setResizedResult(null);
    setCompressOutcome(null);
    setEnhancedResult(null);
    setErrorMsg('');
    setStatusMsg('');
    revokeBatchUrls();
    setBatchItems([]);
    setBatchDoneCount(0);
    if (mode === 'signature-resize') {
      setWidthPx(140);
      setHeightPx(60);
      setWhiteBg(true);
      setTargetKb(20);
      setOutputFormat('JPG');
      setAddNameDate(false);
    } else if (mode === 'photo-resize') {
      setWidthPx(413);
      setHeightPx(531);
      setWhiteBg(false);
      setTargetKb(50);
      setEnableInlineCompress(true);
    }
  }, [mode]);

  const applyAspectCrop = (ratioW: number, ratioH: number) => {
    if (!naturalSize) {
      setCropX(0);
      setCropY(0);
      setCropW(100);
      setCropH(100);
      return;
    }
    const targetRatio = ratioW / ratioH;
    const natRatio = naturalSize.w / naturalSize.h;
    if (natRatio > targetRatio) {
      const wPct = Math.max(20, Math.min(100, Math.round((targetRatio / natRatio) * 100)));
      setCropW(wPct);
      setCropH(100);
      setCropX(Math.round((100 - wPct) / 2));
      setCropY(0);
    } else {
      const hPct = Math.max(20, Math.min(100, Math.round((natRatio / targetRatio) * 100)));
      setCropW(100);
      setCropH(hPct);
      setCropX(0);
      setCropY(Math.round((100 - hPct) / 2));
    }
  };

  const handleSelectImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setStatusMsg('');
    if (!file.type.startsWith('image/')) {
      setErrorMsg(`"${file.name}" is not a valid image file.`);
      return;
    }
    try {
      const img = await loadImageElement(file);
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
      const url = URL.createObjectURL(file);
      setSourceFile(file);
      setSourcePreviewUrl(url);
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
      setResizedResult(null);
      setCompressOutcome(null);
      setEnhancedResult(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read image.');
    }
  };

  const handleBatchSelectImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []).slice(0, 20);
    e.target.value = '';
    if (fileList.length === 0) return;

    revokeBatchUrls();
    setBatchBusy(true);
    setBatchDoneCount(0);

    const initialItems: BatchPhotoItem[] = fileList.map((file, idx) => ({
      id: `batch_${Date.now()}_${idx}`,
      name: file.name,
      originalBytes: file.size,
      status: file.type.startsWith('image/') ? 'pending' : 'error',
      error: file.type.startsWith('image/') ? undefined : 'Unsupported file type',
    }));
    setBatchItems(initialItems);

    const safeW = Math.max(10, Math.min(4000, Number.isFinite(widthPx) ? widthPx : 413));
    const safeH = Math.max(10, Math.min(4000, Number.isFinite(heightPx) ? heightPx : 531));
    const safeTargetKb = Math.max(5, Math.min(5000, Number.isFinite(targetKb) ? targetKb : 50));
    const targetMime: 'image/jpeg' | 'image/png' =
      mode === 'photo-compress'
        ? 'image/jpeg'
        : outputFormat === 'PNG'
        ? 'image/png'
        : 'image/jpeg';
    const outExt: 'jpg' | 'jpeg' | 'png' =
      targetMime === 'image/png' ? 'png' : outputFormat === 'JPEG' ? 'jpeg' : 'jpg';

    let processed = 0;
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const itemId = initialItems[i].id;
      if (!file.type.startsWith('image/')) {
        processed += 1;
        setBatchDoneCount(processed);
        continue;
      }

      setBatchItems((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, status: 'processing' } : it))
      );

      try {
        let finalBlob: Blob;
        let finalWidth: number;
        let finalHeight: number;
        let meetsTarget = true;

        if (mode === 'photo-compress') {
          const comp = await compressImageToTargetKb(file, safeTargetKb, {
            allowDimensionScaleDown: allowScaleDown,
            whiteBackground: true,
          });
          finalBlob = comp.blob;
          finalWidth = comp.width;
          finalHeight = comp.height;
          meetsTarget = comp.meetsTarget;
        } else {
          const transformed = await transformImageFile(file, {
            targetWidth: safeW,
            targetHeight: safeH,
            rotateDegrees: 0,
            flipHorizontal: false,
            whiteBackground: whiteBg || targetMime === 'image/jpeg',
            outputMime: targetMime,
            quality: 0.92,
          });
          if (enableInlineCompress && targetMime === 'image/jpeg') {
            const comp = await compressImageToTargetKb(transformed.blob, safeTargetKb, {
              allowDimensionScaleDown: allowScaleDown,
              whiteBackground: true,
            });
            finalBlob = comp.blob;
            finalWidth = comp.width;
            finalHeight = comp.height;
            meetsTarget = comp.meetsTarget;
          } else {
            finalBlob = transformed.blob;
            finalWidth = transformed.width;
            finalHeight = transformed.height;
          }
        }

        const previewUrl = URL.createObjectURL(finalBlob);
        batchUrlsRef.current.push(previewUrl);

        setBatchItems((prev) =>
          prev.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  status: 'done',
                  outputBytes: finalBlob.size,
                  outputBlob: finalBlob,
                  outputMime: targetMime,
                  outputExt: outExt,
                  width: finalWidth,
                  height: finalHeight,
                  previewUrl,
                  meetsTarget,
                }
              : it
          )
        );
      } catch (err) {
        setBatchItems((prev) =>
          prev.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Failed to process',
                }
              : it
          )
        );
      }

      processed += 1;
      setBatchDoneCount(processed);
    }

    setBatchBusy(false);
  };

  const handleDownloadBatchItem = async (item: BatchPhotoItem) => {
    if (!item.outputBlob || !item.outputMime || !item.outputExt) return;
    const baseName = item.name.replace(/\.[^.]+$/, '') || 'photo';
    const fileName = `${baseName}_${item.width}x${item.height}.${item.outputExt}`;
    const bytes = new Uint8Array(await item.outputBlob.arrayBuffer());
    triggerDownloadBytes(bytes, fileName, item.outputMime);
  };

  const handleDownloadAllBatch = async () => {
    const completed = batchItems.filter((it) => it.status === 'done' && it.outputBlob);
    for (const item of completed) {
      await handleDownloadBatchItem(item);
      await new Promise((res) => setTimeout(res, 180));
    }
  };

  const handleClearBatch = () => {
    revokeBatchUrls();
    setBatchItems([]);
    setBatchDoneCount(0);
  };

  const applyPreset = (p: GovtPhotoPreset) => {
    setWidthPx(p.widthPx);
    setHeightPx(p.heightPx);
    setTargetKb(p.maxKb);
    if (p.format === 'JPG' || p.format === 'JPEG' || p.format === 'PNG') {
      setOutputFormat(p.format);
    }
    if (mode === 'photo-resize') {
      setEnableInlineCompress(true);
    }
    setStatusMsg(`Applied preset "${p.name}" (${p.widthPx}×${p.heightPx} px, max ${p.maxKb} KB).`);
  };

  const handleRunResizeOrSignature = async () => {
    if (!sourceFile) {
      setErrorMsg('Select an image file first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      let workingBlob: Blob = sourceFile;
      if (mode === 'photo-resize' && applyInlineEnhance) {
        const enh = await enhanceImageFile(sourceFile, enhance);
        workingBlob = enh.blob;
      }

      const targetMime: 'image/jpeg' | 'image/png' =
        outputFormat === 'PNG' ? 'image/png' : 'image/jpeg';

      const transformed = await transformImageFile(workingBlob, {
        targetWidth: widthPx,
        targetHeight: heightPx,
        rotateDegrees: rotateDeg,
        flipHorizontal: flipH,
        cropRect: {
          xPct: cropX / 100,
          yPct: cropY / 100,
          wPct: Math.max(5, Math.min(100 - cropX, cropW)) / 100,
          hPct: Math.max(5, Math.min(100 - cropY, cropH)) / 100,
        },
        whiteBackground: whiteBg || targetMime === 'image/jpeg',
        outputMime: targetMime,
        quality: 0.93,
        nameDateStrip:
          mode === 'photo-resize' && addNameDate
            ? { enabled: true, name: stripName, dateText: stripDate }
            : undefined,
      });

      const shouldCompress =
        mode === 'signature-resize' ||
        (mode === 'photo-resize' && enableInlineCompress && targetMime === 'image/jpeg');

      if (shouldCompress) {
        const comp = await compressImageToTargetKb(transformed.blob, targetKb, {
          allowDimensionScaleDown: mode === 'photo-resize' && allowScaleDown,
          whiteBackground: true,
        });
        setResizedResult({
          blob: comp.blob,
          dataUrl: comp.dataUrl,
          width: comp.width,
          height: comp.height,
          mime: 'image/jpeg',
          compressed: comp,
        });
        setStatusMsg(
          comp.meetsTarget
            ? `Ready: ${comp.width}×${comp.height} px · ${(comp.compressedBytes / 1024).toFixed(1)} KB (≤ ${targetKb} KB).`
            : `Ready: ${(comp.compressedBytes / 1024).toFixed(1)} KB (lowest possible at ${comp.width}×${comp.height} px).`
        );
      } else {
        setResizedResult({
          ...transformed,
          mime: targetMime,
        });
        setStatusMsg(
          `Ready: ${transformed.width}×${transformed.height} px · ${formatBytesHuman(transformed.blob.size)}.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunCompress = async (repeatFromExisting = false) => {
    const inputBlob = repeatFromExisting && compressOutcome ? compressOutcome.blob : sourceFile;
    if (!inputBlob) {
      setErrorMsg('Select an image first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await compressImageToTargetKb(inputBlob, targetKb, {
        allowDimensionScaleDown: allowScaleDown,
        whiteBackground: true,
      });
      setCompressOutcome(res);
      setStatusMsg(
        res.meetsTarget
          ? `Compressed to ${(res.compressedBytes / 1024).toFixed(1)} KB (meets <= ${targetKb} KB target).`
          : `Lowest achieved: ${(res.compressedBytes / 1024).toFixed(1)} KB.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Compression failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunEnhance = async () => {
    if (!sourceFile) {
      setErrorMsg('Select a photo first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await enhanceImageFile(sourceFile, enhance);
      setEnhancedResult(res);
      setShowOriginalInCompare(false);
      setStatusMsg('Enhancement applied cleanly without altering facial identity.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Enhancement failed.');
    } finally {
      setBusy(false);
    }
  };

  const saveOutputLocally = async (
    blob: Blob,
    ext: 'jpg' | 'jpeg' | 'png',
    category: JobDocumentCategory,
    saveToVault: boolean
  ) => {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    const base = (sourceFile?.name || 'image').replace(/\.[^.]+$/, '');
    const fileName = `${base}_${mode}.${ext}`;
    if (!saveToVault) {
      triggerDownloadBytes(bytes, fileName, mime);
      setStatusMsg(`Saved ${fileName} locally.`);
    } else {
      const docId = `jdoc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await saveJobDocBlob(docId, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
      const nowIso = new Date().toISOString();
      onSaveToJobDocs({
        id: docId,
        title: fileName,
        fileName,
        mimeType: mime,
        fileSizeBytes: bytes.byteLength,
        category,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setStatusMsg(`Saved ${fileName} to Job Documents Manager.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* File Selection Bar */}
      <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-medium text-[#F5F7F7]">
            {sourceFile ? sourceFile.name : 'Select an image from gallery or camera'}
          </p>
          <p className="text-xs text-[#929B9B] font-mono tabular-nums">
            {sourceFile && naturalSize
              ? `${naturalSize.w} × ${naturalSize.h} px · ${formatBytesHuman(sourceFile.size)}`
              : 'Processed 100% locally on your device — never uploaded.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="min-h-[42px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
            <Upload className="w-4 h-4" />
            Choose Image
            <input
              type="file"
              accept="image/*"
              onChange={handleSelectImage}
              className="hidden"
            />
          </label>
          <label className="min-h-[42px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap">
            Capture Photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleSelectImage}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-400">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/30 px-4 py-3 text-xs text-[#00D68F] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Editable Govt Presets Bar for Resize & Signature */}
      {(mode === 'photo-resize' || mode === 'signature-resize') && (
        <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F5F7F7]">
                Government Form Photo &amp; Signature Presets (Editable)
              </h3>
              <p className="text-xs text-[#929B9B] mt-0.5">
                Recruitment specifications vary by exam. Tap to apply or edit values per your official recruitment notification.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingPreset({
                  id: `preset_${Date.now()}`,
                  name: 'Custom Exam Preset',
                  category: mode === 'signature-resize' ? 'signature' : 'photo',
                  widthPx: 300,
                  heightPx: 400,
                  maxKb: 50,
                  format: 'JPG',
                  backgroundRequirement: 'White background',
                  note: 'Verify against official notification.',
                })
              }
              className="min-h-[36px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#00D68F] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Preset
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {presets.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-[#F5F7F7]">{p.name}</p>
                  <p className="text-[11px] font-mono tabular-nums text-[#00D68F] mt-1">
                    {p.widthPx} × {p.heightPx} px · Max {p.maxKb} KB · {p.format}
                  </p>
                  <p className="text-[11px] text-[#929B9B] mt-1">{p.backgroundRequirement}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="text-xs font-semibold text-[#438BFF] hover:underline"
                  >
                    Apply
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingPreset({ ...p })}
                      className="text-[11px] text-[#929B9B] hover:text-[#F5F7F7]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePreset(p.id)}
                      className="text-[#929B9B] hover:text-red-400"
                      aria-label="Delete preset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {editingPreset && (
            <div className="p-4 rounded-xl bg-[#0D1012] border border-[#00D68F]/40 space-y-3">
              <p className="text-xs font-semibold text-[#F5F7F7]">Edit Requirement Preset</p>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                <input
                  type="text"
                  value={editingPreset.name}
                  onChange={(e) => setEditingPreset({ ...editingPreset, name: e.target.value })}
                  placeholder="Preset Name"
                  className="sm:col-span-2 min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                />
                <input
                  type="number"
                  value={editingPreset.widthPx}
                  onChange={(e) => setEditingPreset({ ...editingPreset, widthPx: Math.max(10, Number(e.target.value)) })}
                  placeholder="Width px"
                  className="min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                />
                <input
                  type="number"
                  value={editingPreset.heightPx}
                  onChange={(e) => setEditingPreset({ ...editingPreset, heightPx: Math.max(10, Number(e.target.value)) })}
                  placeholder="Height px"
                  className="min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                />
                <input
                  type="number"
                  value={editingPreset.maxKb}
                  onChange={(e) => setEditingPreset({ ...editingPreset, maxKb: Math.max(2, Number(e.target.value)) })}
                  placeholder="Max KB"
                  className="min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={editingPreset.backgroundRequirement}
                  onChange={(e) =>
                    setEditingPreset({ ...editingPreset, backgroundRequirement: e.target.value })
                  }
                  placeholder="Background requirement"
                  className="min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                />
                <select
                  value={editingPreset.format}
                  onChange={(e) =>
                    setEditingPreset({
                      ...editingPreset,
                      format: e.target.value as GovtPhotoPreset['format'],
                    })
                  }
                  className="min-h-[38px] rounded-lg bg-[#121719] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                >
                  <option value="JPG">JPG</option>
                  <option value="JPEG">JPEG</option>
                  <option value="PNG">PNG</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPreset(null)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#121719] text-xs text-[#929B9B]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSavePreset(editingPreset);
                    setEditingPreset(null);
                  }}
                  className="min-h-[36px] px-4 rounded-lg bg-[#00D68F] text-[#050607] text-xs font-semibold"
                >
                  Save Preset
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL CONTROLS + PREVIEW SPLIT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
          {(mode === 'photo-resize' || mode === 'signature-resize') && (
            <>
              <h3 className="text-sm font-semibold text-[#F5F7F7]">
                {mode === 'signature-resize'
                  ? 'Signature Crop, White Matte & KB Settings'
                  : 'All-in-One: Crop, Size, KB & Name/Date'}
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Width (px)</label>
                  <input
                    type="number"
                    min={20}
                    max={4000}
                    value={widthPx}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (!Number.isFinite(raw)) return;
                      const w = Math.min(4000, Math.max(10, Math.round(raw)));
                      setWidthPx(w);
                      if (lockAspect && naturalSize) {
                        setHeightPx(
                          Math.min(4000, Math.max(10, Math.round((w * naturalSize.h) / naturalSize.w)))
                        );
                      }
                    }}
                    className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Height (px)</label>
                  <input
                    type="number"
                    min={20}
                    max={4000}
                    value={heightPx}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (!Number.isFinite(raw)) return;
                      const h = Math.min(4000, Math.max(10, Math.round(raw)));
                      setHeightPx(h);
                      if (lockAspect && naturalSize) {
                        setWidthPx(
                          Math.min(4000, Math.max(10, Math.round((h * naturalSize.w) / naturalSize.h)))
                        );
                      }
                    }}
                    className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 text-[#F5F7F7]">
                  <input
                    type="checkbox"
                    checked={lockAspect}
                    onChange={(e) => setLockAspect(e.target.checked)}
                    className="accent-[#00D68F]"
                  />
                  Lock Ratio
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRotateDeg((d) => (d + 90) % 360)}
                    className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#0D1012] border border-white/[0.08] text-xs text-[#F5F7F7] inline-flex items-center gap-1"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-[#00D68F]" />
                    {rotateDeg}°
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlipH((v) => !v)}
                    className={`min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg border text-xs inline-flex items-center gap-1 ${
                      flipH
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#F5F7F7]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    Flip
                  </button>
                </div>
              </div>

              {/* Crop sliders (%) + Quick Aspect */}
              <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[#929B9B]">Crop Frame (%)</p>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCropX(0);
                        setCropY(0);
                        setCropW(100);
                        setCropH(100);
                      }}
                      className="px-2 py-1 rounded-md bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#929B9B] hover:text-[#F5F7F7]"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        applyAspectCrop(35, 45);
                        if (mode === 'photo-resize') {
                          setWidthPx(413);
                          setHeightPx(531);
                        }
                      }}
                      className="px-2 py-1 rounded-md bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#00D68F]"
                    >
                      Passport
                    </button>
                    <button
                      type="button"
                      onClick={() => applyAspectCrop(1, 1)}
                      className="px-2 py-1 rounded-md bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#438BFF]"
                    >
                      1:1
                    </button>
                    <button
                      type="button"
                      onClick={() => applyAspectCrop(7, 3)}
                      className="px-2 py-1 rounded-md bg-[#0D1012] border border-white/[0.08] text-[11px] text-[#929B9B] hover:text-[#F5F7F7]"
                    >
                      7:3
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <label className="space-y-1 text-[#929B9B]">
                    <span>Left: {cropX}%</span>
                    <input type="range" min={0} max={70} value={cropX} onChange={(e) => setCropX(Number(e.target.value))} className="w-full accent-[#00D68F]" />
                  </label>
                  <label className="space-y-1 text-[#929B9B]">
                    <span>Top: {cropY}%</span>
                    <input type="range" min={0} max={70} value={cropY} onChange={(e) => setCropY(Number(e.target.value))} className="w-full accent-[#00D68F]" />
                  </label>
                  <label className="space-y-1 text-[#929B9B]">
                    <span>Width: {cropW}%</span>
                    <input type="range" min={20} max={100} value={cropW} onChange={(e) => setCropW(Number(e.target.value))} className="w-full accent-[#00D68F]" />
                  </label>
                  <label className="space-y-1 text-[#929B9B]">
                    <span>Height: {cropH}%</span>
                    <input type="range" min={20} max={100} value={cropH} onChange={(e) => setCropH(Number(e.target.value))} className="w-full accent-[#00D68F]" />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
                <div>
                  <label className="block text-xs text-[#929B9B] mb-1">Output Format</label>
                  <select
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value as 'JPG' | 'JPEG' | 'PNG')}
                    className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs text-[#F5F7F7]"
                  >
                    <option value="JPG">JPG (.jpg)</option>
                    <option value="JPEG">JPEG (.jpeg)</option>
                    <option value="PNG">PNG (.png)</option>
                  </select>
                </div>
                {(mode === 'signature-resize' || (mode === 'photo-resize' && enableInlineCompress && outputFormat !== 'PNG')) ? (
                  <div>
                    <label className="block text-xs text-[#929B9B] mb-1">Target Max KB</label>
                    <input
                      type="number"
                      min={5}
                      max={5000}
                      value={targetKb}
                      onChange={(e) => setTargetKb(Math.max(5, Number(e.target.value)))}
                      className="w-full min-h-[38px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-xs font-mono text-[#F5F7F7]"
                    />
                  </div>
                ) : (
                  <label className="flex items-center gap-2 text-xs text-[#F5F7F7] self-end pb-2">
                    <input
                      type="checkbox"
                      checked={whiteBg}
                      onChange={(e) => setWhiteBg(e.target.checked)}
                      className="accent-[#00D68F]"
                    />
                    White BG
                  </label>
                )}
              </div>

              {mode === 'photo-resize' && outputFormat !== 'PNG' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label className="inline-flex items-center gap-2 text-[#F5F7F7]">
                      <input
                        type="checkbox"
                        checked={enableInlineCompress}
                        onChange={(e) => setEnableInlineCompress(e.target.checked)}
                        className="accent-[#00D68F]"
                      />
                      Compress to Target KB
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[#929B9B]">
                      <input
                        type="checkbox"
                        checked={whiteBg}
                        onChange={(e) => setWhiteBg(e.target.checked)}
                        className="accent-[#00D68F]"
                      />
                      White BG
                    </label>
                  </div>
                  {enableInlineCompress && (
                    <div className="flex flex-wrap gap-1.5">
                      {[20, 30, 50, 100, 200].map((kb) => (
                        <button
                          key={kb}
                          type="button"
                          onClick={() => setTargetKb(kb)}
                          className={`min-h-[40px] sm:min-h-[30px] px-2.5 rounded-lg text-[11px] font-mono border ${
                            targetKb === kb
                              ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                              : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                          }`}
                        >
                          {kb} KB
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {mode === 'photo-resize' && (
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <label className="inline-flex items-center gap-2 text-xs text-[#F5F7F7]">
                    <input
                      type="checkbox"
                      checked={addNameDate}
                      onChange={(e) => setAddNameDate(e.target.checked)}
                      className="accent-[#00D68F]"
                    />
                    Add Name &amp; Date Strip (Govt Exam Photo)
                  </label>
                  {addNameDate && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={stripName}
                        onChange={(e) => setStripName(e.target.value)}
                        placeholder="Full Name (e.g. RAHUL KUMAR)"
                        className="min-h-[36px] rounded-lg bg-[#0D1012] border border-white/[0.08] px-2.5 text-xs text-[#F5F7F7]"
                      />
                      <input
                        type="text"
                        value={stripDate}
                        onChange={(e) => setStripDate(e.target.value)}
                        placeholder="DOP: DD-MM-YYYY"
                        className="min-h-[36px] rounded-lg bg-[#0D1012] border border-white/[0.08] px-2.5 text-xs font-mono text-[#F5F7F7]"
                      />
                    </div>
                  )}
                </div>
              )}

              {mode === 'photo-resize' && (
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-[#F5F7F7]">
                      <input
                        type="checkbox"
                        checked={applyInlineEnhance}
                        onChange={(e) => {
                          setApplyInlineEnhance(e.target.checked);
                          if (e.target.checked) setShowQuickEnhance(true);
                        }}
                        className="accent-[#00D68F]"
                      />
                      Apply Light &amp; Clarity Boost
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickEnhance((v) => !v)}
                      className="text-[11px] text-[#438BFF] inline-flex items-center gap-1"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      {showQuickEnhance ? 'Hide' : 'Tune'}
                    </button>
                  </div>
                  {showQuickEnhance && (
                    <div className="grid grid-cols-1 gap-2 text-[11px]">
                      {(
                        [
                          { key: 'brightness', label: 'Brightness', min: -40, max: 40 },
                          { key: 'contrast', label: 'Contrast', min: -40, max: 40 },
                          { key: 'sharpness', label: 'Sharpness', min: 0, max: 100 },
                        ] as const
                      ).map((ctrl) => (
                        <label key={ctrl.key} className="space-y-0.5 text-[#929B9B]">
                          <span className="flex justify-between">
                            <span>{ctrl.label}</span>
                            <span className="font-mono text-[#F5F7F7]">{enhance[ctrl.key]}</span>
                          </span>
                          <input
                            type="range"
                            min={ctrl.min}
                            max={ctrl.max}
                            value={enhance[ctrl.key]}
                            onChange={(e) =>
                              setEnhance({ ...enhance, [ctrl.key]: Number(e.target.value) })
                            }
                            className="w-full accent-[#00D68F]"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {mode === 'signature-resize' && (
                <label className="flex items-center gap-2 text-xs text-[#F5F7F7]">
                  <input
                    type="checkbox"
                    checked={whiteBg}
                    onChange={(e) => setWhiteBg(e.target.checked)}
                    className="accent-[#00D68F]"
                  />
                  Apply Solid White Background Behind Signature
                </label>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleRunResizeOrSignature}
                className="w-full min-h-[44px] rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-50"
              >
                {busy
                  ? 'Processing...'
                  : mode === 'photo-resize'
                  ? 'Process All & Preview'
                  : 'Generate Preview'}
              </button>
            </>
          )}

          {mode === 'photo-compress' && (
            <>
              <h3 className="text-sm font-semibold text-[#F5F7F7]">Target File Size (KB)</h3>
              <div className="flex flex-wrap gap-2">
                {[10, 20, 30, 50, 100, 200].map((kb) => (
                  <button
                    key={kb}
                    type="button"
                    onClick={() => setTargetKb(kb)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-mono border ${
                      targetKb === kb
                        ? 'bg-[#00D68F]/15 border-[#00D68F] text-[#00D68F]'
                        : 'bg-[#0D1012] border-white/[0.08] text-[#929B9B]'
                    }`}
                  >
                    {kb} KB
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs text-[#929B9B] mb-1">Custom Target Size (KB)</label>
                <input
                  type="number"
                  min={5}
                  max={5000}
                  value={targetKb}
                  onChange={(e) => setTargetKb(Math.max(5, Number(e.target.value)))}
                  className="w-full min-h-[40px] rounded-xl bg-[#0D1012] border border-white/[0.08] px-3 text-sm font-mono text-[#F5F7F7]"
                />
              </div>
              <label className="flex items-start gap-2.5 text-xs text-[#929B9B]">
                <input
                  type="checkbox"
                  checked={allowScaleDown}
                  onChange={(e) => setAllowScaleDown(e.target.checked)}
                  className="mt-0.5 accent-[#00D68F]"
                />
                <span>
                  Allow gentle resolution scaling if minimum JPEG quality still exceeds {targetKb} KB.
                </span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRunCompress(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-50"
                >
                  {busy ? 'Compressing...' : `Compress to ${targetKb} KB`}
                </button>
                {compressOutcome && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRunCompress(true)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#438BFF]"
                  >
                    Compress Again
                  </button>
                )}
              </div>

              {compressOutcome && (
                <div className="rounded-xl bg-[#0D1012] border border-white/[0.08] p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#929B9B]">Original Size</span>
                    <span className="font-mono tabular-nums text-[#F5F7F7]">
                      {formatBytesHuman(compressOutcome.originalBytes)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#929B9B]">Compressed Size</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        compressOutcome.meetsTarget ? 'text-[#00D68F]' : 'text-amber-400'
                      }`}
                    >
                      {formatBytesHuman(compressOutcome.compressedBytes)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#929B9B]">Compression</span>
                    <span className="font-mono tabular-nums text-[#F5F7F7]">
                      {compressOutcome.compressionPercent}% saved · Q{Math.round(compressOutcome.qualityUsed * 100)}
                    </span>
                  </div>
                  {compressOutcome.warning && (
                    <div className="pt-2 border-t border-white/[0.06] flex items-start gap-2 text-amber-400">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{compressOutcome.warning}</span>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {mode === 'photo-enhance' && (
            <>
              <h3 className="text-sm font-semibold text-[#F5F7F7]">
                Natural Photometric Enhancements
              </h3>
              <p className="text-xs text-[#929B9B]">
                Adjusts lighting, clarity, and noise only — keeps facial structure and identity untouched.
              </p>
              <div className="space-y-3 text-xs">
                {(
                  [
                    { key: 'brightness', label: 'Brightness', min: -40, max: 40 },
                    { key: 'contrast', label: 'Contrast', min: -40, max: 40 },
                    { key: 'sharpness', label: 'Sharpness', min: 0, max: 100 },
                    { key: 'noiseReduction', label: 'Noise Reduction', min: 0, max: 100 },
                    { key: 'clarity', label: 'Image Clarity', min: 0, max: 100 },
                    { key: 'colorCorrection', label: 'Natural Color Balance', min: -40, max: 40 },
                  ] as const
                ).map((ctrl) => (
                  <div key={ctrl.key} className="space-y-1">
                    <div className="flex justify-between text-[#929B9B]">
                      <span>{ctrl.label}</span>
                      <span className="font-mono tabular-nums text-[#F5F7F7]">
                        {enhance[ctrl.key]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      value={enhance[ctrl.key]}
                      onChange={(e) =>
                        setEnhance({ ...enhance, [ctrl.key]: Number(e.target.value) })
                      }
                      className="w-full accent-[#00D68F]"
                    />
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleRunEnhance}
                className="w-full min-h-[44px] rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold disabled:opacity-50"
              >
                {busy ? 'Enhancing Pixels...' : 'Apply & Preview Enhancement'}
              </button>
            </>
          )}
        </div>

        {/* Live Before/After & Export Pane */}
        <div className="lg:col-span-7 rounded-2xl bg-[#121719] border border-white/[0.08] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#929B9B]">
              {mode === 'photo-enhance' && enhancedResult
                ? showOriginalInCompare
                  ? 'Before (Original)'
                  : 'After (Enhanced)'
                : 'Preview Output'}
            </span>
            {mode === 'photo-enhance' && enhancedResult && (
              <button
                type="button"
                onClick={() => setShowOriginalInCompare(!showOriginalInCompare)}
                className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#438BFF]"
              >
                {showOriginalInCompare ? 'Show Enhanced' : 'Compare Original'}
              </button>
            )}
          </div>

          <div className="rounded-xl bg-[#050607] border border-white/[0.06] min-h-[300px] flex items-center justify-center p-4 overflow-hidden">
            {mode === 'photo-enhance' && enhancedResult ? (
              <img
                src={showOriginalInCompare ? sourcePreviewUrl : enhancedResult.dataUrl}
                alt="Enhanced photo comparison"
                className="max-h-[380px] w-auto object-contain rounded-lg"
              />
            ) : (mode === 'photo-resize' || mode === 'signature-resize') && resizedResult ? (
              <div className="text-center space-y-2">
                <img
                  src={resizedResult.dataUrl}
                  alt="Resized preview"
                  className="max-h-[340px] w-auto object-contain rounded-lg mx-auto border border-white/10"
                />
                <p className="text-[11px] font-mono tabular-nums text-[#00D68F]">
                  {resizedResult.width} × {resizedResult.height} px ·{' '}
                  {formatBytesHuman(resizedResult.blob.size)}
                  {resizedResult.compressed && !resizedResult.compressed.meetsTarget
                    ? ` (Target ${targetKb} KB not met)`
                    : ''}
                </p>
              </div>
            ) : mode === 'photo-compress' && compressOutcome ? (
              <img
                src={compressOutcome.dataUrl}
                alt="Compressed preview"
                className="max-h-[360px] w-auto object-contain rounded-lg"
              />
            ) : sourcePreviewUrl ? (
              <div className="relative inline-block max-w-full">
                <img
                  src={sourcePreviewUrl}
                  alt="Selected source"
                  className="max-h-[360px] w-auto object-contain rounded-lg block"
                />
                {(mode === 'photo-resize' || mode === 'signature-resize') &&
                  (cropX > 0 || cropY > 0 || cropW < 100 || cropH < 100) && (
                    <div
                      className="pointer-events-none absolute border-2 border-[#00D68F] rounded-sm"
                      style={{
                        left: `${cropX}%`,
                        top: `${cropY}%`,
                        width: `${Math.min(100 - cropX, cropW)}%`,
                        height: `${Math.min(100 - cropY, cropH)}%`,
                        boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
                      }}
                    />
                  )}
              </div>
            ) : (
              <p className="text-xs text-[#929B9B]">
                Select an image above to preview and process it locally.
              </p>
            )}
          </div>

          {/* Save & Export Footer */}
          {((mode === 'photo-resize' || mode === 'signature-resize') && resizedResult) ||
          (mode === 'photo-compress' && compressOutcome) ||
          (mode === 'photo-enhance' && enhancedResult) ? (
            <div className="flex flex-wrap gap-2 justify-end">
              {(() => {
                const activeBlob =
                  mode === 'photo-compress'
                    ? compressOutcome!.blob
                    : mode === 'photo-enhance'
                    ? enhancedResult!.blob
                    : resizedResult!.blob;
                const ext: 'jpg' | 'jpeg' | 'png' =
                  mode === 'photo-resize' && resizedResult?.mime === 'image/png'
                    ? 'png'
                    : outputFormat === 'JPEG'
                    ? 'jpeg'
                    : 'jpg';
                const cat: JobDocumentCategory =
                  mode === 'signature-resize' ? 'Signature' : 'Photograph';
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => saveOutputLocally(activeBlob, ext, cat, false)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Save {ext.toUpperCase()} Locally
                    </button>
                    <button
                      type="button"
                      onClick={() => saveOutputLocally(activeBlob, ext, cat, true)}
                      className="min-h-[40px] px-4 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#438BFF] inline-flex items-center gap-1.5"
                    >
                      <FolderPlus className="w-3.5 h-3.5" /> Save to Job Docs
                    </button>
                  </>
                );
              })()}
            </div>
          ) : null}
        </div>
      </div>

      {/* Batch Multi-Photo Resize & Compress (offline, applies current target settings) */}
      {(mode === 'photo-resize' || mode === 'photo-compress') && (() => {
        const doneItems = batchItems.filter((it) => it.status === 'done');
        const totalOrig = doneItems.reduce((sum, it) => sum + it.originalBytes, 0);
        const totalOut = doneItems.reduce((sum, it) => sum + (it.outputBytes ?? 0), 0);
        const savedBytes = Math.max(0, totalOrig - totalOut);
        return (
          <div className="rounded-2xl bg-[#121719] border border-white/[0.08] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#00D68F]/10 border border-[#00D68F]/25 flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4 text-[#00D68F]" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#F5F7F7]">
                    Batch {mode === 'photo-compress' ? 'Compress' : 'Resize & Compress'}
                  </h3>
                  <p className="text-xs text-[#929B9B]">
                    {mode === 'photo-compress'
                      ? `Up to 20 photos · Target max ${targetKb} KB · Offline`
                      : `Up to 20 photos · ${widthPx}×${heightPx} px${
                          enableInlineCompress && outputFormat !== 'PNG'
                            ? ` · max ${targetKb} KB`
                            : ''
                        } · ${outputFormat}`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {doneItems.length > 1 && !batchBusy && (
                  <button
                    type="button"
                    onClick={handleDownloadAllBatch}
                    className="min-h-[36px] px-3.5 rounded-xl bg-[#00D68F] text-[#050607] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#00C07F]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download All ({doneItems.length})
                  </button>
                )}
                {batchItems.length > 0 && !batchBusy && (
                  <button
                    type="button"
                    onClick={handleClearBatch}
                    className="min-h-[36px] px-3 rounded-xl bg-[#0D1012] border border-white/[0.1] text-xs font-medium text-[#929B9B] hover:text-[#F5F7F7]"
                  >
                    Clear
                  </button>
                )}
                <label className="cursor-pointer min-h-[36px] px-3.5 rounded-xl bg-[#0D1012] border border-[#00D68F]/40 text-xs font-semibold text-[#00D68F] hover:bg-[#00D68F]/10 inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  {batchBusy ? `Processing ${batchDoneCount}/${batchItems.length}...` : 'Select Multiple Photos'}
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    disabled={batchBusy}
                    onChange={handleBatchSelectImages}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {batchItems.length > 0 && (
              <div className="space-y-2.5">
                {doneItems.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0D1012] border border-white/[0.06] px-3 py-2 text-xs">
                    <span className="text-[#929B9B]">
                      Processed{' '}
                      <span className="font-mono tabular-nums text-[#F5F7F7] font-medium">
                        {doneItems.length}/{batchItems.length}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-[#00D68F] font-medium">
                      {formatBytesHuman(totalOrig)} → {formatBytesHuman(totalOut)} (Saved{' '}
                      {formatBytesHuman(savedBytes)})
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {batchItems.map((item) => {
                    const deltaPct =
                      item.status === 'done' && item.outputBytes !== undefined && item.originalBytes > 0
                        ? Math.round(((item.originalBytes - item.outputBytes) / item.originalBytes) * 100)
                        : null;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl bg-[#0D1012] border border-white/[0.06] p-2.5 flex items-center gap-3"
                      >
                        <div className="w-11 h-11 rounded-lg bg-[#050607] border border-white/[0.06] overflow-hidden flex items-center justify-center shrink-0">
                          {item.previewUrl ? (
                            <img
                              src={item.previewUrl}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Layers className="w-4 h-4 text-[#929B9B]/60" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[#F5F7F7] truncate">{item.name}</p>
                          {item.status === 'done' && item.outputBytes !== undefined ? (
                            <p className="text-[11px] font-mono tabular-nums text-[#929B9B] truncate">
                              {formatBytesHuman(item.originalBytes)} →{' '}
                              <span className="text-[#00D68F]">
                                {formatBytesHuman(item.outputBytes)}
                              </span>
                              {deltaPct !== null && deltaPct > 0 ? ` (-${deltaPct}%)` : ''}
                              {item.meetsTarget === false ? ' · Over KB' : ''}
                            </p>
                          ) : item.status === 'error' ? (
                            <p className="text-[11px] text-red-400 truncate">
                              {item.error || 'Error processing file'}
                            </p>
                          ) : (
                            <p className="text-[11px] text-[#929B9B]">
                              {item.status === 'processing' ? 'Processing...' : 'Queued'}
                            </p>
                          )}
                        </div>
                        {item.status === 'done' && item.outputBlob && (
                          <button
                            type="button"
                            onClick={() => handleDownloadBatchItem(item)}
                            className="shrink-0 min-h-[40px] sm:min-h-[34px] px-2.5 rounded-lg bg-[#121719] border border-white/[0.1] text-xs font-medium text-[#F5F7F7] hover:border-[#00D68F]/50 inline-flex items-center gap-1"
                            aria-label={`Download ${item.name}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
