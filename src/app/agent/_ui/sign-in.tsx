"use client";
// ขั้นเข้าสู่ระบบด้วยอีเมล + รหัส 6 หลัก (RUN TRIPS A1.2b รอบ b · C1–C4 · C15–C17) — ใช้ร่วมกันโดย /agent/login · /agent/[shop]/invite · /agent/join
// 🔴 ข้อความหลังขอรหัสรูปเดียวเสมอ ("ถ้าอีเมลนี้ใช้ได้…") — ไม่มีลำดับจอที่ต่างกันก่อนพิสูจน์รหัส (C4 ออกได้หลัง LOGIN_UNAVAILABLE เท่านั้น)
// 🔴 "รหัสหมดอายุ" (C16) ตัดสินจากนาฬิกาในหน้า (นับจากกดส่ง) ไม่ใช่จากเซิร์ฟเวอร์ · ไม่แสดงจำนวนครั้งที่เหลือ
// 🔴 คุกกี้เซสชันตั้งฝั่งเซิร์ฟเวอร์ (HttpOnly) — ผลของ action ไม่มีโทเค็น
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Note, PrivacyNotice } from "@/components/agent/ui";
import { emailLooksOk, minutesOf, mmss } from "@/components/agent/format";
import { agentRequestCodeAction, agentVerifyCodeAction } from "../actions";
import { OtpInput, type Res } from "./kit";

const RESEND_SEC = 60;
type Phase = "email" | "code";
type Banner = { kind: "rate"; until: number } | { kind: "busy" } | null;
export type VerifyExtra = { next?: string; signup?: { agencyName: string; ownerName: string }; teammateInvite?: string; teammateName?: string };
type VerifyRes = Res & { next?: string };

/** สถานะของขั้นอีเมล → รหัส (ไม่มีจอ) — ผู้เรียกวาดด้วย EmailStep / CodeStep */
export function useEmailCode(o: { ttlMin: number; handled: (r: Res) => boolean }) {
  const [phase, setPhase] = useState<Phase>("email");
  const [email, setEmail] = useState("");
  const [codeId, setCodeId] = useState("");
  const [masked, setMasked] = useState("");
  const [code, setCode] = useState("");
  const [expireAt, setExpireAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [clock, setClock] = useState(0);
  const [emailErr, setEmailErr] = useState(false);
  const [codeErr, setCodeErr] = useState(false);
  const [resent, setResent] = useState(false);
  const [banner, setBanner] = useState<Banner>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setClock(Date.now());
    const h = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);

  const expired = phase === "code" && expireAt > 0 && clock >= expireAt;
  const rateLeft = banner?.kind === "rate" ? Math.max(0, banner.until - clock) : 0;

  function failToBanner(r: Res): boolean {
    if (r.code === "RATE_LIMITED" && r.reason !== "NO_CLIENT") {
      setBanner({ kind: "rate", until: Date.now() + minutesOf(r.retryAfterSec) * 60_000 });
      return true;
    }
    if (r.code === "BUSY" || r.code === "RATE_LIMITED") {
      setBanner({ kind: "busy" });
      return true;
    }
    return false;
  }

  async function send(): Promise<void> {
    const e = email.trim();
    if (!emailLooksOk(e)) {
      setEmailErr(true);
      return;
    }
    setBusy(true);
    setEmailErr(false);
    try {
      let r: Res & { codeId?: string; maskedTo?: string };
      try {
        r = (await agentRequestCodeAction({ email: e })) as Res & { codeId?: string; maskedTo?: string };
      } catch {
        setBanner({ kind: "busy" });
        return;
      }
      if (o.handled(r)) return;
      if (r.ok && r.codeId) {
        const again = phase === "code";
        setCodeId(r.codeId);
        setMasked(r.maskedTo ?? "");
        setCode("");
        setCodeErr(false);
        setBanner(null);
        setExpireAt(Date.now() + o.ttlMin * 60_000);
        setResendAt(Date.now() + RESEND_SEC * 1000);
        setResent(again);
        setPhase("code");
        return;
      }
      if (r.code === "VALIDATION") {
        setEmailErr(true);
        setPhase("email");
        return;
      }
      if (failToBanner(r)) setPhase("email");
    } finally {
      setBusy(false);
    }
  }

  /** ยืนยันรหัส (+ ส่วนเสริมของผู้เรียก) — รหัสผิด (กลับขั้นรหัส) / รายการถี่ / ระบบไม่ว่าง แสดงที่นี่แล้วคืนผลให้ผู้เรียกด้วย · null = จอทั้งจอเปลี่ยนแล้ว (ด่านร่วม) หรือไม่ได้ส่ง */
  async function verify(extra: VerifyExtra, codeOverride?: string): Promise<VerifyRes | null> {
    const c = codeOverride ?? code;
    if (c.length !== 6 || busy) return null;
    setBusy(true);
    try {
      let r: VerifyRes;
      try {
        r = (await agentVerifyCodeAction({ email: email.trim(), codeId, code: c, ...extra })) as VerifyRes;
      } catch {
        setBanner({ kind: "busy" });
        return { ok: false, code: "BUSY" };
      }
      if (o.handled(r)) return null;
      if (!r.ok && r.code === "INVALID_CODE") {
        setPhase("code");
        setCode("");
        setCodeErr(true);
        setResent(false);
        return r;
      }
      if (!r.ok) failToBanner(r);
      return r;
    } finally {
      setBusy(false);
    }
  }

  function changeEmail() {
    setPhase("email");
    setCode("");
    setCodeErr(false);
    setResent(false);
  }

  return { phase, email, setEmail, masked, code, setCode, emailErr, codeErr, setCodeErr, resent, banner, busy, setBusy, expired, rateLeft, resendLeft: Math.max(0, resendAt - clock), send, verify, changeEmail };
}
export type EmailCode = ReturnType<typeof useEmailCode>;

