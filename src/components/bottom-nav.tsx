"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Plus, FileText, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const navItems = [
  { href: "/", icon: Home, label: "Home" },
  { href: "/search", icon: Search, label: "Search" },
  { href: "/give", icon: Plus, label: "List" },
  { href: "/service-orders", icon: FileText, label: "Orders" },
  { href: "/profile", icon: User, label: "Profile" },
];

const hiddenRoutes = ["/login", "/signup", "/reset-password", "/access-denied"];

export function BottomNav() {
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUserId(user?.id || null);
    });
  }, []);

  // Don't render on auth pages or if user not authenticated
  if (!userId || hiddenRoutes.some((route) => pathname.startsWith(route))) {
    return null;
  }

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 bg-slate-900 border-t border-slate-800"
      style={{
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        height: "calc(64px + env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="flex items-center justify-around h-full px-2">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          const isCenter = item.href === "/give";

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] min-w-[44px] transition-colors ${
                isActive
                  ? "text-brand-teal"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {isCenter ? (
                <div
                  className={`flex items-center justify-center w-12 h-12 rounded-full border-2 transition-all ${
                    isActive
                      ? "bg-brand-teal border-brand-teal text-slate-950"
                      : "bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-600 hover:text-slate-200"
                  }`}
                >
                  <item.icon className="w-6 h-6" />
                </div>
              ) : (
                <item.icon className="w-5 h-5" />
              )}
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
