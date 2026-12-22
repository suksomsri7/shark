"use client";
// คีย์ API ของเอเจนซี่ (RUN TRIPS A2.4 รอบ b-จอ · ไม่มีภาพออกแบบ · ต้นแบบ = ฟอร์มเดียวของ /logo + การ์ดรายการแบบ /links)
// 🔴 คีย์ดิบ: มาจากผลของ server action ครั้งเดียว · อยู่ในสถานะของคอมโพเนนต์นี้เท่านั้นจนกดปิดกล่อง (ล้างทิ้ง) ·
//    ไม่ลง URL · ไม่ลงที่เก็บของเบราว์เซอร์ (หมุด S4) · ไม่ลงช่อง input · ไม่ลง console/ข้อความผิดพลาด · router.refresh() ไม่พาคีย์ (หน้าเซิร์ฟเวอร์ไม่มีคีย์ดิบ)
// 🔴 จอไม่ตัดสินสิทธิ์ — บริการตรวจบทบาท/สวิตช์/บัญชี/เพดานซ้ำทุกครั้ง · จอแค่ปิดปุ่มให้ตรงกับสถานะที่เห็น
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { agentPortalApiKeyCreateAction, agentPortalApiKeyRevokeAction } from "../actions";
import { CopyButton, Dialog, useGate, type Res } from "./kit";
import { failText } from "./portal-fail";

export type ApiKeyView = { id: string; name: string; last4: string; created: string; expires: string; lastUsed: string | null; status: "ACTIVE" | "REVOKED" | "EXPIRED" };
type Fresh = { rawKey: string; name: string };
type CreateRes = Res & { rawKey?: string; name?: string; last4?: string; replayed?: boolean };

const KEY_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** คีย์ฟอร์ม 22 ตัว (กันกดซ้ำ) — สุ่มใหม่หลังสร้างสำเร็จ */
function newFormKey(): string {
  const b = new Uint8Array(22);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => KEY_CHARS[x & 63]).join("");
}
const STATUS_CHIP: Record<ApiKeyView["status"], string> = { ACTIVE: "chip ink", REVOKED: "chip", EXPIRED: "chip" };

export function PortalApiKeys(p: { shop: string; keys: ApiKeyView[]; max: number }) {
  const t = useTranslations("agent.portal");
  const router = useRouter();
  const { handled } = useGate();
  const [, startTransition] = useTransition();
  const formKey = useRef<string>("");
  const [name, setName] = useState("");
  const [ttl, setTtl] = useState<"365" | "90">("365");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Fresh | null>(null);
  const [ask, setAsk] = useState<ApiKeyView | null>(null);
  const [askErr, setAskErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // กล่องคีย์เปิดอยู่ = รายการยังไม่โหลดใหม่ (โหลดเมื่อปิดกล่อง) ⇒ นับคีย์ที่เพิ่งสร้างเพิ่มให้ตัวนับตรงกับฐาน
  const active = p.keys.filter((k) => k.status === "ACTIVE").length + (fresh ? 1 : 0);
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
    if (busy || fresh) return;
    const nm = name.trim();
    if (!nm) {
      setErr(t("dev.nameFirst"));
      return;
    }
    if (!formKey.current) formKey.current = newFormKey();
    setBusy(true);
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
      // 🔴 กล่องคีย์เปิดอยู่ ห้ามโหลดหน้าใหม่ — ถ้าโหลดล้ม (ถังเต็ม · BUSY · สวิตช์ปิด) คอมโพเนนต์นี้ถูกถอดและคีย์หายถาวร ⇒ โหลดตอนปิดกล่อง (closeFresh)
      if (typeof r.rawKey === "string" && r.rawKey) setFresh({ rawKey: r.rawKey, name: String(r.name ?? nm) });
      else {
        setErr(t("dev.err.REPLAYED", { name: String(r.name ?? nm) }));
        startTransition(() => router.refresh());
      }
    } catch {
      setErr(t("err.NETWORK"));
    } finally {
      setBusy(false);
    }
  }

  function closeFresh() {
    setFresh(null);
    startTransition(() => router.refresh());
  }

  async function revoke() {
    if (!ask || busy) return;
    setBusy(true);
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
      startTransition(() => router.refresh());
    } catch {
      setAskErr(t("err.NETWORK"));
    } finally {
      setBusy(false);
    }
  }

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
              {k.status === "ACTIVE" ? (
                <button
                  type="button"
                  className="btn dgr"
                  style={{ alignSelf: "flex-start" }}
                  data-testid="agent-dev-revoke"
                  disabled={!!fresh}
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

      {fresh ? (
        <section className="mcd hi" role="alert" aria-labelledby="dev-fresh-h" data-testid="agent-dev-fresh">
          <h2 id="dev-fresh-h" style={{ fontSize: 16 }}>
            {t("dev.oneTitle", { name: fresh.name })}
          </h2>
          <div className="url mono" data-testid="agent-dev-raw" translate="no" spellCheck={false}>
            {fresh.rawKey}
          </div>
          <CopyButton text={fresh.rawKey} className="inbtn gh" failText={t("dev.copyFail")} />
          <Note tone="dg" title={t("dev.oneWarnTitle")}>
            {" "}
            {t("dev.oneWarn")}
          </Note>
          <span className="mu2">{t("dev.oneKeep")}</span>
          <button type="button" className="inbtn" data-testid="agent-dev-fresh-close" onClick={closeFresh}>
            {t("dev.oneClose")}
          </button>
        </section>
      ) : (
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
          <button className="inbtn" type="submit" disabled={busy || full} aria-busy={busy} data-testid="agent-dev-create">
            {busy ? t("dev.creating") : t("dev.create")}
          </button>
        </form>
      )}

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
            <button type="button" className="inbtn dgf" disabled={busy} data-testid="agent-dev-revoke-confirm" onClick={() => void revoke()}>
              {busy ? t("dev.working") : t("dev.revokeBtn")}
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
