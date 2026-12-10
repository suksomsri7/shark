"use client";
// C21 — บัญชีรอร้านอนุมัติ (RUN TRIPS A1.2b รอบ b) · ปุ่มถอนใบสมัคร (ยืนยันก่อน) — เจ้าของ/ผู้ดูแลเท่านั้น (บริการตัดสินสิทธิ์อีกชั้น)
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { StateBox } from "@/components/agent/ui";
import { agentWithdrawAction } from "../actions";
import { Dialog, GateBody, useGate, type Res } from "./kit";

export function PendingScreen(p: { slug: string; shopName: string; canWithdraw: boolean; portalHref: string }) {
  const t = useTranslations("agent");
  const router = useRouter();
  const { gate, handled } = useGate();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function withdraw() {
    setBusy(true);
    setErr(null);
    try {
      const r = (await agentWithdrawAction({ shop: p.slug })) as Res;
      if (handled(r)) return;
      if (r.ok || r.code === "NOT_FOUND" || r.code === "BAD_STATE") {
        router.push("/agent");
        router.refresh();
        return;
      }
      setAsk(false);
      setErr(r.code === "FORBIDDEN" ? t("err.forbidden") : r.code === "BUSY" ? t("err.busyShort") : t("common.unknownError"));
    } finally {
      setBusy(false);
    }
  }

  if (gate) return <GateBody kind={gate} portalHref={p.portalHref} onRetry={() => window.location.reload()} />;
  return (
    <>
      <Link className="back" href="/agent">
        {t("common.shops")}
      </Link>
      <StateBox mark={t("state.pendingMark")} tone="wt" title={t("state.pendingTitle", { shop: p.shopName })} lead={t("state.pendingLead")} />
      <section className="mcd">
        <h2>{t("state.pendingWhile")}</h2>
        <ul className="why" style={{ paddingLeft: 18, display: "flex", flexDirection: "column", gap: 3 }}>
          <li>{t("state.pending1")}</li>
          <li>{t("state.pending2")}</li>
          <li>{t("state.pending3")}</li>
        </ul>
      </section>
      <Link className="inbtn gh" href="/agent">
        {t("common.backShops")}
      </Link>
      {err ? (
        <p className="errl" role="alert">
          {err}
        </p>
      ) : null}
      {p.canWithdraw ? (
        <button type="button" className="lnk dg c" onClick={() => setAsk(true)}>
          {t("shops.withdraw")}
        </button>
      ) : null}
      {ask ? (
        <Dialog title={t("shops.withdrawConfirm", { shop: p.shopName })} onClose={() => setAsk(false)}>
          <ul>
            <li>{t("shops.withdrawBody")}</li>
          </ul>
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setAsk(false)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="inbtn dgf" disabled={busy} onClick={() => void withdraw()}>
              {busy ? t("common.working") : t("shops.withdraw")}
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
