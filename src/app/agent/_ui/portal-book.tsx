"use client";
// ค · จองแทนลูกค้า (RUN TRIPS A2.1 รอบ b · ภาพ 04 ค) — ฟอร์มเดียวต่อคีย์ฟอร์ม (หน้าสุ่มที่เซิร์ฟเวอร์ · key ของคอมโพเนนต์ = คีย์ฟอร์ม)
//   ยืนยันเลย: ใบสรุปราคา (portalQuote สดทุกครั้งที่เปลี่ยนจำนวนคน) → ถือ → ยืนยัน ในคำขอเดียว (portalBook) → ผล
//   ถือที่ไว้ก่อน / ส่งคำขอ (สินค้าต้องขอก่อน): portalHold → ผล (ไปต่อที่ "ต้องทำ" หน้าสรุป)
// 🔴 ตัวเลขทุกตัวจากบริการ · กดซ้ำ/ดับเบิลคลิก/ย้อนกลับแล้วกดใหม่ = คีย์ฟอร์มเดิม ⇒ ผลเดิม (บริการ) + ปุ่มล็อกระหว่างส่ง ·
//    ราคาเปลี่ยนตอนยืนยัน ⇒ แสดงราคาใหม่ให้ยืนยันอีกครั้ง (hold เดิมยังถือ) · ยืนยันไม่ผ่าน ⇒ hold คงอยู่ + ปุ่มปล่อยที่
// ประเภทผู้เดินทาง = portalAvailability.paxTypes (ป้ายตามภาษา · ช่วงอายุ) · สินค้าไม่มีประเภท (paxTypes = null) ⇒ ถือที่/ส่งคำขอตามจำนวนที่นั่งเท่านั้น
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Note, StateBox } from "@/components/agent/ui";
import { baht, dayMonth, timeOf, todayYmd, ymdOfIso } from "@/components/agent/portal-format";
import { agentPortalBookAction, agentPortalConfirmAction, agentPortalHoldAction, agentPortalQuoteAction, agentPortalReleaseAction, type PortalBookOut, type PortalNumbers, type PortalQuoteOut } from "../actions";
import { useGate, type Res } from "./kit";
import { failKey, failText } from "./portal-fail";
import { PriceBox } from "./portal-price";

export type PaxTypeView = { paxTypeId: string; label: string; seats: boolean; minAge: number | null; maxAge: number | null };
type Props = {
  shop: string;
  departureId: string;
  formKey: string;
  canSell: boolean;
  agentLeft: number;
  requestFirst: boolean;
  perAdult: PortalNumbers | null;
  paxTypes: PaxTypeView[] | null;
  backHref: string;
  /** เขตเวลาของร้าน (portalAvailability.tz) — เวลาหมดของที่ถือ/รอรับยอด */
  tz: string;
};
type Fail = Res & { holdId?: string; quote?: PortalQuoteOut };
type Done =
  | { kind: "BOOKED"; r: PortalBookOut }
  | { kind: "HELD"; expiresAt: string; qty: number }
  | { kind: "REQUESTED"; qty: number };
type Booker = { name: string; phone: string; email: string; ref: string };
const RETRYABLE = new Set(["BUSY", "RATE_LIMITED", "NETWORK", "UNAVAILABLE", "OTHER"]);

