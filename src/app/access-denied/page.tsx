import Link from "next/link";
import { ShieldAlert, ArrowRight } from "lucide-react";

export const metadata = {
  title: "College Email Required - RENTIT",
  description: "RENTIT is open to the Dayananda Sagar University community.",
};

export default function AccessDeniedPage() {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-8 max-w-lg mx-auto w-full">
      <div className="w-full rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex items-center justify-center mx-auto mb-5 text-orange-500">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <h1 className="text-2xl font-black text-white tracking-tight">
          College email required
        </h1>

        <p className="mt-3 text-base text-slate-400 leading-relaxed">
          RENTIT is open to the Dayananda Sagar University community. Please sign in with your @dsu.edu.in email address.
        </p>

        <div className="mt-6">
          <Link
            href="/login"
            className="rq-cta inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold transition min-h-[44px]"
          >
            Go to login
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
