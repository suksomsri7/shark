"use client";
// ส่วนที่กดได้ของหน้ารายละเอียดการจอง (RUN TRIPS A2.2 รอบ b · ภาพ 04ฉ F1 F3–F10 F14)
//   NewBadge — ป้าย "เพิ่งจอง" จาก ?new=1 แล้วลบพารามิเตอร์ด้วย history.replaceState (Q12 · ป้ายยังอยู่บนจอรอบนี้ · รีเฟรช = ไม่มีป้าย)
//   StartPaxButton — เปิดช่องรายชื่อตามที่นั่ง (portalPaxPrepare · กดซ้ำได้ผลเดิม) แล้วโหลดหน้าใหม่
//   PaxForm — ฟอร์มผู้เดินทางหนึ่งคน: ส่งเฉพาะช่องที่เปลี่ยน · rev ที่คาด = rev ล่าสุดที่จอรู้ · คีย์กันซ้ำสุ่มต่อการกดบันทึก
// 🔴 ไม่ส่ง health/guardian/isMinorDeclared · ไม่ล้างเลขเอกสาร · วันเกิดเต็มไม่มาถึงจอ (มีแค่รูปปิดบัง) · แถวเห็นจำกัดแก้ได้แค่โรงแรม (ห้ามล้าง)
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { agentPortalPaxPrepareAction, agentPortalPaxSaveAction } from "../actions";
import { useGate, type Res } from "./kit";
import { failText } from "./portal-fail";

export function NewBadge(p: { shop: string; code: string; isNew: boolean; label: string }) {
  const [show] = useState(p.isNew);
  useEffect(() => {
    // ลบ ?new=1 ออกจาก URL หลังแสดงครั้งแรก (แชร์/รีเฟรชวันหลังไม่ขึ้น "เพิ่งจอง")
    // MINOR-4: replaceState (ไม่ดึงหน้าใหม่ · ไม่เสียถังอ่าน · ลิงก์ "ไปหน้าสรุป/จองรายการใหม่" ของรอบนี้อยู่ครบ)
    if (p.isNew) window.history.replaceState(window.history.state, "", `/agent/${p.shop}/bookings/${encodeURIComponent(p.code)}`);
  }, [p.isNew, p.shop, p.code]);
  return show ? <span className="newb">{p.label}</span> : null;
}

