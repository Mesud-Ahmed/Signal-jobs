import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { subscriptionService } from "@/services/subscription/subscriptionService";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session || session.role === "DATA_ENTRY") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const action = body?.action;
    const reason = typeof body?.reason === "string" ? body.reason : undefined;

    if (action === "APPROVE") {
      const result = await subscriptionService.approvePayment(id, session.username);

      await db.adminLog.create({
        data: {
          adminId: session.adminId,
          action: "APPROVE_PAYMENT",
          details: `Approved payment ${id} for user ${result.user.telegramId} (until ${result.newSubscriptionEndsAt.toISOString()})`,
        },
      });

      return NextResponse.json({
        success: true,
        payment: result.payment,
        subscriptionEndsAt: result.newSubscriptionEndsAt,
      });
    }

    if (action === "REJECT") {
      const payment = await subscriptionService.rejectPayment(id, session.username, reason);

      await db.adminLog.create({
        data: {
          adminId: session.adminId,
          action: "REJECT_PAYMENT",
          details: `Rejected payment ${id}${reason ? `: ${reason}` : ""}`,
        },
      });

      return NextResponse.json({
        success: true,
        payment,
      });
    }

    return NextResponse.json({ error: "Invalid action. Use APPROVE or REJECT." }, { status: 400 });
  } catch (error) {
    console.error("POST Admin Payment Action Error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
