/**
 * Subscription Service — manages 7-day free trials, 30-day paid subscriptions,
 * payment submission approvals/rejections, and access gating.
 */

import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { telegramClient } from "@/services/telegram/client";
import { MSG, KB } from "@/services/telegram/messages";

export type SubscriptionState = "PAID" | "TRIAL" | "EXPIRED";

export interface SubscriptionStatusInfo {
  status: SubscriptionState;
  expiresAt: Date | null;
  daysLeft: number;
  hasAccess: boolean;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export class SubscriptionService {
  /**
   * Computes a new trial expiration date from now.
   */
  getTrialEndDate(days: number = env.FREE_TRIAL_DAYS): Date {
    return new Date(Date.now() + days * MS_PER_DAY);
  }

  /**
   * Returns true if the user currently has an active free trial or paid subscription.
   */
  hasActiveAccess(
    user: { trialEndsAt?: Date | null; subscriptionEndsAt?: Date | null },
    now: Date = new Date()
  ): boolean {
    if (user.subscriptionEndsAt && user.subscriptionEndsAt > now) {
      return true;
    }
    if (user.trialEndsAt && user.trialEndsAt > now) {
      return true;
    }
    return false;
  }

  /**
   * Returns structured status info for UI & bot messages.
   */
  getSubscriptionStatus(
    user: { trialEndsAt?: Date | null; subscriptionEndsAt?: Date | null },
    now: Date = new Date()
  ): SubscriptionStatusInfo {
    if (user.subscriptionEndsAt && user.subscriptionEndsAt > now) {
      const daysLeft = Math.max(1, Math.ceil((user.subscriptionEndsAt.getTime() - now.getTime()) / MS_PER_DAY));
      return {
        status: "PAID",
        expiresAt: user.subscriptionEndsAt,
        daysLeft,
        hasAccess: true,
      };
    }

    if (user.trialEndsAt && user.trialEndsAt > now) {
      const daysLeft = Math.max(1, Math.ceil((user.trialEndsAt.getTime() - now.getTime()) / MS_PER_DAY));
      return {
        status: "TRIAL",
        expiresAt: user.trialEndsAt,
        daysLeft,
        hasAccess: true,
      };
    }

    return {
      status: "EXPIRED",
      expiresAt: user.subscriptionEndsAt || user.trialEndsAt || null,
      daysLeft: 0,
      hasAccess: false,
    };
  }

  /**
   * Grants a 7-day free trial starting immediately to all existing users
   * who do not yet have a trial or paid subscription date set.
   */
  async backfillMissingTrials(days: number = env.FREE_TRIAL_DAYS): Promise<number> {
    const trialEndsAt = this.getTrialEndDate(days);
    const result = await db.user.updateMany({
      where: {
        trialEndsAt: null,
        subscriptionEndsAt: null,
      },
      data: {
        trialEndsAt,
      },
    });
    return result.count;
  }

  /**
   * Approves a pending payment submission, extends subscription by 30 days,
   * clears any prior expiry notice flag, and notifies the user on Telegram.
   */
  async approvePayment(paymentId: string, adminUsername: string) {
    const now = new Date();

    const updated = await db.$transaction(async (tx) => {
      const payment = await tx.paymentSubmission.findUnique({
        where: { id: paymentId },
        include: { user: true },
      });

      if (!payment) {
        throw new Error("Payment submission not found.");
      }
      if (payment.status === "APPROVED") {
        throw new Error("This payment submission has already been approved.");
      }

      const baseDate =
        payment.user.subscriptionEndsAt && payment.user.subscriptionEndsAt > now
          ? payment.user.subscriptionEndsAt
          : now;
      const newSubscriptionEndsAt = new Date(baseDate.getTime() + 30 * MS_PER_DAY);

      const updatedPayment = await tx.paymentSubmission.update({
        where: { id: paymentId },
        data: {
          status: "APPROVED",
          reviewedBy: adminUsername,
          reviewedAt: now,
          rejectionReason: null,
        },
      });

      await tx.user.update({
        where: { id: payment.userId },
        data: {
          subscriptionEndsAt: newSubscriptionEndsAt,
          expiryNoticeSentAt: null,
        },
      });

      return {
        payment: updatedPayment,
        user: payment.user,
        newSubscriptionEndsAt,
      };
    });

    // Notify user on Telegram (best-effort; do not fail approval if user blocked bot)
    try {
      await telegramClient.sendMessage({
        chatId: updated.user.telegramId,
        text: MSG.paymentApproved(updated.newSubscriptionEndsAt),
        replyMarkup: { inline_keyboard: KB.mainMenu() },
      });
    } catch (err) {
      console.warn("[SubscriptionService] Could not send Telegram approval notice:", err);
    }

    return updated;
  }

  /**
   * Rejects a pending payment submission and notifies the user on Telegram.
   */
  async rejectPayment(paymentId: string, adminUsername: string, reason?: string) {
    const now = new Date();
    const cleanReason = reason?.trim() || null;

    const payment = await db.paymentSubmission.findUnique({
      where: { id: paymentId },
      include: { user: true },
    });

    if (!payment) {
      throw new Error("Payment submission not found.");
    }
    if (payment.status === "APPROVED") {
      throw new Error("Cannot reject an already approved payment.");
    }

    const updatedPayment = await db.paymentSubmission.update({
      where: { id: paymentId },
      data: {
        status: "REJECTED",
        rejectionReason: cleanReason,
        reviewedBy: adminUsername,
        reviewedAt: now,
      },
    });

    try {
      await telegramClient.sendMessage({
        chatId: payment.user.telegramId,
        text: MSG.paymentRejected(cleanReason),
        replyMarkup: { inline_keyboard: KB.subscribeMenu() },
      });
    } catch (err) {
      console.warn("[SubscriptionService] Could not send Telegram rejection notice:", err);
    }

    return updatedPayment;
  }
}

export const subscriptionService = new SubscriptionService();
