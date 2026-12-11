"use client";
// ตั้งโลโก้บนวอเชอร์ (RUN TRIPS A2.2 รอบ b · ภาพ 04ช G8) — เฉพาะเจ้าของ/ผู้ดูแล (หน้าไม่แสดงฟอร์มให้บทบาทอื่น · บริการตัดสินซ้ำ)
// ส่งไฟล์ผ่าน FormData ให้ server action · ชนิดจริง (ลายเซ็นไฟล์) และขนาด ≤ 512 KB ตรวจที่บริการ · ตั้งแล้วโหลดหน้าใหม่ให้เห็นโลโก้ใหม่
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { agentPortalSetLogoAction } from "../actions";
import { useGate, type Res } from "./kit";
import { failText } from "./portal-fail";

export function LogoForm(p: { shop: string }) {
  const t = useTranslations("agent.portal");
  const router = useRouter();
  const { handled } = useGate();
  const [, startTransition] = useTransition();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const file = ref.current?.files?.[0];
    if (!file) {
      setMsg({ ok: false, text: t("logo.pickFirst") });
      return;
    }
    const fd = new FormData();
    fd.set("shop", p.shop);
    fd.set("file", file);
    setBusy(true);
    setMsg(null);
    try {
      const r = (await agentPortalSetLogoAction(fd)) as Res;
      if (!r.ok) {
        if (handled(r)) return;
        const why = r.reason ?? "";
        setMsg({ ok: false, text: why === "LOGO_TYPE" || why === "LOGO_SIZE" ? t(`logo.err.${why}`) : r.code === "BUSY" ? t("logo.err.UPLOAD") : failText(t, r) });
        return;
      }
      setMsg({ ok: true, text: t("logo.saved") });
      if (ref.current) ref.current.value = "";
      startTransition(() => router.refresh());
    } catch {
      setMsg({ ok: false, text: t("logo.err.UPLOAD") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label className="fld2">
        <span>{t("logo.pick")}</span>
        <input ref={ref} type="file" name="file" accept="image/png,image/jpeg,image/webp" onChange={() => setMsg(null)} />
      </label>
      <p className="mu2">{t("logo.hint")}</p>
      {msg ? (
        msg.ok ? (
          <div className="toast" role="status">
            <span aria-hidden="true">✓</span>
            <span>{msg.text}</span>
          </div>
        ) : (
          <div className="errl" role="alert">
            {msg.text}
          </div>
        )
      ) : null}
      <button className="inbtn" type="submit" disabled={busy} aria-busy={busy}>
        {busy ? t("logo.uploading") : t("logo.upload")}
      </button>
    </form>
  );
}
