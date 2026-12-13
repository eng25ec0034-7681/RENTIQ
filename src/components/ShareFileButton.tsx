"use client";

import { useState } from "react";
import { Loader2, Share2 } from "lucide-react";

interface ShareFileButtonProps {
  filePath: string;
  orderId?: string;
  jobId?: string;
  label?: string;
  className?: string;
}

export function ShareFileButton({
  filePath,
  orderId,
  jobId,
  label = "Share",
  className = "",
}: ShareFileButtonProps) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openWhatsAppFallback = (url: string) => {
    const waUrl = `https://wa.me/?text=${encodeURIComponent(url)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    setError(null);

    try {
      const res = await fetch("/api/share/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filePath, orderId, jobId }),
      });

      const data = await res.json();
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Could not create share link.");
      }

      const shareUrl = String(data.url);

      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: "Print Document",
            text: "Uploaded print document",
            url: shareUrl,
          });
          return;
        } catch (err: unknown) {
          if (err instanceof Error && err.name === "AbortError") {
            return;
          }
          // Fall back to WhatsApp if Web Share fails
        }
      }

      openWhatsAppFallback(shareUrl);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to share file.";
      setError(msg);
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="inline-flex flex-col items-stretch">
      <button
        type="button"
        onClick={handleShare}
        disabled={sharing}
        className={`min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50 ${className}`}
      >
        {sharing ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-brand-teal" />
            <span>Sharing...</span>
          </>
        ) : (
          <>
            <Share2 className="w-4 h-4 text-brand-teal" />
            <span>{label}</span>
          </>
        )}
      </button>
      {error && <p className="text-xs text-rose-500 mt-1">{error}</p>}
    </div>
  );
}
