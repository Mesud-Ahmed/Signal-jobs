import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { env } from "@/lib/env";
import { subscriptionService } from "@/services/subscription/subscriptionService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session || session.role === "DATA_ENTRY") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "PENDING";
    const now = new Date();

    const where: Record<string, unknown> = {};
    if (status !== "ALL") {
      where.status = status;
    }

    const [
      submissions,
      pendingCount,
      approvedCount,
      rejectedCount,
      activePaidUsers,
      activeTrialUsers,
      usersMissingTrial,
    ] = await Promise.all([
      db.paymentSubmission.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              telegramId: true,
              telegramUsername: true,
              firstName: true,
              lastName: true,
              trialEndsAt: true,
              subscriptionEndsAt: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.paymentSubmission.count({ where: { status: "PENDING" } }),
      db.paymentSubmission.count({ where: { status: "APPROVED" } }),
      db.paymentSubmission.count({ where: { status: "REJECTED" } }),
      db.user.count({ where: { subscriptionEndsAt: { gt: now } } }),
      db.user.count({
        where: {
          trialEndsAt: { gt: now },
          OR: [{ subscriptionEndsAt: null }, { subscriptionEndsAt: { lte: now } }],
        },
      }),
      db.user.count({
        where: {
          trialEndsAt: null,
          subscriptionEndsAt: null,
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      submissions,
      priceEtb: env.SUBSCRIPTION_PRICE_ETB,
      stats: {
        pendingCount,
        approvedCount,
        rejectedCount,
        activePaidUsers,
        activeTrialUsers,
        usersMissingTrial,
      },
    });
  } catch (error) {
    console.error("GET Admin Payments Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session || session.role === "DATA_ENTRY") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    if (body?.action === "BACKFILL_TRIALS") {
      const updatedCount = await subscriptionService.backfillMissingTrials();

      await db.adminLog.create({
        data: {
          adminId: session.adminId,
          action: "BACKFILL_FREE_TRIALS",
          details: `Granted ${env.FREE_TRIAL_DAYS}-day free trial to ${updatedCount} existing user(s)`,
        },
      });

      return NextResponse.json({
        success: true,
        updatedCount,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("POST Admin Payments Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
