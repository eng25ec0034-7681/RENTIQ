"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Plus, FileText, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const navItems = [
  { href: "/", icon: Home, label: "Home" },
  { href: "/search", icon: Search, label: "Search" },
  { href: "/give", icon: Plus, label: "List", isCenter: true },
  { href: "/service-orders", icon: FileText, label: "Orders" },
  { href: "/profile", icon: User, label: "Profile" },
];

const hiddenRoutes = ["/login", "/signup", "/reset-password", "/access-denied"];

export function BottomNav() {
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (mounted) {
        setUserId(user?.id ?? null);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setUserId(session?.user?.id ?? null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (
    !userId ||
    hiddenRoutes.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`)
    )
  ) {
    return null;
  }

  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-50 bg-slate-900 border-t border-slate-800"
      style={{
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        height: "calc(64px + env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="max-w-lg mx-auto flex items-center justify-around h-full px-2">
        {navItems.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          if (item.isCenter) {
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                className="flex flex-col items-center justify-center min-h-[44px] min-w-[52px] -mt-4 transition-colors"
                style={isActive ? { color: "var(--blue)" } : undefined}
              >
                <span
                  className={`flex items-center justify-center w-12 h-12 rounded-full border-4 border-white shadow-md transition-transform ${
                    isActive
                      ? "bg-brand-teal text-slate-950 scale-105"
                      : "bg-brand-teal text-slate-950"
                  }`}
                >
                  <Icon className="w-6 h-6" />
                </span>
                <span className="text-[10px] font-semibold mt-0.5">
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[52px] transition-colors ${
                isActive
                  ? "text-brand-teal"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
