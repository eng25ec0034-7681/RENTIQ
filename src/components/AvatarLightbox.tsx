"use client";

import { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";

interface AvatarLightboxProps {
  src: string | null | undefined;
  alt: string;
  children: React.ReactNode;
}

export function AvatarLightbox({ src, alt, children }: AvatarLightboxProps) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [dragY, setDragY] = useState(0);
  const touchStartY = useRef<number | null>(null);
  const pinchStartDist = useRef<number | null>(null);
  const pinchStartScale = useRef<number>(1);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setScale(1);
        setDragY(0);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  if (!src) {
    return <>{children}</>;
  }

  const close = () => {
    setOpen(false);
    setScale(1);
    setDragY(0);
  };

  const getDistance = (touches: React.TouchList) => {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchStartDist.current = getDistance(e.touches);
      pinchStartScale.current = scale;
      touchStartY.current = null;
    } else if (e.touches.length === 1) {
      touchStartY.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDist.current !== null) {
      const dist = getDistance(e.touches);
      const nextScale = Math.min(
        4,
        Math.max(1, pinchStartScale.current * (dist / pinchStartDist.current))
      );
      setScale(nextScale);
    } else if (
      e.touches.length === 1 &&
      touchStartY.current !== null &&
      scale === 1
    ) {
      const delta = e.touches[0].clientY - touchStartY.current;
      if (delta > 0) {
        setDragY(delta);
      }
    }
  };

  const handleTouchEnd = () => {
    pinchStartDist.current = null;
    if (dragY > 80) {
      close();
    } else {
      setDragY(0);
    }
    touchStartY.current = null;
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`View ${alt} full screen`}
        className="inline-flex shrink-0 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal rounded-full"
      >
        {children}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={close}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
            aria-label="Close image"
            className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <img
            src={src}
            alt={alt}
            onClick={(e) => e.stopPropagation()}
            style={{
              transform: `translateY(${dragY}px) scale(${scale})`,
              transition:
                dragY === 0 && scale === 1 ? "transform 150ms ease-out" : "none",
            }}
            className="max-w-full max-h-[85vh] object-contain rounded-lg select-none"
          />
        </div>
      )}
    </>
  );
}
