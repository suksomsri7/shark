"use client";
// C5 — สมัครเป็นเอเจนซี่ของร้าน (RUN TRIPS A1.2b รอบ b) · ช่องตาม AgentApplication + ประกาศของร้าน + รับทราบ
// 🔴 ตรวจช่องก่อนส่ง (บอกข้อผิดใต้ช่อง) แต่บริการเป็นผู้ตัดสิน · เลขภาษีไม่ autocomplete · หลังส่งไม่แสดงเลขเต็ม (หน้านี้ไม่อ่านกลับ)
import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Note, PrivacyNotice, ShopMark, StateBox } from "@/components/agent/ui";
import { PAYEE_TYPES, branchOk, countryOk, emailLooksOk, taxIdOk, type PayeeType } from "@/components/agent/format";
import { agentApplyAction } from "../actions";
import { GateBody, useGate, type Res } from "./kit";

type Errs = Partial<Record<"legalName" | "taxId" | "branch" | "country" | "contact" | "email" | "ack", string>>;

export function ApplyForm(p: { slug: string; shopName: string; portalHref: string }) {
  const t = useTranslations("agent");
  const uid = useId();
  const { gate, handled } = useGate();
  const [payee, setPayee] = useState<PayeeType>("TH_JURISTIC");
  const [v, setV] = useState({ legalName: "", taxId: "", branch: "", country: "", contact: "", phone: "", lineId: "", email: "", licenceNo: "", licenceExpiry: "" });
  const [vat, setVat] = useState(false);
  const [ack, setAck] = useState(false);
  const [errs, setErrs] = useState<Errs>({});
  const [form, setForm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | "ACTIVE" | "PENDING">(null);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((o) => ({ ...o, [k]: e.target.value }));
  const thaiJuristic = payee === "TH_JURISTIC" || payee === "TH_FOUNDATION";

  function check(): Errs {
    const e: Errs = {};
    if (!v.legalName.trim()) e.legalName = t("err.required");
    if (!taxIdOk(payee, v.taxId)) e.taxId = t("err.number");
    if (thaiJuristic && !branchOk(v.branch)) e.branch = t("err.number");
    if (payee === "FOREIGN" && !countryOk(v.country)) e.country = t("err.required");
    if (!v.contact.trim()) e.contact = t("err.required");
    if (v.email.trim() && !emailLooksOk(v.email)) e.email = t("err.email");
    if (!ack) e.ack = t("err.ack");
    return e;
  }

  async function submit() {
    const e = check();
    setErrs(e);
    setForm(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = (await agentApplyAction({
        shop: p.slug,
        ack,
        application: {
          legalName: v.legalName,
          payeeType: payee,
          taxId: v.taxId,
          branchCode: thaiJuristic ? v.branch : "",
          country: payee === "FOREIGN" ? v.country.toUpperCase() : "",
          vatRegistered: payee !== "FOREIGN" && vat,
          contact: { name: v.contact, phone: v.phone, email: v.email, lineId: v.lineId },
          licenceNo: v.licenceNo,
          licenceExpiry: v.licenceExpiry,
        },
      })) as Res & { status?: string };
      if (handled(r)) return;
      if (r.ok) {
        setDone(r.status === "ACTIVE" ? "ACTIVE" : "PENDING");
        return;
      }
      if (r.code === "VALIDATION" && r.reason === "ACK") setErrs({ ack: t("err.ack") });
      else if (r.code === "VALIDATION") setForm(t("err.validation"));
      else if (r.code === "NOT_FOUND") setForm(t("apply.notFound"));
      else if (r.code === "BAD_STATE") setForm(t("err.badState"));
      else if (r.code === "ALREADY_REGISTERED" || r.code === "ALREADY_LINKED") setForm(t("state.linkedTitle", { shop: p.shopName }));
      else if (r.code === "FORBIDDEN") setForm(t("state.roleTitle"));
      else if (r.code === "RATE_LIMITED") setForm(t("err.rateShort", { n: Math.max(1, Math.ceil((r.retryAfterSec ?? 60) / 60)) }));
      else setForm(r.code === "BUSY" ? t("err.busyShort") : t("common.unknownError"));
    } finally {
      setBusy(false);
    }
  }

  if (gate) return <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;
  if (done === "ACTIVE")
    return (
      <section className="mcd hi">
        <StateBox mark="✓" title={t("apply.doneActiveTitle", { shop: p.shopName })} lead={t("apply.doneActive")} />
        <Link className="inbtn" href={`/agent/${encodeURIComponent(p.slug)}`}>
          {t("invite.cta", { shop: p.shopName })}
        </Link>
      </section>
    );
  if (done === "PENDING")
    return (
      <section className="mcd">
        <StateBox mark={t("state.pendingMark")} tone="wt" title={t("apply.donePendingTitle", { shop: p.shopName })} lead={t("apply.donePending")} />
        <Link className="inbtn gh" href="/agent">
          {t("common.backShops")}
        </Link>
      </section>
    );

  const field = (k: keyof typeof v, label: ReactNode, opts: { err?: string; type?: string; auto?: string; mode?: "numeric" | "tel" | "email" | "text"; max?: number; ph?: string } = {}) => (
    <div className="fld">
      <label className="lbl" htmlFor={`${uid}-${k}`}>
        {label}
      </label>
      <input
        id={`${uid}-${k}`}
        className="inp"
        type={opts.type ?? "text"}
        inputMode={opts.mode}
        autoComplete={opts.auto ?? "off"}
        maxLength={opts.max ?? 200}
        placeholder={opts.ph}
        value={v[k]}
        aria-invalid={opts.err ? true : undefined}
        aria-describedby={opts.err ? `${uid}-${k}-e` : undefined}
        onChange={set(k)}
      />
      {opts.err ? (
        <p className="errl" id={`${uid}-${k}-e`}>
          {opts.err}
        </p>
      ) : null}
    </div>
  );
  const opt = (s: string) => (
    <>
      {s} <i>({t("common.optional")})</i>
    </>
  );

  return (
    <form
      className="stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Link className="back" href="/agent">
        {t("common.shops")}
      </Link>
      <div className="shop">
        <ShopMark name={p.shopName} />
        <span className="i">
          <b style={{ fontSize: 16 }}>{t("apply.title", { shop: p.shopName })}</b>
          <small>{t("apply.sub")}</small>
        </span>
      </div>
      {field("legalName", t("apply.legalName"), { err: errs.legalName, auto: "organization", max: 200 })}
      <fieldset className="fld">
        <legend className="lbl" style={{ marginBottom: 4 }}>
          {t("apply.payeeType")}
        </legend>
        <div className="radio g2">
          {PAYEE_TYPES.map((x) => (
            <label key={x}>
              <input type="radio" name={`${uid}-payee`} value={x} checked={payee === x} onChange={() => setPayee(x)} />
              <span>{t(`apply.payee.${x}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {payee === "FOREIGN" ? field("country", <>{t("apply.country")} <i>({t("apply.countryHint")})</i></>, { err: errs.country, max: 2, auto: "country" }) : null}
      <div className={thaiJuristic ? "g2" : undefined}>
        {field("taxId", opt(payee === "FOREIGN" ? t("apply.taxIdForeign") : t("apply.taxId")), { err: errs.taxId, mode: payee === "FOREIGN" ? "text" : "numeric", max: 40 })}
        {thaiJuristic ? field("branch", <>{t("apply.branch")} <i>({t("apply.branchHint")})</i></>, { err: errs.branch, mode: "numeric", max: 5, ph: "00000" }) : null}
      </div>
      {payee !== "FOREIGN" ? (
        <label className="chk">
          <input type="checkbox" checked={vat} onChange={(e) => setVat(e.target.checked)} />
          <span>{t("apply.vat")}</span>
        </label>
      ) : null}
      {field("contact", t("apply.contact"), { err: errs.contact, auto: "name", max: 120 })}
      <div className="g2">
        {field("phone", opt(t("apply.phone")), { type: "tel", mode: "tel", auto: "tel", max: 40 })}
        {field("lineId", opt(t("apply.lineId")), { max: 64 })}
      </div>
      {field("email", opt(t("apply.email")), { err: errs.email, type: "email", mode: "email", auto: "email", max: 320 })}
      <div className="g2">
        {field("licenceNo", <>{t("apply.licenceNo")} <i>({t("common.ifAny")})</i></>, { max: 40 })}
        {field("licenceExpiry", t("apply.licenceExpiry"), { type: "date", max: 10 })}
      </div>
      <PrivacyNotice
        title={t("privacy.shop.title", { shop: p.shopName })}
        draft={t("common.draft")}
        readAll={t("common.readAll")}
        summary={[t("privacy.shop.s1"), t("privacy.shop.s2")]}
        full={(["f1", "f2", "f3", "f4", "f5", "f6"] as const).map((k) => t(`privacy.shop.${k}`, { shop: p.shopName }))}
      />
      <label className="chk">
        <input type="checkbox" checked={ack} aria-invalid={errs.ack ? true : undefined} onChange={(e) => setAck(e.target.checked)} />
        <span>{t("apply.ack")}</span>
      </label>
      {errs.ack ? <p className="errl">{errs.ack}</p> : null}
      {form ? (
        <Note tone="dg" role="alert">
          {form}
        </Note>
      ) : null}
      <button type="submit" className="inbtn" disabled={busy}>
        {busy ? t("common.working") : t("apply.submit")}
      </button>
    </form>
  );
}
