"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Search,
  Plus,
  PlusCircle,
  ClipboardList,
  User,
  Printer,
  Package,
  KeyRound,
  MessageCircle,
  Heart,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  fetchUnseenRequestsCount,
  formatUnseenBadge,
} from "@/lib/requests/unseen";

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
    href: "/rent",
    icon: Search,
    label: "Rent something",
    description: "browse items on campus",
  },
  {
    href: "/give",
    icon: PlusCircle,
    label: "List an item",
    description: "earn from what you own",
  },
  {
    href: "/print",
    icon: Printer,
    label: "Print & Xerox",
    description: "upload and collect",
  },
  {
    href: "/parcel",
    icon: Package,
    label: "Send a parcel",
    description: "campus to campus",
  },
  {
    href: "/orders",
    icon: ClipboardList,
    label: "My orders",
    description: "track what you placed",
  },
  {
    href: "/service-orders",
    icon: KeyRound,
    label: "Service orders",
    description: "handover codes",
  },
  {
    href: "/messages",
    icon: MessageCircle,
    label: "Messages",
    description: "talk to your partner",
  },
  {
    href: "/requests",
    icon: MessageCircle,
    label: "Requests",
    description: "ask campus for an item",
  },
];

const hiddenRoutes = ["/login", "/signup", "/reset-password", "/access-denied"];

export function BottomNav() {
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(null);
  const [unseenRequests, setUnseenRequests] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragY, setDragY] = useState(0);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (mounted) {
        setUserId(user?.id ?? null);
        if (user?.id) {
          fetchUnseenRequestsCount(supabase, user.id).then((cnt) => {
            if (mounted) setUnseenRequests(cnt);
          });
        }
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
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] rq-backdrop-fade"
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
        className={`fixed bottom-0 left-0 right-0 z-50 max-w-lg mx-auto bg-white text-slate-900 rounded-t-2xl shadow-2xl border-t border-slate-200 ${
          sheetOpen
            ? "rq-sheet-up pointer-events-auto"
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
        <div className="px-4 pt-3 pb-2 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            What do you need?
          </h2>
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

        <div className="px-4 pt-1 pb-2 grid grid-cols-2 gap-3">
          {sheetActions.map((action) => {
            const ActionIcon = action.icon;
            const badgeText =
              action.href === "/requests"
                ? formatUnseenBadge(unseenRequests)
                : null;
            return (
              <Link
                key={action.href}
                href={action.href}
                onClick={() => setSheetOpen(false)}
                className="relative flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 bg-white hover:border-slate-300 active:scale-[0.98] transition-all min-w-0"
              >
                <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-brand-teal/10 text-brand-teal shrink-0">
                  <ActionIcon className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-800 truncate leading-tight">
                    {action.label}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5 leading-tight">
                    {action.description}
                  </p>
                </div>
                {badgeText && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-orange-500 text-white text-[10px] font-bold flex items-center justify-center shadow">
                    {badgeText}
                  </span>
                )}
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
