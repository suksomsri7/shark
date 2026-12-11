"use client";
// ก · "ต้องทำ" (RUN TRIPS A2.1 รอบ b) — ที่ถือไว้ (ปล่อยที่) · คำขอที่รอร้านตอบ (ถอนคำขอ) · คำขอที่ร้านอนุมัติ (ปล่อยที่)
// 🔴 ทุกปุ่มถามยืนยันก่อน · ผลล้มมีข้อความ + ทางไปต่อ · สำเร็จ ⇒ router.refresh (ตัวเลขจากบริการใหม่)
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { dayMonth, timeOf, todayYmd, tripLine, ymdOfIso, type TripText } from "@/components/agent/portal-format";
import { agentPortalCancelRequestAction, agentPortalReleaseAction } from "../actions";
import { Dialog, useGate, type Res } from "./kit";
import { releaseFailText } from "./portal-fail";

export type TodoItem = {
  holdId: string; requestId: string | null; requestStatus: string | null; departureId: string; purpose: string; qty: number; expiresAt: string;
  title: TripText | null; localDate: string | null; startsAt: string | null; startTime: string | null;
};

export function PortalTodo(p: { shop: string; items: TodoItem[] }) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  const router = useRouter();
  const { handled } = useGate();
  const [ask, setAsk] = useState<{ item: TodoItem; op: "release" | "cancel" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const today = todayYmd();
  const when = (iso: string) => {
    const day = ymdOfIso(iso);
    const tm = timeOf(iso);
    return day === today ? t("home.today", { time: tm }) : t("home.onDay", { date: dayMonth(day, locale), time: tm });
  };

  async function run() {
    if (!ask) return;
    setBusy(true);
    try {
      const r = (ask.op === "release"
        ? await agentPortalReleaseAction({ shop: p.shop, holdId: ask.item.holdId })
        : await agentPortalCancelRequestAction({ shop: p.shop, requestId: ask.item.requestId ?? "" })) as Res;
      setAsk(null);
      if (handled(r)) {
        if (r.code !== "FORBIDDEN") setMsg({ ok: false, text: releaseFailText(t, r) });
        return;
      }
      if (r.ok) {
        setMsg({ ok: true, text: ask.op === "release" ? t("home.released") : t("home.cancelled") });
        router.refresh();
      } else {
        // NOT_FOUND / BAD_STATE = รายการเปลี่ยนไปแล้ว (หมดเวลา/ร้านตอบแล้ว) ⇒ โหลดใหม่ให้เห็นสถานะจริง
        setMsg({ ok: false, text: releaseFailText(t, r) });
        if (r.code === "NOT_FOUND" || r.code === "BAD_STATE") router.refresh();
      }
    } catch {
      setMsg({ ok: false, text: t("err.NETWORK") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {p.items.map((it) => {
        const pending = it.requestId !== null && it.requestStatus === "PENDING";
        const approved = it.requestId !== null && it.requestStatus === "APPROVED";
        // F4: การจอง PAY_NOW ที่รอร้านรับยอดส่ง (hold ชนิด PAYMENT) — ไม่ใช่ "ที่ถือไว้" · ปล่อยที่จากที่นี่ไม่ได้
        if (it.purpose === "PAYMENT") {
          return (
            <div className="todo" key={it.holdId}>
              <span className="ic" aria-hidden="true">
                ฿
              </span>
              <span className="tx">
                {t("home.payWait", { n: it.qty })}
                {tripLine(it, locale) ? <small>{tripLine(it, locale)}</small> : null}
                <small>{t("home.payBy", { when: when(it.expiresAt) })}</small>
              </span>
              <span className="chip acc">{t("home.payWaitChip")}</span>
            </div>
          );
        }
        const soon = ymdOfIso(it.expiresAt) === today;
        return (
          <div className="todo" key={it.holdId}>
            <span className={`ic${soon && !pending ? " dg" : ""}`} aria-hidden="true">
              {pending ? "…" : "◷"}
            </span>
            <span className="tx">
              {pending ? t("home.reqPending", { n: it.qty }) : approved ? t("home.reqApproved", { n: it.qty }) : t("home.held", { n: it.qty })}
              {tripLine(it, locale) ? <small>{tripLine(it, locale)}</small> : null}
              <small>{pending ? t("home.reqPendingSub") : t("home.expires", { when: when(it.expiresAt) })}</small>
            </span>
            <button type="button" className="btn sm chipb" onClick={() => setAsk({ item: it, op: pending ? "cancel" : "release" })}>
              {pending ? t("home.cancelRequest") : t("home.release")}
            </button>
          </div>
        );
      })}
      {msg ? (
        <p className={msg.ok ? "mu2" : "errl"} role={msg.ok ? "status" : "alert"} style={{ paddingTop: 6 }}>
          {msg.text}
        </p>
      ) : null}
      {ask ? (
        <Dialog title={ask.op === "release" ? t("home.releaseAsk", { n: ask.item.qty }) : t("home.cancelAsk", { n: ask.item.qty })} onClose={() => setAsk(null)}>
          <ul>
            <li>{ask.op === "release" ? t("home.releaseBody") : t("home.cancelBody")}</li>
          </ul>
          <div className="acts">
            <button type="button" className="inbtn gh" onClick={() => setAsk(null)}>
              {t("common.keep")}
            </button>
            <button type="button" className="inbtn dgf" disabled={busy} onClick={() => void run()}>
              {busy ? t("common.working") : ask.op === "release" ? t("home.release") : t("home.cancelRequest")}
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
