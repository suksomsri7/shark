"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/CheckinForm.tsx — B8 ฟอร์มเช็กอิน (K1.2 b1b · ภาพ 26-ticket-shop-checkin #1–#6 · แทน ticket/checkin/CheckinForm.tsx เดิม)
//   เรียก checkInAction (= checkInAs) ผ่าน callSafe เท่านั้น · ผลรูปขยาย D10: entries/maxEntries/validTo (ผ่าน) · validFrom/validTo/entries/ครั้งแรก (ไม่ผ่าน)
//   🔴 สแกนติดกันได้ (เครื่องสแกนพิมพ์รหัส + Enter): ไม่ปิดช่องระหว่างรอ · ล้างช่อง + โฟกัสกลับทันทีและหลังทุกผล
//      🔴 กันส่งซ้อนที่จอ (ผลตรวจโค้ด M1 · บริการไม่มีคีย์กันซ้ำต่อการสแกน ⇒ บัตรหลายครั้งจะถูกหักสองครั้ง):
//         รหัสเดียวกันยังรอคำตอบ ⇒ ไม่ส่ง · รหัสเดียวกันเพิ่ง "ผ่าน" ภายใน 3 วิ ⇒ ไม่ส่ง และกล่องผลยังเป็นผลผ่านเดิม (แถบ "สแกนซ้ำ — ไม่นับ")
//         บัตรหลายครั้งที่ตั้งใจเข้าอีกครั้งในช่วงนั้น ⇒ ปุ่มยืนยัน "เข้าอีกครั้ง" · หลัง 3 วิ สแกนซ้ำ ⇒ บริการตอบ ALREADY ⇒ "ซ้ำ" + เวลาเข้าครั้งแรก
//      คำตอบหาย ⇒ "ไม่ทราบผล" + คำแนะนำตามชนิดบัตรที่จอรู้ (เข้าครั้งเดียว / หลายครั้ง / ไม่รู้ = ข้อความกลาง) · ไม่อ้างว่ากันนับซ้ำ
//      เซสชันหมด ⇒ AUTH_REQUIRED (ข้อความให้ล็อกอินใหม่) · กล่องผลแสดงผลของการสแกนล่าสุดเสมอ (คำตอบที่มาช้ากว่าไม่ทับ)
//   ไม่มี Intl วันที่ (ชื่อวัน/เดือนจาก ticket.json) · ข้อความทั้งหมดจาก ticket.json
// ─────────────────────────────────────────────────────────────
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { checkInAction } from "@/lib/modules/ticket/actions";
import type { CheckInAsResult } from "@/lib/modules/ticket/service";
import { ErrorNotice } from "./ErrorNotice";
import { isOnlineBuyerDefault } from "@/lib/modules/ticket/buyer-name";
import { callSafe, dateTimeLabel, dayLabel, isFail, lastDayOf, ymdOf, type Fail, useCal } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, INPUT } from "./ui";

type Res = CheckInAsResult | Fail;
type Scan = { seq: number; code: string; r: Res; knownMax?: number };
/** สแกนซ้ำที่จอไม่ส่ง (M1): pending = รหัสนี้ยังรอคำตอบ · recent = เพิ่งผ่านภายใน DUP_MS */
type Dup = { n: number; code: string; kind: "pending" | "recent"; canAgain: boolean };
const DUP_MS = 3_000;
type Adm = { validFrom?: string | null; validTo?: string | null; entries?: number; maxEntries?: number; firstCheckedInAt?: string | null };
const SCAN_CODES = new Set(["ALREADY", "NOT_YET", "EXPIRED", "VOID", "UNPAID", "WRONG_EVENT", "EVENT_CANCELLED", "NOT_FOUND", "UNKNOWN_RESULT"]);

