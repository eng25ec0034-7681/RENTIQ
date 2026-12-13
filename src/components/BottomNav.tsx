"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Search,
  Plus,
  ClipboardList,
  User,
  PackagePlus,
  Printer,
  Package,
  Compass,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const navItems = [
  { href: "/", icon: Home, label: "Home" },
  { href: "/search", icon: Search, label: "Search" },
  { href: "#service-sheet", icon: Plus, label: "Quick actions", isCenter: true },
  {
    href: "/service-orders",
    icon: ClipboardList,
    label: "Orders",
    matchPaths: ["/orders", "/service-orders"],
  },
  { href: "/profile", icon: User, label: "Profile" },
];

const sheetActions = [
  {
    href: "/give",
    icon: PackagePlus,
    label: "List something to rent",
  },
  {
    href: "/print",
    icon: Printer,
    label: "Print & Xerox",
  },
  {
    href: "/parcel",
    icon: Package,
    label: "Send a parcel",
  },
  {
    href: "/rent",
    icon: Compass,
    label: "Browse rentals",
  },
];

const hiddenRoutes = ["/login", "/signup", "/reset-password", "/access-denied"];

export function BottomNav() {
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragY, setDragY] = useState(0);
  const touchStartY = useRef<number | null>(null);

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

  useEffect(() => {
    setSheetOpen(false);
    setDragY(0);
  }, [pathname]);

  useEffect(() => {
    if (!sheetOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSheetOpen(false);
        setDragY(0);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sheetOpen]);

  if (
    !userId ||
    hiddenRoutes.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`)
    )
  ) {
    return null;
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const delta = e.touches[0].clientY - touchStartY.current;
    if (delta > 0) {
      setDragY(delta);
    }
  };

  const handleTouchEnd = () => {
    if (dragY > 60) {
      setSheetOpen(false);
    }
    setDragY(0);
    touchStartY.current = null;
  };

  return (
    <>
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] transition-opacity"
          onClick={() => {
            setSheetOpen(false);
            setDragY(0);
          }}
          aria-hidden="true"
        />
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick actions"
        aria-hidden={!sheetOpen}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`fixed bottom-0 left-0 right-0 z-50 max-w-lg mx-auto bg-white text-slate-900 rounded-t-2xl shadow-2xl border-t border-slate-200 transition-transform duration-200 ease-out ${
          sheetOpen
            ? "translate-y-0 pointer-events-auto"
            : "translate-y-full pointer-events-none"
        }`}
        style={{
          paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
          transform:
            sheetOpen && dragY > 0
              ? `translateY(${dragY}px)`
              : undefined,
        }}
      >
        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <div className="w-8" />
          <div className="w-10 h-1 rounded-full bg-slate-300" />
          <button
            type="button"
            onClick={() => {
              setSheetOpen(false);
              setDragY(0);
            }}
            aria-label="Close quick actions"
            className="p-1.5 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-1 pb-2 grid grid-cols-1 gap-1.5">
          {sheetActions.map((action) => {
            const ActionIcon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                onClick={() => setSheetOpen(false)}
                className="flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-slate-800 hover:bg-slate-100 active:bg-slate-200 transition-colors"
              >
                <span className="flex items-center justify-center w-10 h-10 rounded-full bg-brand-teal/15 text-brand-teal shrink-0">
                  <ActionIcon className="w-5 h-5" />
                </span>
                <span className="text-sm font-medium leading-none">
                  {action.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      <nav
        aria-label="Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900 border-t border-slate-800"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          height: "calc(64px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="max-w-lg mx-auto flex items-center justify-around h-full px-2">
          {navItems.map((item) => {
            const isActive = item.matchPaths
              ? item.matchPaths.some(
                  (p) => pathname === p || pathname.startsWith(`${p}/`)
                )
              : item.href === "/"
                ? pathname === "/"
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;

            if (item.isCenter) {
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => setSheetOpen((prev) => !prev)}
                  aria-label={item.label}
                  aria-expanded={sheetOpen}
                  aria-haspopup="dialog"
                  className="flex flex-col items-center justify-center min-h-[44px] min-w-[52px] -mt-4 transition-colors"
                >
                  <span
                    className={`flex items-center justify-center w-12 h-12 rounded-full border-4 border-white shadow-md transition-transform ${
                      sheetOpen
                        ? "bg-brand-teal text-slate-950 scale-105"
                        : "bg-brand-teal text-slate-950"
                    }`}
                  >
                    <Icon className="w-6 h-6" />
                  </span>
                </button>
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
    </>
  );
}
