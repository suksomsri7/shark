"use client";
// HR H4.5 ▸ ส่วนที่กดได้ของ LINE พนักงาน (brief hr-brief-H4.5 R11 · ไม่มี mockup — ตามการ์ดของหน้า "ของฉัน"/หน้าตั้งค่า HR)
//   การ์ด "LINE ของฉัน" (/app/me/hr/profile): สถานะ · ขอรหัสผูก (แสดงครั้งเดียว + เวลาหมดอายุ + ลิงก์เปิดแชท OA) · ยกเลิกผูก · ประโยค PDPA
//   การ์ดค่าตั้ง (หน้าตั้งค่า HR): เปิด/ปิด · ชนิดเหตุการณ์ · ทันที/สรุป · เวลาสรุป · เพดาน/เดือน · OA สำรอง · "ส่งเดือนนี้ N / เพดาน" · ป้ายยังไม่ได้ทดสอบกับ OA จริง
//   (ชิปหน้าโปรไฟล์พนักงานเรนเดอร์ฝั่ง server ในหน้าเอง — หน้าโปรไฟล์มี client component ได้ตัวเดียว: qc-hf-hr-privacy S-2)
//   🔴 ไฟล์นี้ไม่ import อะไรที่ถึงฐาน/แชท/แพลตฟอร์ม — ข้อมูลมาจากหน้า server · action ส่งมาเป็น prop · รหัสผูกอยู่ใน state ของจอเท่านั้น ◂
import { useActionState, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl"; // HR VIS-5e · C ▸ L10: useLocale ◂
import { HrTimeField } from "./date-fields"; // HR VIS-5e · C ▸ D11 ◂
import { dayLabel } from "./period-label"; // HR VIS-5e · C ▸ L10 ◂

type Res = { ok: boolean; reason?: string } | null;
type CodeRes = { ok: true; code: string; deepLink: string | null; expiresAt: string } | { ok: false; reason: string } | null;
const btn = "btn btn-primary min-h-[44px] text-sm";
const ghost = "btn btn-ghost min-h-[44px] text-sm";
const muted = "text-xs text-[color:var(--color-muted)]";
const danger = "text-xs text-[color:var(--color-danger)]";
const bkkTime = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3_600_000).toISOString().slice(11, 16); // HR VIS-5e · C ▸ L10: 24 ชม. เวลาไทย ไม่ผูกภาษา ◂
const bkkDate = (iso: string, lc: string) => dayLabel(new Date(iso), lc); // HR VIS-5e · C ▸ L10: th "14 พ.ย. 2569" · en "14 Nov 2026" ◂

export type LineSelfStatus = { state: "NONE" | "PENDING" | "ACTIVE" | "NOT_AVAILABLE"; linkedAt: string | null; displayName: string | null; shopEnabled: boolean };

