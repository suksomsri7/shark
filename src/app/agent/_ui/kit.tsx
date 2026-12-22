"use client";
// ชิ้นส่วนฝั่งลูกข่ายของพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ b): หัวจอสาธารณะ + สวิตช์ภาษา · ช่องรหัส 6 หลัก · ปุ่มคัดลอก · กล่องยืนยัน ·
//   ด่านผลล้มร่วม (WRONG_HOST ⇒ C26 · UNAVAILABLE ⇒ C27 · เซสชันหลุด ⇒ หน้าเข้าสู่ระบบพร้อมทางกลับ C25)
// 🔴 ไม่มีโทเค็นใด ๆ ในฝั่งนี้ · ไม่ใช้ที่เก็บของเบราว์เซอร์ · ไม่โหลดทรัพยากรภายนอก
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Note, StateBox } from "@/components/agent/ui";
import { agentSetLocaleAction } from "../actions";

export type Res = { ok: boolean; code?: string; reason?: string; retryAfterSec?: number };

export function LangSwitch() {
  const t = useTranslations("agent.lang");
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function pick(l: "th" | "en") {
    if (l === locale || busy) return;
    setBusy(true);
    try {
      const r = (await agentSetLocaleAction({ locale: l })) as Res;
      if (r.ok) router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="lang" role="group" aria-label={t("label")}>
      <button type="button" lang="th" aria-pressed={locale === "th"} onClick={() => pick("th")}>
        {t("th")}
      </button>
      <button type="button" lang="en" aria-pressed={locale === "en"} onClick={() => pick("en")}>
        {t("en")}
      </button>
    </span>
  );
}

/** หัวจอก่อนเข้าระบบ: เครื่องหมาย AG กลาง ๆ (ไม่ใส่ชื่อแบรนด์แพลตฟอร์ม) + สวิตช์ภาษา */
export function PublicTop() {
  const t = useTranslations("agent.brand");
  return (
    <header className="agtop">
      <span className="mk o" aria-hidden="true">{t("mark")}</span>
      <span className="nm">
        <b>{t("title")}</b>
        <small>{t("sub")}</small>
      </span>
      <LangSwitch />
    </header>
  );
}

/**
 * ช่องรหัส 6 หลัก: ช่องจริงช่องเดียว (inputmode numeric · autocomplete one-time-code · วางรหัสที่มีช่องว่าง/ขีดได้) ซ้อนบนกล่อง 6 ช่อง
 * เมื่อครบ 6 หลักเรียก onComplete (ครั้งเดียวต่อค่า)
 */
export function OtpInput(p: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; invalid?: boolean; disabled?: boolean; label: string; describedBy?: string; autoFocus?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [focus, setFocus] = useState(false);
  const fired = useRef("");
  useEffect(() => {
    if (p.autoFocus && !p.disabled) ref.current?.focus();
  }, [p.autoFocus, p.disabled]);
  useEffect(() => {
    if (p.invalid) ref.current?.focus();
  }, [p.invalid]);
  const cur = Math.min(p.value.length, 5);
  return (
    <div className="fld">
      <label className="lbl" htmlFor={id}>
        {p.label}
      </label>
      <div className={`otp${focus ? " fo" : ""}${p.invalid ? " err" : ""}${p.disabled ? " dis" : ""}`}>
        <div className="cells" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={i === cur ? "cur" : undefined}>
              {p.value[i] ?? ""}
            </span>
          ))}
        </div>
        <input
          ref={ref}
          id={id}
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          spellCheck={false}
          value={p.value}
          disabled={p.disabled}
          aria-invalid={p.invalid ? true : undefined}
          aria-describedby={p.describedBy}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            p.onChange(v);
            if (v.length === 6 && fired.current !== v && p.onComplete) {
              fired.current = v;
              p.onComplete(v);
            }
            if (v.length < 6) fired.current = "";
          }}
        />
      </div>
    </div>
  );
}

