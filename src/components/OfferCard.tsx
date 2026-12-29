"use client";

import { Printer, Package, X, Phone, MessageCircle } from "lucide-react";

export interface OfferCardData {
  id: string;
  jobId: string;
  type: "Print" | "Parcel";
  pickupZone?: string | null;
  dropPoint?: string | null;
  totalAmount?: number | null;
  deliveryFee?: number | null;
  customerName?: string | null;
  customerPhone?: string | null;
}

interface OfferCardProps {
  offer: OfferCardData;
  onAccept: () => void;
  onDecline: () => void;
  isWorking?: boolean;
  workingAction?: "accept" | "reject" | null;
  error?: string | null;
}

function formatWaUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}`;
}

export function OfferCard({
  offer,
  onAccept,
  onDecline,
  isWorking = false,
  workingAction = null,
  error = null,
}: OfferCardProps) {
  const amount = offer.totalAmount ?? offer.deliveryFee ?? null;

  return (
    <div className="bg-white rounded-2xl shadow-xl p-4 flex flex-col gap-3 border border-slate-200">
      {/* Top row: Type badge + short job id + circular X close button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {offer.type === "Print" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              <Printer className="w-3.5 h-3.5" />
              Print
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Package className="w-3.5 h-3.5" />
              Parcel
            </span>
          )}
          <span className="text-xs text-slate-400 font-mono truncate">
            #{offer.jobId.slice(0, 8)}
          </span>
        </div>

        <button
          type="button"
          onClick={onDecline}
          disabled={isWorking}
          aria-label="Dismiss offer"
          className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 transition shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Price */}
      {amount != null && (
        <div className="text-3xl font-black text-slate-900">₹{amount}</div>
      )}

      {/* Route block */}
      <div className="relative pl-5 flex flex-col gap-3">
        <div className="absolute left-1.5 top-2 bottom-2 w-px bg-slate-200" />
        <div className="relative">
          <span className="absolute -left-5 top-1.5 w-2.5 h-2.5 rounded-full bg-emerald-600" />
          {offer.pickupZone ? (
            <p className="text-sm text-slate-500 line-clamp-2">
              {offer.pickupZone}
            </p>
          ) : (
            <p className="text-sm text-slate-400">Not specified</p>
          )}
        </div>
        <div className="relative">
          <span className="absolute -left-5 top-1.5 w-0 h-0 border-l-[5px] border-r-[5px] border-t-[7px] border-l-transparent border-r-transparent border-t-slate-900" />
          {offer.dropPoint ? (
            <p className="text-sm text-slate-500 line-clamp-2">
              {offer.dropPoint}
            </p>
          ) : (
            <p className="text-sm text-slate-400">Not specified</p>
          )}
        </div>
      </div>

      {/* Customer name + Call / WhatsApp */}
      {(offer.customerName || offer.customerPhone) && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-700 truncate">
            {offer.customerName || "Customer"}
          </span>
          {offer.customerPhone && (
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={`tel:${offer.customerPhone}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200"
              >
                <Phone className="w-3.5 h-3.5" />
                Call
              </a>
              <a
                href={formatWaUrl(offer.customerPhone)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-rose-600">{error}</p>}

      {/* Accept & Decline */}
      <div className="flex flex-col gap-1.5 mt-1">
        <button
          type="button"
          onClick={onAccept}
          disabled={isWorking}
          className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold py-3.5 transition disabled:opacity-50"
        >
          {isWorking && workingAction === "accept" ? "Accepting..." : "Accept"}
        </button>
        <button
          type="button"
          onClick={onDecline}
          disabled={isWorking}
          className="w-full py-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 transition disabled:opacity-50"
        >
          {isWorking && workingAction === "reject" ? "Declining..." : "Decline"}
        </button>
      </div>
    </div>
  );
}