export default function CheckinForm({ unitSlug, eventId }: { unitSlug: string; eventId: string | null }) {
  const t = useTranslations("ticket");
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);
  const [last, setLast] = useState<Scan | null>(null);
  const [recent, setRecent] = useState<Scan[]>([]);
  const [inflight, setInflight] = useState(0);
  const [dup, setDup] = useState<Dup | null>(null);
  const pendingCodes = useRef(new Set<string>()); // รหัสที่ยังรอคำตอบ
  const lastOk = useRef(new Map<string, { at: number; entries: number; max: number }>()); // ผ่านล่าสุดต่อรหัส
  const knownMax = useRef(new Map<string, number>()); // ชนิดบัตรที่จอรู้แล้ว (maxEntries) ต่อรหัส
  const focus = () => inputRef.current?.focus();
  useEffect(() => {
    focus(); // หลังทุกผล (เครื่องสแกนพิมพ์ใบถัดไปได้ทันที)
  }, [last, dup]);

  const send = (code: string) => {
    setDup(null);
    pendingCodes.current.add(code);
    const seq = ++seqRef.current;
    setInflight((n) => n + 1);
    void callSafe(() => checkInAction(unitSlug, { code, ...(eventId ? { eventId } : {}) })).then((r) => {
      pendingCodes.current.delete(code);
      const res = r as Res;
      const adm = (res as { admission?: { maxEntries?: number; entries?: number } }).admission;
      if (adm && typeof adm.maxEntries === "number") knownMax.current.set(code, adm.maxEntries);
      if (res.ok && adm) lastOk.current.set(code, { at: Date.now(), entries: adm.entries ?? 1, max: adm.maxEntries ?? 1 });
      const scan: Scan = { seq, code, r: res, knownMax: knownMax.current.get(code) };
      setInflight((n) => Math.max(0, n - 1));
      setRecent((xs) => [scan, ...xs].sort((a, b) => b.seq - a.seq).slice(0, 6));
      setLast((cur) => (!cur || seq >= cur.seq ? scan : cur)); // ผลของการสแกนล่าสุดชนะ
      if (!isFail(r) && r.ok) startRefresh(() => router.refresh()); // ยอด "เช็กอินแล้ว" ในหัวหน้า (ไม่บล็อกการสแกน)
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const el = inputRef.current;
    const code = (el?.value ?? "").trim().toUpperCase();
    if (!el || !code) return focus();
    el.value = "";
    focus();
    // M1: สแกนซ้อน/ซ้ำเร็ว ๆ ไม่ส่งไปบริการ — กล่องผลคงผลเดิม
    if (pendingCodes.current.has(code)) return setDup((d) => ({ n: (d?.n ?? 0) + 1, code, kind: "pending", canAgain: false }));
    const ok = lastOk.current.get(code);
    if (ok && Date.now() - ok.at < DUP_MS) return setDup((d) => ({ n: (d?.n ?? 0) + 1, code, kind: "recent", canAgain: ok.max > 1 && ok.entries < ok.max }));
    send(code);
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
      {dup && (
        <div data-testid="ticket-checkin-dup" data-code={dup.code} data-kind={dup.kind} data-n={dup.n} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[color:var(--color-surface-2)] px-4 py-2.5 text-sm">
          <span className="min-w-0 [overflow-wrap:anywhere]">{t("checkin.dupIgnored", { code: dup.code })}</span>
          {dup.canAgain && (
            <button type="button" data-testid="ticket-checkin-again" className={`${BTN_GHOST} min-h-9 px-3 text-sm`} onClick={() => send(dup.code)}>
              {t("checkin.again")}
            </button>
          )}
        </div>
      )}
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
        {sub(`${a.typeName} · ${isOnlineBuyerDefault(a.buyerName) ? t("orders.onlineBuyer") : a.buyerName}`, true)}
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
  const code = String(f.code ?? "UNKNOWN_RESULT");
  const a: Adm = code === "WRONG_EVENT" ? {} : (f.admission ?? {}); // m2: ไม่ใส่ข้อมูลตั๋วงานอื่นลง DOM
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
    case "EVENT_CANCELLED": // K1.2h ▸ งาน/รอบถูกยกเลิก ◂
      return box(false, code, a, <>{title(t("checkin.eventCancelled"), false)}{sub(t("checkin.eventCancelledSub"))}</>);
    case "NOT_FOUND":
      return box(false, code, a, <>{title(t("checkin.notFound"), false)}{sub(t("checkin.notFoundSub"))}</>);
    default:
      // ชนิดบัตรที่จอรู้จากผลก่อนหน้าของรหัสนี้ · ไม่รู้ ⇒ ข้อความกลางที่จริงทั้งสองกรณี
      return box(false, "UNKNOWN_RESULT", a, <>{title(t("checkin.unknown"), false)}{sub(scan.knownMax === undefined ? t("checkin.unknownGeneric") : scan.knownMax > 1 ? t("checkin.unknownMulti") : t("checkin.unknownSingle"), true)}</>);
  }
}
