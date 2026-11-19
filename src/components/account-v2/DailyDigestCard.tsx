"use client";

// ACC T7.5 ▸ การ์ด "งานวันนี้ของเลขา" บนหน้าหลักบัญชี — โหลดเองหลังหน้าเปิด (คำขอของตัวเอง · ไม่เพิ่มงบคำสั่งของหน้าหลัก)
//   ปุ่ม "ให้เลขาร่างรายจ่ายจากบิล" / "ให้เลขาตามหนี้" = สร้างข้อเสนอผ่านชั้นเครื่องมือของเลขา (รั้ว T7.6) แล้วเปิดแผงผู้ช่วยให้คนยืนยัน
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { loadDailyDigestAction } from "@/lib/modules/account/assistant-daily-actions";
import { proposeCollectionsAction, proposeInboxDraftsAction } from "@/lib/ai/account-screen-actions";
import type { DailyDigest } from "@/lib/modules/account/assistant-daily";
import { AI_PROPOSAL_DONE_EVENT } from "@/lib/ui/ai-events";

const openAssistant = () => window.dispatchEvent(new CustomEvent("app:ai-open"));
const LEVEL_COLOR: Record<string, string> = { HIGH: "var(--color-danger)", MEDIUM: "var(--color-ink)", INFO: "var(--color-muted)" };

export function DailyDigestCard({ systemId }: { systemId: string }) {
  const [digest, setDigest] = useState<DailyDigest | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  // ACC T7.9 ▸ โหลดใหม่เมื่อยืนยันข้อเสนอในแผงผู้ช่วยสำเร็จ (AI_PROPOSAL_DONE_EVENT) — ไม่ต้องรีโหลดทั้งหน้า ◂
  const [rev, setRev] = useState(0);
  useEffect(() => {
    const bump = () => setRev((n) => n + 1);
    window.addEventListener(AI_PROPOSAL_DONE_EVENT, bump);
    return () => window.removeEventListener(AI_PROPOSAL_DONE_EVENT, bump);
  }, []);
  useEffect(() => {
    let alive = true;
    loadDailyDigestAction(systemId)
      .then((r) => {
        if (!alive) return;
        if (r.ok) {
          setDigest(r.digest);
          setErr(null);
        } else setErr(r.reason);
      })
      .catch(() => alive && setErr("โหลดสรุปงานวันนี้ไม่สำเร็จ"));
    return () => {
      alive = false;
    };
  }, [systemId, rev]);

  const run = (fn: () => Promise<{ ok: boolean; note: string }>) =>
    start(async () => {
      const r = await fn();
      setNote({ ok: r.ok, text: r.note });
      if (r.ok) openAssistant();
    });

  const hasInbox = digest?.items.some((i) => i.group === "INBOX");
  const hasRcv = digest?.items.some((i) => i.group === "RECEIVABLE");

  return (
    <section className="card flex flex-col gap-3 p-4" data-testid="dash-daily-digest" data-rev={rev}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">งานวันนี้ของเลขา</h2>
          <p className="text-xs text-[color:var(--color-muted)]">{digest ? digest.summaryTh : err ?? "กำลังดูสมุดของวันนี้…"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasInbox && (
            <button type="button" className="btn btn-sm min-h-[40px]" disabled={pending} onClick={() => run(() => proposeInboxDraftsAction(systemId))} data-testid="digest-inbox-drafts">
              {pending ? "กำลังเตรียม…" : "ให้เลขาร่างรายจ่ายจากบิล"}
            </button>
          )}
          {hasRcv && (
            <button type="button" className="btn btn-sm min-h-[40px]" disabled={pending} onClick={() => run(() => proposeCollectionsAction(systemId))} data-testid="digest-collections">
              {pending ? "กำลังเตรียม…" : "ให้เลขาตามหนี้"}
            </button>
          )}
        </div>
      </div>
      {note && (
        <p className="text-sm" style={{ color: note.ok ? "var(--color-ink)" : "var(--color-danger)" }} data-testid="digest-note">
          {note.text}
        </p>
      )}
      {digest && digest.items.length > 0 && (
        <ul className="flex flex-col divide-y" data-testid="digest-items">
          {digest.items.map((it) => (
            <li key={it.key} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm" data-testid="digest-item" data-group={it.group} data-level={it.level}>
              <div className="min-w-0 flex-1">
                <div className="font-medium" style={{ color: LEVEL_COLOR[it.level] }}>
                  {it.titleTh}
                </div>
                {it.detailTh && <div className="text-xs text-[color:var(--color-muted)]">{it.detailTh}</div>}
              </div>
              {it.href && (
                <Link href={it.href} className="shrink-0 text-xs underline" data-testid="digest-item-link">
                  ดู
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {digest && <p className="text-xs text-[color:var(--color-muted)]">{digest.noteTh}</p>}
    </section>
  );
}