/** การ์ด "LINE ของฉัน" — ตัวตนจาก session ฝั่ง action เสมอ (การ์ดไม่ส่ง id ใด ๆ) */
export function LineSelfCard({
  status,
  canWrite,
  issueAction,
  unlinkAction,
}: {
  status: LineSelfStatus;
  canWrite: boolean;
  issueAction: () => Promise<CodeRes>;
  unlinkAction: () => Promise<Res>;
}) {
  const t = useTranslations("hr.line");
  const lc = useLocale(); // HR VIS-5e · C ▸ L10 ◂
  const [code, setCode] = useState<CodeRes>(null);
  const [unl, setUnl] = useState<Res>(null);
  const [pending, start] = useTransition();
  const active = status.state === "ACTIVE" && !unl?.ok;
  const stateText = active ? t("stateActive") : status.state === "PENDING" ? t("statePending") : status.state === "NOT_AVAILABLE" ? t("stateNotAvailable") : t("stateNone");
  return (
    <section className="card flex flex-col gap-2 p-4" data-testid="hr-self-line-card">
      <h2 className="text-sm font-semibold">{t("title")}</h2>
      <p className="text-sm" data-testid="hr-self-line-status">
        {stateText}
        {active && status.displayName ? ` · ${t("linkedAs", { name: status.displayName })}` : ""}
        {active && status.linkedAt ? ` · ${t("linkedAt", { date: bkkDate(status.linkedAt, lc) })}` : ""}{/* HR VIS-5e · C ▸ L10 ◂ */}
      </p>
      <p className={muted}>{t("pdpa")}</p>
      {!status.shopEnabled && <p className={muted}>{t("shopOff")}</p>}
      {canWrite && status.shopEnabled && !active && status.state !== "NOT_AVAILABLE" && (
        <button
          type="button"
          className={`${btn} self-start`}
          disabled={pending}
          data-testid="hr-self-line-link"
          onClick={() => start(async () => setCode(await issueAction()))}
        >
          {t("getCode")}
        </button>
      )}
      {code?.ok && (
        <div className="flex flex-col gap-1 rounded-lg border p-3">
          <span className="font-mono text-lg font-semibold tracking-widest" data-testid="hr-self-line-code">
            {code.code}
          </span>
          <span className={muted}>{t("codeHint", { time: bkkTime(code.expiresAt) })}</span>
          {code.deepLink && (
            <a href={code.deepLink} className={`${ghost} self-start`} target="_blank" rel="noopener noreferrer" data-testid="hr-self-line-deeplink">
              {t("openLine")}
            </a>
          )}
        </div>
      )}
      {code && !code.ok && (
        <p role="alert" className={danger}>
          {code.reason}
        </p>
      )}
      {active && (
        <button type="button" className={`${ghost} self-start`} disabled={pending} data-testid="hr-self-line-unlink" onClick={() => start(async () => setUnl(await unlinkAction()))}>
          {t("unlink")}
        </button>
      )}
      {unl && (
        <p role={unl.ok ? "status" : "alert"} className={unl.ok ? muted : danger}>
          {unl.ok ? t("unlinked") : unl.reason}
        </p>
      )}
    </section>
  );
}

export type LineSettingsData = {
  enabled: boolean;
  events: Record<"ROSTER" | "LEAVE" | "OT" | "SWAP" | "SLIP", boolean>;
  mode: "IMMEDIATE" | "DIGEST";
  digestAt: string;
  monthlyCap: number;
  unitId: string | null;
};
const EVENTS = ["ROSTER", "LEAVE", "OT", "SWAP", "SLIP"] as const;