/** C1 / C17: ช่องอีเมล + ส่งรหัส (ผู้เรียกใส่หัวเรื่อง/คำอธิบายเอง) */
export function EmailStep(p: { f: EmailCode; label?: string; help?: ReactNode; submitLabel?: string }) {
  const t = useTranslations("agent");
  const id = useId();
  const f = p.f;
  const rateMin = Math.max(1, Math.ceil(f.rateLeft / 60_000));
  const rated = f.banner?.kind === "rate" && f.rateLeft > 0;
  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!rated) void f.send();
      }}
    >
      <div className="fld">
        <label className="lbl" htmlFor={id}>
          {p.label ?? t("login.email")}
        </label>
        <input
          id={id}
          className="inp"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={t("login.emailPh")}
          value={f.email}
          aria-invalid={f.emailErr ? true : undefined}
          aria-describedby={f.emailErr ? `${id}-e` : undefined}
          onChange={(e) => f.setEmail(e.target.value)}
          maxLength={320}
        />
        {f.emailErr ? (
          <p className="errl" id={`${id}-e`} role="alert">
            {t("err.email")}
          </p>
        ) : null}
        {p.help ? <p className="help">{p.help}</p> : null}
      </div>
      {rated ? (
        <Note tone="dg" title={t("err.rateTitle", { n: rateMin })} role="alert">
          {t("err.rateBody")}
        </Note>
      ) : null}
      {f.banner?.kind === "busy" ? (
        <Note title={t("err.busyTitle")} role="alert">
          {t("err.busyBody")}
        </Note>
      ) : null}
      <button type="submit" className="inbtn" disabled={f.busy || rated}>
        {rated ? t("err.rateButton", { n: rateMin }) : f.busy ? t("common.working") : (p.submitLabel ?? t("login.send"))}
      </button>
    </form>
  );
}

