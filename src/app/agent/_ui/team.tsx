"use client";
// /agent/me/team — ทีม + เชิญเพื่อนร่วมทีม (RUN TRIPS A1.2b รอบ b · C13)
// 🔴 รายชื่อไม่มี id ผู้ใช้ — การจัดการส่ง "ลำดับ + ชื่อ + บทบาท + สถานะ" ที่เห็น (เซิร์ฟเวอร์อ่านทีมสดแล้วเทียบ · ไม่ตรง = STALE)
// 🔴 ลิงก์เชิญเพื่อนส่งทางอีเมลโดยบริการ — จอไม่เห็นกุญแจ · เมนูที่แสดงตามบทบาท (บริการตัดสินสิทธิ์จริง)
import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { emailLooksOk, maskEmail } from "@/components/agent/format";
import { agentTeamInviteAction, agentTeamMemberAction } from "../actions";
import { Dialog, GateBody, useGate, type Res } from "./kit";

const ROLES = ["ADMIN", "SALES", "ACCOUNTING", "OWNER"] as const;
type Role = (typeof ROLES)[number];
export type Member = { name: string; role: string; status: string; me: boolean };
type Ask = { at: number; m: Member; op: "role" | "disable" | "erase"; to?: Role };

const asRole = (r: string): Role | null => ROLES.find((x) => x === r) ?? null;
/** ตามกติกาบริการ (canManageAgentRole): เจ้าของจัดการได้ทุกบทบาท · ผู้ดูแลจัดการได้เฉพาะฝ่ายขาย/ฝ่ายบัญชี */
const canManage = (me: string, target: string) => me === "OWNER" || (me === "ADMIN" && (target === "SALES" || target === "ACCOUNTING"));

