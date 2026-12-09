import { del } from "@vercel/blob";
import { prisma } from "@/lib/prisma";

// Permanently removes a user and everything linked to them: swap requests,
// matches, chats and messages, payments, reports, notifications and their
// uploaded photo, NRC and selfie. Cannot be undone.
export async function deleteUserCompletely(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, photoUrl: true, nrcDocUrl: true, selfieUrl: true },
  });
  if (!user) return false;

  const requestIds = (await prisma.swapRequest.findMany({ where: { userId }, select: { id: true } })).map((r) => r.id);
  const matchIds = (
    await prisma.match.findMany({
      where: { OR: [{ requestAId: { in: requestIds } }, { requestBId: { in: requestIds } }] },
      select: { id: true },
    })
  ).map((m) => m.id);
  const chatIds = (await prisma.chat.findMany({ where: { matchId: { in: matchIds } }, select: { id: true } })).map((c) => c.id);

  await prisma.$transaction([
    prisma.message.deleteMany({ where: { OR: [{ chatId: { in: chatIds } }, { senderId: userId }] } }),
    prisma.chat.deleteMany({ where: { id: { in: chatIds } } }),
    prisma.match.deleteMany({ where: { id: { in: matchIds } } }),
    prisma.payment.deleteMany({ where: { OR: [{ userId }, { swapRequestId: { in: requestIds } }] } }),
    prisma.report.deleteMany({ where: { OR: [{ reporterId: userId }, { reportedId: userId }] } }),
    prisma.notification.deleteMany({ where: { userId } }),
    prisma.swapRequest.deleteMany({ where: { id: { in: requestIds } } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);

  // A failure here is logged; the account itself is already gone.
  const files = [user.photoUrl, user.nrcDocUrl, user.selfieUrl].filter((u): u is string => Boolean(u));
  if (files.length) await del(files).catch((e) => console.error("[delete user] file cleanup failed", String(e)));
  return true;
}
