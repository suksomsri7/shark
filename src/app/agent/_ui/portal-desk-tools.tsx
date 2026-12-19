"use client";
// ข · แถบเครื่องมือของตารางการจองบนจอใหญ่ (RUN TRIPS A2.3 รอบ b1 · ภาพ 05ข · Q-10 Q-11) — client component เล็ก (ค้นหา · ช่วงวัน · ส่งออก CSV)
// ค้นหา/ช่วงวัน = ฟอร์ม GET ไปหน้าสรุปเดิม (ตัวกรองอยู่ใน URL · ใช้ได้แม้ไม่มีสคริปต์) · ตรวจช่วงที่จอก่อนส่ง (≤ 92 วัน · จาก ≤ ถึง) — บริการยังเป็นผู้ตัดสิน
// ส่งออก (Q-10): fetch route เดิม /agent/[ร้าน]/bookings/export (ตัวกรองเดียวกับตาราง · ไม่มี cursor · lang = ภาษาจอ) → blob → บันทึกไฟล์ชื่อจาก content-disposition
//   x-export-truncated: 1 ⇒ แถบถูกตัด · 429 ⇒ แถบ "อีก N นาที" (retry-after) + ปิดปุ่มจนครบเวลา · อื่น ⇒ ส่งออกไม่สำเร็จ · ไม่มีแถว (counts.ALL = 0) ⇒ ปุ่มปิด (Q-11)
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { addDays, isYmd } from "@/components/agent/portal-format";
import { SearchIcon } from "./portal-icons";
import { deskHref, type DeskQuery } from "./portal-desk-href";

type Ex = { k: "idle" } | { k: "busy" } | { k: "cut" } | { k: "rate"; min: number } | { k: "fail" };

