"use client";

import { useEffect, useState } from "react";
import { Package, FileText } from "lucide-react";

interface OrderPlacedSplashProps {
  variant: "parcel" | "print";
  onDone?: () => void;
}

export function OrderPlacedSplash({ variant, onDone }: OrderPlacedSplashProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setVisible(false);
      onDone?.();
      return;
    }

    const timer = setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, 1600);

    return () => clearTimeout(timer);
  }, [onDone]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/95 backdrop-blur-sm"
      style={{ animation: "orderSplashFade 1.6s ease-out forwards" }}
    >
      <style>{`
        @keyframes orderSplashFade {
          0%, 78% {
            opacity: 1;
          }
          100% {
            opacity: 0;
          }
        }
        @keyframes parcelTravel {
          0% {
            transform: translateX(-42vw);
            opacity: 0;
          }
          20% {
            opacity: 1;
          }
          80% {
            opacity: 1;
          }
          100% {
            transform: translateX(42vw);
            opacity: 0;
          }
        }
        @keyframes sheetFanLeft {
          0% {
            transform: rotate(0deg) translateX(0);
          }
          100% {
            transform: rotate(-16deg) translate(-18px, -6px);
          }
        }
        @keyframes sheetFanRight {
          0% {
            transform: rotate(0deg) translateX(0);
          }
          100% {
            transform: rotate(16deg) translate(18px, -6px);
          }
        }
        @keyframes sheetFanCenter {
          0% {
            transform: translateY(0);
          }
          100% {
            transform: translateY(-10px);
          }
        }
      `}</style>

      {variant === "parcel" ? (
        <div className="flex flex-col items-center gap-5">
          <div className="relative w-64 h-20 flex items-center justify-center overflow-hidden">
            <div
              className="flex items-center gap-2"
              style={{ animation: "parcelTravel 1.3s ease-in-out forwards" }}
            >
              <div className="flex flex-col gap-1.5 items-end">
                <span className="w-8 h-0.5 rounded-full bg-brand-teal/70" />
                <span className="w-12 h-0.5 rounded-full bg-brand-teal" />
                <span className="w-6 h-0.5 rounded-full bg-brand-teal/50" />
              </div>
              <div className="w-14 h-14 rounded-2xl border-2 border-brand-teal bg-brand-teal/10 flex items-center justify-center text-brand-teal shadow-sm">
                <Package className="w-7 h-7" />
              </div>
            </div>
          </div>
          <p className="text-xl font-bold text-slate-900">Parcel booked</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5">
          <div className="relative w-28 h-24 flex items-center justify-center">
            <div
              className="absolute w-14 h-16 rounded-xl border-2 border-slate-300 bg-slate-50 shadow-sm"
              style={{ animation: "sheetFanLeft 0.7s ease-out forwards" }}
            />
            <div
              className="absolute w-14 h-16 rounded-xl border-2 border-slate-300 bg-slate-50 shadow-sm"
              style={{ animation: "sheetFanRight 0.7s ease-out forwards" }}
            />
            <div
              className="relative z-10 w-14 h-16 rounded-xl border-2 border-brand-teal bg-white flex items-center justify-center text-brand-teal shadow-md"
              style={{ animation: "sheetFanCenter 0.7s ease-out forwards" }}
            >
              <FileText className="w-7 h-7" />
            </div>
          </div>
          <p className="text-xl font-bold text-slate-900">Print order placed</p>
        </div>
      )}
    </div>
  );
}
