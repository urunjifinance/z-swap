import { prisma } from "@/lib/prisma";
import { findMatchesFor } from "@/lib/matching-engine";
import { dbUserToSampleUser } from "@/lib/user-mapper";
import { RESTRICTED_DEPARTMENT_IDS, isRestrictedDepartment } from "@/lib/data/departments";

// Z-Swap's "free to join, pay to connect" rules, in one place.
//
// - Everyone who registers (and isn't rejected) is in the matching pool, so
//   free users can be matched and notified.
// - A match shows only a safe preview (job, district, province, score) until
//   BOTH people have paid the one-off K100 AND both are verified by an admin.
//   Only then are names, photos and chat available.
// - K100 is once-off: it unlocks every current and future match for that user.
//
// The preview is built on the server, so locked matches never send a name,
// photo, user id, station, NRC or phone to the browser.

export type MatchState =
  | "locked" // the viewer hasn't paid
  | "waiting_them" // the viewer has paid, the other person hasn't
  | "waiting_verification" // both paid, at least one not yet verified
  | "open"; // both paid and verified: contact and chat available

export interface MatchView {
  key: string;
  state: MatchState;
  matchScore: number;
  departmentId: string;
  jobTitle: string;
  currentDistrict: string;
  currentProvince: string;
  wants: string; // where they want to go
  incentivePreference: "want" | "offer" | "none" | "negotiate";
  mostWanted: boolean;
  // Only present when state === "open"
  contact?: { id: string; name: string; photo: string; verified: boolean };
}

type PoolUser = Awaited<ReturnType<typeof prisma.user.findMany>>[number];

export function canConnect(
  a: { registrationFeePaid: boolean; verificationStatus: string },
  b: { registrationFeePaid: boolean; verificationStatus: string }
) {
  return (
    a.registrationFeePaid &&
    b.registrationFeePaid &&
    a.verificationStatus === "VERIFIED" &&
    b.verificationStatus === "VERIFIED"
  );
}

function stateFor(me: PoolUser, other: PoolUser): MatchState {
  if (!me.registrationFeePaid) return "locked";
  if (!other.registrationFeePaid) return "waiting_them";
  if (me.verificationStatus !== "VERIFIED" || other.verificationStatus !== "VERIFIED") return "waiting_verification";
  return "open";
}

// Everyone who could be matched: registered workers who weren't rejected.
export async function loadPool(excludeUserId: string) {
  return prisma.user.findMany({
    where: {
      id: { not: excludeUserId },
      role: { not: "ADMIN" },
      verificationStatus: { not: "REJECTED" },
      departmentId: { notIn: [...RESTRICTED_DEPARTMENT_IDS] },
    },
  });
}

// Raw matches (full user rows) for server-side use only: notifications,
// payment checks, chat permission. Never send these to the browser.
export async function findMatchedUsers(user: PoolUser, pool?: PoolUser[]) {
  if (user.verificationStatus === "REJECTED" || isRestrictedDepartment(user.departmentId)) return [];
  const others = pool ?? (await loadPool(user.id));
  const scored = findMatchesFor(dbUserToSampleUser(user), others.map(dbUserToSampleUser));
  const byId = new Map(others.map((o) => [o.id, o]));
  return scored
    .map((s) => ({ user: byId.get(s.id)!, matchScore: s.matchScore }))
    .filter((m) => Boolean(m.user));
}

// Browser-safe views of a user's matches.
export async function getMatchViews(userId: string): Promise<{ me: PoolUser; views: MatchView[] } | null> {
  const me = await prisma.user.findUnique({ where: { id: userId } });
  if (!me) return null;
  const matches = await findMatchedUsers(me);

  const views = matches.map(({ user: other, matchScore }, i) => {
    const sample = dbUserToSampleUser(other);
    const state = stateFor(me, other);
    const view: MatchView = {
      key: state === "open" ? other.id : `match-${i + 1}`,
      state,
      matchScore,
      departmentId: other.departmentId,
      jobTitle: other.jobTitle,
      currentDistrict: other.currentDistrict,
      currentProvince: other.currentProvince,
      wants: sample.desiredDistricts[0] ?? sample.desiredProvinces[0] ?? "",
      incentivePreference: sample.incentivePreference,
      mostWanted: other.mostWanted,
    };
    if (state === "open") {
      view.contact = { id: other.id, name: other.fullName, photo: sample.photo, verified: true };
    }
    return view;
  });

  return { me, views };
}

// True when these two users match AND both have paid and are verified.
export async function canChat(meId: string, otherId: string) {
  const [me, other] = await Promise.all([
    prisma.user.findUnique({ where: { id: meId } }),
    prisma.user.findUnique({ where: { id: otherId } }),
  ]);
  if (!me || !other || me.id === other.id) return { ok: false as const, me, other };
  if (!canConnect(me, other)) return { ok: false as const, me, other };
  const matches = await findMatchedUsers(me, [other]);
  return { ok: matches.length > 0, me, other } as const;
}
