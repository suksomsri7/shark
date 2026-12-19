"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/CheckinForm.tsx — B8 ฟอร์มเช็กอิน (K1.2 b1b · ภาพ 26-ticket-shop-checkin #1–#6 · แทน ticket/checkin/CheckinForm.tsx เดิม)
//   เรียก checkInAction (= checkInAs) ผ่าน callSafe เท่านั้น · ผลรูปขยาย D10: entries/maxEntries/validTo (ผ่าน) · validFrom/validTo/entries/ครั้งแรก (ไม่ผ่าน)
//   🔴 สแกนติดกันได้ (เครื่องสแกนพิมพ์รหัส + Enter): ไม่ปิดช่องระหว่างรอ · ล้างช่อง + โฟกัสกลับทันทีและหลังทุกผล
//      ดับเบิลสแกน = บริการกันนับซ้ำ (UPDATE อะตอม) ⇒ ใบที่สองได้ ALREADY ⇒ จอแสดง "ซ้ำ" + เวลาเข้าครั้งแรก (ไม่ใช่ข้อผิด) · รายการสแกนล่าสุดเห็นทั้งสองผล
//      คำตอบหาย ⇒ "ไม่ทราบผล — สแกนใหม่ได้" · กล่องผลแสดงผลของการสแกนล่าสุดเสมอ (คำตอบที่มาช้ากว่าไม่ทับ)
//   ไม่มี Intl วันที่ (ชื่อวัน/เดือนจาก ticket.json) · ข้อความทั้งหมดจาก ticket.json
// ─────────────────────────────────────────────────────────────
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { checkInAction } from "@/lib/modules/ticket/actions";
import type { CheckInAsResult } from "@/lib/modules/ticket/service";
import { ErrorNotice } from "./ErrorNotice";
import { callSafe, dateTimeLabel, dayLabel, isFail, lastDayOf, ymdOf, type Fail, useCal } from "./fmt";
import { BTN_PRIMARY, INPUT } from "./ui";

type Res = CheckInAsResult | Fail;
type Scan = { seq: number; code: string; r: Res };
type Adm = { validFrom?: string | null; validTo?: string | null; entries?: number; maxEntries?: number; firstCheckedInAt?: string | null };
const SCAN_CODES = new Set(["ALREADY", "NOT_YET", "EXPIRED", "VOID", "UNPAID", "WRONG_EVENT", "NOT_FOUND", "UNKNOWN_RESULT"]);

export default function CheckinForm({ unitSlug, eventId }: { unitSlug: string; eventId: string | null }) {
  const t = useTranslations("ticket");
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);
  const [last, setLast] = useState<Scan | null>(null);
  const [recent, setRecent] = useState<Scan[]>([]);
  const [inflight, setInflight] = useState(0);
  const focus = () => inputRef.current?.focus();
  useEffect(() => {
    focus(); // หลังทุกผล (เครื่องสแกนพิมพ์ใบถัดไปได้ทันที)
  }, [last]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const el = inputRef.current;
    const code = (el?.value ?? "").trim();
    if (!el || !code) return focus();
    el.value = "";
    focus();
    const seq = ++seqRef.current;
    setInflight((n) => n + 1);
    void callSafe(() => checkInAction(unitSlug, { code, ...(eventId ? { eventId } : {}) })).then((r) => {
      const scan: Scan = { seq, code: code.toUpperCase(), r: r as Res };
      setInflight((n) => Math.max(0, n - 1));
      setRecent((xs) => [scan, ...xs].sort((a, b) => b.seq - a.seq).slice(0, 6));
      setLast((cur) => (!cur || seq >= cur.seq ? scan : cur)); // ผลของการสแกนล่าสุดชนะ
      if (!isFail(r) && r.ok) startRefresh(() => router.refresh()); // ยอด "เช็กอินแล้ว" ในหัวหน้า (ไม่บล็อกการสแกน)
    });
  };

  return (
    <div className="flex max-w-md flex-col gap-4" data-testid="ticket-checkin">
      <form onSubmit={submit} className="flex gap-2" data-testid="ticket-checkin-form" data-inflight={inflight}>
        <input
          ref={inputRef}
          data-testid="ticket-checkin-code"
          name="code"
          aria-label={t("checkin.code")}
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={t("checkin.placeholder")}
          className={`${INPUT} min-w-0 flex-1 uppercase`}
        />
        <button type="submit" data-testid="ticket-checkin-submit" className={BTN_PRIMARY}>
          {inflight > 0 ? "…" : t("checkin.submit")}
        </button>
      </form>
      {last && (
        <div data-testid="ticket-checkin-last" data-seq={last.seq} data-code={codeOf(last.r)}>
          <Result scan={last} />
        </div>
      )}
      <p className="text-xs text-[color:var(--color-muted)]">{t("checkin.help")}</p>
      {recent.length > 1 && (
        <div className="rounded-xl border" data-testid="ticket-checkin-recent">
          <div className="border-b px-4 py-2 text-xs font-semibold text-[color:var(--color-muted)]">{t("checkin.recent")}</div>
          {recent.map((x) => (
            <RecentRow key={x.seq} scan={x} />
          ))}
        </div>
      )}
    </div>
  );
}

function codeOf(r: Res): string {
  return r.ok ? "OK" : String((r as { code?: unknown }).code ?? "UNKNOWN_RESULT");
}