/** C2 / C3 / C15 / C16: ใส่รหัส 6 หลัก · นับถอยหลังส่งใหม่ · หมดอายุ (นาฬิกาในหน้า) */
export function CodeStep(p: { f: EmailCode; ttlMin: number; onSubmit: (code: string) => void; submitLabel?: string; autoSubmit?: boolean }) {
  const t = useTranslations("agent");
  const id = useId();
  const f = p.f;
  if (f.expired) {
    return (
      <>
        <button type="button" className="back" onClick={f.changeEmail}>
          {t("code.changeEmail")}
        </button>
        <h1>{t("err.expiredTitle")}</h1>
        <Note tone="dg" title={t("err.expiredHead", { min: p.ttlMin })} role="alert">
          {t("err.expiredBody", { masked: f.masked })}
        </Note>
        <OtpInput value={f.code} onChange={() => undefined} disabled label={t("code.label")} />
        <button type="button" className="inbtn" disabled={f.busy} onClick={() => void f.send()}>
          {f.busy ? t("common.working") : t("code.resend")}
        </button>
        <button type="button" className="lnk c" onClick={f.changeEmail}>
          {t("signup.otherEmail")}
        </button>
      </>
    );
  }
  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (f.code.length === 6) p.onSubmit(f.code);
      }}
    >
      <button type="button" className="back" onClick={f.changeEmail}>
        {t("code.changeEmail")}
      </button>
      <h1>{t("code.title")}</h1>
      {f.resent ? (
        <Note tone="acc" title={t("code.resentTitle")} role="status">
          {t("code.resent")}
        </Note>
      ) : null}
      <p className="sentto" role="status">
        {t.rich("code.sent", { masked: f.masked, b: (c) => <b>{c}</b> })}
      </p>
      <div className="fld">
        <OtpInput
          value={f.code}
          onChange={(v) => {
            f.setCode(v);
            if (f.codeErr) f.setCodeErr(false);
          }}
          onComplete={p.autoSubmit === false ? undefined : (v) => p.onSubmit(v)}
          invalid={f.codeErr}
          label={t("code.label")}
          describedBy={`${id}-h`}
          autoFocus
        />
        {f.codeErr ? (
          <p className="errl" id={`${id}-h`} role="alert">
            {t("err.invalidCode")}
          </p>
        ) : (
          <p className="help" id={`${id}-h`}>
            {t("code.help", { min: p.ttlMin })}
          </p>
        )}
      </div>
      {f.banner?.kind === "rate" && f.rateLeft > 0 ? (
        <Note tone="dg" title={t("err.rateTitle", { n: Math.max(1, Math.ceil(f.rateLeft / 60_000)) })} role="alert">
          {t("err.rateBody")}
        </Note>
      ) : null}
      {f.banner?.kind === "busy" ? (
        <Note title={t("err.busyTitle")} role="alert">
          {t("err.busyBody")}
        </Note>
      ) : null}
      <button type="submit" className="inbtn" disabled={f.busy || f.code.length !== 6}>
        {f.busy ? t("common.working") : (p.submitLabel ?? t("code.verify"))}
      </button>
      <div className="cd">
        <span>{t("code.notReceived")}</span>
        {f.resendLeft > 0 ? (
          <span className="wait" aria-live="off">
            {t("code.resendIn")} <b>{mmss(f.resendLeft / 1000)}</b>
          </span>
        ) : (
          <button type="button" className="btn sm" disabled={f.busy} onClick={() => void f.send()}>
            {t("code.resend")}
          </button>
        )}
      </div>
      <p className="help">{t("code.tip")}</p>
    </form>
  );
}

