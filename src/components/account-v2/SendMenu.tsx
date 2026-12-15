"use client";

// SendMenu — ACCOUNT-FIX B1 · เมนู "ส่ง ▾" ของหัวเอกสาร (รวมปุ่มแชร์ลิงก์ + ลิงก์ชำระเงิน ที่เคยเป็นปุ่มแยก)
//   รายการที่ใช้ไม่ได้ยังอยู่ในเมนูพร้อมเหตุผลจริง (ไม่ใช่ "เร็ว ๆ นี้") · ไม่มีรายการใดรองรับชนิดเอกสารนี้เลย = ไม่วาดเมนู (ผู้เรียกตัดสิน)
//   ACC T6.1 (เลน 2) ▸ "ส่งถึงลูกค้า (อีเมล / LINE)…" = กล่อง SendDocDialog (ส่งเอกสาร/เตือนชำระ) — แทนรายการ "เตือนชำระ" เดิมในเมนู ⋯ ◂
import { useRef, useState, useTransition } from "react";
import { getOrCreatePublicLinkAction, revokePublicLinkAction } from "@/lib/modules/account/actions";
import { PortalMenu } from "./PortalMenu";
import { AccountIcon } from "./AccountIcon";
import { PayLinkButton, type PayLinkView } from "./PayLinkButton";
import { SendDocDialog, type SendDialogProps } from "./SendDocDialog";

