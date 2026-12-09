import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RESTRICTED_DEPARTMENT_IDS } from "@/lib/data/departments";
import { deleteUserCompletely } from "@/lib/delete-user";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  return session?.user && (session.user as any).role === "ADMIN";
}

async function listRestricted() {
  const users = await prisma.user.findMany({
    where: { role: { not: "ADMIN" }, departmentId: { in: [...RESTRICTED_DEPARTMENT_IDS] } },
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      department: { select: { name: true } },
      createdAt: true,
      paymentsAsUser: { where: { status: "SUCCESS" }, select: { txnId: true, amount: true, method: true, createdAt: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return users.map((u) => ({
    id: u.id,
    fullName: u.fullName,
    phone: u.phone,
    email: u.email,
    department: u.department?.name ?? "",
    registeredAt: u.createdAt,
    payments: u.paymentsAsUser,
  }));
}

// GET — accounts from services that may not use Z-Swap (admins only).
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json({ users: await listRestricted() });
}

// POST { confirm: "REMOVE" } — permanently deletes all of them. Returns the
// list that was removed (with any payments) so refunds can be arranged.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== "REMOVE") return NextResponse.json({ error: 'Type REMOVE to confirm.' }, { status: 400 });

  const users = await listRestricted();
  const removed: typeof users = [];
  for (const u of users) {
    try {
      if (await deleteUserCompletely(u.id)) removed.push(u);
    } catch (e) {
      console.error("[restricted cleanup] could not delete", u.id, String(e));
    }
  }
  return NextResponse.json({ removed, failed: users.length - removed.length });
}
