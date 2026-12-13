"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, AlertCircle, Loader2, MapPin, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PRINT_ZONES } from "@/lib/print/zones";

const supabase = createClient();

export default function PartnerRegisterPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [selectedZones, setSelectedZones] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          router.replace("/login");
          return;
        }

        const [{ data: partnerRow }, { data: profileRow }] = await Promise.all([
          supabase
            .from("partner_profiles")
            .select("user_id")
            .eq("user_id", user.id)
            .maybeSingle(),
          supabase
            .from("profiles")
            .select("phone")
            .eq("id", user.id)
            .maybeSingle(),
        ]);

        if (!mounted) return;

        if (partnerRow) {
          router.replace("/partner");
          return;
        }

        if (typeof profileRow?.phone === "string" && profileRow.phone) {
          setPhone(profileRow.phone.replace(/\D/g, "").slice(-10));
        }
      } catch {
        // Keep form ready
      } finally {
        if (mounted) setLoading(false);
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [router]);

  const toggleZone = (zone: string) => {
    setSelectedZones((prev) =>
      prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedPhone = phone.replace(/\D/g, "");
    if (!/^[6-9][0-9]{9}$/.test(cleanedPhone)) {
      setError("Enter a valid 10-digit mobile number starting with 6-9.");
      return;
    }

    setSubmitting(true);
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { error: phoneError } = await supabase
        .from("profiles")
        .update({ phone: cleanedPhone })
        .eq("id", user.id);

      if (phoneError) {
        console.error("profiles phone update error:", phoneError.code, phoneError.message);
        throw new Error(
          phoneError.code ? `[${phoneError.code}] ${phoneError.message}` : phoneError.message
        );
      }

      const payload = {
        user_id: user.id,
        is_approved: true,
        is_online: false,
        zones: selectedZones,
      };
      console.log("partner_profiles upsert payload:", payload);

      const { data: partnerRow, error: upsertError } = await supabase
        .from("partner_profiles")
        .upsert(payload, { onConflict: "user_id" })
        .select("user_id, is_approved, is_online, radius_km, created_at, updated_at, zones")
        .single();

      if (upsertError || !partnerRow) {
        if (upsertError) {
          console.error(
            "partner_profiles upsert error:",
            upsertError.code,
            upsertError.message,
            upsertError
          );
          throw new Error(
            upsertError.code
              ? `[${upsertError.code}] ${upsertError.message}`
              : upsertError.message
          );
        }
        throw new Error("Could not register as partner.");
      }

      router.push("/partner");
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not register as partner."
      );
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[50vh] px-4">
        <Loader2 className="w-7 h-7 animate-spin text-brand-teal" />
      </div>
    );
  }

  return (
    <div
      className="flex-1 flex flex-col px-4 py-6 max-w-xl mx-auto w-full"
      style={{
        paddingTop: "calc(1.5rem + env(safe-area-inset-top, 0px))",
        paddingBottom: "calc(6rem + env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="mb-4">
        <Link
          href="/partner"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-teal min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </Link>
      </div>

      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Become a Partner
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Deliver printouts and campus parcels between classes and earn on your schedule.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <p className="text-sm text-rose-700">{error}</p>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5"
      >
        <div>
          <label
            htmlFor="partner-phone"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            Mobile number
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              id="partner-phone"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
              placeholder="10-digit mobile number"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-base min-h-[44px]"
            />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Shown to customers only while an active delivery is in progress.
          </p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5">
            Preferred campus zones{" "}
            <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {PRINT_ZONES.map((zone) => {
              const selected = selectedZones.includes(zone);
              return (
                <button
                  key={zone}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleZone(zone)}
                  className={`rq-opt px-3 py-2 text-xs font-medium min-h-[44px] inline-flex items-center gap-1.5 ${
                    selected ? "rq-opt-on" : ""
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{zone}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="rq-cta w-full min-h-[44px] px-4 py-3 rounded-xl text-base font-bold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Setting up partner account...</span>
            </>
          ) : (
            <span>Complete registration</span>
          )}
        </button>
      </form>
    </div>
  );
}
