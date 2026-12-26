"use client";

// ACC T7.9 (Job C) — "พักการตามหนี้" ของเอกสาร (แทนป้าย "โต้แย้ง")
//   • พักอยู่ = แถบเหลืองบอกเหตุผล · ใคร/เมื่อไร + ปุ่ม "เลิกพัก"
//   • ยังไม่พัก = ซ่อน · เปิดฟอร์มเมื่อกด ⋯ "พักการตามหนี้…" (ลิงก์ #collection-hold — หน้าเอกสารเป็น server component ส่ง closure ลงเมนูไม่ได้)
//   ผลของการพัก: เลขาตามหนี้ไม่เสนอส่งเตือน · กติกาเตือนชำระอ่านธงได้ · อายุหนี้ยังแสดงยอด (ไม่ตัดออก)
import { useEffect, useState } from "react";
import { useOwnAi } from "@/lib/ui/own-ai-context"; // H2-R1 ◂
import { setCollectionHoldAction } from "@/lib/modules/account/collection-hold-actions";

// ⚠️ DocDetailPage (server) มีสำเนาสตริงนี้ — ห้าม import ค่าจากไฟล์ "use client" ไปใช้ฝั่ง server
const COLLECTION_HOLD_ANCHOR = "collection-hold";

export function CollectionHoldPanel({
  systemId,
  docId,
  backTo,
  hold,
  byName,
}: {
  systemId: string;
  docId: string;
  backTo: string;
  hold: { reason: string; at: string } | null;
  byName: string | null;
}) {
  const ownAi = useOwnAi(); // H2-R1 ◂
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const sync = () => {
      if (window.location.hash === `#${COLLECTION_HOLD_ANCHOR}`) setOpen(true);
    };
    sync();
    // ลิงก์ของ Next (pushState) ไม่ยิง hashchange ⇒ ฟังการคลิกลิงก์ "#collection-hold" ตรง ๆ ด้วย (เมนู ⋯ อยู่ใน portal)
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.(`a[href$="#${COLLECTION_HOLD_ANCHOR}"]`);
      if (a) {
        setOpen(true);
        setTimeout(() => document.getElementById(COLLECTION_HOLD_ANCHOR)?.scrollIntoView({ block: "center" }), 50);
      }
    };
    window.addEventListener("hashchange", sync);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("hashchange", sync);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  const close = () => {
    history.replaceState(null, "", window.location.pathname + window.location.search);
    setOpen(false);
  };

  if (hold) {
    const at = new Date(hold.at).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
    return (
      <div id={COLLECTION_HOLD_ANCHOR} className="card flex flex-col gap-2 border-amber-300 bg-amber-50 sm:flex-row sm:items-center sm:justify-between" data-testid="collection-hold-active">
        <div className="text-sm">
          <p className="font-medium text-amber-900">พักการตามหนี้อยู่</p>
          <p className="text-amber-900">เหตุผล: {hold.reason || "—"}</p>
          <p className="text-xs text-amber-800">
            ตั้งเมื่อ {at}
            {byName ? ` · โดย ${byName}` : ""} · {ownAi ? "เลขาและ" : ""}การเตือนชำระจะไม่ทวงใบนี้ · ยอดยังนับในอายุหนี้
          </p>
        </div>
        <form action={setCollectionHoldAction}>
          <input type="hidden" name="systemId" value={systemId} />
          <input type="hidden" name="id" value={docId} />
          <input type="hidden" name="hold" value="0" />
          <input type="hidden" name="backTo" value={backTo} />
          <button type="submit" className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-sm" data-testid="collection-hold-clear">
            เลิกพัก
          </button>
        </form>
      </div>
    );
  }
  if (!open) return null;
  return (
    <form id={COLLECTION_HOLD_ANCHOR} action={setCollectionHoldAction} className="card flex flex-col gap-3" data-testid="collection-hold-form">
      <div>
        <p className="font-medium">พักการตามหนี้ของใบนี้</p>
        <p className="text-sm text-[color:var(--color-muted)]">ใช้เมื่อลูกค้าโต้แย้งยอด หรือตกลงเลื่อนชำระ — {ownAi ? "เลขาและ" : ""}การเตือนชำระจะไม่ทวงจนกว่าจะเลิกพัก · ยอดยังนับในอายุหนี้</p>
      </div>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="id" value={docId} />
      <input type="hidden" name="hold" value="1" />
      <input type="hidden" name="backTo" value={backTo} />
      <label className="flex flex-col gap-1 text-sm">
        เหตุผล (เก็บในประวัติ)
        <input name="reason" required minLength={3} maxLength={300} className="rounded-lg border px-3 py-2" placeholder="เช่น ลูกค้าแจ้งว่าของชำรุด รอตรวจ" data-testid="collection-hold-reason" />
      </label>
      <div className="flex gap-2">
        <button type="submit" className="rounded-lg bg-[color:var(--color-ink)] px-3 py-1.5 text-sm text-[color:var(--color-surface)]" data-testid="collection-hold-submit">
          พักการตามหนี้
        </button>
        <button type="button" onClick={close} className="rounded-lg border px-3 py-1.5 text-sm">
          ยกเลิก
        </button>
      </div>
    </form>
  );
}
