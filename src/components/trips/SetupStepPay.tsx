"use client";
// TRIPS T1.9b ▸ ขั้น 3 รับเงิน + LINE (ภาพ 14ข-3 ง1–ง3): พร้อมเพย์ระดับร้าน (เฉพาะเมื่อยังไม่มีผู้รับ · D-6) + สถานะ LINE OA (อ่านอย่างเดียว + ลิงก์ · D-5)
//   🔴 "ใช้กับทุกระบบของร้าน" อยู่ก่อนช่องกรอกเสมอ · เลขที่มีแล้วแสดงแบบปิดบัง 4 ตัวท้ายเท่านั้น · ผู้ไม่ใช่เจ้าของ/ผู้จัดการ ⇒ ไม่มีช่องกรอก
//   ไฟล์นี้มีชิ้นท้ายของขั้น 2 ด้วย (แถวรูป/Excel · การ์ดล่าง "ขั้น 3/4 · ขั้น 4/4 · หลังเปิดร้าน") — แยกจาก SetupStepProduct เพราะงบบรรทัด §2
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { SetupVM } from "@/lib/modules/trips/onboarding-core";
import { saveSetupPromptpayAction } from "@/lib/modules/trips/onboarding-actions";
import { BTN, BTN_PRIMARY, CARD, ErrorLine, INPUT } from "./ProductsScreenParts";
import { DOT, NAV_BTN, NAV_PRIMARY, Notice, SetupNav, useSetupErrText, withTimeout } from "./SetupParts";
const ICON = "w-5 shrink-0 text-center text-[color:var(--color-ink-soft)]"; // X6: ไอคอนแถวรูป ↑ / Excel ↓ (ภาพ 14ข)

