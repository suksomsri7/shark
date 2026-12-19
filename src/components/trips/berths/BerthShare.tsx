"use client";
// TRIPS L1.4 b2 ▸ B4 ขายแยกเตียง/แชร์ (ภาพ 08b share #2 ①–⑤) + B4c กล่องยืนยันแชร์ของพนักงาน (share #3) — ใบ L1.4-current §6.2 แถว B4 · B4c · §4.4 · §4.7
//   🔴 เพศ = ข้อมูลส่วนบุคคล ⚖️: ค่าที่พนักงานเลือกอยู่ใน state ของกล่องจองเท่านั้น (ไม่ลง URL/storage/log/data-*) แล้วส่ง action ถือ/จองเลย
//   🔴 "ห้องนี้รับเฉพาะ…" แสดงเฉพาะผู้มีสิทธิ์ดูผู้เดินทาง (บริการ/จอส่ง allowedSex = null ให้ผู้อื่น) · กล่องยืนยันไม่แสดงเพศของผู้อื่น
//   🔴 กติกาแชร์ตัดสินที่บริการตอนถือ — จอแสดงคำแนะนำล่วงหน้าเท่านั้น (OC-1: "ไม่ระบุ" ⇒ ต้องพนักงานยืนยันเฉพาะเมื่อห้องมีผู้เข้าพักแล้ว)
import { useTranslations } from "next-intl";
import { BTN, BTN_PRIMARY, Dialog } from "../ProductsScreenParts";
import type { BerthMapC, CabinC, ShareSex, ShareWhy } from "./berth-types";

/** เตียงหลักที่ว่างของห้อง (เลือกขายแยกเตียงได้) */
export const freeMains = (c: CabinC) => c.berths.filter((b) => b.bedKind !== "EXTRA" && b.status === "FREE");
/** ห้องมีผู้เข้าพักแล้ว (เตียงหลักถือ/ขาย) */
export const occupied = (c: CabinC) => c.berths.some((b) => b.bedKind !== "EXTRA" && (b.status === "HELD" || b.status === "SOLD"));
/** ขายแยกเตียงได้ตอนนี้ (ตามป้ายของบริการ sale.berths) — NOT_READY / WHOLE_ONLY / ไม่มีเตียงว่าง ⇒ ไม่ได้ */
export const byBedOk = (c: CabinC) => c.sellPerBerth && c.sale.berths.free > 0 && (c.sale.berths.state === "OPEN" || c.sale.berths.state === "NEEDS_SHOP");
/** ต้องกรอกเพศต่อเตียง: เพศเดียวกัน + สวิตช์เก็บเพศเปิด (§4.4 แถวล่าง) */
export const sexOn = (c: CabinC) => c.share.switchOn && c.share.mode === "SAME_GENDER";

const SEXES: ShareSex[] = ["M", "F", "X"];