/** ปุ่มคัดลอก · คัดลอกไม่ได้ (clipboard ล้ม/ไม่มี เช่น เบราว์เซอร์ในแอปแชท) ⇒ ข้อความใต้ปุ่มเสมอ — failText = ข้อความเฉพาะที่ · ไม่ส่ง = ข้อความกลาง (ค่าที่คัดลอกแสดงอยู่บนจอ) */
export function CopyButton(p: { text: string; className?: string; failText?: string }) {
  const t = useTranslations("agent.common");
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        className={p.className ?? "btn sm"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(p.text);
            setFailed(false);
            setDone(true);
            setTimeout(() => setDone(false), 1600);
          } catch {
            setDone(false);
            setFailed(true);
          }
        }}
      >
        <span aria-live="polite">{done ? t("copied") : t("copy")}</span>
      </button>
      {failed ? (
        <span className="errl" role="alert" data-testid="copy-fail" style={{ width: "100%", flex: "none" }}>
          {p.failText ?? t("copyFail")}
        </span>
      ) : null}
    </>
  );
}

/** กล่องยืนยันซ้อนบนจอ (Esc / พื้นหลัง = ยกเลิก) */
export function Dialog(p: { title: string; onClose: () => void; children: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(p.onClose);
  useEffect(() => {
    close.current = p.onClose;
  });
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("input, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, []);
  return (
    <div className="dim" onMouseDown={(e) => e.target === e.currentTarget && p.onClose()}>
      <div className="dlg" role="dialog" aria-modal="true" aria-labelledby={id} ref={box}>
        <h3 id={id}>{p.title}</h3>
        {p.children}
      </div>
    </div>
  );
}

// ═══════════════ ด่านผลล้มร่วม ═══════════════
export type GateKind = "WRONG_HOST" | "UNAVAILABLE";
/** ผลล้มที่จอทั้งจอต้องเปลี่ยน — คืน true ถ้าจัดการแล้ว (ผู้เรียกไม่ต้องแสดงข้อความเอง) */
export function useGate(): { gate: GateKind | null; handled: (r: Res) => boolean } {
  const [gate, setGate] = useState<GateKind | null>(null);
  const handled = (r: Res): boolean => {
    if (r.ok) return false;
    if (r.code === "WRONG_HOST" || r.code === "UNAVAILABLE") {
      setGate(r.code);
      return true;
    }
    if (r.code === "FORBIDDEN" && r.reason === "SESSION") {
      const here = window.location.pathname;
      window.location.assign(here.startsWith("/agent") && here !== "/agent" ? `/agent/login?next=${encodeURIComponent(here)}` : "/agent/login");
      return true;
    }
    return false;
  };
  return { gate, handled };
}

/** C26 (เปิดจากโดเมนผิด) · C27 (ระบบยังไม่พร้อม) — เนื้อจอ (หัวจอเป็นของผู้เรียก) */
export function GateBody(p: { kind: GateKind; portalHref: string; onRetry?: () => void }) {
  const t = useTranslations("agent.state");
  if (p.kind === "WRONG_HOST") {
    return (
      <>
        <StateBox mark="!" tone="wn" title={t("wrongHostTitle")} lead={t("wrongHostLead")} />
        <Note tone="ink" title={t("wrongHostNoteTitle")}>
          {t("wrongHostNote")}
        </Note>
        <a className="inbtn" href={p.portalHref}>
          {t("wrongHostBtn")}
        </a>
      </>
    );
  }
  return (
    <>
      <StateBox mark="•••" tone="nu" title={t("unavailableTitle")} lead={t("unavailableLead")} />
      <Note>{t("unavailableNote")}</Note>
      {p.onRetry ? (
        <button type="button" className="inbtn gh" onClick={p.onRetry}>
          {t("unavailableRetry")}
        </button>
      ) : null}
    </>
  );
}
