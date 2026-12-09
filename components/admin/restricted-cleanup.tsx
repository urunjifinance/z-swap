"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ShieldAlert, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Payment = { txnId: string; amount: number; method: string; createdAt: string };
type RUser = { id: string; fullName: string; phone: string; email: string; department: string; payments: Payment[] };

// Shown at the top of Admin → Users while any accounts exist from services
// that may not use Z-Swap. Lists them, then removes them all in one go.
// Afterwards it keeps the list of who had paid, so refunds can be made.
export function RestrictedCleanup({ onRemoved }: { onRemoved: () => void }) {
  const [users, setUsers] = useState<RUser[] | null>(null);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState<RUser[] | null>(null);

  const load = async () => {
    const res = await fetch("/api/admin/restricted-users", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setUsers((await res.json()).users);
  };
  useEffect(() => {
    load();
  }, []);

  const remove = async () => {
    setBusy(true);
    const res = await fetch("/api/admin/restricted-users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return toast.error(body.error || "Could not remove the accounts");
    setRemoved(body.removed);
    setOpen(false);
    setConfirm("");
    if (body.failed) toast.error(`${body.failed} account(s) could not be removed. Please try again.`);
    else toast.success(`${body.removed.length} account(s) removed`);
    await load();
    onRemoved();
  };

  const paid = (list: RUser[]) => list.filter((u) => u.payments.length > 0);

  return (
    <>
      {removed && paid(removed).length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-2">
          <p className="font-bold">Refunds to make ({paid(removed).length})</p>
          <p>These removed accounts had paid. Copy this list now; it won&apos;t be shown again.</p>
          <ul className="space-y-1 font-mono text-xs">
            {paid(removed).map((u) => (
              <li key={u.id}>
                {u.fullName} · {u.phone} · {u.payments.map((p) => `K${p.amount} (${p.txnId}, ${p.method})`).join(", ")}
              </li>
            ))}
          </ul>
        </div>
      )}

      {users && users.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 flex items-center justify-between gap-4 flex-wrap">
          <span className="flex gap-2.5">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <span>
              <b>{users.length} account{users.length === 1 ? "" : "s"} from restricted services</b> (security and enforcement
              services that may not use Z-Swap). They are hidden from matching but still stored.
            </span>
          </span>
          <Button type="button" className="bg-red-600 hover:bg-red-700 text-white shrink-0" onClick={() => setOpen(true)}>
            Review &amp; remove
          </Button>
        </div>
      )}

      {open && users && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-ink">Remove {users.length} restricted-service account{users.length === 1 ? "" : "s"}?</h3>
            <p className="text-sm text-slate-600">
              Each account and everything linked to it (requests, chats, payments, notifications, documents) will be
              permanently deleted. <b>This can&apos;t be undone.</b> Anyone who paid is listed afterwards so you can refund them.
            </p>
            <div className="rounded-xl border border-border divide-y divide-border text-sm">
              {users.map((u) => (
                <div key={u.id} className="px-3 py-2 flex flex-wrap justify-between gap-2">
                  <span>
                    <b>{u.fullName}</b> · <span className="text-slate-500">{u.department}</span>
                  </span>
                  <span className={u.payments.length ? "font-semibold text-amber-700" : "text-slate-400"}>
                    {u.payments.length ? `Paid K${u.payments.reduce((a, p) => a + p.amount, 0)}` : "Not paid"}
                  </span>
                </div>
              ))}
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500">Type REMOVE to confirm</label>
              <Input className="mt-1.5" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="REMOVE" />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button type="button" className="bg-red-600 hover:bg-red-700 text-white" onClick={remove} disabled={busy || confirm !== "REMOVE"}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Remove permanently
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
