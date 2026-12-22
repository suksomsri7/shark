"use client";
// คำเชิญของร้าน (RUN TRIPS A1.2b รอบ b · C6 · C7 · C8 · C18 · C20)
//  • /agent/[shop]/invite#<กุญแจ> — เปลือกสาธารณะ (S4): อ่านกุญแจจาก fragment ครั้งเดียว → ลบออกจากแถบที่อยู่ทันที (history.replaceState)
//    → เก็บในหน่วยความจำของคอมโพเนนต์เท่านั้น (ไม่ใช้ที่เก็บของเบราว์เซอร์) → เข้าระบบในหน้าเดียวกัน → ผู้ใช้กด "ตอบรับ" เอง → ส่งทาง action (POST)
//  • /agent/[shop] ที่สถานะ INVITED (เชิญด้วยรหัส AG-) — ไม่มีกุญแจ · กดตอบรับเหมือนกัน
// 🔴 ไม่มีลิงก์/ทรัพยากรภายนอกในหน้านี้ · ผลของ action ไม่มี id ภายใน
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Note, ShopMark, StateBox, Steps } from "@/components/agent/ui";
import { agentAcceptInviteAction } from "../actions";
import { CodeStep, EmailStep, SignupStep, useEmailCode } from "./sign-in";
import { CopyButton, GateBody, useGate, type Res } from "./kit";

export type InviteMe = { agency: string; code: string; role: string };
type Outcome = null | "ACTIVE" | "PENDING" | "INVALID" | "LINKED" | "ROLE";

/**
 * ลบ fragment ออกจากแถบที่อยู่ "และ" จาก URL ที่ router ของ Next จำไว้ (นักล่า H2)
 * 🔴 effect ของคอมโพเนนต์ลูกทำงานก่อน effect ของ AppRouter ที่ติดตั้งตัว patch ของ history ⇒ เรียกครั้งแรกเป็น replaceState ดิบ (router ไม่รู้ แล้วเขียน URL เดิมที่มีกุญแจกลับหลังคำตอบ action)
 *    ⇒ ลบทันทีครั้งหนึ่ง แล้วเรียกซ้ำหลัง patch ติดตั้ง (setTimeout 0) ด้วย state null ตามคู่มือ Next — router ซิงก์ URL ใหม่ (ACTION_RESTORE)
 */