function RecentRow({ scan }: { scan: Scan }) {
  const t = useTranslations("ticket");
  const c = codeOf(scan.r);
  const ok = scan.r.ok ? (scan.r as Extract<CheckInAsResult, { ok: true }>).admission : null;
  const label = ok
    ? ok.maxEntries > 1
      ? t("checkin.recentOkMulti", { n: ok.entries, max: ok.maxEntries })
      : t("checkin.recentOk")
    : c === "ALREADY"
      ? t("checkin.recentDup")
      : c === "UNKNOWN_RESULT"
        ? t("checkin.recentUnknown")
        : t("checkin.recentFail");
  return (
    <div data-testid="ticket-checkin-recent-row" data-code={c} data-ticket={scan.code} className="flex items-center justify-between gap-3 border-t px-4 py-2 text-xs first:border-t-0">
      <span className="font-mono [overflow-wrap:anywhere]">{scan.code}</span>
      <span className={ok ? "font-semibold text-[color:var(--color-ink)]" : "text-[color:var(--color-danger)]"}>{label}</span>
    </div>
  );
}

function Dots({ n, max }: { n: number; max: number }) {
  return (
    <span className="mt-1 flex justify-center gap-1.5" aria-hidden>
      {Array.from({ length: Math.min(max, 12) }, (_, i) => (
        <span key={i} className={`h-1.5 w-5 rounded-full ${i < n ? "bg-[color:var(--color-ink)]" : "bg-[color:var(--color-line)]"}`} />
      ))}
    </span>
  );
}

function Result({ scan }: { scan: Scan }) {
  const t = useTranslations("ticket");
  const cal = useCal();
  const r = scan.r;
  const day = (iso: string) => dayLabel(ymdOf(iso), cal);
  const lastDay = (iso: string) => dayLabel(lastDayOf(iso), cal);
  const box = (ok: boolean, code: string, a: Adm, children: React.ReactNode) => (
    <div
      data-testid="ticket-checkin-result"
      data-code={code}
      data-ticket={scan.code}
      data-entries={a.entries ?? ""}
      data-max={a.maxEntries ?? ""}
      data-first={a.firstCheckedInAt ?? ""}
      role={ok ? "status" : "alert"}
      className={`rounded-xl border-2 p-4 text-center ${ok ? "border-[color:var(--color-ink)]" : "border-[color:var(--color-danger)]"}`}
    >
      {children}
    </div>
  );
  const title = (s: string, ok: boolean) => <div className={`text-lg font-semibold ${ok ? "" : "text-[color:var(--color-danger)]"}`}>{s}</div>;
  const sub = (s: string, strong = false) => <div className={strong ? "mt-1 text-sm" : "text-xs text-[color:var(--color-muted)]"}>{s}</div>;

  if (r.ok) {
    const a = (r as Extract<CheckInAsResult, { ok: true }>).admission;
    const multi = a.maxEntries > 1;
    const lastEntry = multi && a.entries >= a.maxEntries;
    return box(
      true,
      "OK",
      a,
      <>
        {title(multi ? (lastEntry ? t("checkin.passLast") : t("checkin.passEntry")) : t("checkin.pass"), true)}
        {multi && (
          <>
            <div data-testid="ticket-checkin-entries" className="text-3xl font-bold tabular-nums">{t("checkin.entries", { n: a.entries, max: a.maxEntries })}</div>
            <Dots n={a.entries} max={a.maxEntries} />
          </>
        )}
        {sub(`${a.typeName} · ${a.buyerName}`, true)}
        {lastEntry
          ? sub(t("checkin.usedUp"))
          : a.validTo || multi
            ? sub([a.validTo ? t("checkin.validUntil", { date: lastDay(a.validTo) }) : null, multi ? t("checkin.left", { n: a.maxEntries - a.entries }) : null].filter(Boolean).join(" · "))
            : null}
        {sub(`${a.code} · ${a.eventName}`)}
      </>,
    );
  }
  const f = r as Fail & { admission?: Adm };
  const a: Adm = f.admission ?? {};
  const code = String(f.code ?? "UNKNOWN_RESULT");
  if (!SCAN_CODES.has(code)) return <ErrorNotice error={f} testId="ticket-checkin-result" />;
  const max = a.maxEntries ?? 1;
  switch (code) {
    case "ALREADY":
      return box(false, code, a, <>{title(max > 1 ? t("checkin.alreadyMulti", { n: max }) : t("checkin.already"), false)}{a.firstCheckedInAt ? sub(t("checkin.firstAt", { date: dateTimeLabel(a.firstCheckedInAt, cal) }), true) : null}</>);
    case "NOT_YET":
      return box(
        false,
        code,
        a,
        <>
          {title(t("checkin.notYet"), false)}
          {a.validFrom ? sub(t("checkin.validFrom", { date: day(a.validFrom) }), true) : null}
          {a.validFrom && a.validTo ? sub(t("checkin.window", { from: dayLabel(ymdOf(a.validFrom), cal, { year: false }), to: lastDay(a.validTo), n: max })) : null}
        </>,
      );
    case "EXPIRED":
      return box(false, code, a, <>{title(t("checkin.expired"), false)}{a.validTo ? sub(t("checkin.validUntil", { date: lastDay(a.validTo) }), true) : null}{sub(t("checkin.expiredSub", { n: a.entries ?? 0, max }))}</>);
    case "VOID":
      return box(false, code, a, <>{title(t("checkin.void"), false)}{sub(t("checkin.voidSub"))}</>);
    case "UNPAID":
      return box(false, code, a, <>{title(t("checkin.unpaid"), false)}{sub(t("checkin.unpaidSub"))}</>);
    case "WRONG_EVENT":
      return box(false, code, a, <>{title(t("checkin.wrongEvent"), false)}{sub(t("checkin.wrongEventSub"))}</>);
    case "NOT_FOUND":
      return box(false, code, a, <>{title(t("checkin.notFound"), false)}{sub(t("checkin.notFoundSub"))}</>);
    default:
      return box(false, "UNKNOWN_RESULT", a, <>{title(t("checkin.unknown"), false)}{sub(t("checkin.unknownSub"))}</>);
  }
}