/** การ์ดล่างของขั้น 2 (§5 next3.card · next4.card · after.card) */
export function NextStepCards({ vm, className = "" }: { vm: SetupVM; className?: string }) {
  const t = useTranslations("trips");
  const cards: [string, string][] = [
    [`${t("setup.step.of", { n: 3 })} · ${t("setup.step.3")}`, t("setup.next3.card")],
    [`${t("setup.step.of", { n: 4 })} · ${t("setup.step.4")}`, t("setup.next4.card", { url: vm.booking.bookUrl.replace(/^https?:\/\//, "") })],
    [t("setup.afterTitle"), t("setup.after.card")],
  ];
  return (
    <div className={`grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-3 ${className}`}>
      {cards.map(([title, body]) => (
        <section key={title} className={CARD}>
          <h3 className="font-bold">{title}</h3>
          <p className="text-sm text-[color:var(--color-ink-soft)]">{body}</p>
        </section>
      ))}
    </div>
  );
}

/** แถว "เพิ่มรูปและคำบรรยาย" (ก่อนสร้าง = ปิด · หลังสร้าง = ลิงก์ #content · ไม่มีผู้ช่วย AI · X-6) + แถว Excel "เร็ว ๆ นี้" (T1.10) ของขั้น 2 */
export function PhotoImportRows({ base, createdId }: { base: string; createdId: string | null }) {
  const t = useTranslations("trips");
  return (
    <>
      {createdId ? (
        <a data-testid="trips-setup-photos" href={`${base}/products?p=${encodeURIComponent(createdId)}#content`} className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[color:var(--color-line)] px-3 py-2 text-sm">
          <span aria-hidden className={ICON}>
            ↑
          </span>
          <span className="min-w-0 flex-1">
            {t("setup.photos.label")} <span className="block text-[color:var(--color-muted)]">{t("setup.photos.hint")}</span>
          </span>
          ›
        </a>
      ) : (
        <div data-testid="trips-setup-photos" aria-disabled="true" className="flex items-center gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-muted)]">
          <span aria-hidden className={ICON}>
            ↑
          </span>
          <span className="min-w-0 flex-1">
            {t("setup.photos.label")} <span className="block">{t("setup.photos.first")}</span>
          </span>
        </div>
      )}
      <div data-testid="trips-setup-import" data-soon="true" className="flex items-center justify-between gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-muted)]">
        <span aria-hidden className={ICON}>
          ↓
        </span>
        <span className="min-w-0 flex-1">
          {t("setup.import.label")} <span className="block">{t("setup.import.hint")}</span>
        </span>
        <span className="whitespace-nowrap rounded-md border border-[color:var(--color-line)] px-2">{t("setup.type.soon")}</span>
      </div>
    </>
  );
}

export default function SetupStepPay({ vm, base, unitSlug }: { vm: SetupVM; base: string; unitSlug: string }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const errText = useSetupErrText();
  const [num, setNum] = useState("");
  const [name, setName] = useState(vm.shop.name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const rc = vm.receiver;
  const usable = vm.steps[2]?.state === "DONE"; // มติรอบ 8 V8: เกณฑ์เดียวกับขั้น 4/บริการ (receiverFor) — แถวโปรไฟล์ที่ใช้ไม่ได้ ⇒ บอกเหตุ ไม่ขึ้น ✓
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await withTimeout(saveSetupPromptpayAction(unitSlug, { promptpayId: num.replace(/[\s-]/g, ""), ...(name.trim() ? { displayName: name.trim() } : {}) }));
      if (r.ok) router.refresh();
      else setErr(r.code === "RECEIVER_EXISTS" ? `${errText(r)} · ${t("setup.pay.lostNotSaved")}` : errText(r)); // Z5: ผู้แพ้รู้ว่าเลขของตนไม่ถูกบันทึก
      if (!r.ok && r.code === "RECEIVER_EXISTS") router.refresh(); // X3: แท็บที่แพ้ตอนตั้งพร้อมกัน ⇒ โหลดสถานะ "มีบัญชีแล้ว"
    } catch {
      setErr(errText({ ok: false, code: "NET" }));
    } finally {
      setBusy(false);
    }
  };
  const line = vm.line;
  const lineText = line.state === "UNIT_OA" ? t("setup.line.unit", { name: line.name ?? "" }) : line.state === "TENANT_HAS_OA" ? t("setup.line.tenant") : t("setup.line.none");
  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <section data-testid="trips-setup-promptpay" className={CARD}>
        <h2 className="text-base font-bold">{t("setup.pay.title")}</h2>
        <p className="text-sm text-[color:var(--color-ink-soft)]">{t("setup.pay.direct")}</p>
        {rc && !usable ? <Notice mark="!">{t("setup.err.NO_RECEIVER")}</Notice> : null}
        {rc && usable ? (
          <p data-testid="trips-setup-receiver" data-source={rc.source} className="flex items-center gap-2 rounded-xl border-2 border-[color:var(--color-ink)] px-3 py-2 text-sm font-bold">
            <span aria-hidden className={`${DOT} bg-[color:var(--color-ink)] text-[color:var(--color-surface)]`}>
              ✓
            </span>
            {t("setup.pay.exists", { name: rc.displayName, last4: rc.masked.replace(/\D/g, "").slice(-4) })}
          </p>
        ) : null}
        <Notice>{t("setup.pay.allSystems")}</Notice>
        {rc ? <ErrorLine text={err} /> : null}
        {rc ? (
          <a href="/app/settings/payment" className="w-fit text-sm underline">{`${t("setup.pay.manage")} ›`}</a>
        ) : vm.actor.can.payment ? (
          <>
            <label className="flex min-w-0 flex-col gap-1 text-sm">
              {t("setup.pay.number")}
              <input className={INPUT} inputMode="numeric" autoComplete="off" value={num} onChange={(e) => setNum(e.target.value)} />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm">
              {t("setup.pay.name")}
              <input className={INPUT} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <ErrorLine text={err} />
            <button type="button" className={`${BTN_PRIMARY} w-fit`} disabled={busy || !num.trim()} onClick={() => void save()}>
              {t("setup.pay.save")}
            </button>
          </>
        ) : (
          <Notice testid="trips-setup-missing-perm" mark="!">
            <strong>{t("setup.pay.staff")}</strong>
          </Notice>
        )}
      </section>
      <section data-testid="trips-setup-line" data-state={line.state} className={CARD}>
        <p className="flex items-center gap-2 text-sm font-bold">
          <span aria-hidden className={`${DOT} ${line.state === "UNIT_OA" ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : "border border-[color:var(--color-ink-soft)]"}`}>
            {line.state === "UNIT_OA" ? "✓" : ""}
          </span>
          {lineText}
        </p>
        {line.state !== "UNIT_OA" ? (
          <a href={line.chatSystemId ? `/app/sys/${line.chatSystemId}` : "/app/settings/systems"} className={`${BTN} w-fit`}>
            {t("setup.line.open")}
          </a>
        ) : null}
        <p className="text-sm text-[color:var(--color-ink-soft)]">{t("setup.line.note")}</p>
      </section>
      <SetupNav className="lg:col-span-2">
        <a data-testid="trips-setup-back" href={`${base}/setup?step=2`} className={`${NAV_BTN} lg:mr-auto`}>
          {t("setup.back")}
        </a>
        <a data-testid="trips-setup-skip-step" href={`${base}/setup?step=4`} className={NAV_BTN}>
          {t("setup.skipNow")}
        </a>
        <a data-testid="trips-setup-next" href={`${base}/setup?step=4`} className={NAV_PRIMARY}>
          {t("setup.next.4")}
        </a>
      </SetupNav>
    </div>
  );
}
