import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAdminSession } from "@/lib/auth";
import { telegramClient } from "@/services/telegram/client";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session || session.role === "DATA_ENTRY") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const submission = await db.paymentSubmission.findUnique({
      where: { id },
      select: { telegramFileId: true },
    });

    if (!submission) {
      return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    }

    const fileResponse = await telegramClient.fetchFileResponse(submission.telegramFileId);
    if (!fileResponse || !fileResponse.ok || !fileResponse.body) {
      return NextResponse.json({ error: "Could not load receipt from Telegram" }, { status: 502 });
    }

    const contentType = fileResponse.headers.get("content-type") || "image/jpeg";
    const buffer = await fileResponse.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    console.error("GET Payment Receipt Error:", error);
    return NextResponse.json({ error: "Failed to load receipt" }, { status: 500 });
  }
}
