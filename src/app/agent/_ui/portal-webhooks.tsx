"use client";
// webhook ของเอเจนซี่ในหน้า "นักพัฒนา" (RUN TRIPS A2.4 c2 · ไม่มีภาพออกแบบ · ต้นแบบ = ส่วนคีย์ API ของหน้าเดียวกัน)
// 🔴 รหัสลับ: มาจากผลสร้างครั้งเดียว · แสดงใน OneTimeBox · ล้างเมื่อปิดกล่อง · ไม่โหลดหน้าใหม่ระหว่างกล่องเปิด
// 🔴 ผลส่ง = ข้อความตามรหัสชุดปิด (errKey) เท่านั้น — CONNECT ไม่แยกสาเหตุ · ไม่แสดงเวลาที่ใช้ · รหัสที่ไม่รู้จัก = ข้อความกลาง ไม่โชว์ดิบ
//    (สาเหตุ/เวลาที่ละเอียดกว่านี้ = ใช้ปุ่มทดสอบสแกนเครือข่ายภายในได้)
// 🔴 จอไม่ตัดสินสิทธิ์ — บริการตรวจบทบาท/สวิตช์/บัญชี/เพดาน/ปลายทางซ้ำทุกครั้ง
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { dateShort, timeOf, ymdOfIso } from "@/components/agent/portal-format";
import {
  agentPortalWebhookCreateAction,
  agentPortalWebhookDeleteAction,
  agentPortalWebhookDeliveriesAction,
  agentPortalWebhookTestAction,
  agentPortalWebhookUpdateAction,
} from "../actions";
import { newFormKey } from "./form-key";
import { CopyButton, Dialog, useGate, type Res } from "./kit";
import { OneTimeBox } from "./one-time-box";
import { failText } from "./portal-fail";

/** SYSTEM = ระบบปิดให้เพราะส่งไม่สำเร็จ (disabledAt มีค่า) · OFF = เอเจนซี่ปิดเอง */
export type WebhookView = { id: string; url: string; events: string[]; status: "ACTIVE" | "OFF" | "SYSTEM"; failCount: number; lastDelivered: string | null; created: string };
type Delivery = { type: string; status: string; attempts: number; responseCode: number | null; error: string | null; at: string };
type T = ReturnType<typeof useTranslations>;

/** ชื่อเหตุการณ์ภาษาคน (คีย์ข้อความใช้ _ แทนจุด) */
const evText = (t: T, type: string): string => {
  const k = `ev.${type.replace(/\./g, "_")}`;
  return t.has(k) ? t(k) : t("ev.other");
};
/** รหัส lastError (ชุดปิดของบริการ) ⇒ ข้อความ */
function errText(t: T, code: string | null): string {
  if (!code) return "";
  const http = /^HTTP_(\d{3})$/.exec(code);
  if (http) return t("e.HTTP", { code: http[1]! });
  if (/^REDIRECT_\d{3}$/.test(code)) return t("e.REDIRECT");
  return code === "TIMEOUT" || code === "CONNECT" || code === "CLOSED" || code === "EVENT_GONE" ? t(`e.${code}`) : t("e.OTHER");
}
const CHIP: Record<WebhookView["status"], string> = { ACTIVE: "chip ink", OFF: "chip", SYSTEM: "chip dg" };

