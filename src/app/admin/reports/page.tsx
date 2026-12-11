"use client";

import { useEffect, useState } from "react";
import { Flag } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { createClient } from "@/lib/supabase/client";
import type { ReportStatus } from "@/types/database";

interface ReportRow {
  id: string;
  photo_id: string;
  reason: string;
  status: ReportStatus;
  created_at: string;
  reporter?: { display_name: string } | null;
  photo?: { title: string } | null;
}

export default function AdminReportsPage() {
  const [reports, setReports] = useState<ReportRow[]>([]);

  const load = async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("reports")
      .select(
        `
        id, photo_id, reason, status, created_at,
        reporter:profiles!reports_reporter_id_fkey(display_name),
        photo:photos!reports_photo_id_fkey(title)
      `
      )
      .order("created_at", { ascending: false });
    if (data) setReports(data as unknown as ReportRow[]);
  };

  useEffect(() => {
    load();
  }, []);

  const updateReport = async (id: string, status: ReportStatus, deletePhotoId?: string) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (deletePhotoId) {
      await supabase
        .from("photos")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", deletePhotoId);
    }

    await supabase
      .from("reports")
      .update({ status, reviewed_by: user?.id || null, reviewed_at: new Date().toISOString() })
      .eq("id", id);

    load();
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-3xl font-bold flex items-center gap-2.5">
            <Flag className="w-7 h-7 text-[var(--accent)]" />
            Reported Content
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Review photographs flagged by family members.
          </p>
        </div>

        {reports.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--border-color)] p-10 text-center text-sm text-[var(--text-secondary)]">
            No reports submitted. Everything looks peaceful!
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="rounded-3xl glass-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="font-semibold text-sm">{r.photo?.title || "Reported Photograph"}</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Reported by {r.reporter?.display_name || "Cousin"} • Reason: {r.reason}
                  </p>
                  <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full text-[11px] bg-[var(--bg-primary)] border border-[var(--border-color)] capitalize">
                    {r.status.replace("_", " ")}
                  </span>
                </div>
                {r.status === "open" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updateReport(r.id, "dismissed")}
                      className="px-3 py-1.5 rounded-xl border border-[var(--border-color)] text-xs font-medium cursor-pointer"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      onClick={() => updateReport(r.id, "action_taken", r.photo_id)}
                      className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-medium cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
