import Link from "next/link";
import { MessageSquare, ArrowRight, MapPin, Lock, Clock, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DEPARTMENTS } from "@/lib/data/departments";
import type { MatchView } from "@/lib/match-access";
import { initials } from "@/lib/utils";

// One match. Locked matches show only a safe preview: what the person does
// and where they are, never who they are.
export function MatchCard({ match }: { match: MatchView }) {
  const dept = DEPARTMENTS.find((d) => d.id === match.departmentId);
  const open = match.state === "open" && match.contact;

  return (
    <Card className="hover:shadow-glass-lg transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3 min-w-0">
            {open ? (
              <Avatar className="h-12 w-12">
                {match.contact!.photo && <AvatarImage src={match.contact!.photo} />}
                <AvatarFallback>{initials(match.contact!.name)}</AvatarFallback>
              </Avatar>
            ) : (
              <div className="h-12 w-12 shrink-0 rounded-full bg-muted grid place-items-center text-slate-400" aria-hidden>
                <Lock className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-bold text-ink text-sm truncate">
                {open ? match.contact!.name : `A ${match.jobTitle}`}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {open ? `${match.jobTitle} · ${dept?.name ?? ""}` : dept?.name ?? "Public service"}
              </p>
            </div>
          </div>
          {match.mostWanted && <Badge variant="mostWanted">Most Wanted</Badge>}
        </div>

        <div className="flex items-center gap-2 text-sm text-slate-600 mb-1 flex-wrap">
          <MapPin className="h-3.5 w-3.5 text-primary-600 shrink-0" />
          <span className="font-medium">{match.currentDistrict}, {match.currentProvince}</span>
          {match.wants && (
            <>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="font-medium">{match.wants}</span>
            </>
          )}
        </div>

        {match.incentivePreference !== "none" && (
          <p className="text-xs text-secondary-700 bg-secondary-50 rounded-lg px-2.5 py-1 inline-block mt-1">
            {match.incentivePreference === "want" && "Requesting incentive"}
            {match.incentivePreference === "offer" && "Offering incentive"}
            {match.incentivePreference === "negotiate" && "Open to negotiate incentive"}
          </p>
        )}

        <div className="mt-4 flex items-center gap-2">
          <div className="h-2 w-16 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-z-gradient" style={{ width: `${match.matchScore}%` }} />
          </div>
          <span className="text-xs font-bold text-primary-700">{match.matchScore}% match</span>
        </div>

        <div className="mt-4">
          {match.state === "open" && (
            <Button size="sm" variant="outline" className="w-full" asChild>
              <Link href={`/chat/${match.contact!.id}`}>
                <MessageSquare className="h-3.5 w-3.5" /> Chat
              </Link>
            </Button>
          )}
          {match.state === "locked" && (
            <Button size="sm" className="w-full" asChild>
              <Link href="/payment?context=unlock">
                <Lock className="h-3.5 w-3.5" /> Pay K100 to unlock
              </Link>
            </Button>
          )}
          {match.state === "waiting_them" && (
            <p className="flex gap-2 text-xs text-slate-600 bg-muted rounded-lg p-2.5">
              <Clock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              You&apos;ve paid. We&apos;ve told this person you&apos;re waiting; contact opens once they pay too.
            </p>
          )}
          {match.state === "waiting_verification" && (
            <p className="flex gap-2 text-xs text-slate-600 bg-muted rounded-lg p-2.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              You&apos;ve both paid. Contact opens as soon as both accounts are verified.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