export function PortalWebhooks(p: { shop: string; hooks: WebhookView[]; events: string[]; max: number }) {
  const t = useTranslations("agent.portal.dev.wh");
  const tp = useTranslations("agent.portal");
  const router = useRouter();
  const { handled } = useGate();
  const [, startTransition] = useTransition();
  const formKey = useRef("");
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(p.events);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ secret: string; host: string } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [ask, setAsk] = useState<WebhookView | null>(null);
  const [askErr, setAskErr] = useState<string | null>(null);
  /** งานที่กำลังทำ (ทีละงานทั้งส่วน — ถังทดสอบนับต่อบัญชี) · ref กันกดซ้ำก่อนจอวาดใหม่ */
  const [busy, setBusy] = useState<string | null>(null);
  const lock = useRef(false);
  // กล่องรหัสลับเปิดอยู่ = รายการยังไม่โหลดใหม่ ⇒ นับฮุคที่เพิ่งสร้างเพิ่ม
  const count = p.hooks.length + (fresh ? 1 : 0);
  const full = count >= p.max;

  const failOf = (r: Res, on: "create" | "hook" | "test"): string => {
    const why = r.reason ?? "";
    if (why === "URL") return t("err.URL");
    if (why === "HOOK_LIMIT") return t("full", { max: p.max });
    if (why === "WEBHOOK_DISABLED") return t("err.WEBHOOK_DISABLED");
    if (why === "SECRET_KEY") return t(on === "test" ? "err.SECRET_KEY_TEST" : "err.SECRET_KEY");
    if (r.code === "FORBIDDEN" && !why) return t("err.ROLE");
    if (r.code === "NOT_FOUND") return on === "create" ? tp("dev.err.ACCOUNT") : t("err.GONE");
    if (r.code === "RATE_LIMITED" && on === "test") return t("err.TEST_LIMIT", { n: Math.max(1, Math.ceil((r.retryAfterSec ?? 60) / 60)) });
    return failText(tp, r);
  };
  /** ทำงานหนึ่งอย่าง: กันซ้อน · ข้อความล้ม · คืนผลเมื่อสำเร็จ */
  async function run<R extends Res>(what: string, call: () => Promise<R>, on: "create" | "hook" | "test", fail: (m: string) => void): Promise<R | null> {
    if (lock.current || fresh) return null;
    lock.current = true;
    setBusy(what);
    setDone(null);
    try {
      const r = await call();
      if (r.ok) return r;
      if (!handled(r)) fail(failOf(r, on));
      return null;
    } catch {
      fail(tp("err.NETWORK"));
      return null;
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }
  const reload = () => startTransition(() => router.refresh());

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const u = url.trim();
    if (!/^https:\/\/[^\s/]/i.test(u)) return setErr(t("err.URL"));
    if (!events.length) return setErr(t("err.EVENTS"));
    setErr(null);
    if (!formKey.current) formKey.current = newFormKey();
    const r = await run("create", async () => (await agentPortalWebhookCreateAction({ shop: p.shop, url: u, events, formKey: formKey.current })) as Res & { secret?: string }, "create", setErr);
    if (!r) return;
    formKey.current = "";
    setUrl("");
    // 🔴 ห้ามโหลดหน้าใหม่ตรงนี้ — รหัสลับอยู่ในสถานะของคอมโพเนนต์นี้ (โหลดล้ม = หายถาวร) ⇒ โหลดตอนปิดกล่อง
    if (r.secret) setFresh({ secret: r.secret, host: hostOf(u) });
    else {
      setErr(t("err.REPLAYED"));
      reload();
    }
  }
  function closeFresh() {
    setFresh(null);
    reload();
  }
  async function remove() {
    if (!ask) return;
    setAskErr(null);
    const id = ask.id;
    const r = await run(`del:${id}`, async () => (await agentPortalWebhookDeleteAction({ shop: p.shop, id })) as Res, "hook", setAskErr);
    if (!r) return;
    setAsk(null);
    setDone(t("deleted"));
    reload();
  }

  return (
    <>
      <section className="stack" style={{ gap: 10 }} aria-labelledby="dev-wh-h" data-testid="agent-wh">
        <div className="r" style={{ flexWrap: "wrap" }}>
          <h2 id="dev-wh-h" style={{ fontSize: 16 }}>
            {t("title")}
          </h2>
          <span className="sp" />
          <span className="mu2" data-testid="agent-wh-count">
            {t("count", { n: count, max: p.max })}
          </span>
        </div>
        <span className="mu2">{t("about")}</span>
        <span className="mu2">{t("owner")}</span>
        {done ? (
          <div className="toast" role="status">
            <span aria-hidden="true">✓</span>
            <span>{done}</span>
          </div>
        ) : null}
        {p.hooks.length === 0 && !fresh ? (
          <div className="soon" role="status" data-testid="agent-wh-empty">
            <b>{t("emptyTitle")}</b>
            <span>{t("emptyBody")}</span>
          </div>
        ) : null}
        {p.hooks.map((h) => (
          <HookCard
            key={h.id}
            shop={p.shop}
            h={h}
            all={p.events}
            busy={busy}
            run={run}
            onDone={(m) => {
              setDone(m);
              reload();
            }}
            onDelete={() => {
              setAskErr(null);
              setAsk(h);
            }}
          />
        ))}
      </section>

      <form className="mcd" onSubmit={create} noValidate style={{ gap: 10 }} data-testid="agent-wh-form" aria-labelledby="dev-wh-new-h" autoComplete="off">
        <h2 id="dev-wh-new-h" style={{ fontSize: 16 }}>
          {t("newTitle")}
        </h2>
        {full ? (
          <Note tone="ink" role="status">
            {t("full", { max: p.max })}
          </Note>
        ) : null}
        <div className="fld">
          <label className="lbl" htmlFor="agent-wh-url">
            {t("url")}
          </label>
          <input
            id="agent-wh-url"
            name="url"
            className="inp"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={500}
            value={url}
            placeholder="https://example.com/shark-webhook"
            disabled={full}
            aria-describedby="agent-wh-url-hint"
            onChange={(e) => {
              setUrl(e.target.value);
              setErr(null);
            }}
          />
          <small className="mu2" id="agent-wh-url-hint">
            {t("urlHint")}
          </small>
        </div>
        <EventPick id="new" all={p.events} value={events} disabled={full} onChange={setEvents} />
        {err ? (
          <div className="errl" role="alert" data-testid="agent-wh-error">
            {err}
          </div>
        ) : null}
        <button className="inbtn" type="submit" disabled={busy !== null || full} aria-busy={busy === "create"} data-testid="agent-wh-create">
          {busy === "create" ? t("creating") : t("create")}
        </button>
      </form>

      {fresh ? (
        <OneTimeBox
          testId="agent-wh-fresh"
          rawTestId="agent-wh-raw"
          title={t("oneTitle", { host: fresh.host })}
          value={fresh.secret}
          failText={t("copyFail")}
          warn={t("oneWarn")}
          keep={t("oneKeep")}
          closeLabel={tp("dev.oneClose")}
          leaveTitle={t("leaveTitle")}
          leaveBody={t("leaveBody")}
          onClose={closeFresh}
        />
      ) : null}
      {ask ? (
        <Dialog title={t("deleteTitle", { host: hostOf(ask.url) })} onClose={() => setAsk(null)}>
          <ul>
            <li>{t("delete1")}</li>
            <li>{t("delete2")}</li>
          </ul>
          {askErr ? (
            <p className="errl" role="alert">
              {askErr}
            </p>
          ) : null}
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setAsk(null)}>
              {tp("dev.cancel")}
            </button>
            <button type="button" className="inbtn dgf" disabled={busy !== null} data-testid="agent-wh-delete-confirm" onClick={() => void remove()}>
              {busy?.startsWith("del:") ? tp("dev.working") : t("deleteBtn")}
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

type Run = <R extends Res>(what: string, call: () => Promise<R>, on: "create" | "hook" | "test", fail: (m: string) => void) => Promise<R | null>;

function HookCard(p: { shop: string; h: WebhookView; all: string[]; busy: string | null; run: Run; onDone: (m: string) => void; onDelete: () => void }) {
  const t = useTranslations("agent.portal.dev.wh");
  const tp = useTranslations("agent.portal");
  const { h } = p;
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState<string[] | null>(null);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [rows, setRows] = useState<Delivery[] | null>(null);
  const off = p.busy !== null;

  async function update(change: { events?: string[]; active?: boolean }, msg: string) {
    setErr(null);
    const r = await p.run(`upd:${h.id}`, async () => (await agentPortalWebhookUpdateAction({ shop: p.shop, id: h.id, ...change })) as Res, "hook", setErr);
    if (!r) return;
    setEdit(null);
    p.onDone(msg);
  }
  async function load() {
    setErr(null);
    const r = await p.run(`log:${h.id}`, async () => (await agentPortalWebhookDeliveriesAction({ shop: p.shop, id: h.id })) as Res & { items?: Delivery[] }, "hook", setErr);
    if (r) setRows(r.items ?? []);
  }
  async function send() {
    if (off) return;
    setErr(null);
    setTest(null);
    const r = await p.run(
      `test:${h.id}`,
      async () => (await agentPortalWebhookTestAction({ shop: p.shop, id: h.id })) as Res & { delivered?: boolean; responseCode?: number | null; error?: string | null },
      "test",
      (m) => setTest({ ok: false, text: m }),
    );
    if (!r) return;
    const why = errText(t, r.error ?? null);
    setTest({ ok: r.delivered === true, text: r.delivered ? why || t("testOk", { code: r.responseCode ?? 200 }) : why || t("e.OTHER") });
    await load();
  }

  return (
    <section className="mcd" style={{ gap: 8 }} data-testid="agent-wh-hook" data-status={h.status} aria-label={hostOf(h.url)}>
      <div className="r" style={{ alignItems: "flex-start" }}>
        <b className="mono" translate="no" style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
          {h.url}
        </b>
        <span className={CHIP[h.status]}>{t(`st.${h.status}`)}</span>
      </div>
      {h.status === "SYSTEM" ? (
        <Note tone="dg" title={t("sysTitle")}>
          {" "}
          {t("sysBody")}
        </Note>
      ) : null}
      {h.status !== "SYSTEM" && h.failCount > 0 ? <span className="mu2 dg">{t("fails", { n: h.failCount })}</span> : null}
      <div className="ln">
        <span className="k">{tp("dev.created")}</span>
        <span className="sp" />
        <span className="v">{h.created}</span>
      </div>
      <div className="ln">
        <span className="k">{t("last")}</span>
        <span className="sp" />
        <span className="v">{h.lastDelivered ?? t("never")}</span>
      </div>
      {edit ? (
        <>
          <EventPick id={h.id} all={p.all} value={edit} disabled={off} onChange={setEdit} />
          <div className="r" style={{ flexWrap: "wrap" }}>
            <button type="button" className="btn" disabled={off || edit.length === 0} data-testid="agent-wh-save" onClick={() => void update({ events: edit }, t("saved"))}>
              {t("save")}
            </button>
            <button type="button" className="btn" disabled={off} onClick={() => setEdit(null)}>
              {tp("dev.cancel")}
            </button>
          </div>
        </>
      ) : (
        <div>
          <small className="mu2">{t("eventsN", { n: h.events.length })}</small>
          <ul style={{ paddingLeft: 18, fontSize: 13.5, listStyle: "disc" }} data-testid="agent-wh-events">
            {h.events.map((e) => (
              <li key={e}>{evText(t, e)}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="r" style={{ flexWrap: "wrap" }}>
        <button type="button" className="btn" disabled={off} aria-busy={p.busy === `test:${h.id}`} data-testid="agent-wh-test" onClick={() => void send()}>
          {p.busy === `test:${h.id}` ? t("testing") : t("test")}
        </button>
        {h.status === "ACTIVE" ? (
          <button type="button" className="btn" disabled={off} data-testid="agent-wh-off" onClick={() => void update({ active: false }, t("turnedOff"))}>
            {t("turnOff")}
          </button>
        ) : (
          <button type="button" className="btn" disabled={off} data-testid="agent-wh-on" onClick={() => void update({ active: true }, t("turnedOn"))}>
            {t("turnOn")}
          </button>
        )}
        {edit ? null : (
          <button type="button" className="btn" disabled={off} data-testid="agent-wh-edit" onClick={() => setEdit(h.events)}>
            {t("edit")}
          </button>
        )}
        <button type="button" className="btn dgr" disabled={off} data-testid="agent-wh-delete" onClick={p.onDelete}>
          {t("delete")}
        </button>
      </div>
      {p.busy === `test:${h.id}` ? (
        <span className="mu2" role="status">
          {t("testWait")}
        </span>
      ) : null}
      {test ? (
        <div data-testid="agent-wh-test-result" data-ok={test.ok ? "1" : "0"}>
          <Note tone={test.ok ? "acc" : "dg"} role="status">
            {test.text}
          </Note>
        </div>
      ) : null}
      {err ? (
        <div className="errl" role="alert" data-testid="agent-wh-card-error">
          {err}
        </div>
      ) : null}
      {rows ? (
        <div data-testid="agent-wh-log">
          <div className="r">
            <small className="mu2" style={{ flex: 1 }}>
              {t("logTitle")}
            </small>
            <button type="button" className="btn sm" disabled={off} onClick={() => void load()}>
              {t("logReload")}
            </button>
          </div>
          {rows.length === 0 ? <span className="mu2">{t("logEmpty")}</span> : rows.map((d, i) => <LogRow key={`${d.at}-${i}`} d={d} />)}
        </div>
      ) : (
        <button type="button" className="lnk" style={{ alignSelf: "flex-start", minHeight: 36 }} disabled={off} data-testid="agent-wh-log-open" onClick={() => void load()}>
          {p.busy === `log:${h.id}` ? t("logLoading") : t("logOpen")}
        </button>
      )}
    </section>
  );
}

const D_STATUS = new Set(["PENDING", "OK", "FAILED", "DEAD"]);
function LogRow({ d }: { d: Delivery }) {
  const t = useTranslations("agent.portal.dev.wh");
  const locale = useLocale();
  // แถวทดสอบส่งครั้งเดียว ไม่ลองซ้ำ ⇒ ล้ม = จบแล้ว (ไม่ใช่ "จะลองใหม่")
  const st = !D_STATUS.has(d.status) ? "PENDING" : d.status === "FAILED" && d.type === "agency.webhook.test" ? "DEAD" : d.status;
  const why = errText(t, d.error);
  return (
    <div className="rowl" data-testid="agent-wh-log-row">
      <span>
        <b>{evText(t, d.type)}</b>
        <small style={{ display: "block" }}>
          {dateShort(ymdOfIso(d.at), locale)} {timeOf(d.at)} · {t("tries", { n: d.attempts })}
          {d.responseCode ? ` · ${t("code", { code: d.responseCode })}` : ""}
        </small>
        {why ? <small style={{ display: "block", overflowWrap: "anywhere" }}>{why}</small> : null}
      </span>
      <span className="v">{t(`ds.${st}`)}</span>
    </div>
  );
}

function EventPick(p: { id: string; all: string[]; value: string[]; disabled?: boolean; onChange: (v: string[]) => void }) {
  const t = useTranslations("agent.portal.dev.wh");
  const every = p.value.length === p.all.length;
  return (
    <fieldset className="fld" style={{ gap: 8 }} disabled={p.disabled}>
      <legend className="lbl" style={{ padding: 0, marginBottom: 6 }}>
        {t("pick")}
      </legend>
      <button type="button" className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => p.onChange(every ? [] : p.all)}>
        {every ? t("pickNone") : t("pickAll")}
      </button>
      {p.all.map((e) => (
        <label className="chk" key={e}>
          <input
            type="checkbox"
            name={`ev-${p.id}`}
            value={e}
            checked={p.value.includes(e)}
            onChange={(x) => p.onChange(p.all.filter((k) => (k === e ? x.target.checked : p.value.includes(k))))}
          />
          <span style={{ minWidth: 0 }}>
            {evText(t, e)}
            <small className="mono mu2" translate="no" style={{ display: "block", overflowWrap: "anywhere" }}>
              {e}
            </small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

const VERIFY = `// Node.js · crypto = built-in module
const h = req.headers;
const ts = h["x-shark-timestamp"];
const got = Buffer.from(
  String(h["x-shark-signature-v2"]));
const want = Buffer.from(crypto
  .createHmac("sha256", SECRET)
  .update(ts + "." + rawBody)
  .digest("hex"));
const age = Date.now() / 1000 - ts;
const ok = got.length === want.length
  && crypto.timingSafeEqual(got, want)
  && Math.abs(age) < 300;`;
const BODY = `{
  "v": 1,
  "id": "…",
  "type": "trips.booking.confirmed",
  "shop": "…",
  "occurredAt": "2026-01-31T03:00:00Z",
  "data": {
    "bookingCode": "…",
    "agentRef": "…",
    "status": "CONFIRMED",
    "travelDate": "2026-02-14",
    "productId": "…",
    "pax": 2
  }
}`;
const CODE = { margin: 0, whiteSpace: "pre-wrap", fontSize: 12 } as const;

/** คู่มือสั้น: ตรวจลายเซ็น · กฎการส่ง · ข้อมูลที่ออกไป */
export function WebhookGuide() {
  const t = useTranslations("agent.portal.dev.wh.g");
  return (
    <section className="mcd" style={{ gap: 8 }} aria-labelledby="dev-wh-guide-h" data-testid="agent-wh-guide">
      <h2 id="dev-wh-guide-h" style={{ fontSize: 16 }}>
        {t("title")}
      </h2>
      <Note tone="dg" title={t("piiTitle")}>
        {" "}
        {t("pii")}
      </Note>
      <b>{t("signTitle")}</b>
      <span className="mu2">{t("sign")}</span>
      <ul className="mono" translate="no" style={{ listStyle: "none", fontSize: 13, overflowWrap: "anywhere" }}>
        <li>X-Shark-Signature-V2</li>
        <li>X-Shark-Timestamp</li>
        <li>X-Shark-Event</li>
        <li>X-Shark-Event-Id</li>
      </ul>
      <pre className="url mono" translate="no" style={CODE}>
        {VERIFY}
      </pre>
      <CopyButton text={VERIFY} />
      <b>{t("bodyTitle")}</b>
      <pre className="url mono" translate="no" style={CODE}>
        {BODY}
      </pre>
      <span className="mu2">{t("body")}</span>
      <b>{t("rulesTitle")}</b>
      <ul className="why" style={{ paddingLeft: 18, fontSize: 13.5, display: "flex", flexDirection: "column", gap: 4 }}>
        {(["fast", "dup", "retry", "off", "port", "skip", "owner"] as const).map((k) => (
          <li key={k}>{t(k)}</li>
        ))}
      </ul>
    </section>
  );
}