/** C4: สมัครตัวตน (หลังพิสูจน์รหัสแล้วเท่านั้น) — ชื่อเอเจนซี่ + ชื่อเจ้าของ + รับทราบประกาศของแพลตฟอร์ม */
export function SignupStep(p: { f: EmailCode; onSubmit: (v: { agencyName: string; ownerName: string }) => void; onOtherEmail: () => void; nameErr?: boolean }) {
  const t = useTranslations("agent");
  const id = useId();
  const [agencyName, setAgencyName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ack, setAck] = useState(false);
  const [tried, setTried] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus(); // นักล่า H8: ฟอร์มสมัครขึ้น ⇒ โฟกัสช่องแรก
  }, []);
  const badA = tried && !agencyName.trim();
  const badO = tried && !ownerName.trim();
  const badAck = tried && !ack;
  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setTried(true);
        if (!agencyName.trim() || !ownerName.trim() || !ack) return;
        p.onSubmit({ agencyName: agencyName.trim(), ownerName: ownerName.trim() });
      }}
    >
      <h1>{t("signup.title")}</h1>
      <p className="lead">{t("signup.lead")}</p>
      <div className="fld">
        <label className="lbl" htmlFor={`${id}-m`}>
          {t("signup.verifiedEmail")}
        </label>
        <input id={`${id}-m`} className="inp" value={p.f.email.trim()} readOnly />
      </div>
      <div className="fld">
        <label className="lbl" htmlFor={`${id}-a`}>
          {t("signup.agencyName")} <i>({t("signup.agencyNameHint")})</i>
        </label>
        <input ref={first} id={`${id}-a`} className="inp" autoComplete="organization" maxLength={120} value={agencyName} aria-invalid={badA || p.nameErr ? true : undefined} onChange={(e) => setAgencyName(e.target.value)} />
        {badA ? <p className="errl">{t("signup.needName")}</p> : null}
      </div>
      <div className="fld">
        <label className="lbl" htmlFor={`${id}-o`}>
          {t("signup.yourName")}
        </label>
        <input id={`${id}-o`} className="inp" autoComplete="name" maxLength={120} value={ownerName} aria-invalid={badO || p.nameErr ? true : undefined} onChange={(e) => setOwnerName(e.target.value)} />
        {badO ? <p className="errl">{t("signup.needName")}</p> : null}
        {p.nameErr ? <p className="errl">{t("err.validation")}</p> : null}
      </div>
      <PlatformNotice />
      <label className="chk">
        <input type="checkbox" checked={ack} aria-invalid={badAck ? true : undefined} onChange={(e) => setAck(e.target.checked)} />
        <span>{t("signup.ack")}</span>
      </label>
      {badAck ? <p className="errl">{t("err.ack")}</p> : null}
      {p.f.banner?.kind === "busy" ? <Note title={t("err.busyTitle")}>{t("err.busyBody")}</Note> : null}
      <button type="submit" className="inbtn" disabled={p.f.busy}>
        {p.f.busy ? t("common.working") : t("signup.submit")}
      </button>
      <button type="button" className="lnk c" onClick={p.onOtherEmail}>
        {t("signup.otherEmail")}
      </button>
    </form>
  );
}

/** ประกาศความเป็นส่วนตัวของแพลตฟอร์ม (C1 ลิงก์ · C4 · C10) — ข้อความร่างใน messages · ช่องผู้ควบคุม/ระยะเก็บเป็นตัวแปรเดียวที่ privacy.* */
export function PlatformNotice(p: { id?: string; short?: boolean }) {
  const t = useTranslations("agent");
  const vars = { controller: t("privacy.controller"), retention: t("privacy.retention"), contact: t("privacy.contact") };
  return (
    <PrivacyNotice
      id={p.id}
      title={t("privacy.platform.title")}
      draft={t("common.draft")}
      readAll={t("common.readAll")}
      summary={p.short ? [t("privacy.platform.s1")] : [t("privacy.platform.s1"), t("privacy.platform.s2"), t("privacy.platform.s3")]}
      full={(["f1", "f2", "f3", "f4", "f5", "f6"] as const).map((k) => t(`privacy.platform.${k}`, vars))}
    />
  );
}
