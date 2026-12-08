import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { photoSrc } from "@/lib/photo";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { DashboardTopbar } from "@/components/dashboard/topbar";
import { MatchesView } from "@/components/dashboard/matches-view";
import { getMatchViews } from "@/lib/match-access";
import { UnlockBanner } from "@/components/dashboard/unlock-banner";

// Server component: builds the user's matches on the server. Locked matches
// reach the browser only as previews (see lib/match-access.ts).
export default async function MatchesPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");

  const result = await getMatchViews((session.user as any).id);
  if (!result) redirect("/login");
  const { me: user, views: matches } = result;

  return (
    <div className="flex">
      <DashboardSidebar />
      <div className="flex-1 min-w-0">
        <DashboardTopbar
          title="Find a Match"
          verified={user.verificationStatus === "VERIFIED"}
          avatarUrl={photoSrc(user)}
          avatarInitials={user.fullName.split(" ").filter(Boolean).slice(0, 2).map((n: string) => n[0]?.toUpperCase()).join("")}
        />

        <div className="p-4 lg:p-8 space-y-6">
          <UnlockBanner paid={user.registrationFeePaid} matchCount={matches.length} />
          <MatchesView matches={matches} />
        </div>
      </div>
    </div>
  );
}
