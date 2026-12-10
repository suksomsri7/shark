"use client";
// เปลือกฟอร์มเข้าสู่ระบบ (รอบ a) — อีเมล → รหัส 6 หลัก → (ไม่มีบัญชี ⇒ ชื่อเอเจนซี่ + ชื่อเจ้าของ) · จอจริง/ข้อความ th/en = รอบ b
// 🔴 ไม่เก็บอะไรใน storage ของเบราว์เซอร์ · ผลจาก action ไม่มีโทเค็น (คุกกี้ HttpOnly ตั้งฝั่งเซิร์ฟเวอร์)
import { useState } from "react";
import { agentRequestCodeAction, agentVerifyCodeAction } from "../actions";

type Step = "email" | "code" | "signup";

export function AgentLoginShell({ next }: { next: string }) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [codeId, setCodeId] = useState("");
  const [code, setCode] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await agentRequestCodeAction({ email });
      if (r.ok) {
        setCodeId(r.codeId);
        setNote(`ถ้าอีเมลนี้ใช้ได้ เราส่งรหัสไปที่ ${r.maskedTo}`);
        setStep("code");
      } else setNote("retryAfterSec" in r && r.retryAfterSec ? `ลองใหม่ในอีก ${Math.ceil(r.retryAfterSec / 60)} นาที` : `ไม่สำเร็จ (${r.code})`);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await agentVerifyCodeAction(step === "signup" ? { email, codeId, code, next, signup: { agencyName, ownerName } } : { email, codeId, code, next });
      if (r.ok) {
        window.location.assign(r.next);
        return;
      }
      if (r.code === "LOGIN_UNAVAILABLE") {
        setStep("signup");
        setNote("ยังไม่มีบัญชีเอเจนซี่กับอีเมลนี้ · สมัครใหม่");
      } else setNote(`ไม่สำเร็จ (${r.code})`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      {step === "email" ? (
        <form onSubmit={requestCode}>
          <input type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={busy}>ขอรหัส</button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
          {step === "signup" ? (
            <>
              <input name="agencyName" required maxLength={120} value={agencyName} onChange={(e) => setAgencyName(e.target.value)} />
              <input name="ownerName" required maxLength={120} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
            </>
          ) : null}
          <button type="submit" disabled={busy}>ยืนยัน</button>
        </form>
      )}
      {note ? <p role="status">{note}</p> : null}
    </main>
  );
}
