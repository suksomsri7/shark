"use client";
// /agent — ร้านของฉัน (RUN TRIPS A1.2b รอบ b · C11 · C23 · C24)
// 🔴 "เลือกร้าน" = action (ไม่ใช่ GET) แล้วจึงเปิดหน้า · ผลล้มรูปเดียว (NOT_FOUND) ⇒ C23 แล้วโหลดรายการใหม่ (สถานะจริงมาจากรายการของตัวเอง)
// 🔴 รายการไม่มี id ภายใน (ร้านอ้างด้วย slug ที่เห็นใน URL อยู่แล้ว)
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Note, Pill, ShopMark } from "@/components/agent/ui";
import { shopSlugFrom } from "@/components/agent/format";
import { agentSelectShopAction, agentWithdrawAction } from "../actions";
import { CopyButton, Dialog, GateBody, useGate, type Res } from "./kit";

export type ShopItem = { slug: string; name: string; status: "ACTIVE" | "INVITED" | "PENDING" | "SUSPENDED"; role: string };

export function ShopsScreen(p: { items: ShopItem[]; publicCode: string; canApply: boolean; portalHref: string }) {
  const t = useTranslations("agent");
  const router = useRouter();
  const { gate, handled } = useGate();
  const [busy, setBusy] = useState<string | null>(null);
  const [mid, setMid] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ask, setAsk] = useState<ShopItem | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function open(s: ShopItem) {
    setBusy(s.slug);
    setErr(null);
    try {
      const r = (await agentSelectShopAction({ shop: s.slug })) as Res;
      if (handled(r)) return;
      if (r.ok) {
        router.push(`/agent/${encodeURIComponent(s.slug)}`);
        return;
      }
      if (r.code === "NOT_FOUND") {
        setMid(s.name);
        router.refresh();
      } else setErr(r.code === "BUSY" ? t("err.busyShort") : t("common.unknownError"));
    } finally {
      setBusy(null);
    }
  }
  async function withdraw(s: ShopItem) {
    setBusy(s.slug);
    setErr(null);
    try {
      const r = (await agentWithdrawAction({ shop: s.slug })) as Res;
      if (handled(r)) return;
      setAsk(null);
      if (r.ok) {
        setDone(t("shops.withdrawn", { shop: s.name }));
        router.refresh();
      } else if (r.code === "NOT_FOUND" || r.code === "BAD_STATE") {
        setMid(s.name);
        router.refresh();
      } else setErr(r.code === "RATE_LIMITED" ? t("err.rateShort", { n: Math.max(1, Math.ceil((r.retryAfterSec ?? 60) / 60)) }) : t("common.unknownError"));
    } finally {
      setBusy(null);
    }
  }

  if (gate) return <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;

  const empty = p.items.length === 0;
  return (
    <>
      <h1>{empty ? t("shops.noneTitle") : t("shops.title")}</h1>
      {mid ? (
        <Note tone="dg" title={t("shops.suspendedMidTitle", { shop: mid })} role="alert">
          {t("shops.suspendedMid")}
        </Note>
      ) : null}
      {done ? (
        <div className="toast" role="status">
          {done}
        </div>
      ) : null}
      {err ? (
        <p className="errl" role="alert">
          {err}
        </p>
      ) : null}
      {p.items.map((s) => (
        <section key={`${s.slug}:${s.status}`} className="mcd" data-status={s.status} aria-label={s.name}>
          <div className="shop">
            <ShopMark name={s.name} muted={s.status === "SUSPENDED"} />
            <span className="i">
              <b>{s.name}</b>
              <small>{t("shops.roleAt", { role: roleLabel(t, s.role) })}</small>
            </span>
            <Pill status={s.status} label={t(`shops.status.${s.status}`)} />
          </div>
          {s.status === "ACTIVE" ? (
            <button type="button" className="inbtn" disabled={busy !== null} onClick={() => void open(s)}>
              {busy === s.slug ? t("common.working") : t("shops.open")}
            </button>
          ) : null}
          {s.status === "INVITED" ? (
            <>
              <p className="why">{t("shops.invitedWhy")}</p>
              <button type="button" className="inbtn gh" disabled={busy !== null} onClick={() => void open(s)}>
                {busy === s.slug ? t("common.working") : t("shops.viewInvite")}
              </button>
            </>
          ) : null}
          {s.status === "PENDING" ? (
            <>
              <p className="why">{t("shops.pendingWhy")}</p>
              {p.canApply ? (
                <button type="button" className="lnk dg" style={{ alignSelf: "flex-start" }} disabled={busy !== null} onClick={() => setAsk(s)}>
                  {t("shops.withdraw")}
                </button>
              ) : null}
            </>
          ) : null}
          {s.status === "SUSPENDED" ? <p className="why dg">{t("shops.suspendedWhy")}</p> : null}
        </section>
      ))}
      {empty ? <p className="lead">{t("shops.noneLead")}</p> : null}
      {p.canApply ? <ApplyOther empty={empty} /> : null}
      <section className="mcd" aria-label={t("shops.noneInviteTitle")}>
        {empty ? (
          <>
            <h2>{t("shops.noneInviteTitle")}</h2>
            <p className="why">{t("shops.noneInvite")}</p>
          </>
        ) : (
          <span className="help">{t("shops.orCode")}</span>
        )}
        <div className="code" style={{ flexWrap: "wrap" }}>
          <b>{p.publicCode}</b>
          <CopyButton text={p.publicCode} />
        </div>
        {!p.canApply && empty ? <p className="help">{t("shops.noneInviteSales")}</p> : null}
      </section>
      {ask ? (
        <Dialog title={t("shops.withdrawConfirm", { shop: ask.name })} onClose={() => setAsk(null)}>
          <ul>
            <li>{t("shops.withdrawBody")}</li>
          </ul>
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setAsk(null)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="inbtn dgf" disabled={busy !== null} onClick={() => void withdraw(ask)}>
              {busy ? t("common.working") : t("shops.withdraw")}
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

function roleLabel(t: ReturnType<typeof useTranslations>, role: string): string {
  return role === "OWNER" || role === "ADMIN" || role === "SALES" || role === "ACCOUNTING" ? t(`roles.${role}`) : role;
}

function ApplyOther({ empty }: { empty: boolean }) {
  const t = useTranslations("agent");
  const router = useRouter();
  const [v, setV] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <form
      className="mcd"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const slug = shopSlugFrom(v);
        if (!slug) {
          setBad(true);
          return;
        }
        router.push(`/agent/${encodeURIComponent(slug)}/apply`);
      }}
    >
      <h2>{empty ? t("shops.noneApplyTitle") : t("shops.applyOther")}</h2>
      {empty ? <p className="why">{t("shops.noneApply")}</p> : null}
      <div className="fld">
        <label className="lbl" htmlFor="agent-apply-other">
          {t("shops.linkOrSlug")}
        </label>
        <input
          id="agent-apply-other"
          className="inp"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={t("shops.linkPh")}
          value={v}
          maxLength={512}
          aria-invalid={bad ? true : undefined}
          onChange={(e) => {
            setV(e.target.value);
            setBad(false);
          }}
        />
        {bad ? (
          <p className="errl" role="alert">
            {t("shops.badLink")}
          </p>
        ) : null}
      </div>
      <button type="submit" className="inbtn gh">
        {t("shops.goApply")}
      </button>
    </form>
  );
}
