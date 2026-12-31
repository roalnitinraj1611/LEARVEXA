import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Flashlight,
  FlashlightOff,
  Grid,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
  AlertTriangle,
} from 'lucide-react';
import { fileToNormalizedDataUrl } from './imageProcessing';

interface CameraCaptureModalProps {
  onClose: () => void;
  onComplete: (capturedDataUrls: string[]) => void;
  initialCount?: number;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  onClose,
  onComplete,
  initialCount = 0,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const startSeqRef = useRef(0);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [cameraState, setCameraState] = useState<
    'requesting' | 'ready' | 'denied' | 'unavailable' | 'error'
  >('requesting');
  const [errorMessage, setErrorMessage] = useState('');
  const [flashEffect, setFlashEffect] = useState(false);

  // Temporary review of just-snapped shot (for Clear Capture & Retake UX)
  const [pendingShot, setPendingShot] = useState<string | null>(null);
  const [capturedShots, setCapturedShots] = useState<string[]>([]);
  const [busyImport, setBusyImport] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // ignore
      }
    }
    if (mountedRef.current) {
      setTorchOn(false);
      setTorchSupported(false);
    }
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      const seq = ++startSeqRef.current;
      stopStream();
      setCameraState('requesting');
      setErrorMessage('');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('unavailable');
        setErrorMessage(
          'Live camera is not available in this browser or context. You can still import photos from your gallery.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        // If modal unmounted or a newer startCamera() call superseded this one, release immediately
        if (!mountedRef.current || seq !== startSeqRef.current) {
          for (const track of stream.getTracks()) {
            try {
              track.stop();
            } catch {
              // ignore
            }
          }
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        if (!mountedRef.current || seq !== startSeqRef.current) return;

        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps = track.getCapabilities() as { torch?: boolean };
          setTorchSupported(Boolean(caps?.torch));
        }

        setCameraState('ready');
      } catch (err) {
        if (!mountedRef.current || seq !== startSeqRef.current) return;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraState('denied');
          setErrorMessage(
            'Camera permission was denied. Allow camera access in your browser settings, or use Import from Gallery below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraState('unavailable');
          setErrorMessage(
            'No camera was detected on this device. Use Import from Gallery to scan photos.'
          );
        } else if (name === 'NotReadableError') {
          setCameraState('error');
          setErrorMessage(
            'Camera is currently being used by another app. Close it and tap Retry.'
          );
        } else {
          setCameraState('error');
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Could not start the camera stream. Try again or import from gallery.'
          );
        }
      }
    },
    [stopStream]
  );

  useEffect(() => {
    mountedRef.current = true;
    void startCamera(facingMode);
    return () => {
      mountedRef.current = false;
      startSeqRef.current += 1;
      stopStream();
    };
  }, [facingMode, startCamera, stopStream]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setErrorMessage('Flashlight could not be toggled on this device.');
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setErrorMessage('Camera frame is not ready yet. Wait a moment and try again.');
      return;
    }
    const maxDim = 2200;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setErrorMessage('Could not capture frame from camera.');
      return;
    }
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setFlashEffect(true);
    setTimeout(() => setFlashEffect(false), 180);
    setPendingShot(dataUrl);
  };

  const handleKeepShot = () => {
    if (!pendingShot) return;
    setCapturedShots((prev) => [...prev, pendingShot]);
    setPendingShot(null);
  };

  const handleRetakeShot = () => {
    setPendingShot(null);
  };

  const handleGalleryPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setBusyImport(true);
    setErrorMessage('');
    try {
      const imported: string[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const norm = await fileToNormalizedDataUrl(file, 2200, 0.92);
        imported.push(norm.dataUrl);
      }
      if (imported.length === 0) {
        setErrorMessage('Please select valid image files (JPG, PNG, WebP).');
      } else {
        setCapturedShots((prev) => [...prev, ...imported]);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to import selected gallery photo.'
      );
    } finally {
      setBusyImport(false);
      e.target.value = '';
    }
  };

  const handleFinish = () => {
    const finalShots = pendingShot ? [...capturedShots, pendingShot] : capturedShots;
    if (finalShots.length === 0) {
      onClose();
      return;
    }
    stopStream();
    onComplete(finalShots);
  };

  const totalBadgeCount = initialCount + capturedShots.length + (pendingShot ? 1 : 0);

  return (
    <div className="fixed inset-0 h-[100dvh] z-[80] bg-black flex flex-col select-none">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] bg-black/80 border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onClose();
          }}
          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-white/90 hover:bg-white/10 transition-colors"
          aria-label="Close camera"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white">Document Camera</span>
          {totalBadgeCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#00D68F]/20 text-[#00D68F] text-xs font-bold tabular-nums">
              {totalBadgeCount} {totalBadgeCount === 1 ? 'page' : 'pages'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
              showGrid ? 'text-[#00D68F] bg-[#00D68F]/15' : 'text-white/70 hover:bg-white/10'
            }`}
            aria-label="Toggle alignment grid"
            title="Alignment Grid"
          >
            <Grid className="w-4 h-4" />
          </button>
          {torchSupported && (
            <button
              type="button"
              onClick={toggleTorch}
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors ${
                torchOn ? 'text-amber-300 bg-amber-400/20' : 'text-white/70 hover:bg-white/10'
              }`}
              aria-label="Toggle flashlight"
              title="Flashlight"
            >
              {torchOn ? <Flashlight className="w-4 h-4" /> : <FlashlightOff className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Main Viewport */}
      <div className="relative flex-1 overflow-hidden bg-black flex items-center justify-center">
        {/* Live Camera Video */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`w-full h-full object-contain ${pendingShot ? 'hidden' : 'block'}`}
        />

        {/* Subtle shutter flash */}
        {flashEffect && (
          <div className="absolute inset-0 bg-white/80 pointer-events-none transition-opacity" />
        )}

        {/* Guide Grid & Framing Corners */}
        {!pendingShot && cameraState === 'ready' && showGrid && (
          <div className="absolute inset-6 sm:inset-10 pointer-events-none border border-white/20 rounded-xl">
            <div className="w-full h-full grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-white/10" />
              ))}
            </div>
            <div className="absolute -top-0.5 -left-0.5 w-7 h-7 border-t-[3px] border-l-[3px] border-[#00D68F] rounded-tl-lg" />
            <div className="absolute -top-0.5 -right-0.5 w-7 h-7 border-t-[3px] border-r-[3px] border-[#00D68F] rounded-tr-lg" />
            <div className="absolute -bottom-0.5 -left-0.5 w-7 h-7 border-b-[3px] border-l-[3px] border-[#00D68F] rounded-bl-lg" />
            <div className="absolute -bottom-0.5 -right-0.5 w-7 h-7 border-b-[3px] border-r-[3px] border-[#00D68F] rounded-br-lg" />
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/65 text-[11px] text-white/90 whitespace-nowrap">
              Place document flat inside frame
            </div>
          </div>
        )}

        {/* Shot Review Overlay (Retake / Keep) */}
        {pendingShot && (
          <div className="absolute inset-0 bg-black flex flex-col items-center justify-center p-4">
            <img
              src={pendingShot}
              alt="Captured preview"
              className="max-h-full max-w-full object-contain rounded-xl border border-white/15"
            />
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/80 border border-white/15 text-xs text-white font-medium">
              Review scan — auto crop runs after you continue
            </div>
          </div>
        )}

        {/* Loading State */}
        {cameraState === 'requesting' && !pendingShot && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-black/90">
            <RefreshCw className="w-8 h-8 text-[#00D68F] animate-spin" />
            <p className="text-sm text-white/90 font-medium">Requesting camera access…</p>
            <p className="text-xs text-white/60 max-w-xs">
              Camera is used only while scanning. Nothing is uploaded.
            </p>
          </div>
        )}

        {/* Error / Denied / Unavailable State */}
        {['denied', 'unavailable', 'error'].includes(cameraState) && !pendingShot && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center bg-black/95">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-amber-400" />
            </div>
            <div className="space-y-1.5 max-w-sm">
              <h3 className="text-base font-semibold text-white">
                {cameraState === 'denied'
                  ? 'Camera Permission Needed'
                  : cameraState === 'unavailable'
                  ? 'No Camera Available'
                  : 'Camera Error'}
              </h3>
              <p className="text-xs text-white/70 leading-relaxed">{errorMessage}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Camera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex items-center gap-2"
              >
                <ImagePlus className="w-4 h-4" />
                Import from Gallery
              </button>
            </div>
          </div>
        )}

        {/* Non-blocking error toast while camera ready */}
        {cameraState === 'ready' && errorMessage && (
          <div className="absolute top-3 left-3 right-3 px-3 py-2 rounded-xl bg-red-500/90 text-white text-xs font-medium text-center">
            {errorMessage}
          </div>
        )}
      </div>

      {/* Captured Filmstrip */}
      {capturedShots.length > 0 && !pendingShot && (
        <div className="bg-black/90 border-t border-white/10 px-3 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {capturedShots.map((shot, idx) => (
            <div key={idx} className="relative shrink-0 w-12 h-16 rounded-lg overflow-hidden border border-white/20">
              <img src={shot} alt={`Page ${idx + 1}`} className="w-full h-full object-cover" />
              <span className="absolute bottom-0 left-0 right-0 bg-black/75 text-[10px] text-white text-center font-semibold">
                {idx + 1}
              </span>
              <button
                type="button"
                onClick={() => setCapturedShots((prev) => prev.filter((_, i) => i !== idx))}
                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-600/90 text-white flex items-center justify-center"
                aria-label={`Remove page ${idx + 1}`}
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Bottom Controls */}
      <div className="bg-black/95 border-t border-white/10 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
        {pendingShot ? (
          <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
            <button
              type="button"
              onClick={handleRetakeShot}
              className="flex-1 min-h-[48px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Retake
            </button>
            <button
              type="button"
              onClick={handleKeepShot}
              className="flex-1 min-h-[48px] rounded-xl bg-[#438BFF] hover:bg-[#3578eb] text-sm font-semibold text-white flex items-center justify-center gap-2"
            >
              <Camera className="w-4 h-4" />
              Keep &amp; Scan More
            </button>
            <button
              type="button"
              onClick={handleFinish}
              className="flex-1 min-h-[48px] rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-sm font-bold text-black flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              Done ({capturedShots.length + 1})
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
            {/* Gallery Import */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busyImport}
              className="min-h-[48px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex flex-col items-center justify-center gap-0.5 disabled:opacity-50"
            >
              <ImagePlus className="w-5 h-5" />
              <span>{busyImport ? 'Loading…' : 'Gallery'}</span>
            </button>

            {/* Primary Shutter */}
            <button
              type="button"
              onClick={handleCapture}
              disabled={cameraState !== 'ready'}
              className="w-[70px] h-[70px] rounded-full border-4 border-white p-1.5 flex items-center justify-center disabled:opacity-35 active:scale-95 transition-transform"
              aria-label="Capture document photo"
            >
              <div className="w-full h-full rounded-full bg-[#00D68F] flex items-center justify-center">
                <Camera className="w-6 h-6 text-black" />
              </div>
            </button>

            {/* Done or Switch Camera */}
            {capturedShots.length > 0 ? (
              <button
                type="button"
                onClick={handleFinish}
                className="min-h-[48px] px-4 rounded-xl bg-[#00D68F] hover:bg-[#00bf7f] text-xs font-bold text-black flex flex-col items-center justify-center gap-0.5"
              >
                <Check className="w-5 h-5" />
                <span>Done ({capturedShots.length})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                }
                className="min-h-[48px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex flex-col items-center justify-center gap-0.5"
                aria-label="Switch camera"
              >
                <RefreshCw className="w-5 h-5" />
                <span>Flip</span>
              </button>
            )}
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleGalleryPick}
        className="hidden"
      />
    </div>
  );
};