export function dropHash(): void {
  const clean = () => window.history.replaceState(null, "", window.location.pathname);
  clean();
  window.setTimeout(clean, 0);
}
/** อ่าน fragment ครั้งเดียวแล้วลบออกจาก URL (คืนค่าว่างถ้าไม่มี) */
function takeFragment(): string {
  const raw = window.location.hash.replace(/^#/, "");
  if (raw) dropHash();
  return raw.length > 0 && raw.length <= 1024 && /^[A-Za-z0-9._~-]+$/.test(raw) ? raw : "";
}

export function InviteScreen(p: { slug: string; shopName: string; me: InviteMe | null; ttlMin: number; portalHref: string; viaLink: boolean }) {
  const t = useTranslations("agent");
  const router = useRouter();
  const { gate, handled } = useGate();
  const f = useEmailCode({ ttlMin: p.ttlMin, handled });
  const key = useRef<string>("");
  const [ready, setReady] = useState(!p.viaLink);
  const [noKey, setNoKey] = useState(false);
  const [signup, setSignup] = useState(false);
  const [nameErr, setNameErr] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signedAs, setSignedAs] = useState("");

  useEffect(() => {
    if (!p.viaLink) return;
    key.current = takeFragment();
    setNoKey(!key.current);
    setReady(true);
  }, [p.viaLink]);
  useEffect(() => {
    if (f.expired) setSignup(false);
  }, [f.expired]);

  async function signedIn(r: Res | null) {
    if (!r) return;
    if (r.ok) {
      setSignedAs(f.masked);
      setSignup(false);
      router.refresh();
      return;
    }
    if (r.code === "LOGIN_UNAVAILABLE") setSignup(true);
    if (r.code === "INVALID_CODE") setSignup(false);
    if (r.code === "VALIDATION") setNameErr(true);
  }

  async function accept() {
    setBusy(true);
    setErr(null);
    try {
      const input = p.viaLink ? { shop: p.slug, inviteToken: key.current } : { shop: p.slug };
      let r: Res & { status?: string };
      try {
        r = (await agentAcceptInviteAction(input)) as Res & { status?: string };
      } catch {
        setErr(t("err.busyShort")); // เครือข่ายล้ม ⇒ เก็บกุญแจไว้ลองใหม่
        return;
      }
      if (handled(r)) return;
      // r2 (นักล่า H1): ทิ้งกุญแจเฉพาะเมื่อสำเร็จหรือผลล้มแบบสิ้นสุด · ลองใหม่ได้ (RATE_LIMITED/BUSY/อื่น) ⇒ เก็บไว้
      const final = r.ok || ["INVITE_INVALID", "NOT_FOUND", "BAD_STATE", "ALREADY_LINKED", "ALREADY_REGISTERED", "FORBIDDEN"].includes(r.code ?? "");
      if (final) key.current = "";
      if (r.ok) {
        setOutcome(r.status === "ACTIVE" ? "ACTIVE" : "PENDING");
        router.refresh(); // ชื่อร้านจริงจาก myAgentAccounts (นักล่า H10)
      }
      else if (r.code === "INVITE_INVALID" || r.code === "NOT_FOUND" || r.code === "BAD_STATE") setOutcome("INVALID");
      else if (r.code === "ALREADY_LINKED" || r.code === "ALREADY_REGISTERED") setOutcome("LINKED");
      else if (r.code === "FORBIDDEN") setOutcome("ROLE");
      else if (r.code === "RATE_LIMITED") setErr(t("err.rateShort", { n: Math.max(1, Math.ceil((r.retryAfterSec ?? 60) / 60)) }));
      else setErr(r.code === "BUSY" ? t("err.busyShort") : t("common.unknownError"));
    } finally {
      setBusy(false);
    }
  }

  if (gate) return <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;
  if (!ready) return null;

  const shopHead = (
    <div className="shop">
      <ShopMark name={p.shopName} />
      <span className="i">
        <b style={{ fontSize: 16 }}>{t("invite.title", { shop: p.shopName })}</b>
        <small>{p.me ? (p.viaLink ? t("invite.lead") : t("invite.codeInviteLead")) : t("invite.lead")}</small>
      </span>
    </div>
  );

  const canAccept = p.me && (p.me.role === "OWNER" || p.me.role === "ADMIN");
  if ((p.viaLink && noKey && !outcome) || outcome === "INVALID") return <InviteInvalid code={p.me?.code ?? null} />;
  if (outcome === "LINKED" || (p.me && !canAccept) || outcome === "ROLE") {
    const role = p.me?.role ?? "";
    return outcome === "LINKED" ? (
      <section className="mcd">
        <StateBox mark="i" tone="inf" title={t("state.linkedTitle", { shop: p.shopName })} lead={t("state.linkedLead")} />
        <Link className="inbtn gh" href="/agent">
          {t("common.goShops")}
        </Link>
      </section>
    ) : (
      <section className="mcd">
        <StateBox mark="!" tone="wn" title={t("state.roleTitle")} lead={t("state.roleLead", { role: roleName(t, role), agency: p.me?.agency ?? "" })} />
        <Link className="inbtn gh" href="/agent">
          {t("common.goShops")}
        </Link>
      </section>
    );
  }
  if (outcome === "ACTIVE")
    return (
      <>
        <section className="mcd hi">
          <StateBox mark="✓" title={t("invite.doneActiveTitle", { shop: p.shopName })} lead={t("invite.doneActive")} />
          <Link className="inbtn" href={`/agent/${encodeURIComponent(p.slug)}`}>
            {t("invite.cta", { shop: p.shopName })}
          </Link>
        </section>
      </>
    );
  if (outcome === "PENDING")
    return (
      <section className="mcd">
        <StateBox mark={t("state.pendingMark")} tone="wt" title={t("invite.donePendingTitle")} lead={t("invite.donePending")} />
        <Link className="inbtn gh" href="/agent">
          {t("common.backShops")}
        </Link>
      </section>
    );

  // ยังไม่เข้าระบบ (C6) — ขั้นเข้าสู่ระบบอยู่ในหน้านี้ (ไม่ย้ายหน้า ⇒ กุญแจไม่หาย)
  if (!p.me) {
    return (
      <>
        {shopHead}
        <Steps items={[t("invite.step1"), t("invite.step2")]} on={0} />
        {signup ? (
          <SignupStep
            f={f}
            nameErr={nameErr}
            onSubmit={async (v) => {
              setNameErr(false);
              await signedIn(await f.verify({ signup: v }));
            }}
            onOtherEmail={() => {
              setSignup(false);
              f.changeEmail();
            }}
          />
        ) : f.phase === "code" ? (
          <CodeStep f={f} ttlMin={p.ttlMin} onSubmit={async (c) => signedIn(await f.verify({}, c))} />
        ) : (
          <EmailStep f={f} help={t("invite.emailHelp")} />
        )}
        {p.viaLink ? <Note>{t("invite.noRefresh")}</Note> : null}
      </>
    );
  }

  // เข้าระบบแล้ว (C7) — ผู้ใช้กดตอบรับเอง
  return (
    <>
      {shopHead}
      <Steps items={[t("invite.step1"), t("invite.step2")]} on={1} />
      <section className="mcd">
        <div className="kv">
          <span className="k">{t("invite.as")}</span>
          <span className="v">
            <b>{p.me.agency}</b>
          </span>
          <span className="k">{t("invite.code")}</span>
          <span className="v mono">{p.me.code}</span>
          {signedAs ? (
            <>
              <span className="k">{t("invite.signedInAs")}</span>
              <span className="v">{signedAs}</span>
            </>
          ) : null}
        </div>
      </section>
      <p className="why">{t("invite.whatShopSees")}</p>
      {err ? (
        <p className="errl" role="alert">
          {err}
        </p>
      ) : null}
      <button type="button" className="inbtn" disabled={busy} onClick={() => void accept()}>
        {busy ? t("common.working") : t("invite.accept")}
      </button>
      <Link className="lnk c" href="/agent">
        {t("invite.later")}
      </Link>
    </>
  );
}

function roleName(t: ReturnType<typeof useTranslations>, role: string): string {
  return role === "OWNER" || role === "ADMIN" || role === "SALES" || role === "ACCOUNTING" ? t(`roles.${role}`) : role;
}

/** C18 — ลิงก์เชิญใช้ไม่ได้ (ทุกเหตุ = ข้อความเดียว) + 2 ทางไปต่อ */
export function InviteInvalid({ code }: { code: string | null }) {
  const t = useTranslations("agent");
  return (
    <>
      <StateBox mark="!" tone="wn" title={t("state.inviteBadTitle")} lead={t("state.inviteBadLead")} />
      <section className="mcd">
        <h2>{t("state.inviteBadWays")}</h2>
        <p className="why">{t("state.inviteBadWay1")}</p>
        <p className="why">{t("state.inviteBadWay2")}</p>
        {code ? (
          <div className="code" style={{ flexWrap: "wrap" }}>
            <b>{code}</b>
            <CopyButton text={code} />
          </div>
        ) : null}
      </section>
      <Link className="inbtn gh" href="/agent">
        {t("common.goShops")}
      </Link>
    </>
  );
}
