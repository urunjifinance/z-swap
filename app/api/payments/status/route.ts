import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { finalizePayment } from "@/lib/payments";

export const dynamic = "force-dynamic";
// Leaves time for the receipt and match messages after a payment confirms.
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const txnId = req.nextUrl.searchParams.get("txnId") ?? "";
  const p = await prisma.payment.findUnique({ where: { txnId } });
  if (!p || p.userId !== (session.user as any).id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const fresh = await finalizePayment(txnId);
  return NextResponse.json({ status: fresh?.status ?? p.status, createdAt: p.createdAt });
}
