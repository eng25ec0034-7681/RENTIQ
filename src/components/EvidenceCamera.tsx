"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Camera, RotateCcw, X } from "lucide-react";

interface EvidenceCameraProps {
  onCapture: (file: File, previewUrl: string) => void;
  onCancel: () => void;
}

const MAX_BYTES = 400 * 1024;
const MAX_LONG_EDGE = 1280;

async function canvasToCompressedJpeg(
  canvas: HTMLCanvasElement
): Promise<{ file: File; size: number } | null> {
  const qualities = [0.7, 0.55, 0.4, 0.25];
  for (const q of qualities) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", q)
    );
    if (blob && (blob.size <= MAX_BYTES || q === qualities[qualities.length - 1])) {
      return {
        file: new File([blob], "evidence.jpg", { type: "image/jpeg" }),
        size: blob.size,
      };
    }
  }
  return null;
}

export function EvidenceCamera({ onCapture, onCancel }: EvidenceCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);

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
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setPermissionDenied(true);
    }
  }, []);

  useEffect(() => {
    startCamera();
    return () => {
      stopStream();
    };
  }, [startCamera, stopStream]);

  const handleShutter = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const longEdge = Math.max(video.videoWidth, video.videoHeight);
    const scale = Math.min(1, MAX_LONG_EDGE / longEdge);
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);

    const result = await canvasToCompressedJpeg(canvas);
    if (!result) return;

    setFileSize(result.size);
    const url = URL.createObjectURL(result.file);
    setCapturedPreview(url);
    stopStream();
    onCapture(result.file, url);
  };

  const handleRetake = () => {
    setCapturedPreview(null);
    setFileSize(null);
    startCamera();
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-900 border border-slate-700">
        {capturedPreview ? (
          <img
            src={capturedPreview}
            alt="Evidence preview"
            className="w-full h-full object-cover"
          />
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover"
          />
        )}

        {permissionDenied && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/90">
            <p className="text-xs text-red-400 text-center px-4">
              Camera access denied. Please allow camera access to take photos.
            </p>
          </div>
        )}
      </div>

      {fileSize !== null && (
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">File size:</span>
          <span className={fileSize > MAX_BYTES ? "text-amber-400 font-semibold" : "text-emerald-400 font-semibold"}>
            {formatSize(fileSize)}
            {fileSize > MAX_BYTES && " (large)"}
          </span>
        </div>
      )}

      <div className="flex gap-2">
        {capturedPreview ? (
          <>
            <button
              type="button"
              onClick={handleRetake}
              className="flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px]"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handleShutter}
              disabled={!cameraActive}
              className="flex-1 py-2.5 rounded-xl bg-brand-teal text-slate-950 font-bold text-xs hover:bg-brand-teal-light disabled:opacity-40 flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px]"
            >
              <Camera className="w-3.5 h-3.5" />
              Capture
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px]"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  );
}