const MAX_DAYS = 92;
const daysOf = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function DeskTools(p: {
  shop: string;
  period: string;
  query: DeskQuery;
  /** ช่วงที่ตารางใช้จริง (บริการ) */
  range: { from: string; to: string };
  rangeText: string;
  today: string;
  canExport: boolean;
  openRange: boolean;
  /** ช่วงใน URL ที่บริการไม่รับ (จำนวนวัน) */
  rangeBadDays: number | null;
}) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  const { query } = p;
  const [ex, setEx] = useState<Ex>({ k: "idle" });
  const [open, setOpen] = useState(p.openRange || p.rangeBadDays !== null);
  const [from, setFrom] = useState(p.range.from);
  const [to, setTo] = useState(p.range.to);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (ex.k !== "rate") return;
    const id = window.setTimeout(() => setEx({ k: "idle" }), ex.min * 60_000);
    return () => window.clearTimeout(id);
  }, [ex]);

  async function runExport() {
    if (ex.k === "busy" || ex.k === "rate" || !p.canExport) return;
    setEx({ k: "busy" });
    const u = new URLSearchParams({ status: query.s, from: p.range.from, to: p.range.to, lang: locale === "en" ? "en" : "th" });
    if (query.q) u.set("q", query.q);
    try {
      const res = await fetch(`/agent/${p.shop}/bookings/export?${u.toString()}`, { credentials: "same-origin", cache: "no-store" });
      if (res.status === 429) {
        const sec = Number(res.headers.get("retry-after"));
        setEx({ k: "rate", min: Math.max(1, Math.ceil((Number.isFinite(sec) && sec > 0 ? sec : 60) / 60)) });
        return;
      }
      if (!res.ok) {
        setEx({ k: "fail" });
        return;
      }
      const blob = await res.blob();
      const m = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = m?.[1] ?? "bookings.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setEx(res.headers.get("x-export-truncated") === "1" ? { k: "cut" } : { k: "idle" });
    } catch {
      setEx({ k: "fail" });
    }
  }

  const okDates = isYmd(from) && isYmd(to);
  const span = okDates ? daysOf(from, to) : 0;
  const order = okDates && span < 0;
  const over = okDates && span > MAX_DAYS;
  const pastFrom = addDays(p.today, -MAX_DAYS);
  const onPast = query.from === pastFrom && query.to === p.today;
  const busy = ex.k === "busy";
  const exportOff = !p.canExport || busy || ex.k === "rate";

  return (
    <>
      <div className="tbar">
        <form className="srch" role="search" action={`/agent/${p.shop}`} method="get">
          <SearchIcon />
          <input type="search" name="q" defaultValue={query.q ?? ""} placeholder={t("bk.search")} aria-label={t("bk.search")} maxLength={64} enterKeyHint="search" autoComplete="off" />
          {query.q ? (
            <Link className="x" href={deskHref(p.shop, { period: p.period, s: query.s, from: query.from, to: query.to })} aria-label={t("bk.clear")}>
              ×
            </Link>
          ) : null}
          {p.period === "YEAR" ? <input type="hidden" name="period" value="YEAR" /> : null}
          {query.s !== "ALL" ? <input type="hidden" name="s" value={query.s} /> : null}
          {query.from ? <input type="hidden" name="from" value={query.from} /> : null}
          {query.to ? <input type="hidden" name="to" value={query.to} /> : null}
        </form>
        <div className="row2">
          <span className="rng">
            {query.q ? `${t("bk.results", { q: query.q })} · ` : ""}
            {p.rangeText} · {t("bk.shopTime")}
          </span>
          <button type="button" className="lnk" aria-expanded={open} aria-controls="drng" onClick={() => setOpen((v) => !v)}>
            {t("bk.change")}
          </button>
          <button type="button" className="btn exb" disabled={exportOff} aria-busy={busy || undefined} onClick={() => void runExport()}>
            {busy ? (
              <>
                <span className="spin" aria-hidden="true" />
                {t("tbl.exporting")}
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
                </svg>
                {t("tbl.export")}
              </>
            )}
          </button>
        </div>
      </div>

      {ex.k === "cut" ? (
        <div className="sbar acc" role="status">
          <span className="ic" aria-hidden="true">
            i
          </span>
          <span>
            <b>{t("tbl.truncatedTitle")}</b> {t("tbl.truncatedSub")}{" "}
            <button type="button" className="lnk acc" onClick={() => setOpen(true)}>
              {t("bk.change")}
            </button>
          </span>
        </div>
      ) : ex.k === "rate" ? (
        <div className="sbar dg" role="alert">
          <span className="ic" aria-hidden="true">
            !
          </span>
          <span>
            <b>{t("tbl.rateTitle")}</b> {t("tbl.rateSub", { n: ex.min })}
          </span>
        </div>
      ) : ex.k === "fail" ? (
        <div className="errl" role="alert">
          {t("tbl.exportFail")}
        </div>
      ) : null}

      {open ? (
        <div className="mcd drng rngx" id="drng">
          <div className="r" style={{ flexWrap: "wrap" }}>
            <span className="seg">
              <Link href={deskHref(p.shop, { period: p.period, s: query.s, q: query.q })} aria-current={!query.from && !query.to ? "page" : undefined}>
                {t("bk.rangeNow")}
              </Link>
              <Link href={deskHref(p.shop, { period: p.period, s: query.s, q: query.q, from: pastFrom, to: p.today })} aria-current={onPast ? "page" : undefined}>
                {t("bk.rangePast")}
              </Link>
            </span>
          </div>
          <form className="g2" action={`/agent/${p.shop}`} method="get">
            <label className="fld2">
              <span>{t("bk.rangeFrom")}</span>
              <input type="date" name="from" value={from} onChange={(e) => { setFrom(e.target.value); setDirty(true); }} required />
            </label>
            <label className="fld2">
              <span>{t("bk.rangeTo")}</span>
              <input type="date" name="to" value={to} onChange={(e) => { setTo(e.target.value); setDirty(true); }} required />
            </label>
            {p.period === "YEAR" ? <input type="hidden" name="period" value="YEAR" /> : null}
            {query.s !== "ALL" ? <input type="hidden" name="s" value={query.s} /> : null}
            {query.q ? <input type="hidden" name="q" value={query.q} /> : null}
            {over || order || (!dirty && p.rangeBadDays !== null) ? (
              <span className="mu2 dg" role="alert" style={{ gridColumn: "1 / -1" }}>
                {order ? t("tbl.rangeOrder") : t("tbl.rangeOver", { n: over ? span : (p.rangeBadDays ?? span) })}
              </span>
            ) : null}
            <div className="r" style={{ gridColumn: "1 / -1" }}>
              <button className="btn" type="submit" disabled={!okDates || over || order}>
                {t("bk.rangeApply")}
              </button>
              <button type="button" className="lnk" onClick={() => setOpen(false)}>
                {t("tbl.rangeCancel")}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
