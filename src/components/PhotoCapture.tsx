"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Camera, Upload, RotateCcw } from "lucide-react";
import { getRearCameraStream } from "@/lib/camera/rearCamera";

interface PhotoCaptureProps {
  onCapture: (file: File, previewUrl: string) => void;
  disabled?: boolean;
}

const MAX_LONG_EDGE = 1280;
const MAX_BYTES = 400 * 1024;

async function compressCanvasToJpeg(
  canvas: HTMLCanvasElement
): Promise<File | null> {
  const qualities = [0.85, 0.7, 0.55, 0.4];
  for (const q of qualities) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", q)
    );
    if (
      blob &&
      (blob.size <= MAX_BYTES || q === qualities[qualities.length - 1])
    ) {
      return new File([blob], `proof_${Date.now()}.jpg`, {
        type: "image/jpeg",
      });
    }
  }
  return null;
}

async function compressImageFile(file: File): Promise<File | null> {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });

    const scale = Math.min(
      1,
      MAX_LONG_EDGE / Math.max(img.width, img.height)
    );
    const width = Math.round(img.width * scale);
    const height = Math.round(img.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    return await compressCanvasToJpeg(canvas);
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export function PhotoCapture({
  onCapture,
  disabled = false,
}: PhotoCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasMediaDevices =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStream(null);
    setCameraOpen(false);
    setVideoReady(false);
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  useEffect(() => {
    const video = videoRef.current;
    if (!stream || !video) return;

    let cancelled = false;
    video.srcObject = stream;
    video
      .play()
      .then(() => {
        if (cancelled) return;
        const track = stream.getVideoTracks()[0];
        console.log("PhotoCapture video attached:", {
          readyState: video.readyState,
          videoWidth: video.videoWidth,
          trackReadyState: track?.readyState,
        });
        if (video.readyState >= 2) {
          setVideoReady(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? `${err.name}: ${err.message}` : "Play failed"
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [stream]);

  const handleOpenCamera = async () => {
    setError(null);
    setVideoReady(false);
    try {
      const mediaStream = await getRearCameraStream();
      streamRef.current = mediaStream;
      setCameraOpen(true);
      setStream(mediaStream);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to access camera."
      );
      stopStream();
    }
  };

  const handleShutter = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight)
      return;

    const scale = Math.min(
      1,
      MAX_LONG_EDGE / Math.max(video.videoWidth, video.videoHeight)
    );
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const compressed = await compressCanvasToJpeg(canvas);
    stopStream();

    if (compressed) {
      const url = URL.createObjectURL(compressed);
      setPreviewUrl(url);
      onCapture(compressed, url);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const compressed = await compressImageFile(file);
    if (compressed) {
      const url = URL.createObjectURL(compressed);
      setPreviewUrl(url);
      onCapture(compressed, url);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRetake = () => {
    setPreviewUrl(null);
    setError(null);
  };

  return (
    <div className="flex flex-col gap-2 relative">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedData={() => setVideoReady(true)}
        className={
          cameraOpen && !previewUrl
            ? "w-full max-h-56 rounded-lg bg-black object-cover"
            : "opacity-0 pointer-events-none absolute w-px h-px"
        }
      />
      {previewUrl ? (
        <div className="flex items-center gap-3">
          <img
            src={previewUrl}
            alt="Captured proof"
            className="w-16 h-16 rounded-lg object-cover border border-slate-200"
          />
          <button
            type="button"
            onClick={handleRetake}
            disabled={disabled}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retake
          </button>
        </div>
      ) : cameraOpen ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShutter}
              disabled={!videoReady}
              className="flex-1 py-2 rounded-lg bg-brand-teal text-slate-950 text-xs font-semibold disabled:opacity-40"
            >
              Capture
            </button>
            <button
              type="button"
              onClick={stopStream}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            {hasMediaDevices && (
              <button
                type="button"
                onClick={handleOpenCamera}
                disabled={disabled}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-teal text-slate-950 text-xs font-semibold hover:opacity-95 disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                Take photo
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              Choose file
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
          {!hasMediaDevices && (
            <p className="text-[11px] text-slate-500">
              Camera requires HTTPS. Use Choose file instead.
            </p>
          )}
        </div>
      )}

      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
}
