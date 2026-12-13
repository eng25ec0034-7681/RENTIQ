import type { SupabaseClient } from "@supabase/supabase-js";

export interface PartnerScheduleRow {
  partner_id: string;
  day_of_week: number; // 0 = Sunday .. 6 = Saturday
  start_time: string;  // HH:MM or HH:MM:SS
  end_time: string;    // HH:MM or HH:MM:SS
  is_active: boolean;
}

export const SCHEDULE_DAYS_MON_TO_SUN: Array<{
  day_of_week: number;
  label: string;
}> = [
  { day_of_week: 1, label: "Monday" },
  { day_of_week: 2, label: "Tuesday" },
  { day_of_week: 3, label: "Wednesday" },
  { day_of_week: 4, label: "Thursday" },
  { day_of_week: 5, label: "Friday" },
  { day_of_week: 6, label: "Saturday" },
  { day_of_week: 0, label: "Sunday" },
];

function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null;
  const parts = timeStr.split(":");
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function normalizeTimeInput(timeStr: string | null | undefined, fallback: string): string {
  if (!timeStr) return fallback;
  return timeStr.slice(0, 5);
}

export function isWithinScheduleWindow(
  rows: PartnerScheduleRow[],
  now: Date = new Date()
): boolean {
  const today = now.getDay();
  const todayRow = rows.find((r) => r.day_of_week === today);
  if (!todayRow || !todayRow.is_active) return false;

  const startMin = parseTimeToMinutes(todayRow.start_time);
  const endMin = parseTimeToMinutes(todayRow.end_time);
  if (startMin === null || endMin === null) return false;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (endMin >= startMin) {
    return nowMin >= startMin && nowMin <= endMin;
  }
  // Overnight window (e.g. 22:00 - 02:00)
  return nowMin >= startMin || nowMin <= endMin;
}

export async function fetchPartnerSchedule(
  supabase: SupabaseClient,
  partnerId: string
): Promise<{ data: PartnerScheduleRow[]; error: string | null }> {
  const { data, error } = await supabase
    .from("partner_schedule")
    .select("partner_id, day_of_week, start_time, end_time, is_active")
    .eq("partner_id", partnerId)
    .order("day_of_week", { ascending: true });

  if (error) {
    return { data: [], error: error.message };
  }

  return {
    data: Array.isArray(data) ? (data as PartnerScheduleRow[]) : [],
    error: null,
  };
}

export async function savePartnerScheduleRow(
  supabase: SupabaseClient,
  row: PartnerScheduleRow
): Promise<{ data: PartnerScheduleRow | null; error: string | null }> {
  const payload: PartnerScheduleRow = {
    partner_id: row.partner_id,
    day_of_week: row.day_of_week,
    start_time: row.start_time,
    end_time: row.end_time,
    is_active: row.is_active,
  };

  const { data, error } = await supabase
    .from("partner_schedule")
    .upsert(payload, { onConflict: "partner_id,day_of_week" })
    .select("partner_id, day_of_week, start_time, end_time, is_active")
    .single();

  if (!error && data) {
    return { data: data as PartnerScheduleRow, error: null };
  }

  // Fallback if composite unique index isn't present: update existing or insert
  const { data: existing } = await supabase
    .from("partner_schedule")
    .select("partner_id, day_of_week")
    .eq("partner_id", row.partner_id)
    .eq("day_of_week", row.day_of_week)
    .maybeSingle();

  if (existing) {
    const { data: updated, error: updateErr } = await supabase
      .from("partner_schedule")
      .update({
        start_time: payload.start_time,
        end_time: payload.end_time,
        is_active: payload.is_active,
      })
      .eq("partner_id", row.partner_id)
      .eq("day_of_week", row.day_of_week)
      .select("partner_id, day_of_week, start_time, end_time, is_active")
      .single();

    if (updateErr) return { data: null, error: updateErr.message };
    return { data: updated as PartnerScheduleRow, error: null };
  }

  const { data: inserted, error: insertErr } = await supabase
    .from("partner_schedule")
    .insert(payload)
    .select("partner_id, day_of_week, start_time, end_time, is_active")
    .single();

  if (insertErr) return { data: null, error: insertErr.message };
  return { data: inserted as PartnerScheduleRow, error: null };
}