export function ByBedSection({
  c,
  map,
  beds,
  sex,
  setBeds,
  setSex,
}: {
  c: CabinC;
  map: BerthMapC;
  beds: string[];
  sex: Record<string, ShareSex>;
  setBeds: (b: string[]) => void;
  setSex: (s: Record<string, ShareSex>) => void;
}) {
  const t = useTranslations("trips");
  const mains = c.berths.filter((b) => b.bedKind !== "EXTRA");
  const free = new Set(freeMains(c).map((b) => b.unitId));
  const ask = sexOn(c);
  const busy = occupied(c);
  const anyX = ask && beds.some((u) => sex[u] === "X");
  return (
    <div data-testid="berth-bybed" data-cabin={c.code} className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.bybed.pick")}</span>
        <div className="flex min-w-0 flex-wrap gap-1.5">
          {mains.map((b) => {
            const on = beds.includes(b.unitId);
            const can = free.has(b.unitId);
            return (
              <button
                key={b.unitId}
                type="button"
                data-testid="berth-bed-pick"
                data-unit={b.unitId}
                data-on={on ? "1" : "0"}
                aria-pressed={on}
                disabled={!can}
                onClick={() => setBeds(on ? beds.filter((x) => x !== b.unitId) : [...beds, b.unitId])}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-2 text-sm ${on ? "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] font-bold text-[color:var(--color-surface)]" : "border-[color:var(--color-line)] text-[color:var(--color-ink)]"} disabled:cursor-not-allowed disabled:text-[color:var(--color-muted)] disabled:line-through`}
              >
                {c.code}-{b.code}
              </button>
            );
          })}
        </div>
      </div>
      {c.share.needsShop ? (
        <p data-testid="berth-bybed-needsshop" className="rounded-lg border border-[color:var(--color-ink)] px-3 py-2 text-xs text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
          {[t("lvb.berth.share.needsShop"), ...(c.share.why && !(c.share.why === "UNKNOWN_SEX" && c.share.unknownSexOccupants) ? [t(`lvb.berth.share.why.${c.share.why}`)] : []), ...(c.share.unknownSexOccupants ? [t("lvb.berth.share.unknownN", { n: c.share.unknownSexOccupants })] : [])].join(" · ")}
        </p>
      ) : null}
      {ask ? (
        <div data-testid="berth-sexbox" className="flex min-w-0 flex-col gap-2 border-t border-[color:var(--color-line)] pt-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <b className="text-sm text-[color:var(--color-ink)]">{t("lvb.berth.sex.label")}</b>
            {map.can.viewPassengers && c.share.allowedSex ? (
              <span data-testid="berth-only-sex" className="rounded-md border border-[color:var(--color-ink)] px-2 py-0.5 text-xs font-bold text-[color:var(--color-ink)]">
                {t(`lvb.berth.share.onlyRoom.${c.share.allowedSex}`)}
              </span>
            ) : null}
          </div>
          {beds.length ? null : <span className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.sex.pickBedFirst")}</span>}
          {beds.map((u) => {
            const b = mains.find((x) => x.unitId === u);
            return (
              <div key={u} data-testid="berth-sex" data-unit={u} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[color:var(--color-ink)]">
                  {c.code}-{b?.code ?? ""}
                </span>
                <span role="group" aria-label={t("lvb.berth.sex.label")} className="inline-flex overflow-hidden rounded-lg border border-[color:var(--color-line)]">
                  {SEXES.map((v, i) => (
                    <button
                      key={v}
                      type="button"
                      data-testid="berth-sex-opt"
                      data-i={i}
                      aria-pressed={sex[u] === v}
                      onClick={() => setSex({ ...sex, [u]: v })}
                      className={`min-h-11 px-3 text-sm ${sex[u] === v ? "bg-[color:var(--color-ink)] font-bold text-[color:var(--color-surface)]" : "text-[color:var(--color-ink)]"}`}
                    >
                      {t(`lvb.berth.sex.${v}`)}
                    </button>
                  ))}
                </span>
              </div>
            );
          })}
          <p data-testid="berth-sex-why" className="rounded-lg border border-[color:var(--color-line)] px-3 py-2 text-xs text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
            <b className="text-[color:var(--color-ink)]">{t("lvb.berth.sex.whyTitle")}</b> · {t("lvb.berth.sex.why")}
          </p>
          {anyX ? (
            <p data-testid="berth-sex-x" data-busy={busy ? "1" : "0"} className="rounded-lg border border-[color:var(--color-ink)] px-3 py-2 text-xs text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
              {t(busy ? "lvb.berth.sex.xBusy" : "lvb.berth.sex.xFirst")}
            </p>
          ) : null}
        </div>
      ) : (
        <p data-testid="berth-bybed-nosex" className="text-xs text-[color:var(--color-muted)]">
          {t("lvb.berth.bybed.noSex")}
        </p>
      )}
    </div>
  );
}

/** ป้าย "ขายแยกเตียงยังไม่เปิด" ในกล่องจอง (① ค่าเริ่ม: เพศเดียวกัน + ยังไม่เปิดเก็บเพศ + ห้องว่าง) */
export function NotReadyNote() {
  const t = useTranslations("trips");
  return (
    <p data-testid="berth-bybed-notready" className="rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-xs text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
      <b className="block text-[color:var(--color-ink)]">{t("lvb.berth.share.notReady")}</b>
      {t("lvb.berth.bybed.notReadyBody")}
    </p>
  );
}

/**
 * B4c กล่องยืนยันแชร์ของพนักงาน — หัวข้อตาม SHARE_NEEDS_SHOP.details.why · ไม่แสดงเพศของผู้เข้าพักคนอื่น · ยืนยัน = ส่งคำขอเดิม + confirmShare
 * จำนวนผู้ไม่ทราบเพศแสดงเฉพาะเมื่อผังส่งมา (ผู้มีสิทธิ์ดูผู้เดินทาง)
 */
export function ShareConfirmDialog({ why, codes, unknownN, busy, canWhole, onCancel, onConfirm, onWhole }: { why: ShareWhy; codes: string; unknownN: number | null; busy: boolean; canWhole: boolean; onCancel: () => void; onConfirm: () => void; onWhole: () => void }) {
  const t = useTranslations("trips");
  return (
    <Dialog title={t(`lvb.berth.shareConfirm.title.${why}`)} onClose={onCancel} closeLabel={t("common.close")} busy={busy}>
      <div data-testid="berth-share-dialog" data-why={why} className="flex min-w-0 flex-col gap-3">
        <div className={`flex min-w-0 flex-col gap-1 rounded-lg border px-3 py-2 text-sm ${why === "UNKNOWN_SEX" ? "border-[color:var(--color-danger)] text-[color:var(--color-danger)]" : "border-[color:var(--color-ink)] text-[color:var(--color-ink)]"}`}>
          <b>⚠ {t("lvb.berth.share.needsShop")}</b>
          <span className="[overflow-wrap:anywhere]">{t(`lvb.berth.shareConfirm.body.${why}`, { codes })}</span>
          {why === "UNKNOWN_SEX" && unknownN ? <span data-testid="berth-share-unknown">{t("lvb.berth.share.unknownN", { n: unknownN })}</span> : null}
        </div>
        <p className="text-xs text-[color:var(--color-muted)]">{t("lvb.berth.shareConfirm.hidden")}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {canWhole ? (
            <button type="button" data-testid="berth-share-whole" className={BTN} disabled={busy} onClick={onWhole}>
              {t("lvb.berth.bybed.toWhole")}
            </button>
          ) : null}
          <button type="button" data-testid="berth-share-cancel" className={BTN} disabled={busy} onClick={onCancel}>
            {t("lvb.berth.confirm.cancel")}
          </button>
          <button type="button" data-testid="berth-share-go" className={BTN_PRIMARY} disabled={busy} onClick={onConfirm}>
            {t("lvb.berth.shareConfirm.go")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
