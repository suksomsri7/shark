"use client";
// /agent/join#<กุญแจ> — รับคำเชิญเพื่อนร่วมทีม (RUN TRIPS A1.2b รอบ b · C9 · C10 · C19)
// 🔴 เปลือกสาธารณะ (S4): อ่านกุญแจจาก fragment ครั้งเดียว → ลบจากแถบที่อยู่ทันที → เก็บในหน่วยความจำของคอมโพเนนต์ (ไม่ใช้ที่เก็บของเบราว์เซอร์)
//    ขั้น: อีเมล → รหัส (ยังไม่ส่งเซิร์ฟเวอร์) → ชื่อ + รับทราบ → "เข้าร่วมทีม" = ยืนยันรหัสพร้อมกุญแจ (POST) ครั้งเดียว
// 🔴 ก่อนพิสูจน์รหัสไม่แสดงชื่อทีม (กุญแจยังไม่ถึงเซิร์ฟเวอร์) · บทบาทอ่านจากส่วนข้อมูลของกุญแจเพื่อแสดงผลเท่านั้น (บริการตรวจลายเซ็นตอนเข้าร่วม)
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Note, StateBox, Steps } from "@/components/agent/ui";
import { CodeStep, EmailStep, PlatformNotice, useEmailCode } from "./sign-in";
import { GateBody, useGate } from "./kit";
import { dropHash } from "./invite";

const ROLES = ["OWNER", "ADMIN", "SALES", "ACCOUNTING"] as const;
/** บทบาทจากส่วนข้อมูลของกุญแจ (แสดงผลเท่านั้น · อ่านไม่ได้ ⇒ null) */
function roleHint(key: string): (typeof ROLES)[number] | null {
  try {
    const p = key.split(".")[0] ?? "";
    const o = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/"))) as { r?: unknown };
    return ROLES.find((r) => r === o.r) ?? null;
  } catch {
    return null;
  }
}

export function JoinScreen(p: { ttlMin: number; portalHref: string }) {
  const t = useTranslations("agent");
  const uid = useId();
  const { gate, handled } = useGate();
  const f = useEmailCode({ ttlMin: p.ttlMin, handled });
  const key = useRef("");
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<(typeof ROLES)[number] | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [ack, setAck] = useState(false);
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<null | "BAD" | "HAS_ACCOUNT" | "NO_KEY">(null);
  const [nameErr, setNameErr] = useState(false);

  useEffect(() => {
    const raw = window.location.hash.replace(/^#/, "");
    if (raw) dropHash(); // ลบจากแถบที่อยู่และจาก router ของ Next (นักล่า H2)
    const ok = raw.length > 0 && raw.length <= 1024 && /^[A-Za-z0-9._-]+$/.test(raw);
    key.current = ok ? raw : "";
    setRole(ok ? roleHint(raw) : null);
    setState(ok ? null : "NO_KEY");
    setReady(true);
  }, []);
  useEffect(() => {
    if (f.expired || f.phase === "email") setNaming(false);
  }, [f.expired, f.phase]);

  async function join() {
    setTried(true);
    setNameErr(false);
    if (!name.trim() || !ack) return;
    const r = await f.verify({ teammateInvite: key.current, teammateName: name.trim() });
    if (!r) return;
    if (r.ok) {
      window.location.assign("/agent");
      return;
    }
    if (r.code === "INVALID_CODE") setNaming(false);
    else if (r.code === "INVITE_INVALID") setState("BAD");
    else if (r.code === "LOGIN_UNAVAILABLE") setState("HAS_ACCOUNT");
    else if (r.code === "VALIDATION") setNameErr(true);
  }

  if (gate) return <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;
  if (!ready) return null;
  if (state === "BAD" || state === "NO_KEY")
    return (
      <>
        <StateBox mark="!" tone="wn" title={t("state.teamBadTitle")} lead={state === "NO_KEY" ? t("join.noToken") : t("state.teamBadLead")} />
        <Note>{t("state.teamBadNote")}</Note>
        {state === "BAD" ? (
          <button
            type="button"
            className="inbtn gh"
            onClick={() => {
              setState(null);
              setNaming(false);
              f.changeEmail();
            }}
          >
            {t("state.teamBadRetry")}
          </button>
        ) : null}
      </>
    );
  if (state === "HAS_ACCOUNT")
    return (
      <>
        <StateBox mark="i" tone="inf" title={t("join.hasAccountTitle")} lead={t("join.hasAccount")} />
        <Link className="inbtn gh" href="/agent/login">
          {t("join.goLogin")}
        </Link>
      </>
    );

  const steps = [t("join.stepEmail"), t("join.stepCode"), t("join.stepName")];
  if (naming && f.phase === "code" && !f.expired) {
    const badName = tried && !name.trim();
    const badAck = tried && !ack;
    return (
      <form
        className="stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void join();
        }}
      >
        <Steps items={steps} on={2} />
        <h1>{t("join.titleName")}</h1>
        <p className="lead">{t("join.nameLead")}</p>
        {role ? (
          <section className="mcd">
            <div className="kv">
              <span className="k">{t("team.role")}</span>
              <span className="v">
                {t(`roles.${role}`)} <span className="help">— {t(`roleHelp.${role}`)}</span>
              </span>
            </div>
          </section>
        ) : null}
        <div className="fld">
          <label className="lbl" htmlFor={`${uid}-n`}>
            {t("join.name")} <i>({t("join.nameHint")})</i>
          </label>
          <input id={`${uid}-n`} className="inp" autoComplete="name" maxLength={120} value={name} aria-invalid={badName || nameErr ? true : undefined} onChange={(e) => setName(e.target.value)} autoFocus />
          {badName ? <p className="errl">{t("signup.needName")}</p> : null}
          {nameErr ? <p className="errl">{t("err.validation")}</p> : null}
        </div>
        <PlatformNotice short />
        <label className="chk">
          <input type="checkbox" checked={ack} aria-invalid={badAck ? true : undefined} onChange={(e) => setAck(e.target.checked)} />
          <span>{t("signup.ack")}</span>
        </label>
        {badAck ? <p className="errl">{t("err.ack")}</p> : null}
        {f.banner?.kind === "busy" ? <Note title={t("err.busyTitle")}>{t("err.busyBody")}</Note> : null}
        <button type="submit" className="inbtn" disabled={f.busy}>
          {f.busy ? t("common.working") : t("join.submit")}
        </button>
        <button type="button" className="lnk c" onClick={() => setNaming(false)}>
          {t("code.title")}
        </button>
      </form>
    );
  }
  if (f.phase === "code")
    return (
      <>
        <Steps items={steps} on={1} />
        <CodeStep f={f} ttlMin={p.ttlMin} submitLabel={t("code.next")} onSubmit={() => setNaming(true)} />
      </>
    );
  return (
    <>
      <h1>{t("join.title")}</h1>
      <p className="lead">{t("join.lead")}</p>
      <Steps items={steps} on={0} />
      <EmailStep f={f} label={t("join.email")} help={t("join.help")} />
    </>
  );
}
