"use client";
// /agent/me — บัญชีของฉัน (RUN TRIPS A1.2b รอบ b · C12 · C14)
// 🔴 ออกจากระบบ = action (POST) เท่านั้น · ลบบัญชีผู้ใช้ / ปิดเอเจนซี่ = ยืนยัน 2 ชั้น (ผลที่เกิด + สิ่งที่ร้านยังเก็บ → พิมพ์ยืนยัน)
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { agentCloseAgencyAction, agentEraseMeAction, agentLogoutAction, agentLogoutAllAction } from "../actions";
import { CopyButton, Dialog, GateBody, LangSwitch, useGate, type Res } from "./kit";

type Props = { name: string; role: string; agency: string; code: string; teamCount: number; shopCount: number; isOwner: boolean; canManage: boolean; portalHref: string };
type Dlg = null | "all" | "erase" | "close";

export function MeScreen(p: Props) {
  const t = useTranslations("agent");
  const { gate, handled } = useGate();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const roleName = p.role === "OWNER" || p.role === "ADMIN" || p.role === "SALES" || p.role === "ACCOUNTING" ? t(`roles.${p.role}`) : p.role;

  function openDlg(d: Dlg) {
    setDlg(d);
    setStep(0);
    setTyped("");
    setErr(null);
  }
  const toLogin = () => window.location.assign("/agent/login");
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setErr(null);
    try {
      const r = (await fn()) as Res;
      if (r.ok) return toLogin();
      if (handled(r)) return;
      setErr(r.code === "LAST_OWNER" ? t("err.lastOwner") : r.code === "FORBIDDEN" ? t("err.forbidden") : r.reason === "CONFIRM_NAME" ? t("err.confirmName") : r.reason === "CONFIRM_WORD" ? t("err.validation") : r.code === "BUSY" ? t("err.busyShort") : t("common.unknownError"));
    } finally {
      setBusy(false);
    }
  }

  if (gate) return <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;
  const eraseWord = t("dlg.eraseWord");
  return (
    <>
      <Link className="back" href="/agent">
        {t("common.shops")}
      </Link>
      <h1>{t("me.title")}</h1>
      <section className="mcd">
        <div className="kv">
          <span className="k">{t("me.name")}</span>
          <span className="v">
            <b>{p.name}</b>
          </span>
          <span className="k">{t("me.role")}</span>
          <span className="v">{roleName}</span>
          <span className="k">{t("me.agency")}</span>
          <span className="v">{p.agency}</span>
          <span className="k">{t("me.code")}</span>
          <span className="v row" style={{ gap: 8 }}>
            <span className="mono">{p.code}</span>
            <CopyButton text={p.code} className="lnk" />
          </span>
          <span className="k">{t("lang.label")}</span>
          <span className="v">
            <LangSwitch />
          </span>
        </div>
      </section>
      <section className="mcd">
        <h2>{t("me.team")}</h2>
        <p className="why">{t("me.teamCount", { n: p.teamCount })}</p>
        <Link className="inbtn gh" href="/agent/me/team">
          {p.canManage ? t("me.teamCta") : t("me.teamView")}
        </Link>
      </section>
      <section className="mcd">
        <h2>{t("me.sessions")}</h2>
        <p className="why">{t("me.sessionsHelp")}</p>
        <button type="button" className="inbtn gh" disabled={busy} onClick={() => void run(() => agentLogoutAction())}>
          {t("me.logout")}
        </button>
        <button type="button" className="inbtn dgr" disabled={busy} onClick={() => openDlg("all")}>
          {t("me.logoutAll")}
        </button>
        <span className="help">{t("me.logoutAllHelp")}</span>
      </section>
      <section className="dz">
        <h3>{t("me.danger")}</h3>
        <div className="li flat">
          <span className="i">
            <b>{t("me.erase")}</b>
            <small>{t("me.eraseSub")}</small>
          </span>
          <button type="button" className="btn sm dgr" onClick={() => openDlg("erase")}>
            {t("me.eraseBtn")}
          </button>
        </div>
        {p.isOwner ? (
          <div className="li">
            <span className="i">
              <b>{t("me.close", { agency: p.agency })}</b>
              <small>{t("me.closeSub")}</small>
            </span>
            <button type="button" className="btn sm dgr" onClick={() => openDlg("close")}>
              {t("me.closeBtn")}
            </button>
          </div>
        ) : null}
      </section>

      {dlg === "all" ? (
        <Dialog title={t("dlg.logoutAllTitle")} onClose={() => setDlg(null)}>
          <ul>
            <li>{t("dlg.logoutAll1")}</li>
            <li>{t("dlg.logoutAll2")}</li>
          </ul>
          {err ? <p className="errl">{err}</p> : null}
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setDlg(null)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="inbtn dgf" disabled={busy} onClick={() => void run(() => agentLogoutAllAction())}>
              {busy ? t("common.working") : t("dlg.logoutAllBtn")}
            </button>
          </div>
        </Dialog>
      ) : null}

      {dlg === "erase" ? (
        <Dialog title={t("dlg.eraseTitle")} onClose={() => setDlg(null)}>
          <TwoSteps step={step} result={t("dlg.stepResult")} confirm={t("dlg.stepConfirm")} />
          <ul>
            <li>{t("dlg.erase1")}</li>
            <li>{t("dlg.erase2", { agency: p.agency })}</li>
            <li>
              <b>{t("dlg.erase3Strong")}</b>
              {t("dlg.erase3")}
            </li>
            <li>{t("dlg.erase4")}</li>
          </ul>
          {step === 1 ? (
            <div className="fld">
              <label className="lbl" htmlFor="agent-erase-confirm">
                {t("dlg.eraseType", { word: eraseWord })}
              </label>
              <input id="agent-erase-confirm" className="inp" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </div>
          ) : null}
          {err ? (
            <p className="errl" role="alert">
              {err}
            </p>
          ) : null}
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setDlg(null)}>
              {t("common.cancel")}
            </button>
            {step === 0 ? (
              <button type="button" className="inbtn" onClick={() => setStep(1)}>
                {t("dlg.next")}
              </button>
            ) : (
              <button type="button" className="inbtn dgf" disabled={busy || typed.trim() !== eraseWord} onClick={() => void run(() => agentEraseMeAction({ confirm: true, word: typed.trim() }))}>
                {busy ? t("common.working") : t("dlg.eraseBtn")}
              </button>
            )}
          </div>
        </Dialog>
      ) : null}

      {dlg === "close" ? (
        <Dialog title={t("dlg.closeTitle", { agency: p.agency })} onClose={() => setDlg(null)}>
          <TwoSteps step={step} result={t("dlg.stepResult")} confirm={t("dlg.stepConfirm")} />
          <ul>
            <li>{t("dlg.close1", { n: p.teamCount, s: p.shopCount })}</li>
            <li>{t("dlg.close2")}</li>
            <li>{t("dlg.close3")}</li>
          </ul>
          {step === 1 ? (
            <div className="fld">
              <label className="lbl" htmlFor="agent-close-confirm">
                {t("dlg.closeType")}
              </label>
              <input id="agent-close-confirm" className="inp" autoComplete="off" placeholder={p.agency} value={typed} onChange={(e) => setTyped(e.target.value)} />
            </div>
          ) : null}
          {err ? (
            <p className="errl" role="alert">
              {err}
            </p>
          ) : null}
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setDlg(null)}>
              {t("common.cancel")}
            </button>
            {step === 0 ? (
              <button type="button" className="inbtn" onClick={() => setStep(1)}>
                {t("dlg.next")}
              </button>
            ) : (
              <button type="button" className="inbtn dgf" disabled={busy || typed.trim() !== p.agency.trim()} onClick={() => void run(() => agentCloseAgencyAction({ name: typed }))}>
                {busy ? t("common.working") : t("dlg.closeBtn")}
              </button>
            )}
          </div>
        </Dialog>
      ) : null}
      {!dlg && err ? <Note tone="dg">{err}</Note> : null}
    </>
  );
}

function TwoSteps(p: { step: number; result: string; confirm: string }) {
  return (
    <ol className="steps2" aria-label={`${p.step + 1}/2`}>
      <li className={p.step === 0 ? "dn on" : "dn"}>{p.result}</li>
      <li className={p.step === 1 ? "dn on" : undefined}>{p.confirm}</li>
    </ol>
  );
}
