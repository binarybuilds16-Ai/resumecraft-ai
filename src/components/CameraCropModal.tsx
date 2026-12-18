import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Crop, RotateCw, Upload, X } from 'lucide-react';
import { Button, Dialog } from './ui/Primitives';

interface CameraCropModalProps {
  open: boolean;
  onClose: () => void;
  onCaptureFile: (file: File) => void;
}

export const CameraCropModal: React.FC<CameraCropModalProps> = ({
  open,
  onClose,
  onCaptureFile,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [cropMarginPct, setCropMarginPct] = useState(0); // 0..25% trim from each edge

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedUrl(null);
      setRotation(0);
      setCropMarginPct(0);
      setCameraError(null);
      return;
    }

    if (capturedUrl) {
      stopStream();
      return;
    }

    let cancelled = false;
    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Live camera preview is unavailable in this browser. Use the photo picker below to capture or select an image.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        setCameraError('Could not access the camera. Check permissions or capture a document photo using the button below.');
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, capturedUrl]);

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    setCapturedUrl(canvas.toDataURL('image/jpeg', 0.92));
    setRotation(0);
    setCropMarginPct(0);
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedUrl(reader.result);
        setRotation(0);
        setCropMarginPct(0);
        setCameraError(null);
      }
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  };

  const handleConfirm = async () => {
    if (!capturedUrl) return;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = capturedUrl;
    });

    // Apply trim/crop margin on source image
    const marginX = Math.round((img.naturalWidth * cropMarginPct) / 100);
    const marginY = Math.round((img.naturalHeight * cropMarginPct) / 100);
    const sx = marginX;
    const sy = marginY;
    const sw = Math.max(40, img.naturalWidth - marginX * 2);
    const sh = Math.max(40, img.naturalHeight - marginY * 2);

    const swap = rotation === 90 || rotation === 270;
    const canvas = document.createElement('canvas');
    canvas.width = swap ? sh : sw;
    canvas.height = swap ? sw : sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
    );
    if (!blob) return;

    const file = new File([blob], `scanned-document-${Date.now()}.jpg`, { type: 'image/jpeg' });
    onCaptureFile(file);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={capturedUrl ? 'Adjust document scan' : 'Scan document with camera'}
      description={
        capturedUrl
          ? 'Rotate or trim edges before running English OCR text extraction.'
          : 'Position your printed resume, certificate, or transcript clearly in frame.'
      }
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        {!capturedUrl ? (
          <>
            <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[#0F172A]">
              {cameraError ? (
                <div className="flex min-h-[240px] flex-col items-center justify-center p-6 text-center text-sm text-slate-300">
                  <Camera className="mb-2 h-8 w-8 text-slate-400" />
                  <p className="max-w-sm">{cameraError}</p>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="max-h-[340px] w-full object-cover"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                ref={fallbackInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleFallbackFile}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fallbackInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                Choose / Capture Photo
              </Button>
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!cameraReady}
                  onClick={handleTakePhoto}
                >
                  <Camera className="h-4 w-4" />
                  Capture
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="relative flex max-h-[340px] items-center justify-center overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] p-4">
              <div className="relative inline-block overflow-hidden rounded-lg">
                <img
                  src={capturedUrl}
                  alt="Captured document preview"
                  className="max-h-[300px] max-w-full object-contain transition-transform duration-150"
                  style={{ transform: `rotate(${rotation}deg)` }}
                />
                {cropMarginPct > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute border-2 border-dashed border-[var(--accent)] bg-transparent shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]"
                    style={{
                      inset: `${cropMarginPct}%`,
                    }}
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setRotation((r) => (r + 90) % 360)}
              >
                <RotateCw className="h-4 w-4" />
                Rotate 90°
              </Button>

              <label className="flex flex-1 items-center gap-2.5 text-xs text-[var(--muted)]">
                <Crop className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span className="shrink-0">Trim edges</span>
                <input
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={cropMarginPct}
                  onChange={(e) => setCropMarginPct(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
                <span className="w-8 text-right font-mono tabular-nums">{cropMarginPct}%</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCapturedUrl(null);
                  setRotation(0);
                  setCropMarginPct(0);
                }}
              >
                <X className="h-4 w-4" />
                Retake
              </Button>
              <Button type="button" size="sm" onClick={() => void handleConfirm()}>
                <Check className="h-4 w-4" />
                Use &amp; Scan Text
              </Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
};