export function PortalBook(p: Props) {
  const t = useTranslations("agent.portal");
  const router = useRouter();
  const { handled } = useGate();
  const full = p.paxTypes !== null && p.paxTypes.length > 0;
  const maxSeats = Math.max(1, Math.min(50, p.agentLeft));
  const [mode, setMode] = useState<"now" | "hold">(full && !p.requestFirst ? "now" : "hold");
  const [qty, setQty] = useState(1);
  const [pax, setPax] = useState<Record<string, number>>(() => (full && p.paxTypes ? { [p.paxTypes.find((x) => x.seats)?.paxTypeId ?? p.paxTypes[0].paxTypeId]: 1 } : {}));
  const [who, setWho] = useState<Booker>({ name: "", phone: "", email: "", ref: "" });
  const [quote, setQuote] = useState<{ busy: boolean; q: PortalQuoteOut | null; fail: Fail | null }>({ busy: full, q: null, fail: null });
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<Fail | null>(null);
  const [held, setHeld] = useState<string | null>(null); // hold ที่ยังถืออยู่หลังยืนยันไม่ผ่าน
  const [changed, setChanged] = useState<{ from: PortalNumbers; to: PortalQuoteOut } | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [touched, setTouched] = useState(false);
  const sending = useRef(false);
  const seq = useRef(0);
  const gateRef = useRef(handled); // useGate คืนฟังก์ชันใหม่ทุกครั้งที่เรนเดอร์ — เก็บใน ref ไม่ให้ราคาสดยิงวน
  useEffect(() => {
    gateRef.current = handled;
  });

  const paxList = useCallback(() => Object.entries(pax).filter(([, n]) => n > 0).map(([paxTypeId, n]) => ({ paxTypeId, qty: n })), [pax]);
  const seats = full && p.paxTypes ? p.paxTypes.filter((x) => x.seats).reduce((s, x) => s + (pax[x.paxTypeId] ?? 0), 0) : qty;

  // ใบสรุปราคาสด (ทางเต็ม) — ทุกครั้งที่จำนวนคนเปลี่ยน · ผลเก่าที่มาช้าถูกทิ้ง
  const loadQuote = useCallback(async () => {
    if (!full) return;
    const list = paxList();
    const my = ++seq.current;
    if (!list.length) {
      setQuote({ busy: false, q: null, fail: null });
      return;
    }
    setQuote((s) => ({ ...s, busy: true }));
    try {
      const r = (await agentPortalQuoteAction({ shop: p.shop, departureId: p.departureId, pax: list })) as PortalQuoteOut | Fail;
      if (my !== seq.current) return;
      if (!r.ok && gateRef.current(r as Res)) return;
      setQuote(r.ok ? { busy: false, q: r as PortalQuoteOut, fail: null } : { busy: false, q: null, fail: r as Fail });
    } catch {
      if (my === seq.current) setQuote({ busy: false, q: null, fail: { ok: false, code: "NETWORK" } });
    }
  }, [full, paxList, p.shop, p.departureId]);
  useEffect(() => {
    if (held || done) return;
    const id = setTimeout(() => void loadQuote(), 250);
    return () => clearTimeout(id);
  }, [loadQuote, held, done]);

  const bookerOut = () => ({ name: who.name.trim(), ...(who.phone.trim() ? { phone: who.phone.trim() } : {}), ...(who.email.trim() ? { email: who.email.trim() } : {}) });
  const nameBad = touched && mode === "now" && !who.name.trim();

  async function submit() {
    if (sending.current || !p.canSell) return;
    setTouched(true);
    if (mode === "now" && !who.name.trim()) return;
    sending.current = true;
    setBusy(true);
    setFail(null);
    try {
      if (mode === "hold" || !full) {
        const r = (await agentPortalHoldAction({ shop: p.shop, departureId: p.departureId, qty: seats, formKey: p.formKey })) as Res & { status?: string; expiresAt?: string; requested?: boolean };
        if (!r.ok) {
          if (!handled(r)) setFail(r);
          return;
        }
        setDone(r.requested ? { kind: "REQUESTED", qty: seats } : { kind: "HELD", expiresAt: r.expiresAt ?? "", qty: seats });
        return;
      }
      const q = changed?.to ?? quote.q;
      if (!q || q.expectedRemitSatang === null) return;
      const input = { shop: p.shop, pax: paxList(), booker: bookerOut(), ...(who.ref.trim() ? { agentRef: who.ref.trim() } : {}), expectedRemitSatang: q.expectedRemitSatang, formKey: p.formKey };
      const r = (held ? await agentPortalConfirmAction({ ...input, holdId: held }) : await agentPortalBookAction({ ...input, departureId: p.departureId })) as (PortalBookOut & { ok: true }) | Fail;
      if (r.ok) {
        setDone((r as PortalBookOut).status === "REQUESTED" ? { kind: "REQUESTED", qty: seats } : { kind: "BOOKED", r: r as PortalBookOut });
        return;
      }
      const f = r as Fail;
      if (handled(f)) return;
      if (f.holdId) setHeld(f.holdId);
      if (f.code === "PRICE_CHANGED" && f.quote) {
        setChanged({ from: q.numbers, to: f.quote });
        setFail(f);
        return;
      }
      setChanged(null);
      setFail(f);
    } catch {
      setFail({ ok: false, code: "NETWORK" });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function release() {
    if (!held || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const r = (await agentPortalReleaseAction({ shop: p.shop, holdId: held })) as Res;
      if (!r.ok && handled(r)) return;
      // ปล่อยแล้ว (หรือหมดเวลาไปเอง) ⇒ ฟอร์มใหม่ คีย์ใหม่
      router.refresh();
    } catch {
      setFail({ ok: false, code: "NETWORK" });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  // ═══════════ ผลสำเร็จ ═══════════
  if (done) return <BookDone done={done} shop={p.shop} tz={p.tz} onAgain={() => router.refresh()} />;

  const q = changed?.to ?? quote.q;
  const k = fail ? failKey(fail) : null;
  const canSubmit =
    p.canSell &&
    !busy &&
    seats >= 1 &&
    seats <= maxSeats &&
    !(!full && p.perAdult !== null && !p.perAdult.bookable) &&
    (mode === "hold" || !full || (q !== null && q.bookable && q.canSell && q.expectedRemitSatang !== null && !quote.busy)) &&
    !(fail && !fail.holdId && (k === "IDEMPOTENCY_CONFLICT" || k === "NOT_FOUND" || k === "CLOSED" || k === "ROLE" || k === "SHOP_COLLECTS" || k === "NET_NOT_YET" || k === "NOT_ENABLED"));
  const label = !p.canSell ? t("bookf.cantSell") : mode === "hold" || !full ? (p.requestFirst ? t("bookf.sendRequest", { n: seats }) : t("bookf.holdN", { n: seats })) : changed ? t("bookf.confirmNew") : t("bookf.confirm");

  return (
    <>
      {!p.canSell ? <Note tone="ink">{t("bookf.roleNote")}</Note> : null}

      {/* จำนวนคน */}
      <section className="mcd" style={{ gap: 0, paddingTop: 4, paddingBottom: 4 }} aria-label={t("bookf.paxLabel")}>
        {full && p.paxTypes ? (
          p.paxTypes.map((x) => (
            <Stepper key={x.paxTypeId} name={x.label} sub={ageText(t, x, !x.seats)} value={pax[x.paxTypeId] ?? 0} min={0} max={x.seats ? Math.max(0, maxSeats - seats + (pax[x.paxTypeId] ?? 0)) : 20} disabled={!!held || busy} onChange={(v) => setPax((s) => ({ ...s, [x.paxTypeId]: v }))} />
          ))
        ) : (
          <Stepper name={t("bookf.seats")} sub={t("bookf.seatsSub", { n: p.agentLeft })} value={qty} min={1} max={maxSeats} disabled={!!held || busy} onChange={setQty} />
        )}
      </section>
      {held ? <span className="mu2">{t("bookf.paxLocked")}</span> : null}

      {/* ราคา */}
      {full ? (
        quote.busy && !q ? (
          <div className="skel" style={{ height: 190 }} aria-busy="true" aria-label={t("bookf.quoting")} />
        ) : q ? (
          <>
            {changed ? <PriceChanged from={changed.from} to={changed.to.numbers} /> : null}
            {!q.bookable ? <Note tone="dg">{t(`book.block.${blockKeyOf(q.blockReason)}`)}</Note> : <PriceBox n={q.numbers} money />}
            {quote.busy ? <span className="mu2" role="status">{t("bookf.requoting")}</span> : null}
          </>
        ) : quote.fail ? (
          <Note tone="dg">
            {failText(t, quote.fail)}{" "}
            <button type="button" className="lnk" onClick={() => void loadQuote()}>
              {t("common.retry")}
            </button>
          </Note>
        ) : null
      ) : p.perAdult && p.perAdult.bookable ? (
        <PriceBox n={p.perAdult} perAdult />
      ) : p.perAdult ? (
        <Note tone="dg">{t(`book.block.${blockKeyOf(p.perAdult.blockReason)}`)}</Note>
      ) : (
        <Note>{t("book.noPrice")}</Note>
      )}

      {/* ข้อมูลลูกค้า (ยืนยันเลย) */}
      {full && mode === "now" ? (
        <>
          <div className="g2">
            <Field label={t("bookf.name")} value={who.name} onChange={(v) => setWho((s) => ({ ...s, name: v }))} max={120} bad={nameBad} auto="name" />
            <Field label={t("bookf.phone")} value={who.phone} onChange={(v) => setWho((s) => ({ ...s, phone: v }))} max={40} type="tel" auto="tel" />
          </div>
          {nameBad ? (
            <p className="errl" role="alert">
              {t("bookf.nameNeeded")}
            </p>
          ) : null}
          <Field label={t("bookf.email")} value={who.email} onChange={(v) => setWho((s) => ({ ...s, email: v }))} max={200} type="email" auto="email" />
          <Field label={t("bookf.ref")} value={who.ref} onChange={(v) => setWho((s) => ({ ...s, ref: v }))} max={64} />
        </>
      ) : null}

      {/* ยืนยันเลย / ถือที่ */}
      {p.requestFirst ? (
        <Note>{t("bookf.requestNote")}</Note>
      ) : (
        <fieldset className="g2" style={{ border: 0, padding: 0, margin: 0 }} disabled={!!held || busy}>
          <legend className="sr">{t("bookf.howLabel")}</legend>
          <label className="optr">
            <input type="radio" name="how" checked={mode === "now"} disabled={!full} onChange={() => setMode("now")} />
            <span>
              {t("bookf.now")}
              <small>{full ? t("bookf.nowSub") : t("bookf.nowOff")}</small>
            </span>
          </label>
          <label className="optr">
            <input type="radio" name="how" checked={mode === "hold"} onChange={() => setMode("hold")} />
            <span>
              {t("bookf.hold")}
              <small>{t("bookf.holdSub")}</small>
            </span>
          </label>
        </fieldset>
      )}
      {!full && !p.requestFirst ? <span className="mu2">{t("bookf.holdOnlyWhy")}</span> : null}

      {/* ผลล้ม + ทางไปต่อ */}
      {fail ? (
        <div className={k === "PRICE_CHANGED" ? "chg" : "note dg"} role="alert" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
          <b>{failText(t, fail)}</b>
          {k === "CREDIT_LIMIT" && q ? <span className="mu2">{t("bookf.creditNeed", { need: baht(q.numbers.remitToShopSatang, true), left: baht(q.numbers.creditLeftSatang, true) })}</span> : null}
          {held ? <span className="mu2">{t("bookf.stillHeld")}</span> : null}
          <div className="row">
            {held ? (
              <button type="button" className="btn" onClick={() => void release()} disabled={busy}>
                {t("bookf.release")}
              </button>
            ) : null}
            {held ? (
              <Link className="btn" href={`/agent/${p.shop}`}>
                {t("bookf.keepHeld")}
              </Link>
            ) : null}
            {!held && k === "IDEMPOTENCY_CONFLICT" ? (
              <button type="button" className="btn" onClick={() => router.refresh()}>
                {t("bookf.newForm")}
              </button>
            ) : null}
            {!held && k && RETRYABLE.has(k) ? (
              <button type="button" className="btn" onClick={() => void submit()} disabled={busy}>
                {t("common.retry")}
              </button>
            ) : null}
            {!held && (k === "CLOSED" || k === "SOLD_OUT" || k === "QUOTA" || k === "NOT_FOUND" || k === "HOLD_EXPIRED") ? (
              <Link className="btn" href={p.backHref}>
                {t("bookf.otherDate")}
              </Link>
            ) : null}
            {k === "HOLD_LIMIT" || k === "AGENT_SUSPENDED" || k === "OVERDUE" ? (
              <Link className="btn" href={`/agent/${p.shop}`}>
                {t("bookf.toHome")}
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="bb">
        <div>
          {full && mode === "now" && q && hasCredit(q.numbers) ? (
            <span className="mu2">{t("bookf.cutCredit", { amount: baht(q.numbers.remitToShopSatang, true) })}</span>
          ) : null}
          <button type="button" className="inbtn" disabled={!canSubmit} aria-disabled={!canSubmit} onClick={() => void submit()}>
            {busy ? t("common.working") : label}
          </button>
        </div>
      </div>
      <span className="sr" aria-live="polite">
        {busy ? t("common.working") : ""}
      </span>
    </>
  );
}

/** ป้ายรองของประเภทผู้เดินทาง: ช่วงอายุ (ถ้าร้านตั้ง) · ไม่ใช้ที่นั่ง */
function ageText(t: ReturnType<typeof useTranslations>, x: PaxTypeView, noSeat: boolean): string | undefined {
  const age = x.minAge !== null && x.maxAge !== null ? t("bookf.ageRange", { min: x.minAge, max: x.maxAge }) : x.minAge !== null ? t("bookf.ageMin", { min: x.minAge }) : x.maxAge !== null ? t("bookf.ageMax", { max: x.maxAge }) : "";
  const parts = [age, noSeat ? t("bookf.noSeat") : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}
const hasCredit = (n: PortalNumbers) => n.payMethod !== "PAY_NOW" && n.creditLeftSatang !== null;
const blockKeyOf = (r: string | null) => (r === "NET_NOT_YET" || r === "SHOP_COLLECTS_A18" || r === "AGENCY_NOT_ENABLED" || r === "PRICE_INVALID" ? r : "OTHER");

function Stepper(p: { name: string; sub?: string; value: number; min: number; max: number; disabled?: boolean; onChange: (v: number) => void }) {
  const t = useTranslations("agent.portal.bookf");
  return (
    <div className="stp">
      <div className="nm">
        {p.name}
        {p.sub ? <small>{p.sub}</small> : null}
      </div>
      <span className="cnt" role="group" aria-label={p.name}>
        <button type="button" aria-label={t("less", { name: p.name })} disabled={p.disabled || p.value <= p.min} onClick={() => p.onChange(Math.max(p.min, p.value - 1))}>
          −
        </button>
        <output aria-live="polite">{p.value}</output>
        <button type="button" aria-label={t("more", { name: p.name })} disabled={p.disabled || p.value >= p.max} onClick={() => p.onChange(Math.min(p.max, p.value + 1))}>
          +
        </button>
      </span>
    </div>
  );
}

function Field(p: { label: string; value: string; onChange: (v: string) => void; max: number; type?: string; auto?: string; bad?: boolean }) {
  return (
    <div className="fld2" data-bad={p.bad ? "1" : undefined}>
      <label>
        {p.label}
        <input type={p.type ?? "text"} value={p.value} maxLength={p.max} autoComplete={p.auto ?? "off"} aria-invalid={p.bad ? true : undefined} onChange={(e) => p.onChange(e.target.value)} />
      </label>
    </div>
  );
}

/** ราคาเปลี่ยนระหว่างกรอก — ราคาเดิมขีดฆ่า · ราคาใหม่ตัวหนา (ทั้งสองชุดจากบริการ) */
function PriceChanged(p: { from: PortalNumbers; to: PortalNumbers }) {
  const t = useTranslations("agent.portal.bookf");
  const rows: [string, number | null, number | null][] = [
    [t("chgCollect"), p.from.collectFromCustomerSatang, p.to.collectFromCustomerSatang],
    [t("chgRemit"), p.from.remitToShopSatang, p.to.remitToShopSatang],
    [t("chgEarn"), p.from.agentEarnsSatang, p.to.agentEarnsSatang],
  ];
  return (
    <section className="chg" aria-label={t("chgTitle")}>
      <h3>{t("chgTitle")}</h3>
      {rows.map(([k, a, b]) => (
        <div className="ln" key={k}>
          <span className="k">{k}</span>
          <span className="sp" />
          <span className="v">
            <s>{baht(a, true)}</s> → {baht(b, true)}
          </span>
        </div>
      ))}
      <span className="mu2">{t("chgBody")}</span>
    </section>
  );
}

function BookDone(p: { done: Done; shop: string; tz: string; onAgain: () => void }) {
  const t = useTranslations("agent.portal.done");
  const locale = useLocale();
  const d = p.done;
  const when = (iso: string) => (ymdOfIso(iso, p.tz) === todayYmd(new Date(), p.tz) ? t("today", { time: timeOf(iso, p.tz) }) : t("onDay", { date: dayMonth(ymdOfIso(iso, p.tz), locale), time: timeOf(iso, p.tz) }));
  return (
    <>
      {d.kind === "BOOKED" && d.r.status === "CONFIRMED" ? (
        <StateBox mark="✓" title={t("bookedTitle")} lead={d.r.code ? t("code", { code: d.r.code }) : undefined} />
      ) : d.kind === "BOOKED" ? (
        <StateBox mark="◷" tone="wt" title={t("payNowTitle")} lead={t("payNowLead", { amount: baht(d.r.remitSatang, true) })} />
      ) : d.kind === "HELD" ? (
        <StateBox mark="◷" tone="wt" title={t("heldTitle", { n: d.qty })} lead={d.expiresAt ? t("heldLead", { when: when(d.expiresAt) }) : undefined} />
      ) : (
        <StateBox mark="…" tone="wt" title={t("requestedTitle", { n: d.qty })} lead={t("requestedLead")} />
      )}
      {d.kind === "BOOKED" ? (
        <section className="mcd" style={{ gap: 4 }}>
          {d.r.code ? (
            <div className="ln">
              <span className="k">{t("codeLabel")}</span>
              <span className="sp" />
              <span className="v mono">{d.r.code}</span>
            </div>
          ) : null}
          <div className="ln">
            <span className="k">{t("remit")}</span>
            <span className="sp" />
            <span className="v">{baht(d.r.remitSatang, true)}</span>
          </div>
          {d.r.creditLeftSatang !== null ? (
            <div className="ln">
              <span className="k">{t("creditLeft")}</span>
              <span className="sp" />
              <span className="v">{baht(d.r.creditLeftSatang, true)}</span>
            </div>
          ) : null}
          {d.r.status === "HOLD" && d.r.expiresAt ? <span className="mu2">{t("payBy", { when: when(d.r.expiresAt) })}</span> : null}
        </section>
      ) : null}
      {d.kind === "BOOKED" && d.r.duplicated ? <Note tone="ink">{t("duplicated")}</Note> : null}
      {d.kind === "BOOKED" && d.r.warning ? <Note tone="dg">{t("overLimitWarn")}</Note> : null}
      {d.kind === "HELD" ? <Note>{t("heldNext")}</Note> : null}
      <div className="bb">
        <div>
          <Link className="inbtn" href={`/agent/${p.shop}`}>
            {t("toHome")}
          </Link>
          <button type="button" className="inbtn gh" onClick={p.onAgain}>
            {t("again")}
          </button>
        </div>
      </div>
    </>
  );
}