export function StartPaxButton(p: { shop: string; code: string; label: string; busyLabel: string }) {
  const t = useTranslations("agent.portal");
  const router = useRouter();
  const { handled } = useGate();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [fail, setFail] = useState<Res | null>(null);
  async function go() {
    if (busy || pending) return;
    setBusy(true);
    setFail(null);
    try {
      const r = (await agentPortalPaxPrepareAction({ shop: p.shop, code: p.code })) as Res;
      if (!r.ok) {
        if (!handled(r)) setFail(r);
        return;
      }
      startTransition(() => router.refresh());
    } catch {
      setFail({ ok: false, code: "NETWORK" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="inbtn" type="button" onClick={go} disabled={busy || pending} aria-busy={busy || pending}>
        {busy || pending ? p.busyLabel : p.label}
      </button>
      {fail ? (
        <Note tone="dg" role="alert">
          {fail.code === "STATE_CONFLICT" && fail.reason === "BOOKING_CLOSED" ? t("px.err.CLOSED") : failText(t, fail)}
        </Note>
      ) : null}
    </>
  );
}

// ═══════════ ฟอร์มผู้เดินทาง ═══════════
export type PaxFormFields = Record<string, "OPTIONAL" | "REQUIRED">;
export type PaxFormInitial = Record<string, string>;
const GROUPS: { g: "id" | "contact" | "dive"; keys: string[] }[] = [
  { g: "id", keys: ["fullName", "nationality", "sex", "dob", "docType", "docExpiry", "docNumber", "birthPlace"] },
  { g: "contact", keys: ["phone", "pickupHotel"] },
  { g: "dive", keys: ["finSize", "diveCount", "certLevel", "lastDiveAt"] },
];
const SELECTS: Record<string, { pre: string; opts: string[] }> = {
  sex: { pre: "px.sex", opts: ["M", "F", "X"] },
  docType: { pre: "px.doc", opts: ["PASSPORT", "ID_CARD", "OTHER"] },
  certLevel: { pre: "px.cert", opts: ["NONE", "OW", "AOW", "RESCUE", "DIVEMASTER", "INSTRUCTOR", "OTHER"] },
};
const DATES = new Set(["dob", "docExpiry", "lastDiveAt"]);
const MAXLEN: Record<string, number> = { fullName: 120, nationality: 2, phone: 30, pickupHotel: 200, finSize: 20, birthPlace: 100, diveCount: 6 };
type Fail = Res & { rev?: number | null; fields?: string[] };
const newKey = (): string => {
  const b = new Uint8Array(18);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};

export function PaxForm(p: {
  shop: string;
  code: string;
  passengerId: string;
  rev: number;
  mode: "FULL" | "LIMITED";
  editable: "ALL" | "PICKUP_ONLY" | "NONE";
  fields: PaxFormFields;
  initial: PaxFormInitial;
  dobMasked: string | null;
  docMasked: string | null;
  backHref: string;
  extra?: ReactNode;
}) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  const router = useRouter();
  const { handled } = useGate();
  const [, startTransition] = useTransition();
  const [base, setBase] = useState<PaxFormInitial>(p.initial);
  const [vals, setVals] = useState<PaxFormInitial>(p.initial);
  const [rev, setRev] = useState(p.rev);
  const [dob, setDob] = useState("");
  const [docOpen, setDocOpen] = useState(!p.docMasked);
  const [doc, setDoc] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "dg"; text: string; reload?: boolean } | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const ro = p.editable === "NONE";
  const limited = p.mode === "LIMITED";
  // MINOR-3: คีย์กันซ้ำหนึ่งตัวต่อร่าง (กดซ้ำหลังเครือข่ายหลุด = ผลเดิม) · ค่าเปลี่ยน/บันทึกสำเร็จ ⇒ ร่างใหม่
  const keyRef = useRef<string | null>(null);
  const set = (k: string, v: string) => {
    keyRef.current = null;
    setVals((o) => ({ ...o, [k]: v }));
  };

  function failMsg(f: Fail): { text: string; reload?: boolean } {
    const why = f.reason ?? "";
    if (f.code === "STATE_CONFLICT" && why === "BOOKING_CLOSED") return { text: t("px.err.CLOSED") };
    if (why === "CONTACT_SHOP") return { text: t("px.err.CONTACT_SHOP") };
    if (f.code === "STATE_CONFLICT") return { text: t("px.err.REV"), reload: true };
    if (f.code === "VALIDATION" && why === "PASSPORT_CUTOFF_PASSED") return { text: t("px.err.CUTOFF") };
    if (f.code === "VALIDATION" && why === "FIELD_OFF") return { text: t("px.err.FIELD_OFF"), reload: true };
    if (f.code === "VALIDATION" && f.fields?.length) return { text: t("px.err.fields") };
    if (f.code === "IDEMPOTENCY_CONFLICT") return { text: t("err.IDEMPOTENCY_CONFLICT"), reload: true };
    return { text: failText(t, f) };
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || ro) return;
    setMsg(null);
    setBad([]);
    const out: Record<string, string | number | null> = {};
    if (limited || p.editable === "PICKUP_ONLY") {
      const h = (vals.pickupHotel ?? "").trim();
      if (!h) {
        setBad(["pickupHotel"]);
        setMsg({ tone: "dg", text: t("px.hotelNoClear") });
        return;
      }
      if (h !== (base.pickupHotel ?? "")) out.pickupHotel = h;
    } else {
      for (const k of Object.keys(p.fields)) {
        if (k === "dob" || k === "docNumber") continue;
        let v = (vals[k] ?? "").trim();
        if (k === "nationality") v = v.toUpperCase();
        if (v === (base[k] ?? "")) continue;
        if (k === "diveCount") {
          if (v && !/^\d{1,6}$/.test(v)) {
            setBad([k]);
            setMsg({ tone: "dg", text: t("px.err.fields") });
            return;
          }
          out[k] = v ? Number(v) : null;
        } else out[k] = v || null;
      }
      if ("dob" in p.fields && dob) out.dob = dob;
      if ("docNumber" in p.fields && docOpen && doc.trim()) out.docNumber = doc.trim();
    }
    if (!Object.keys(out).length) {
      setMsg({ tone: "ok", text: t("px.noChange") });
      return;
    }
    setBusy(true);
    try {
      const r = (await agentPortalPaxSaveAction({ shop: p.shop, code: p.code, passengerId: p.passengerId, expectedRev: rev, idempotencyKey: (keyRef.current ??= newKey()), fields: out })) as Fail & { rev?: number; formStatus?: string };
      if (!r.ok) {
        if (handled(r)) return;
        setBad(r.fields ?? []);
        setMsg({ tone: "dg", ...failMsg(r) });
        return;
      }
      const next = { ...base };
      for (const [k, v] of Object.entries(out)) if (k !== "dob" && k !== "docNumber") next[k] = v === null ? "" : String(v);
      keyRef.current = null;
      setBase(next);
      setVals((o) => ({ ...o, ...next }));
      if (typeof r.rev === "number") setRev(r.rev);
      setDob("");
      setDoc("");
      if (out.docNumber) setDocOpen(false);
      const st = typeof r.formStatus === "string" && ["PENDING", "SUBMITTED", "NEEDS_FIX", "VERIFIED"].includes(r.formStatus) ? r.formStatus : "PENDING";
      setMsg({ tone: "ok", text: limited ? t("px.savedHotel") : t("px.saved", { status: t(`bd.fs.${st}`) }) });
      startTransition(() => router.refresh());
    } catch {
      setMsg({ tone: "dg", text: failText(t, { ok: false, code: "NETWORK" }) });
    } finally {
      setBusy(false);
    }
  }

  const label = (k: string) => (
    <label htmlFor={k === "docNumber" && !docOpen ? undefined : `px-${k}`}>
      {t(`px.f.${k}`)}
      {p.fields[k] === "REQUIRED" ? (
        <>
          {" "}
          <i className="req">*</i>
        </>
      ) : null}
    </label>
  );
  const fe = (k: string) => (bad.includes(k) ? <span className="fe">{k === "pickupHotel" && limited ? t("px.hotelNoClear") : DATES.has(k) ? t("px.err.date") : t("px.err.bad")}</span> : null);

  function field(k: string): ReactNode {
    if (k === "dob") {
      return (
        <div className={`fld2${p.dobMasked ? " ro" : ""}`} data-bad={bad.includes(k) ? "1" : undefined} key={k}>
          {label(k)}
          <input id={`px-${k}`} name="dob" type="date" value={dob} onChange={(e) => {
                keyRef.current = null;
                setDob(e.target.value);
              }} disabled={ro} max="9999-12-31" />
          {p.dobMasked ? <span className="fh">{t("px.dobSaved", { dob: p.dobMasked })} · {t("px.dobMasked")}</span> : null}
          {fe(k)}
        </div>
      );
    }
    if (k === "docNumber") {
      return (
        <div className={`fld2${docOpen ? "" : " ro"}`} data-bad={bad.includes(k) ? "1" : undefined} key={k}>
          {label(k)}
          {docOpen ? (
            <input id={`px-${k}`} name="docNumber" value={doc} onChange={(e) => {
                keyRef.current = null;
                setDoc(e.target.value);
              }} placeholder={t("px.ph.docNumber")} autoComplete="off" maxLength={40} disabled={ro} />
          ) : (
            <span className="rw">
              <b id={`px-${k}`} className="mono" style={{ flex: 1, minWidth: 0, fontSize: 16, padding: "2px 0 6px" }}>
                {p.docMasked}
              </b>
              {ro ? null : (
                <button className="btn sm" type="button" onClick={() => setDocOpen(true)}>
                  {t("px.docChange")}
                </button>
              )}
            </span>
          )}
          <span className="fh">{t("px.docHelp")}</span>
          {fe(k)}
        </div>
      );
    }
    const sel = SELECTS[k];
    return (
      <div className="fld2" data-bad={bad.includes(k) ? "1" : undefined} key={k}>
        {label(k)}
        {sel ? (
          <select id={`px-${k}`} name={k} value={vals[k] ?? ""} onChange={(e) => set(k, e.target.value)} disabled={ro}>
            <option value="">{t("px.pick")}</option>
            {sel.opts.map((o) => (
              <option key={o} value={o}>
                {t(`${sel.pre}.${o}`)}
              </option>
            ))}
          </select>
        ) : (
          <input
            id={`px-${k}`}
            name={k}
            type={DATES.has(k) ? "date" : k === "phone" ? "tel" : "text"}
            inputMode={k === "diveCount" ? "numeric" : undefined}
            value={vals[k] ?? ""}
            onChange={(e) => set(k, k === "nationality" ? e.target.value.toUpperCase() : e.target.value)}
            placeholder={DATES.has(k) ? undefined : (t.has(`px.ph.${k}`) ? t(`px.ph.${k}`) : undefined)}
            maxLength={MAXLEN[k]}
            autoCapitalize={k === "fullName" || k === "nationality" ? "characters" : undefined}
            autoComplete="off"
            disabled={ro}
          />
        )}
        {k === "nationality" && /^[A-Z]{2}$/.test(vals[k] ?? "") ? <span className="fh">{regionName(vals[k] ?? "", locale)}</span> : null}
        {fe(k)}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate style={{ display: "contents" }}>
      {msg ? (
        msg.tone === "ok" ? (
          <div className="toast" role="status">
            <span aria-hidden="true">✓</span>
            <span>{msg.text}</span>
          </div>
        ) : (
          <Note tone="dg" role="alert">
            {msg.text}
            {msg.reload ? (
              <>
                {" "}
                <a className="lnk" href={`${p.backHref}?p=${encodeURIComponent(p.passengerId)}`}>
                  {t("px.reload")}
                </a>
              </>
            ) : null}
          </Note>
        )
      ) : null}

      {limited ? (
        <div className="fld2" data-bad={bad.includes("pickupHotel") ? "1" : undefined}>
          <label htmlFor="px-pickupHotel">{t("px.f.pickupHotel")}</label>
          <input id="px-pickupHotel" name="pickupHotel" value={vals.pickupHotel ?? ""} onChange={(e) => set("pickupHotel", e.target.value)} placeholder={t("px.ph.pickupHotel")} maxLength={200} autoComplete="off" disabled={ro} />
          <span className="fh">{t("px.hotelNoClear")}</span>
        </div>
      ) : (
        <>
          <div className="r">
            <b style={{ fontSize: 16, minWidth: 0, overflowWrap: "anywhere" }}>{(vals.fullName ?? "").trim() || t("bd.empty")}</b>
          </div>
          {GROUPS.map((g) => {
            const keys = g.keys.filter((k) => k in p.fields);
            if (!keys.length) return null;
            return (
              <fieldset className="grpf" key={g.g}>
                <legend>{t(`px.g.${g.g}`)}</legend>
                {keys.map((k) => field(k))}
              </fieldset>
            );
          })}
        </>
      )}

      {p.extra}

      {ro ? null : (
        <div className="bb">
          <div>
            <button className="inbtn" type="submit" disabled={busy} aria-busy={busy}>
              {busy ? t("px.saving") : limited ? t("px.saveHotel") : t("px.save")}
            </button>
            {limited ? null : <span className="mu2">{t("px.saveHint")}</span>}
          </div>
        </div>
      )}
    </form>
  );
}

function regionName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale === "en" ? "en" : "th"], { type: "region" }).of(code) ?? "";
  } catch {
    return "";
  }
}
