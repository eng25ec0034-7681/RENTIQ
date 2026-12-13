"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Range = { start_date: string; end_date: string };

export default function AvailabilityCalendar({
    listingId,
    onPick,
}: {
    listingId: string;
    onPick: (start: string, end: string) => void;
}) {
    const supabase = useMemo(() => createClient(), []);
    const [booked, setBooked] = useState<Range[]>([]);
    const [start, setStart] = useState<string | null>(null);
    const [end, setEnd] = useState<string | null>(null);

    useEffect(() => {
        supabase
            .rpc("get_listing_booked_dates", { p_listing_id: listingId })
            .then(({ data }) => setBooked((data ?? []) as Range[]));
    }, [listingId, supabase]);

    const days = useMemo(() => {
        const out: { iso: string; day: number }[] = [];
        const now = new Date();
        for (let i = 0; i < 30; i++) {
            const d = new Date(now);
            d.setDate(now.getDate() + i);
            out.push({ iso: d.toISOString().slice(0, 10), day: d.getDate() });
        }
        return out;
    }, []);

    const isBooked = (iso: string) =>
        booked.some((b) => iso >= b.start_date && iso <= b.end_date);

    const tap = (iso: string) => {
        if (isBooked(iso)) return;
        if (!start || (start && end)) {
            setStart(iso);
            setEnd(null);
            return;
        }
        if (iso < start) {
            setStart(iso);
            return;
        }
        const conflict = booked.some((b) => iso >= b.start_date && start <= b.end_date);
        if (conflict) return;
        setEnd(iso);
        onPick(start, iso);
    };

    return (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
            <p className="mb-2 text-xs font-bold text-slate-700">
                Pick your rental dates
            </p>
            <div className="grid grid-cols-7 gap-1">
                {days.map((d) => {
                    const taken = isBooked(d.iso);
                    const chosen = d.iso === start || d.iso === end;
                    const between = start && end && d.iso > start && d.iso < end;
                    return (
                        <button
                            key={d.iso}
                            disabled={taken}
                            onClick={() => tap(d.iso)}
                            className={`h-9 rounded-lg text-xs font-semibold ${taken
                                    ? "cursor-not-allowed bg-slate-100 text-slate-300 line-through"
                                    : chosen
                                        ? "bg-blue-600 text-white"
                                        : between
                                            ? "bg-blue-100 text-blue-700"
                                            : "bg-white text-slate-700 hover:bg-slate-50"
                                }`}
                        >
                            {d.day}
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
                Struck-through dates are already booked.
            </p>
        </div>
    );
}
