"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Camera, RotateCcw } from "lucide-react";

interface SelfieCaptureProps {
  initialPreview?: string | null;
  onCapture: (file: File, previewUrl: string) => void;
  onPermissionDenied?: () => void;
}

const MAX_BYTES = 400 * 1024;

async function canvasToCompressedJpeg(
  canvas: HTMLCanvasElement
): Promise<File | null> {
  const qualities = [0.85, 0.7, 0.55, 0.4];
  for (const q of qualities) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", q)
    );
    if (blob && (blob.size <= MAX_BYTES || q === qualities[qualities.length - 1])) {
      return new File([blob], "avatar.jpg", { type: "image/jpeg" });
    }
  }
  return null;
}

export function SelfieCapture({
  initialPreview = null,
  onCapture,
  onPermissionDenied,
}: SelfieCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [preview, setPreview] = useState<string | null>(initialPreview);
  const [cameraActive, setCameraActive] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setPermissionDenied(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setPermissionDenied(true);
      onPermissionDenied?.();
    }
  }, [onPermissionDenied]);

  useEffect(() => {
    if (!initialPreview) {
      startCamera();
    }
    return () => {
      stopStream();
    };
  }, [initialPreview, startCamera, stopStream]);

  const handleShutter = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const size = Math.min(video.videoWidth, video.videoHeight, 720);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sx = (video.videoWidth - size) / 2;
    const sy = (video.videoHeight - size) / 2;
    // Draw unmirrored frame
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

    const file = await canvasToCompressedJpeg(canvas);
    if (!file) return;

    const url = URL.createObjectURL(file);
    setPreview(url);
    stopStream();
    onCapture(file, url);
  };

  const handleRetake = () => {
    setPreview(null);
    startCamera();
  };

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="relative w-28 h-28 rounded-full overflow-hidden bg-slate-100 border-2 border-slate-300 flex items-center justify-center shadow-sm">
        {preview ? (
          <img
            src={preview}
            alt="Selfie preview"
            className="w-full h-full object-cover"
          />
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />
        )}
      </div>

      {permissionDenied ? (
        <p className="text-xs text-red-600 text-center font-medium">
          Camera access is required for your profile photo
        </p>
      ) : preview ? (
        <button
          type="button"
          onClick={handleRetake}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Retake selfie
        </button>
      ) : (
        <button
          type="button"
          onClick={handleShutter}
          disabled={!cameraActive}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-teal text-slate-950 text-xs font-semibold hover:opacity-95 disabled:opacity-40 transition-opacity"
        >
          <Camera className="w-3.5 h-3.5" />
          Take selfie
        </button>
      )}
    </div>
  );
}
