"use client";

import { useEffect, useState, useCallback } from "react";
import {
  CreditCard,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  Sparkles,
  AlertCircle,
  X,
  ZoomIn,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDate, cn } from "@/lib/utils";

interface PaymentUser {
  id: string;
  telegramId: string;
  telegramUsername: string | null;
  firstName: string | null;
  lastName: string | null;
  trialEndsAt: string | null;
  subscriptionEndsAt: string | null;
}

interface PaymentSubmissionItem {
  id: string;
  userId: string;
  user: PaymentUser;
  telegramFileId: string;
  amount: number;
  caption: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

interface PaymentStats {
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  activePaidUsers: number;
  activeTrialUsers: number;
  usersMissingTrial: number;
}

export default function AdminPaymentsPage() {
  const [submissions, setSubmissions] = useState<PaymentSubmissionItem[]>([]);
  const [stats, setStats] = useState<PaymentStats | null>(null);
  const [priceEtb, setPriceEtb] = useState<number>(150);
  const [statusFilter, setStatusFilter] = useState<"PENDING" | "APPROVED" | "REJECTED" | "ALL">("PENDING");
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [backfilling, setBackfilling] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/payments?status=${statusFilter}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load payments");
      setSubmissions(data.submissions || []);
      setStats(data.stats || null);
      if (data.priceEtb) setPriceEtb(data.priceEtb);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error loading payments");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const handleApprove = async (id: string) => {
    setProcessingId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/payments/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Approval failed");
      setSuccessMsg("Payment approved! User's subscription has been extended by 30 days and notified on Telegram.");
      await fetchPayments();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to approve payment");
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectSubmit = async (id: string) => {
    setProcessingId(id);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/payments/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REJECT", reason: rejectReason.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rejection failed");
      setRejectingId(null);
      setRejectReason("");
      setSuccessMsg("Payment rejected and user notified on Telegram.");
      await fetchPayments();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to reject payment");
    } finally {
      setProcessingId(null);
    }
  };

  const handleBackfillTrials = async () => {
    setBackfilling(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "BACKFILL_TRIALS" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Backfill failed");
      setSuccessMsg(`Granted 7-day free trial to ${data.updatedCount} existing user(s).`);
      await fetchPayments();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to grant trials");
    } finally {
      setBackfilling(false);
    }
  };

  const getUserDisplayName = (u: PaymentUser) => {
    const full = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
    if (full && u.telegramUsername) return `${full} (@${u.telegramUsername})`;
    if (full) return full;
    if (u.telegramUsername) return `@${u.telegramUsername}`;
    return `Telegram #${u.telegramId}`;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <CreditCard className="h-6 w-6 text-sky-400" />
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Subscriptions &amp; Payments
            </h1>
            <Badge variant="outline" className="text-sky-400 border-sky-500/30 bg-sky-500/10 text-xs">
              {priceEtb} ETB / month
            </Badge>
          </div>
          <p className="text-sm text-slate-400">
            Review Telebirr &amp; CBE payment screenshots and manage 30-day subscriber access.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchPayments}
          disabled={loading}
          className="gap-2 self-start sm:self-auto"
        >
          <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* Missing Trial Backfill Banner */}
      {stats && stats.usersMissingTrial > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-300">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-amber-400 shrink-0" />
            <div>
              <p className="font-semibold text-amber-200 text-sm">
                {stats.usersMissingTrial} existing user{stats.usersMissingTrial === 1 ? "" : "s"} without a 7-day free trial
              </p>
              <p className="text-amber-300/80">
                Grant all previously registered users a 7-day free trial starting immediately so they keep receiving job alerts.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleBackfillTrials}
            disabled={backfilling}
            className="shrink-0 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold"
          >
            {backfilling ? "Granting..." : "Grant 7-Day Trial to Existing Users"}
          </Button>
        </div>
      )}

      {/* Alerts */}
      {successMsg && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="p-1 hover:text-emerald-200"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 hover:text-red-200"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Summary KPIs */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="border-slate-800 bg-slate-900/70">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                Pending Reviews
              </CardTitle>
              <Clock className="h-4 w-4 text-amber-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{stats.pendingCount}</div>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-900/70">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                Active Paid
              </CardTitle>
              <CreditCard className="h-4 w-4 text-emerald-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-emerald-400">{stats.activePaidUsers}</div>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-900/70">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                Active Free Trials
              </CardTitle>
              <Users className="h-4 w-4 text-sky-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-sky-400">{stats.activeTrialUsers}</div>
            </CardContent>
          </Card>

          <Card className="border-slate-800 bg-slate-900/70">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                Total Approved
              </CardTitle>
              <CheckCircle2 className="h-4 w-4 text-purple-400" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{stats.approvedCount}</div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(["PENDING", "APPROVED", "REJECTED", "ALL"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer",
              statusFilter === tab
                ? "bg-sky-500/15 text-sky-400 border-sky-500/40"
                : "bg-slate-900/60 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700"
            )}
          >
            {tab === "PENDING" && `Pending (${stats?.pendingCount ?? 0})`}
            {tab === "APPROVED" && `Approved (${stats?.approvedCount ?? 0})`}
            {tab === "REJECTED" && `Rejected (${stats?.rejectedCount ?? 0})`}
            {tab === "ALL" && "All Submissions"}
          </button>
        ))}
      </div>

      {/* Submissions Grid */}
      {loading ? (
        <div className="p-12 text-center text-sm text-slate-500">Loading payment submissions...</div>
      ) : submissions.length === 0 ? (
        <Card className="border-slate-800 bg-slate-900/60 p-12 text-center space-y-2">
          <CreditCard className="h-10 w-10 text-slate-600 mx-auto" />
          <p className="text-slate-300 text-sm font-medium">
            No {statusFilter !== "ALL" ? statusFilter.toLowerCase() : ""} payment submissions found.
          </p>
          <p className="text-xs text-slate-500">
            When Telegram users upload Telebirr or CBE screenshots, they will appear here for review.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {submissions.map((sub) => {
            const receiptUrl = `/api/admin/payments/${sub.id}/receipt`;
            const isPending = sub.status === "PENDING";
            const isBusy = processingId === sub.id;

            return (
              <Card key={sub.id} className="border-slate-800 bg-slate-900/70 overflow-hidden flex flex-col">
                {/* Screenshot Preview */}
                <div
                  onClick={() => setPreviewImageUrl(receiptUrl)}
                  className="relative h-56 bg-slate-950 border-b border-slate-800 cursor-pointer group overflow-hidden flex items-center justify-center"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={receiptUrl}
                    alt={`Payment receipt from ${getUserDisplayName(sub.user)}`}
                    className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-white bg-slate-900/90 px-3 py-1.5 rounded-full border border-slate-700">
                      <ZoomIn className="h-3.5 w-3.5" />
                      Click to enlarge
                    </span>
                  </div>
                  <div className="absolute top-2.5 right-2.5">
                    <Badge
                      variant={
                        sub.status === "APPROVED"
                          ? "success"
                          : sub.status === "REJECTED"
                          ? "destructive"
                          : "secondary"
                      }
                      className="text-[10px]"
                    >
                      {sub.status}
                    </Badge>
                  </div>
                </div>

                {/* Details */}
                <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {getUserDisplayName(sub.user)}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          ID: {sub.user.telegramId}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-sky-400 shrink-0">
                        {sub.amount} ETB
                      </span>
                    </div>

                    {sub.caption && (
                      <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 text-xs text-slate-300">
                        <span className="text-slate-500 text-[10px] uppercase block mb-0.5">
                          User Note / Ref
                        </span>
                        {sub.caption}
                      </div>
                    )}

                    <div className="text-[11px] text-slate-400 space-y-0.5">
                      <div>Submitted: {formatDate(sub.createdAt)}</div>
                      {sub.user.subscriptionEndsAt && (
                        <div>Current Paid Until: {formatDate(sub.user.subscriptionEndsAt)}</div>
                      )}
                      {sub.reviewedBy && (
                        <div>
                          Reviewed by <span className="text-slate-300">{sub.reviewedBy}</span> on{" "}
                          {formatDate(sub.reviewedAt)}
                        </div>
                      )}
                      {sub.rejectionReason && (
                        <div className="text-red-400">Reason: {sub.rejectionReason}</div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  {isPending && (
                    <div className="pt-2 border-t border-slate-800/80 space-y-2">
                      {rejectingId === sub.id ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Optional reason (e.g. blurry screenshot)"
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-red-500 focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => handleRejectSubmit(sub.id)}
                              disabled={isBusy}
                              className="flex-1 text-xs"
                            >
                              {isBusy ? "Rejecting..." : "Confirm Reject"}
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setRejectingId(null);
                                setRejectReason("");
                              }}
                              disabled={isBusy}
                              className="text-xs"
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleApprove(sub.id)}
                            disabled={isBusy}
                            className="flex-1 gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{isBusy ? "Approving..." : "Approve (+30d)"}</span>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setRejectingId(sub.id)}
                            disabled={isBusy}
                            className="gap-1.5 border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {previewImageUrl && (
        <div
          onClick={() => setPreviewImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-4xl max-h-[90vh] w-full flex flex-col items-center">
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="absolute -top-10 right-0 text-white hover:text-sky-400 p-1.5 rounded-lg bg-slate-900/80 border border-slate-700"
              aria-label="Close image preview"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImageUrl}
              alt="Full payment receipt"
              className="max-h-[85vh] w-auto rounded-xl border border-slate-700 shadow-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </div>
  );
}
