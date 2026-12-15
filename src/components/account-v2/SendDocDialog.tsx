"use client";

// SendDocDialog.tsx — ACC T6.1 (เลน 2 · T6b) ▸ กล่อง "ส่งถึงลูกค้า" ของเมนู "ส่ง ▾" (อีเมล · LINE · ส่งเอกสาร/เตือนชำระ · ไทย/อังกฤษ)
//   ช่องทางที่ใช้ไม่ได้แสดงเหตุผลจริง (เช่น "ยังไม่มีช่องทางส่งอีเมล") — ไม่มีปุ่มส่งที่กดแล้วไม่เกิดอะไร
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { previewDocSendAction, sendDocAction } from "@/lib/modules/account/t6b-actions";
import { Modal } from "./Modal";

export type SendDialogChannel = { available: boolean; reason: string | null; to: string | null; transport: string };
export type SendDialogProps = {
  systemId: string;
  docId: string;
  email: SendDialogChannel;
  line: SendDialogChannel;
  /** null = เตือนชำระได้ · ข้อความ = เหตุผลที่เตือนไม่ได้ */
  remindBlockReason: string | null;
  linkNote: string | null;
};

export function SendDocDialog({ open, onClose, p }: { open: boolean; onClose: () => void; p: SendDialogProps }) {
  const router = useRouter();
  const [channel, setChannel] = useState<"EMAIL" | "LINE">(p.email.available || !p.line.available ? "EMAIL" : "LINE");
  const [purpose, setPurpose] = useState<"DOCUMENT" | "REMINDER">("DOCUMENT");
  const [language, setLanguage] = useState<"TH" | "EN">("TH");
  const [to, setTo] = useState(p.email.to ?? "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  // audit 1214 รอบ 2 (C9 · S-L3) ▸ อีเมลที่ไม่ใช่ของผู้ติดต่อ = ต้องติ๊กยืนยันที่เห็นชัด (server ตรวจซ้ำ) ◂
  const [confirmNew, setConfirmNew] = useState(false);
  const isNewRecipient = channel === "EMAIL" && to.trim() !== "" && to.trim().toLowerCase() !== (p.email.to ?? "").trim().toLowerCase();
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const state = channel === "EMAIL" ? p.email : p.line;

  useEffect(() => {
    if (!open) return;
    let alive = true;
    previewDocSendAction({ systemId: p.systemId, docId: p.docId, purpose, language, channel }).then((r) => {
      if (!alive) return;
      if (r.ok) {
        setSubject(r.preview.subject);
        setBody(r.preview.body);
      } else setErr(r.reason);
    });
    return () => {
      alive = false;
    };
  }, [open, purpose, language, channel, p.systemId, p.docId]);

  const send = () =>
    start(async () => {
      setErr(null);
      const r = await sendDocAction({ systemId: p.systemId, docId: p.docId, purpose, language, channel, to: channel === "EMAIL" ? to : undefined, subject, body, confirmNewRecipient: isNewRecipient && confirmNew });
      if (!r.ok) {
        setErr(r.reason);
        router.refresh();
        return;
      }
      setDone(r.message);
      router.refresh();
    });

  const tab = (v: "EMAIL" | "LINE", label: string, s: SendDialogChannel) => (
    <button type="button" className={`btn text-sm ${channel === v ? "btn-primary" : "btn-ghost"}`} onClick={() => setChannel(v)} aria-pressed={channel === v} data-testid={`send-ch-${v}`}>
      {label}
      {!s.available && <span className="ml-1 text-xs">(ใช้ไม่ได้)</span>}
    </button>
  );

  return (
    <Modal open={open} title="ส่งถึงลูกค้า" onClose={onClose} testId="send-doc-modal" size="lg">
      {done ? (
        <div className="flex flex-col gap-3 text-sm">
          <p role="status" data-testid="send-doc-done">{done}</p>
          <div className="flex justify-end">
            <button type="button" className="btn btn-primary text-sm" onClick={() => { setDone(null); onClose(); }} data-testid="send-doc-close">ปิด</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <div className="flex flex-wrap gap-2" role="group" aria-label="ช่องทาง">
            {tab("EMAIL", "อีเมล", p.email)}
            {tab("LINE", "LINE", p.line)}
          </div>
          {state.reason && (
            <p className="rounded border border-[color:var(--color-tag-amber)] px-2 py-1 text-xs" data-testid="send-ch-reason">
              {state.reason}
            </p>
          )}
          {state.transport === "CAPTURE" && state.available && (
            <p className="text-xs text-[color:var(--color-muted)]" data-testid="send-capture-note">โหมดทดสอบ: ระบบเก็บข้อความไว้ในบันทึกการส่ง ไม่ได้ส่งออกจริง</p>
          )}
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-xs">
              ส่งอะไร
              <select className="input" value={purpose} onChange={(e) => setPurpose(e.target.value === "REMINDER" ? "REMINDER" : "DOCUMENT")} data-testid="send-purpose">
                <option value="DOCUMENT">ส่งเอกสาร</option>
                <option value="REMINDER" disabled={!!p.remindBlockReason}>
                  เตือนชำระ{p.remindBlockReason ? ` — ${p.remindBlockReason}` : ""}
                </option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              ภาษาข้อความ
              <select className="input" value={language} onChange={(e) => setLanguage(e.target.value === "EN" ? "EN" : "TH")} data-testid="send-language">
                <option value="TH">ไทย</option>
                <option value="EN">อังกฤษ</option>
              </select>
            </label>
          </div>
          {channel === "EMAIL" ? (
            <label className="flex flex-col gap-1 text-xs">
              ถึง (อีเมล)
              <input className="input" type="email" value={to} onChange={(e) => { setTo(e.target.value); setConfirmNew(false); }} maxLength={200} data-testid="send-to" />
            </label>
          ) : (
            p.line.available && <p className="text-xs" data-testid="send-line-to">ถึง: {p.line.to ?? "—"} (ผ่าน LINE OA ของร้าน)</p>
          )}
          {isNewRecipient && (
            <label className="flex items-start gap-2 rounded-md border border-[color:var(--color-warn,#b45309)] p-2 text-xs" data-testid="send-confirm-new">
              <input type="checkbox" className="mt-0.5" checked={confirmNew} onChange={(e) => setConfirmNew(e.target.checked)} data-testid="send-confirm-new-box" />
              <span>
                {p.email.to ? `${to.trim()} ไม่ใช่อีเมลที่บันทึกไว้ของผู้ติดต่อ (${p.email.to})` : `ผู้ติดต่อยังไม่มีอีเมลที่บันทึกไว้ — ${to.trim()} เป็นที่อยู่ใหม่`} · ยืนยันว่าจะส่งเอกสารไปที่อยู่นี้
              </span>
            </label>
          )}
          {channel === "EMAIL" && (
            <label className="flex flex-col gap-1 text-xs">
              หัวเรื่อง
              <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} data-testid="send-subject" />
            </label>
          )}
          <label className="flex flex-col gap-1 text-xs">
            ข้อความ
            <textarea className="input min-h-[160px]" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} data-testid="send-body" />
          </label>
          {p.linkNote && <p className="text-xs text-[color:var(--color-muted)]">{p.linkNote}</p>}
          <p className="text-xs text-[color:var(--color-muted)]">ไม่แนบไฟล์ — ลูกค้าเปิดดู/ดาวน์โหลด PDF จากลิงก์ในข้อความ · แก้แม่แบบข้อความได้ที่ตั้งค่า › ส่งเอกสาร · เตือนชำระ</p>
          {err && (
            <p className="text-xs text-[color:var(--color-danger)]" role="alert" data-testid="send-doc-error">
              {err}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost text-sm" onClick={onClose}>ยกเลิก</button>
            <button type="button" className="btn btn-primary text-sm disabled:cursor-not-allowed disabled:opacity-40" disabled={pending || !state.available || !body.trim() || (isNewRecipient && !confirmNew)} onClick={send} data-testid="send-doc-submit">
              {pending ? "กำลังส่ง…" : "ส่ง"}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
