"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock, Loader2, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  SCHEDULE_DAYS_MON_TO_SUN,
  fetchPartnerSchedule,
  normalizeTimeInput,
  savePartnerScheduleRow,
  type PartnerScheduleRow,
} from "@/lib/supabase/partnerSchedule";

const supabase = createClient();

interface DayDraft {
  day_of_week: number;
  label: string;
  start_time: string;
  end_time: string;
  is_active: boolean;
}

export default function PartnerSchedulePage() {
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [rows, setRows] = useState<DayDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [savingDay, setSavingDay] = useState<number | null>(null);
  const [savedDay, setSavedDay] = useState<number | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string | null>>({});

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    setPageError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setPageError("Please sign in to manage your schedule.");
        setLoading(false);
        return;
      }

      setPartnerId(user.id);
      const { data, error } = await fetchPartnerSchedule(supabase, user.id);
      if (error) {
        setPageError(error);
      }

      const byDay = new Map<number, PartnerScheduleRow>();
      for (const r of data) {
        byDay.set(r.day_of_week, r);
      }

      setRows(
        SCHEDULE_DAYS_MON_TO_SUN.map((d) => {
          const existing = byDay.get(d.day_of_week);
          return {
            day_of_week: d.day_of_week,
            label: d.label,
            start_time: normalizeTimeInput(existing?.start_time, "09:00"),
            end_time: normalizeTimeInput(existing?.end_time, "21:00"),
            is_active: existing?.is_active ?? false,
          };
        })
      );
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : "Failed to load schedule.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const persistRow = async (draft: DayDraft) => {
    if (!partnerId) return;
    setSavingDay(draft.day_of_week);
    setRowErrors((prev) => ({ ...prev, [draft.day_of_week]: null }));

    const { error } = await savePartnerScheduleRow(supabase, {
      partner_id: partnerId,
      day_of_week: draft.day_of_week,
      start_time: draft.start_time,
      end_time: draft.end_time,
      is_active: draft.is_active,
    });

    setSavingDay(null);
    if (error) {
      setRowErrors((prev) => ({ ...prev, [draft.day_of_week]: error }));
      return;
    }

    setSavedDay(draft.day_of_week);
    setTimeout(() => {
      setSavedDay((cur) => (cur === draft.day_of_week ? null : cur));
    }, 1800);
  };

  const handleToggleDay = async (dayOfWeek: number) => {
    const target = rows.find((r) => r.day_of_week === dayOfWeek);
    if (!target) return;
    const updated: DayDraft = { ...target, is_active: !target.is_active };
    setRows((prev) =>
      prev.map((r) => (r.day_of_week === dayOfWeek ? updated : r))
    );
    await persistRow(updated);
  };

  const handleTimeChange = (
    dayOfWeek: number,
    field: "start_time" | "end_time",
    value: string
  ) => {
    setRows((prev) =>
      prev.map((r) =>
        r.day_of_week === dayOfWeek ? { ...r, [field]: value } : r
      )
    );
  };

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
          <span>Back to Partner Dashboard</span>
        </Link>
      </div>

      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Clock className="w-6 h-6 text-brand-teal" />
          <span>Weekly Schedule</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Set your active hours from Monday to Sunday. Each day saves independently.
        </p>
      </header>

      {pageError && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <p className="text-sm text-rose-700">{pageError}</p>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-brand-teal" />
          <span>Loading weekly schedule...</span>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const isSaving = savingDay === row.day_of_week;
            const isSaved = savedDay === row.day_of_week;
            const rowErr = rowErrors[row.day_of_week];

            return (
              <div
                key={row.day_of_week}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-base font-bold text-slate-800">{row.label}</p>
                    <p className="text-xs text-slate-500">
                      {row.is_active
                        ? `${row.start_time} – ${row.end_time}`
                        : "Off duty"}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={row.is_active}
                    aria-label={`Toggle ${row.label}`}
                    disabled={isSaving}
                    onClick={() => handleToggleDay(row.day_of_week)}
                    className={`rq-switch ${row.is_active ? "rq-switch-on" : ""}`}
                  >
                    <span className="rq-switch-knob" />
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <input
                      type="time"
                      aria-label={`${row.label} start time`}
                      value={row.start_time}
                      onChange={(e) =>
                        handleTimeChange(row.day_of_week, "start_time", e.target.value)
                      }
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm min-h-[44px]"
                    />
                    <span className="text-xs text-slate-500">to</span>
                    <input
                      type="time"
                      aria-label={`${row.label} end time`}
                      value={row.end_time}
                      onChange={(e) =>
                        handleTimeChange(row.day_of_week, "end_time", e.target.value)
                      }
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm min-h-[44px]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => persistRow(row)}
                    disabled={isSaving}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-teal text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving</span>
                      </>
                    ) : isSaved ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <span>Save</span>
                    )}
                  </button>
                </div>

                {rowErr && <p className="text-xs text-rose-600">{rowErr}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
