"use client";
// คีย์ API ของเอเจนซี่ (RUN TRIPS A2.4 รอบ b-จอ · ไม่มีภาพออกแบบ · ต้นแบบ = ฟอร์มเดียวของ /logo + การ์ดรายการแบบ /links)
// 🔴 คีย์ดิบ: มาจากผลของ server action ครั้งเดียว · ส่งเข้ากล่อง (OneTimeHost ในเปลือก) ทันที ไม่เก็บในสถานะของหน้านี้ ·
//    ไม่ลง URL · ไม่ลงที่เก็บของเบราว์เซอร์ (หมุด S4) · ไม่ลงช่อง input · ไม่ลง console/ข้อความผิดพลาด · router.refresh() ไม่พาคีย์ (หน้าเซิร์ฟเวอร์ไม่มีคีย์ดิบ)
// 🔴 จอไม่ตัดสินสิทธิ์ — บริการตรวจบทบาท/สวิตช์/บัญชี/เพดานซ้ำทุกครั้ง · จอแค่ปิดปุ่มให้ตรงกับสถานะที่เห็น
import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { agentPortalApiKeyCreateAction, agentPortalApiKeyRevokeAction } from "../actions";
import { useDevLock } from "./dev-lock";
import { CopyButton, Dialog, GateBody, useGate, type Res } from "./kit";
import { newFormKey } from "./form-key";
import { failText } from "./portal-fail";

export type ApiKeyView = { id: string; name: string; last4: string; created: string; expires: string; lastUsed: string | null; /** CREATOR = ผู้สร้างออกจากทีม/เปลี่ยนบทบาท (API ปฏิเสธ แต่ยังกินเพดานจนกว่าจะเพิกถอน) */ status: "ACTIVE" | "REVOKED" | "EXPIRED" | "CREATOR" };
type CreateRes = Res & { rawKey?: string; name?: string; last4?: string; replayed?: boolean };

const STATUS_CHIP: Record<ApiKeyView["status"], string> = { ACTIVE: "chip ink", REVOKED: "chip", EXPIRED: "chip", CREATOR: "chip dg" };