/** การ์ดค่าตั้งแจ้งเตือน LINE ของระบบ HR (ผู้ตั้งค่า HR · service ตรวจสิทธิ์ซ้ำจากฐาน) */
export function LineSettingsCard({
  systemId,
  policy,
  sentThisMonth,
  units,
  canSave,
  saveAction,
}: {
  systemId: string;
  policy: LineSettingsData;
  sentThisMonth: number;
  units: { id: string; name: string }[];
  canSave: boolean;
  saveAction: (fd: FormData) => Promise<Res>;
}) {
  const t = useTranslations("hr.line");
  const tv = useTranslations("hr.setview"); // HR VIS-5d ◂
  const [state, run, pending] = useActionState<Res, FormData>((_p, fd) => saveAction(fd), null);
  return (
    <section className="card flex flex-col gap-3 p-4" id="hr-line-settings" data-testid="hr-line-settings-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{t("settingsTitle")}</h2>
        <span className="rounded-full border px-2 py-1 text-xs" data-testid="hr-line-settings-pilot">
          {t("pilot")}
        </span>
      </div>
      <p className={muted}>{t("settingsDesc")}</p>
      <p className="text-sm" data-testid="hr-line-settings-sent">
        {t("sentThisMonth", { n: sentThisMonth, cap: policy.monthlyCap })}
      </p>
      {!canSave && (
        <div className="flex flex-col gap-2">{/* HR VIS-5d ▸ §7.3: a viewer the save would refuse sees the values as text + the reason (no disabled inputs) ◂ */}
          <p role="note" data-testid="hr-set-readonly-line" className="rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-3 py-2 text-xs text-[color:var(--color-muted)]">
            {tv("ro.line")}
          </p>
          <dl className="flex flex-col text-sm">
            {(
              [
                [t("enabled"), policy.enabled ? tv("ro.yes") : tv("ro.no")],
                [tv("ro.events"), EVENTS.filter((k) => policy.events[k]).map((k) => t(`ev${k}`)).join(" · ") || tv("ro.none")],
                [t("mode"), policy.mode === "DIGEST" ? t("modeDigest") : t("modeImmediate")],
                [t("digestAt"), policy.digestAt],
                [t("cap"), String(policy.monthlyCap)],
                [t("fallbackUnit"), units.find((u) => u.id === policy.unitId)?.name ?? t("none")],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="flex items-baseline gap-3 border-t border-[color:var(--color-line)] py-2 first:border-t-0">
                <dt className="flex-1 text-[color:var(--color-muted)]">{k}</dt>
                <dd className="text-right font-medium tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p className={muted}>{t("costNote")}</p>
        </div>
      )}{/* HR VIS-5d ◂ */}
      {canSave && (<>{/* HR VIS-5d ▸ form only for the viewer who can save ◂ */}
      <form action={run} className="flex flex-col gap-3">
        <input type="hidden" name="systemId" value={systemId} />
        <label className="flex min-h-[44px] items-center gap-2 text-sm">
          <input type="checkbox" name="enabled" defaultChecked={policy.enabled} disabled={!canSave} className="h-5 w-5" data-testid="hr-line-settings-enabled" />{/* HR VIS-5d ◂ */}
          {t("enabled")}
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className={muted}>{t("events")}</legend>
          <div className="flex flex-wrap gap-3">
            {EVENTS.map((k) => (
              <label key={k} className="flex min-h-[44px] items-center gap-2 text-sm">
                <input type="checkbox" name={`ev_${k}`} defaultChecked={policy.events[k]} disabled={!canSave} className="h-5 w-5" />{/* HR VIS-5d ◂ */}
                {t(`ev${k}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-end gap-3">
          <label className={`flex flex-col gap-1 ${muted}`}>
            {t("mode")}
            <select name="mode" className="input min-h-[44px] text-[color:var(--color-ink)]" defaultValue={policy.mode} disabled={!canSave} data-testid="hr-line-settings-mode">{/* HR VIS-5e · C ▸ VIS-5d r1 N4: ค่าในช่องสีหมึก (ป้ายยังเทา) ◂ */}
              <option value="IMMEDIATE">{t("modeImmediate")}</option>
              <option value="DIGEST">{t("modeDigest")}</option>
            </select>
          </label>
          <label className={`flex flex-col gap-1 ${muted}`}>
            {t("digestAt")}
            <HrTimeField name="digestAt" defaultValue={policy.digestAt} step={60} disabled={!canSave} testId="hr-line-settings-digest" className="text-[color:var(--color-ink)]" />{/* HR VIS-5e · C ▸ D11: เวลา 24 ชม. ช่องกลาง · N4 ◂ */}
          </label>
          <label className={`flex flex-col gap-1 ${muted}`}>
            {t("cap")}
            <input name="monthlyCap" type="number" min={0} max={5000} step={1} className="input min-h-[44px] w-28 text-[color:var(--color-ink)]" defaultValue={policy.monthlyCap} disabled={!canSave} data-testid="hr-line-settings-cap" />{/* HR VIS-5e · C ▸ N4 ◂ */}
          </label>
          <label className={`flex flex-col gap-1 ${muted}`}>
            {t("fallbackUnit")}
            <select name="unitId" className="input min-h-[44px] text-[color:var(--color-ink)]" defaultValue={policy.unitId ?? ""} disabled={!canSave} data-testid="hr-line-settings-unit">{/* HR VIS-5e · C ▸ N4 ◂ */}
              <option value="">{t("none")}</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className={muted}>{t("costNote")}</p>
        {canSave && (
          <button type="submit" className={`${btn} self-start`} disabled={pending} data-testid="hr-line-settings-save">
            {t("save")}
          </button>
        )}
        {state && (
          <p role={state.ok ? "status" : "alert"} className={state.ok ? muted : danger}>
            {state.ok ? t("saved") : state.reason}
          </p>
        )}
      </form>
      </>)}{/* HR VIS-5d ◂ */}
    </section>
  );
}