export function SendMenu({
  systemId,
  docId,
  docNo,
  shareBlockReason,
  payLinkBlockReason,
  currentPayLink,
  send,
  showShare = true,
  showPayLink = true,
}: {
  /** ACC merge ▸ ชนิดเอกสารที่ไม่รองรับทั้งแชร์ลิงก์และลิงก์ชำระ (เช่น ใบเสนอราคา) = ไม่แสดงสองรายการนั้น (กติกา B1 "ชนิดที่ไม่รองรับไม่มีเมนู") — เมนูมีได้เพราะส่งถึงลูกค้า (T6.1) ◂ */
  showShare?: boolean;
  showPayLink?: boolean;
  /** ACC T6.1 ▸ ส่งถึงลูกค้า (null = เอกสารชนิดนี้ส่งไม่ได้ · blockReason = เหตุผลที่ส่งไม่ได้ตอนนี้) */
  send?: (SendDialogProps & { blockReason: string | null }) | null;
  systemId: string;
  docId: string;
  docNo: string | null;
  /** null = แชร์ลิงก์ได้ · ข้อความ = เหตุผลที่ทำไม่ได้ */
  shareBlockReason: string | null;
  payLinkBlockReason: string | null;
  currentPayLink: PayLinkView | null;
}) {
  const [open, setOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const anchorRef = useRef<HTMLDivElement>(null);
  const itemCls = "flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-[color:var(--color-surface-2)]";

  const share = () =>
    start(async () => {
      setOpen(false);
      setMsg("");
      const res = await getOrCreatePublicLinkAction(systemId, docId);
      if (!res.ok) {
        setMsg(res.reason);
        return;
      }
      const url = `${window.location.origin}/r/${res.token}`;
      try {
        await navigator.clipboard.writeText(url);
        setMsg("คัดลอกลิงก์แล้ว — ลูกค้าเปิดแล้วจะเห็นฟอร์มขอใบกำกับภาษี (ไม่ใช่ตัวเอกสาร)");
      } catch {
        setMsg(url);
      }
      window.setTimeout(() => setMsg(""), 4000);
    });

  const revoke = () =>
    start(async () => {
      setOpen(false);
      if (!window.confirm("เพิกถอนลิงก์ของเอกสารนี้? ลิงก์ที่ส่งให้ลูกค้าไปแล้วจะเปิดไม่ได้ (คัดลอกลิงก์อีกครั้ง = ได้ลิงก์ใหม่)")) return;
      const res = await revokePublicLinkAction(systemId, docId, true);
      setMsg(res.ok ? "เพิกถอนลิงก์เดิมแล้ว — ลิงก์ที่ส่งไปก่อนหน้าเปิดไม่ได้อีก" : res.reason);
      window.setTimeout(() => setMsg(""), 4000);
    });

  const Item = ({ label, reason, onClick, icon, testId }: { label: string; reason: string | null; onClick: () => void; icon: string; testId: string }) =>
    reason ? (
      <div className={`${itemCls} cursor-not-allowed opacity-60`} role="menuitem" aria-disabled title={reason} data-testid={testId}>
        <AccountIcon name={icon} className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <span className="block">{label}</span>
          <span className="block text-xs text-[color:var(--color-muted)]">{reason}</span>
        </span>
      </div>
    ) : (
      <button type="button" role="menuitem" className={itemCls} onClick={onClick} data-testid={testId}>
        <AccountIcon name={icon} className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{label}</span>
      </button>
    );

  return (
    <div className="relative inline-block" ref={anchorRef} data-testid="doc-send-menu">
      <button
        type="button"
        className="btn btn-ghost text-sm"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        disabled={pending}
        data-testid="doc-send-menu-btn"
      >
        {pending ? "กำลังสร้างลิงก์…" : "ส่ง ▾"}
      </button>
      <PortalMenu open={open} onClose={() => setOpen(false)} anchorRef={anchorRef} testId="doc-send-menu-items" className="min-w-[260px] rounded-lg border bg-[color:var(--color-surface)] py-1 shadow-[0_8px_24px_rgba(10,10,10,.08)]">
        {send && (
          <Item
            label="ส่งถึงลูกค้า (อีเมล / LINE)…"
            reason={send.blockReason ?? (!send.email.available && !send.line.available ? (send.email.reason ?? send.line.reason) : null)}
            onClick={() => {
              setOpen(false);
              setSendOpen(true);
            }}
            icon="mail"
            testId="btn-send-doc"
          />
        )}
        {showShare && <Item label="คัดลอกลิงก์เอกสาร (หน้าให้ลูกค้าขอใบกำกับภาษี)" reason={shareBlockReason} onClick={share} icon="link" testId="btn-share-link" />}
        {/* audit 1214 S2-A (R2 ต่ำ) ▸ เพิกถอนลิงก์ที่ส่งไปแล้ว (ลิงก์เก่าเปิดไม่ได้ทันที · คัดลอกใหม่ = ได้ลิงก์ใหม่) ◂ */}
        {showShare && !shareBlockReason && <Item label="เพิกถอนลิงก์เอกสารที่ส่งไปแล้ว" reason={null} onClick={revoke} icon="link" testId="btn-revoke-link" />}
        {showPayLink && (
          <Item
            label="ลิงก์ชำระเงิน / QR พร้อมเพย์"
            reason={payLinkBlockReason}
            onClick={() => {
              setOpen(false);
              setPayOpen(true);
            }}
            icon="qr"
            testId="btn-pay-link"
          />
        )}
      </PortalMenu>
      {msg && (
        <span
          role="status"
          // UR7: ข้อความยาว (มีลิงก์) เคย whitespace-nowrap ชิดขวาปุ่ม → หลุดขอบซ้ายจอที่ 412 · ตอนนี้ลอยกลางจอด้านบน กว้างไม่เกินจอ ตัดบรรทัดได้
          className="fixed inset-x-4 top-4 z-[70] mx-auto w-fit max-w-[min(28rem,calc(100vw-2rem))] break-words rounded-lg border bg-[color:var(--color-surface)] px-3 py-2 text-xs shadow-[0_8px_24px_rgba(10,10,10,.12)] [overflow-wrap:anywhere]"
          data-testid="share-link-msg"
        >
          {msg}
        </span>
      )}
      {send && !send.blockReason && <SendDocDialog open={sendOpen} onClose={() => setSendOpen(false)} p={send} />}
      {payLinkBlockReason === null && (
        <PayLinkButton systemId={systemId} docId={docId} docNo={docNo} current={currentPayLink} open={payOpen} onOpenChange={setPayOpen} hideTrigger />
      )}
    </div>
  );
}

export default SendMenu;
