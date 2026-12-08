import Link from "next/link";
import { Lock, Sparkles } from "lucide-react";

// Explains where an unpaid user stands. Paid users see nothing here.
export function UnlockBanner({ paid, matchCount }: { paid: boolean; matchCount: number }) {
  if (paid) return null;

  if (matchCount > 0) {
    return (
      <div className="rounded-2xl border border-primary-200 bg-primary-50 p-4 text-sm text-primary-800 flex items-center justify-between gap-4 flex-wrap">
        <span className="flex gap-2.5">
          <Sparkles className="h-5 w-5 shrink-0 text-primary-600" />
          <span>
            <b>
              You have {matchCount} swap match{matchCount === 1 ? "" : "es"}!
            </b>{" "}
            Pay K100 once to unlock names, contact and chat. One payment covers all your matches, now and in future.
          </span>
        </span>
        <Link
          href="/payment?context=unlock"
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 font-bold text-white hover:bg-primary-700 shrink-0"
        >
          <Lock className="h-4 w-4" /> Unlock for K100
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-secondary-100 bg-secondary-50 p-4 text-sm text-secondary-700">
      <b>Registration is free and you&apos;re in the matching pool.</b> We&apos;ll send you an SMS and an email as soon as
      someone&apos;s swap fits yours. You only pay K100, once, when you have a match to unlock.
    </div>
  );
}
