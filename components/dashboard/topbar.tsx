"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Menu, X, UserCircle, LogOut, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SidebarNav, logOut } from "@/components/dashboard/sidebar";

type Note = { id: string; title: string; body: string; read: boolean; createdAt: string };

function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function DashboardTopbar({
  title,
  verified = false,
  avatarUrl,
  avatarInitials = "?",
}: {
  title: string;
  verified?: boolean;
  avatarUrl?: string;
  avatarInitials?: string;
}) {
  const [open, setOpen] = useState<null | "menu" | "bell" | "profile">(null);
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  const loadNotes = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setLoadFailed(true);
      return;
    }
    setLoadFailed(false);
    const data = await res.json();
    setNotes(data.items);
    setUnread(data.unread);
  }, []);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  // Close any open panel with the Escape key.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleBell = async () => {
    if (open === "bell") return setOpen(null);
    setOpen("bell");
    await loadNotes();
    if (unread > 0) {
      setUnread(0);
      fetch("/api/notifications", { method: "PATCH" }).catch(() => {});
    }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-border bg-white px-4 lg:px-8 py-3 sticky top-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setOpen("menu")}
            className="lg:hidden -ml-1 p-2 rounded-lg hover:bg-muted"
          >
            <Menu className="h-6 w-6" />
          </button>
          <h1 className="text-base sm:text-lg font-bold text-ink truncate">{title}</h1>
          <Badge variant={verified ? "success" : "pending"} className="hidden sm:inline-flex">
            {verified ? "Verified" : "Pending Verification"}
          </Badge>
        </div>

        <div className="flex items-center gap-1 sm:gap-3 shrink-0">
          <button
            type="button"
            aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            onClick={toggleBell}
            className="relative p-2.5 rounded-full hover:bg-muted"
          >
            <Bell className="h-5 w-5 text-slate-600" />
            {unread > 0 && (
              <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-primary-600 text-[10px] font-bold text-white grid place-items-center">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label="Account menu"
            onClick={() => setOpen(open === "profile" ? null : "profile")}
            className="rounded-full p-0.5 hover:ring-2 hover:ring-primary-200"
          >
            <Avatar>
              {avatarUrl && <AvatarImage src={avatarUrl} />}
              <AvatarFallback>{avatarInitials}</AvatarFallback>
            </Avatar>
          </button>
        </div>

        {/* Notifications panel */}
        {open === "bell" && (
          <div className="absolute right-2 sm:right-8 top-full mt-2 w-[min(22rem,calc(100vw-1rem))] max-h-[70vh] overflow-y-auto rounded-2xl border border-border bg-white shadow-xl z-50">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <p className="font-bold text-ink">Notifications</p>
              <button type="button" aria-label="Close" onClick={() => setOpen(null)} className="p-1 rounded hover:bg-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            {notes === null && (
              <p className="p-4 text-sm text-slate-500">{loadFailed ? "Couldn't load notifications. Please try again." : "Loading..."}</p>
            )}
            {notes?.length === 0 && <p className="p-4 text-sm text-slate-500">No notifications yet.</p>}
            {notes?.map((n) => (
              <div key={n.id} className={`px-4 py-3 border-b border-border last:border-0 ${n.read ? "" : "bg-primary-50/60"}`}>
                <p className="text-sm font-semibold text-ink">{n.title}</p>
                <p className="text-sm text-slate-600 mt-0.5">{n.body}</p>
                <p className="text-xs text-slate-400 mt-1">{timeAgo(n.createdAt)}</p>
              </div>
            ))}
          </div>
        )}

        {/* Account menu */}
        {open === "profile" && (
          <div className="absolute right-2 sm:right-8 top-full mt-2 w-56 rounded-2xl border border-border bg-white shadow-xl z-50 py-2">
            <div className="px-4 py-2 sm:hidden">
              <Badge variant={verified ? "success" : "pending"}>{verified ? "Verified" : "Pending Verification"}</Badge>
            </div>
            <Link href="/dashboard#profile" onClick={() => setOpen(null)} className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-muted">
              <UserCircle className="h-4 w-4" /> My profile
            </Link>
            <Link href="/payment" onClick={() => setOpen(null)} className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-muted">
              <Receipt className="h-4 w-4" /> Payments &amp; receipts
            </Link>
            <button type="button" onClick={() => logOut()} className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-semibold text-destructive hover:bg-red-50">
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </div>
        )}
      </div>

      {/* Click outside a panel to close it */}
      {(open === "bell" || open === "profile") && (
        <div className="fixed inset-0 z-20" aria-hidden onClick={() => setOpen(null)} />
      )}

      {/* Phone menu drawer */}
      {open === "menu" && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(null)} />
          <aside className="absolute left-0 top-0 h-full w-72 max-w-[85vw] bg-white py-6 px-4 flex flex-col shadow-xl">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setOpen(null)}
              className="absolute right-3 top-5 p-2 rounded-lg hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarNav onNavigate={() => setOpen(null)} />
          </aside>
        </div>
      )}
    </>
  );
}
