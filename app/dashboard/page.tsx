import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeftRight, Users, MessageSquare, Receipt, Plus } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { photoSrc } from "@/lib/photo";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { DashboardTopbar } from "@/components/dashboard/topbar";
import { StatCard } from "@/components/dashboard/stat-card";
import { MatchCard } from "@/components/dashboard/match-card";
import { ProfilePhotoUpload } from "@/components/dashboard/profile-photo-upload";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getMatchViews } from "@/lib/match-access";
import { isRestrictedDepartment } from "@/lib/data/departments";
import { UnlockBanner } from "@/components/dashboard/unlock-banner";
import { formatDate, formatZMW } from "@/lib/utils";

const statusColor: Record<string, "pending" | "success" | "warning" | "secondary"> = {
  PENDING: "pending",
  MATCHED: "secondary",
  IN_NEGOTIATION: "warning",
  COMPLETED: "success",
  CANCELLED: "pending",
};

// PROFILE_FIELDS drives the completion percentage — one point per filled field.
function profileCompletion(user: {
  photoUrl: string | null;
  physicalAddress: string | null;
  whatsapp: string | null;
  emergencyName: string | null;
}) {
  const fields = [user.photoUrl, user.physicalAddress, user.whatsapp, user.emergencyName];
  const filled = fields.filter(Boolean).length;
  return Math.round(20 + (filled / fields.length) * 80); // base 20% for having an account at all
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: (session.user as any).id },
    include: {
      swapRequests: { orderBy: { createdAt: "desc" } },
      paymentsAsUser: { where: { status: "SUCCESS" }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!user) redirect("/login");

  const verified = user.verificationStatus === "VERIFIED";

  // The K100 is a one-off unlock fee on the user (not per swap request).
  // Paid = a successful payment exists; waived = admin marked it paid without one.
  const paidTxn = user.paymentsAsUser[0]?.txnId;
  const feeLabel = !user.registrationFeePaid
    ? "Matches locked"
    : paidTxn
      ? `Fee paid (${paidTxn})`
      : "Fee waived";
  const rejected = user.verificationStatus === "REJECTED";

  // Matches as safe previews (names and contacts only once unlocked).
  const allMatches = (await getMatchViews(user.id))?.views ?? [];
  const matches = allMatches.slice(0, 2);

  const revenuePaid = await prisma.payment.aggregate({
    where: { userId: user.id, status: "SUCCESS" },
    _sum: { amount: true },
  });

  const activeRequests = user.swapRequests.filter((r: (typeof user.swapRequests)[number]) => r.status !== "CANCELLED" && r.status !== "COMPLETED");
  const completion = profileCompletion(user);

  return (
    <div className="flex">
      <DashboardSidebar />
      <div className="flex-1 min-w-0">
        <DashboardTopbar
          title={`Welcome back, ${user.fullName.split(" ")[0]}`}
          verified={verified}
          avatarUrl={photoSrc(user)}
          avatarInitials={user.fullName.split(" ").filter(Boolean).slice(0, 2).map((n: string) => n[0]?.toUpperCase()).join("")}
        />

        <div className="p-4 lg:p-8 space-y-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={ArrowLeftRight} label="Active swap requests" value={activeRequests.length} />
            <StatCard icon={Users} label="Matches found" value={allMatches.length} accent="green" />
            <StatCard icon={MessageSquare} label="Unread messages" value={0} />
            <StatCard icon={Receipt} label="Fees paid" value={formatZMW(revenuePaid._sum.amount ?? 0)} accent="green" />
          </div>

          {isRestrictedDepartment(user.departmentId) ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <b>Z-Swap isn&apos;t available for your service.</b> Members of the security and enforcement services (Police,
              Defence Force, Drug Enforcement Commission, Anti-Corruption Commission, Correctional Service, Immigration and
              Home Affairs) can&apos;t use mutual-transfer platforms, so your profile isn&apos;t
              shown to anyone and won&apos;t be matched. Please contact support@z-swap.com if you have questions.
            </div>
          ) : (
            !rejected && <UnlockBanner paid={user.registrationFeePaid} matchCount={allMatches.length} />
          )}

          {paidTxn && (
            <div className="rounded-2xl border border-secondary-100 bg-secondary-50 p-4 text-sm text-secondary-700 flex items-center justify-between gap-4 flex-wrap">
              <span>K100 paid: your matches are unlocked. Receipt no. <span className="font-mono font-semibold">{paidTxn}</span></span>
              <Link href={`/receipt/${encodeURIComponent(paidTxn)}`} className="font-bold text-secondary-700 hover:underline shrink-0">
                View receipt →
              </Link>
            </div>
          )}

          {user.registrationFeePaid && !verified && !rejected && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Thanks for paying. Your profile is now with our admins for verification. Contact details and chat open once both you and your match are verified.
            </div>
          )}

          {rejected && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-2">
              <p className="font-bold">Your registration was not approved.</p>
              {user.rejectionReason && (
                <p><span className="font-semibold">Reason:</span> {user.rejectionReason}</p>
              )}
              <p>
                If you believe this is a mistake, or you&apos;d like to correct the issue and reapply, please contact{" "}
                <a href="mailto:support@z-swap.com" className="font-bold underline">support@z-swap.com</a>.
              </p>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0">
                  <CardTitle>My Swap Requests</CardTitle>
                  <Button size="sm" asChild>
                    <Link href="/swap/new"><Plus className="h-4 w-4" /> New request</Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {user.swapRequests.length === 0 && (
                    <p className="text-sm text-slate-500 py-6 text-center">No swap requests yet. Create one to start matching.</p>
                  )}
                  {user.swapRequests.map((r: (typeof user.swapRequests)[number]) => (
                    <div key={r.id} className="flex items-center justify-between rounded-xl border border-border p-4">
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {r.currentDistrict} → {r.desiredDistrict}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Posted {formatDate(r.createdAt)} · {feeLabel}
                        </p>
                      </div>
                      <Badge variant={statusColor[r.status] ?? "pending"}>{r.status.replace("_", " ").toLowerCase()}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card id="profile">
                <CardHeader>
                  <CardTitle>Profile completion</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between mb-2 text-sm">
                    <span className="text-slate-500">{completion}% complete</span>
                    {completion < 100 && <span className="font-semibold text-primary-600">Add missing details in your profile</span>}
                  </div>
                  <Progress value={completion} />
                  <div className="mt-3"><ProfilePhotoUpload hasPhoto={Boolean(user.photoUrl)} /></div>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Top Matches</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {matches.length === 0 && (
                    <p className="text-sm text-slate-500 py-6 text-center">No matches yet. We&apos;ll send you an SMS and email as soon as someone&apos;s swap fits yours.</p>
                  )}
                  {matches.map((m) => (
                    <MatchCard key={m.key} match={m} />
                  ))}
                  <Button variant="outline" className="w-full" asChild>
                    <Link href="/matches">View all matches</Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