export function PortalApiKeys(p: { shop: string; keys: ApiKeyView[]; max: number; portalHref: string }) {
  const t = useTranslations("agent.portal");
  const { gate, handled } = useGate();
  const lock = useDevLock();
  const formKey = useRef<string>("");
  const [name, setName] = useState("");
  const [ttl, setTtl] = useState<"365" | "90">("365");
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const [ask, setAsk] = useState<ApiKeyView | null>(null);
  const [askErr, setAskErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // กล่องคีย์เปิดอยู่ = รายการยังไม่โหลดใหม่ (โหลดเมื่อปิดกล่อง) ⇒ นับคีย์ที่เพิ่งสร้างเพิ่มให้ตัวนับตรงกับฐาน
  const active = p.keys.filter((k) => k.status === "ACTIVE" || k.status === "CREATOR").length + (fresh ? 1 : 0);
  const full = active >= p.max;

  const keyErr = (r: Res, on: "create" | "revoke"): string => {
    const why = r.reason ?? "";
    if (r.code === "BAD_STATE" && why === "KEY_LIMIT") return t("dev.full", { max: p.max });
    if (r.code === "FORBIDDEN" && why === "API_DISABLED") return t("dev.err.API_DISABLED");
    if (r.code === "VALIDATION" && why === "NAME") return t("dev.err.NAME");
    if (r.code === "FORBIDDEN" && !why) return t("dev.err.ROLE");
    if (r.code === "NOT_FOUND") return t(on === "revoke" ? "dev.err.GONE" : "dev.err.ACCOUNT");
    return failText(t, r);
  };

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nm = name.trim();
    if (!nm) {
      setErr(t("dev.nameFirst"));
      return;
    }
    if (!lock.start("key")) return;
    if (!formKey.current) formKey.current = newFormKey();
    setErr(null);
    setDone(null);
    try {
      const r = (await agentPortalApiKeyCreateAction({ shop: p.shop, name: nm, ttlDays: ttl === "90" ? 90 : 365, formKey: formKey.current })) as CreateRes;
      if (!r.ok) {
        if (handled(r)) return;
        setErr(keyErr(r, "create"));
        return;
      }
      formKey.current = "";
      setName("");
      const label = String(r.name ?? nm);
      // 🔴 ไม่โหลดหน้าใหม่ระหว่างกล่องเปิด — โหลดตอนปิดกล่อง (lock.show)
      if (typeof r.rawKey === "string" && r.rawKey) {
        setFresh(true);
        lock.show({
          testId: "agent-dev-fresh",
          rawTestId: "agent-dev-raw",
          title: t("dev.oneTitle", { name: label }),
          value: r.rawKey,
          failText: t("dev.copyFail"),
          warn: t("dev.oneWarn"),
          keep: t("dev.oneKeep"),
          closeLabel: t("dev.oneClose"),
          leaveTitle: t("dev.leaveKey"),
          leaveBody: t("dev.leaveKeyBody"),
          onClose: () => setFresh(false),
        });
      } else {
        setErr(t("dev.err.REPLAYED", { name: label }));
        lock.reload();
      }
    } catch {
      setErr(t("err.NETWORK"));
    } finally {
      lock.end();
    }
  }

  async function revoke() {
    if (!ask || !lock.start("revoke")) return;
    setAskErr(null);
    try {
      const r = (await agentPortalApiKeyRevokeAction({ shop: p.shop, id: ask.id })) as Res;
      if (!r.ok) {
        if (handled(r)) return;
        setAskErr(keyErr(r, "revoke"));
        return;
      }
      setAsk(null);
      setDone(t("dev.revoked"));
      lock.reload();
    } catch {
      setAskErr(t("err.NETWORK"));
    } finally {
      lock.end();
    }
  }

  if (gate) return <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;
  return (
    <>
      <section className="stack" style={{ gap: 10 }} aria-labelledby="dev-keys-h">
        <div className="r" style={{ flexWrap: "wrap" }}>
          <h2 id="dev-keys-h" style={{ fontSize: 16 }}>
            {t("dev.keysTitle")}
          </h2>
          <span className="sp" />
          <span className="mu2" data-testid="agent-dev-count">
            {t("dev.count", { n: active, max: p.max })}
          </span>
        </div>
        {done ? (
          <div className="toast" role="status">
            <span aria-hidden="true">✓</span>
            <span>{done}</span>
          </div>
        ) : null}
        <span className="mu2" data-testid="agent-dev-creator">
          {t("dev.creator")}
        </span>
        {p.keys.length === 0 ? (
          fresh ? null : (
            <div className="soon" role="status" data-testid="agent-dev-empty">
              <b>{t("dev.emptyTitle")}</b>
              <span>{t("dev.emptyBody")}</span>
            </div>
          )
        ) : (
          p.keys.map((k) => (
            <section className="mcd" key={k.id} style={{ gap: 6 }} data-testid="agent-dev-key" aria-label={k.name}>
              <div className="r" style={{ alignItems: "flex-start" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: "block", overflowWrap: "anywhere" }}>{k.name}</b>
                  <span className="mono mu2">shark_ag_••••{k.last4}</span>
                </span>
                <span className={STATUS_CHIP[k.status]}>{t(`dev.st.${k.status}`)}</span>
              </div>
              {k.status === "CREATOR" ? (
                <span className="mu2 dg" data-testid="agent-dev-why">
                  {t("dev.whyCreator")}
                </span>
              ) : null}
              <div className="ln">
                <span className="k">{t("dev.created")}</span>
                <span className="sp" />
                <span className="v">{k.created}</span>
              </div>
              <div className="ln">
                <span className="k">{t("dev.expires")}</span>
                <span className="sp" />
                <span className="v">{k.expires}</span>
              </div>
              <div className="ln">
                <span className="k">{t("dev.lastUsed")}</span>
                <span className="sp" />
                <span className="v">{k.lastUsed ?? t("dev.never")}</span>
              </div>
              {k.status === "ACTIVE" || k.status === "CREATOR" ? (
                <button
                  type="button"
                  className="btn dgr"
                  style={{ alignSelf: "flex-start" }}
                  data-testid="agent-dev-revoke"
                  disabled={lock.blocked}
                  onClick={() => {
                    setAskErr(null);
                    setAsk(k);
                  }}
                >
                  {t("dev.revoke")}
                </button>
              ) : null}
            </section>
          ))
        )}
      </section>

        <form className="mcd" onSubmit={create} style={{ gap: 10 }} data-testid="agent-dev-form" aria-labelledby="dev-new-h" autoComplete="off">
          <h2 id="dev-new-h" style={{ fontSize: 16 }}>
            {t("dev.newTitle")}
          </h2>
          {full ? (
            <Note tone="ink" role="status">
              {t("dev.full", { max: p.max })}
            </Note>
          ) : null}
          <div className="fld">
            <label className="lbl" htmlFor="agent-dev-name">
              {t("dev.name")}
            </label>
            <input
              id="agent-dev-name"
              name="name"
              className="inp"
              maxLength={80}
              value={name}
              placeholder={t("dev.namePh")}
              disabled={full}
              aria-invalid={err && !name.trim() ? true : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setErr(null);
              }}
            />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="agent-dev-ttl">
              {t("dev.ttl")}
            </label>
            <select id="agent-dev-ttl" name="ttl" className="inp" value={ttl} disabled={full} onChange={(e) => setTtl(e.target.value === "90" ? "90" : "365")}>
              <option value="365">{t("dev.ttl365")}</option>
              <option value="90">{t("dev.ttl90")}</option>
            </select>
          </div>
          {err ? (
            <div className="errl" role="alert" data-testid="agent-dev-error">
              {err}
            </div>
          ) : null}
          <button className="inbtn" type="submit" disabled={lock.blocked || full} aria-busy={lock.busy === "key"} data-testid="agent-dev-create">
            {lock.busy === "key" ? t("dev.creating") : t("dev.create")}
          </button>
        </form>

      {ask ? (
        <Dialog title={t("dev.revokeTitle", { name: ask.name })} onClose={() => setAsk(null)}>
          <ul>
            <li>{t("dev.revoke1")}</li>
            <li>{t("dev.revoke2")}</li>
          </ul>
          {askErr ? <p className="errl">{askErr}</p> : null}
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setAsk(null)}>
              {t("dev.cancel")}
            </button>
            <button type="button" className="inbtn dgf" disabled={lock.blocked} data-testid="agent-dev-revoke-confirm" onClick={() => void revoke()}>
              {lock.busy === "revoke" ? t("dev.working") : t("dev.revokeBtn")}
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

/** คู่มือย่อ: ที่อยู่หลัก + ทางที่อ่านได้ + curl 1 บรรทัด (คีย์ในตัวอย่าง = ตัวยึดที่ ไม่ใช่คีย์จริง) */
export function ApiGuide(p: { base: string }) {
  const t = useTranslations("agent.portal.dev");
  const curl = `curl -H "Authorization: Bearer shark_ag_YOUR_KEY" ${p.base}/products`;
  return (
    <section className="mcd" style={{ gap: 8 }} aria-labelledby="dev-guide-h" data-testid="agent-dev-guide">
      <h2 id="dev-guide-h" style={{ fontSize: 16 }}>
        {t("guideTitle")}
      </h2>
      <small className="mu2">{t("baseUrl")}</small>
      <div className="url mono" translate="no">
        {p.base}/
      </div>
      <span className="mu2">{t("guideAuth")}</span>
      <small className="mu2">{t("guidePaths")}</small>
      <ul className="mono" translate="no" style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 2, fontSize: 13, overflowWrap: "anywhere" }}>
        <li>GET /products</li>
        <li>GET /products/{"{id}"}/availability?from=YYYY-MM-DD&amp;to=YYYY-MM-DD</li>
        <li>GET /bookings</li>
        <li>GET /bookings/{"{code}"}</li>
        <li>GET /media</li>
      </ul>
      <small className="mu2">{t("guideEx")}</small>
      <div className="url mono" translate="no">
        {curl}
      </div>
      <CopyButton text={curl} />
      <span className="mu2">{t("guideNoPii")}</span>
    </section>
  );
}
