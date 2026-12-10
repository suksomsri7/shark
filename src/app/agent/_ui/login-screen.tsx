"use client";
// /agent/login (RUN TRIPS A1.2b รอบ b) — C1 อีเมล → C2/C3 รหัส → (LOGIN_UNAVAILABLE หลังพิสูจน์รหัส) C4 สมัครตัวตน · C15–C17 · C25 · C26/C27
// 🔴 ไม่มีปุ่ม/ทางสมัครแยก (ลำดับจอเหมือนกันทุกอีเมลจนพิสูจน์รหัส) · next ผ่าน safeNext ที่เซิร์ฟเวอร์ทั้งตอนเปิดหน้าและตอนยืนยัน
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { CodeStep, EmailStep, PlatformNotice, SignupStep, useEmailCode } from "./sign-in";
import { GateBody, PublicTop, useGate } from "./kit";

export function LoginScreen(p: { next: string; again: boolean; ttlMin: number; portalHref: string }) {
  const t = useTranslations("agent");
  const { gate, handled } = useGate();
  const f = useEmailCode({ ttlMin: p.ttlMin, handled });
  const [signup, setSignup] = useState(false);
  const [nameErr, setNameErr] = useState(false);
  const [showNotice, setShowNotice] = useState(false);
  useEffect(() => {
    if (f.expired) setSignup(false);
  }, [f.expired]);

  async function confirm(code: string) {
    const r = await f.verify({ next: p.next }, code);
    if (!r) return;
    if (r.ok) {
      window.location.assign(typeof r.next === "string" ? r.next : "/agent");
      return;
    }
    if (r.code === "LOGIN_UNAVAILABLE") setSignup(true);
  }
  async function createIdentity(v: { agencyName: string; ownerName: string }) {
    setNameErr(false);
    const r = await f.verify({ next: p.next, signup: v });
    if (!r) return;
    if (!r.ok && r.code === "INVALID_CODE") {
      setSignup(false);
      return;
    }
    if (r.ok) {
      window.location.assign(typeof r.next === "string" ? r.next : "/agent");
      return;
    }
    if (r.code === "VALIDATION") setNameErr(true);
  }

  let body;
  if (gate) body = <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;
  else if (signup)
    body = (
      <SignupStep
        f={f}
        nameErr={nameErr}
        onSubmit={createIdentity}
        onOtherEmail={() => {
          setSignup(false);
          f.changeEmail();
        }}
      />
    );
  else if (f.phase === "code") body = <CodeStep f={f} ttlMin={p.ttlMin} onSubmit={(c) => void confirm(c)} />;
  else
    body = (
      <>
        {p.again ? (
          <Note tone="acc" icon="i" title={t("login.againTitle")} role="status">
            {t("login.againBody")}
          </Note>
        ) : null}
        <h1>{t("login.title")}</h1>
        <p className="lead">{t("login.lead")}</p>
        <EmailStep f={f} />
        <Note title={t("login.noAccountTitle")}>{t("login.noAccount")}</Note>
        {showNotice ? <PlatformNotice id="agent-privacy" /> : null}
      </>
    );

  return (
    <>
      <PublicTop />
      <main className="pg">{body}</main>
      {!gate && f.phase === "email" && !signup ? (
        <footer className="foot">
          <div>
            <button type="button" className="lnk" style={{ alignSelf: "flex-start" }} aria-expanded={showNotice} aria-controls="agent-privacy" onClick={() => setShowNotice((v) => !v)}>
              {t("login.privacyLink")}
            </button>
            <span>{t("login.staffHint")}</span>
          </div>
        </footer>
      ) : null}
    </>
  );
}
