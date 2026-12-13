"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Plus, Check, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  createSavedAddress,
  fetchSavedAddresses,
  type SavedAddress,
} from "@/lib/supabase/savedAddresses";

interface AddressPickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
}

export function AddressPicker({
  id = "address-picker",
  value,
  onChange,
  placeholder = "e.g. Hostel Block B Room 302",
  minLength = 3,
  maxLength = 200,
  required = true,
}: AddressPickerProps) {
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [useNew, setUseNew] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!mounted) return;
        if (!user) {
          setLoaded(true);
          return;
        }
        setUserId(user.id);
        const rows = await fetchSavedAddresses(supabase, user.id);
        if (!mounted) return;
        setAddresses(rows);
        if (rows.length > 0 && !value.trim()) {
          const def = rows.find((r) => r.is_default) ?? rows[0];
          onChange(def.address);
        }
      } catch {
        // Keep plain text fallback
      } finally {
        if (mounted) setLoaded(true);
      }
    }
    load();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  const handleSaveNew = async () => {
    const trimmed = value.trim();
    if (!userId || trimmed.length < minLength || saving) return;
    setSaving(true);
    setSaveError(null);
    setSavedToast(false);

    const label = newLabel.trim() || "Campus";
    const { data, error } = await createSavedAddress(supabase, {
      user_id: userId,
      label,
      address: trimmed,
      is_default: addresses.length === 0,
    });

    setSaving(false);
    if (error || !data) {
      setSaveError(error || "Could not save address.");
      return;
    }

    setAddresses((prev) => [...prev, data]);
    onChange(data.address);
    setNewLabel("");
    setUseNew(false);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const hasSaved = loaded && addresses.length > 0;
  const showInput = !hasSaved || useNew;

  return (
    <div className="space-y-2.5">
      {hasSaved && (
        <div className="flex flex-wrap gap-2">
          {addresses.map((addr) => {
            const selected = !useNew && value === addr.address;
            return (
              <button
                key={addr.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setUseNew(false);
                  setSaveError(null);
                  onChange(addr.address);
                }}
                className={`rq-opt px-3 py-2 text-left text-xs font-medium min-h-[44px] inline-flex items-center gap-1.5 ${
                  selected ? "rq-opt-on" : ""
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold">{addr.label}</span>
                <span className="text-[11px] opacity-75 truncate max-w-[140px]">
                  · {addr.address}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={useNew}
            onClick={() => {
              setUseNew(true);
              setSaveError(null);
              if (addresses.some((a) => a.address === value)) {
                onChange("");
              }
            }}
            className={`rq-opt px-3 py-2 text-xs font-semibold min-h-[44px] inline-flex items-center gap-1.5 ${
              useNew ? "rq-opt-on" : ""
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Use new address</span>
          </button>
        </div>
      )}

      {showInput && (
        <div className="space-y-2">
          <input
            id={id}
            type="text"
            value={value}
            onChange={(e) => {
              setSaveError(null);
              onChange(e.target.value);
            }}
            placeholder={placeholder}
            minLength={minLength}
            maxLength={maxLength}
            required={required}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-white placeholder-slate-500 text-base text-[16px] focus:outline-none focus:border-[#00E5B0] min-h-[44px]"
            style={{ fontSize: "16px", minHeight: "44px" }}
          />

          {userId && value.trim().length >= minLength && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Label (e.g. Hostel, Lab)"
                maxLength={40}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm min-h-[44px]"
              />
              <button
                type="button"
                onClick={handleSaveNew}
                disabled={saving}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-brand-teal/15 border border-brand-teal/30 text-brand-teal text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save address</span>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {savedToast && (
        <p className="text-xs text-emerald-400 inline-flex items-center gap-1">
          <Check className="w-3.5 h-3.5" />
          <span>Saved to your addresses</span>
        </p>
      )}

      {saveError && <p className="text-xs text-rose-400">{saveError}</p>}
    </div>
  );
}
