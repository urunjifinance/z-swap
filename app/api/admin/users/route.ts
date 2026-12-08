import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notifyUnlockProgress } from "@/lib/match-notifications";
import { del } from "@vercel/blob";

// Allows time to send match emails after a verification.
export const maxDuration = 60;

// GET /api/admin/users — every registered worker, for the admin Users table.
// Restricted to ADMIN. Filtering (name search, province) happens client-side
// against this list, same as the old SAMPLE_USERS-backed table did.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user || (session.user as any).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    select: {
      id: true,
      fullName: true,
      nrcNumber: true,
      photoUrl: true,
      departmentId: true,
      department: { select: { name: true } },
      salaryScale: true,
      currentProvince: true,
      verificationStatus: true,
      registrationFeePaid: true,
      role: true,
      _count: { select: { paymentsAsUser: { where: { status: "SUCCESS" } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(users);
}

const patchSchema = z.object({
  id: z.string().min(1),
  verificationStatus: z.enum(["PENDING", "VERIFIED", "REJECTED"]).optional(),
  registrationFeePaid: z.boolean().optional(),
}).refine(
  (data) => data.verificationStatus !== undefined || data.registrationFeePaid !== undefined,
  { message: "Provide at least one field to update." }
);

// PATCH /api/admin/users — approve, reject, or waive the registration fee
// for a user. Restricted to ADMIN.
//
// Body examples:
//   { id, verificationStatus: "VERIFIED" }                       — normal approve
//   { id, verificationStatus: "REJECTED" }                       — reject
//   { id, verificationStatus: "VERIFIED", registrationFeePaid: true }  — "Waive fee & verify":
//     approves the account AND marks the registration fee as paid without the
//     user actually going through the payment flow. Use this only for test
//     accounts or explicitly agreed special cases (e.g. an early real tester) —
//     it bypasses revenue collection for that user.
export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user || (session.user as any).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const data = patchSchema.parse(await req.json());

    const before = await prisma.user.findUnique({ where: { id: data.id }, select: { verificationStatus: true, registrationFeePaid: true } });

    const user = await prisma.user.update({
      where: { id: data.id },
      data: {
        ...(data.verificationStatus !== undefined && { verificationStatus: data.verificationStatus }),
        ...(data.registrationFeePaid !== undefined && { registrationFeePaid: data.registrationFeePaid }),
      },
      select: {
        id: true,
        fullName: true,
        verificationStatus: true,
        registrationFeePaid: true,
      },
    });

    // Newly verified or fee newly waived → announce any matches that are now
    // unlocked. Failures are logged but never block the update itself.
    const newlyVerified = data.verificationStatus === "VERIFIED" && before?.verificationStatus !== "VERIFIED";
    const newlyPaid = data.registrationFeePaid === true && before?.registrationFeePaid !== true;
    if (newlyVerified || newlyPaid) {
      await notifyUnlockProgress(user.id, newlyPaid ? "paid" : "verified").catch((e) => console.error("unlock notification error", e));
    }

    return NextResponse.json(user);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed", issues: err.issues }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

const deleteSchema = z.object({
  id: z.string().min(1),
  // The admin must type the user's full name, so a mis-click can't delete anyone.
  confirmName: z.string().min(1),
});

// DELETE /api/admin/users — permanently removes a worker and everything
// linked to them: swap requests, matches, chats and messages, payments,
// reports, notifications and uploaded files. Cannot be undone. Admin
// accounts (including your own) can't be deleted here.
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user || (session.user as any).role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = deleteSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { id, confirmName } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, fullName: true, role: true, photoUrl: true, nrcDocUrl: true, selfieUrl: true },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (user.role === "ADMIN" || user.id === (session.user as any).id) {
    return NextResponse.json({ error: "Admin accounts can't be deleted here." }, { status: 403 });
  }
  if (confirmName.trim().toLowerCase() !== user.fullName.trim().toLowerCase()) {
    return NextResponse.json({ error: "The name you typed doesn't match this user." }, { status: 400 });
  }

  const requestIds = (await prisma.swapRequest.findMany({ where: { userId: id }, select: { id: true } })).map((r) => r.id);
  const matchIds = (
    await prisma.match.findMany({
      where: { OR: [{ requestAId: { in: requestIds } }, { requestBId: { in: requestIds } }] },
      select: { id: true },
    })
  ).map((m) => m.id);
  const chatIds = (await prisma.chat.findMany({ where: { matchId: { in: matchIds } }, select: { id: true } })).map((c) => c.id);

  await prisma.$transaction([
    prisma.message.deleteMany({ where: { OR: [{ chatId: { in: chatIds } }, { senderId: id }] } }),
    prisma.chat.deleteMany({ where: { id: { in: chatIds } } }),
    prisma.match.deleteMany({ where: { id: { in: matchIds } } }),
    prisma.payment.deleteMany({ where: { OR: [{ userId: id }, { swapRequestId: { in: requestIds } }] } }),
    prisma.report.deleteMany({ where: { OR: [{ reporterId: id }, { reportedId: id }] } }),
    prisma.notification.deleteMany({ where: { userId: id } }),
    prisma.swapRequest.deleteMany({ where: { id: { in: requestIds } } }),
    prisma.user.delete({ where: { id } }),
  ]);

  // Remove their uploaded photo, NRC and selfie. A failure here is logged;
  // the account itself is already gone.
  const files = [user.photoUrl, user.nrcDocUrl, user.selfieUrl].filter((u): u is string => Boolean(u));
  if (files.length) await del(files).catch((e) => console.error("[delete user] file cleanup failed", String(e)));

  return NextResponse.json({ deleted: true });
}