export function TeamScreen(p: { agency: string; myRole: string; members: Member[]; portalHref: string }) {
  const t = useTranslations("agent");
  const uid = useId();
  const router = useRouter();
  const { gate, handled } = useGate();
  const manager = p.myRole === "OWNER" || p.myRole === "ADMIN";
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("SALES");
  const [emailErr, setEmailErr] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [askErr, setAskErr] = useState<string | null>(null);
  const roleName = (r: string) => (asRole(r) ? t(`roles.${r as Role}`) : r);
  const failText = (r: Res) =>
    r.code === "STALE" || r.code === "NOT_FOUND"
      ? t("err.stale")
      : r.code === "LAST_OWNER"
        ? t("err.lastOwner")
        : r.code === "FORBIDDEN"
          ? t("err.forbidden")
          : r.code === "RATE_LIMITED"
            ? t("err.rateShort", { n: Math.max(1, Math.ceil((r.retryAfterSec ?? 60) / 60)) })
            : r.code === "BUSY"
              ? t("err.busyShort")
              : t("common.unknownError");

  async function invite() {
    setSent(null);
    setFormErr(null);
    if (!emailLooksOk(email)) {
      setEmailErr(true);
      return;
    }
    setBusy(true);
    try {
      const r = (await agentTeamInviteAction({ email: email.trim(), role })) as Res;
      if (handled(r)) return;
      if (r.ok) {
        setSent(maskEmail(email));
        setEmail("");
        return;
      }
      if (r.code === "VALIDATION") setEmailErr(true);
      else setFormErr(failText(r));
    } finally {
      setBusy(false);
    }
  }
  async function apply(a: Ask) {
    setBusy(true);
    setAskErr(null);
    try {
      const r = (await agentTeamMemberAction({ at: a.at, name: a.m.name, role: a.m.role, status: a.m.status, op: a.op, to: a.to })) as Res;
      if (handled(r)) return;
      if (r.ok) {
        setAsk(null);
        setToast(a.op === "role" ? t("team.roleDone", { name: a.m.name }) : a.op === "disable" ? t("team.disableDone", { name: a.m.name }) : t("team.removeDone", { name: a.m.name }));
        router.refresh();
        return;
      }
      setAskErr(failText(r));
    } finally {
      setBusy(false);
    }
  }

  if (gate) return <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;
  return (
    <>
      <Link className="back" href="/agent/me">
        {t("common.myAccount")}
      </Link>
      <h1>{t("team.title", { agency: p.agency })}</h1>
      {manager ? (
        <form
          className="mcd"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void invite();
          }}
        >
          <h2>{t("team.invite")}</h2>
          <div className="fld">
            <label className="lbl" htmlFor={`${uid}-e`}>
              {t("team.email")}
            </label>
            <input
              id={`${uid}-e`}
              className="inp"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={320}
              value={email}
              aria-invalid={emailErr ? true : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailErr(false);
              }}
            />
            {emailErr ? (
              <p className="errl" role="alert">
                {t("err.email")}
              </p>
            ) : null}
          </div>
          <fieldset className="fld">
            <legend className="lbl" style={{ marginBottom: 4 }}>
              {t("team.role")}
            </legend>
            <div className="radio">
              {ROLES.map((r) => (
                <label key={r}>
                  <input type="radio" name={`${uid}-r`} value={r} checked={role === r} disabled={r === "OWNER" && p.myRole !== "OWNER"} onChange={() => setRole(r)} />
                  <span>
                    {t(`roles.${r}`)}
                    <small>{t(`roleHelp.${r}`)}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className="inbtn" disabled={busy}>
            {busy && !ask ? t("common.working") : t("team.send")}
          </button>
          {sent ? (
            <Note tone="acc" title={t("team.sent", { masked: sent })} role="status">
              {t("team.sentSub")}
            </Note>
          ) : null}
          {formErr ? (
            <p className="errl" role="alert">
              {formErr}
            </p>
          ) : null}
        </form>
      ) : (
        <Note>{t("team.viewOnly")}</Note>
      )}
      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
      <section className="mcd">
        <h2>{t("team.members", { n: p.members.length })}</h2>
        <ul className="lst" style={{ listStyle: "none" }}>
          {p.members.map((m, i) => {
            const can = manager && !m.me && canManage(p.myRole, m.role) && (m.status === "ACTIVE" || p.myRole === "OWNER");
            const changeTo = ROLES.filter((r) => r !== m.role && (p.myRole === "OWNER" || r === "SALES" || r === "ACCOUNTING"));
            return (
              <li className="li" key={`${i}:${m.name}`}>
                <span className="i">
                  <b>
                    {m.name} {m.me ? <span className="help">{t("team.you")}</span> : null}
                  </b>
                  <small>{m.status === "ACTIVE" ? t("team.active") : t("team.disabled")}</small>
                </span>
                <span className="role">{roleName(m.role)}</span>
                {can ? (
                  <button type="button" className="btn sm" aria-haspopup="menu" aria-expanded={menu === i} aria-label={t("common.menu", { name: m.name })} onClick={() => setMenu(menu === i ? null : i)}>
                    ⋯
                  </button>
                ) : null}
                {menu === i ? (
                  <div className="menu" role="menu" onKeyDown={(e) => e.key === "Escape" && setMenu(null)}>
                    {m.status === "ACTIVE"
                      ? changeTo.map((r) => (
                          <button
                            key={r}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenu(null);
                              setAskErr(null);
                              setAsk({ at: i, m, op: "role", to: r });
                            }}
                          >
                            {t("team.changeRole", { role: roleName(r) })}
                          </button>
                        ))
                      : null}
                    {m.status === "ACTIVE" ? <span className="sep" /> : null}
                    {m.status === "ACTIVE" ? (
                      <button
                        type="button"
                        role="menuitem"
                        className="dg"
                        onClick={() => {
                          setMenu(null);
                          setAskErr(null);
                          setAsk({ at: i, m, op: "disable" });
                        }}
                      >
                        {t("team.disable")}
                      </button>
                    ) : null}
                    {p.myRole === "OWNER" ? (
                      <button
                        type="button"
                        role="menuitem"
                        className="dg"
                        onClick={() => {
                          setMenu(null);
                          setAskErr(null);
                          setAsk({ at: i, m, op: "erase" });
                        }}
                      >
                        {t("team.remove")}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        {manager ? <p className="help">{t("team.menuHint")}</p> : null}
      </section>
      {ask ? (
        <Dialog
          title={ask.op === "role" ? t("team.dlgRole", { name: ask.m.name, role: roleName(ask.to ?? "") }) : ask.op === "disable" ? t("team.dlgDisable", { name: ask.m.name }) : t("team.dlgRemove", { name: ask.m.name })}
          onClose={() => setAsk(null)}
        >
          <ul>
            <li>{ask.op === "role" ? t("team.dlgRoleBody", { name: ask.m.name }) : ask.op === "disable" ? t("team.dlgDisableBody", { name: ask.m.name }) : t("team.dlgRemoveBody", { name: ask.m.name })}</li>
          </ul>
          {askErr ? (
            <p className="errl" role="alert">
              {askErr}
            </p>
          ) : null}
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setAsk(null)}>
              {t("common.cancel")}
            </button>
            <button type="button" className={ask.op === "role" ? "inbtn" : "inbtn dgf"} disabled={busy} onClick={() => void apply(ask)}>
              {busy ? t("common.working") : ask.op === "role" ? t("team.changeRole", { role: roleName(ask.to ?? "") }) : ask.op === "disable" ? t("team.disable") : t("team.remove")}
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
