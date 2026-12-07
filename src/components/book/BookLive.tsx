"use client";
// components/book/BookLive.tsx — ตัวเกาะที่ว่างสดของหน้าสินค้า + ป้ายเขตเวลาเครื่องลูกค้า (RUN TRIPS W1.5b · ใบ ledger/trips-briefs/W1.5.md §1.3)
// เซิร์ฟเวอร์ render กล่องว่าง data-state="off" (ปิด JS ⇒ หน้าเหมือนก่อนใบนี้) · เปิด JS ⇒ ถาม endpoint สด (ลิงก์/ลายเซ็น/ข้อความทั้งหมดมาจาก prop)
// ลายเซ็นต่าง + รอบที่ดูยังจองได้ ⇒ รีเฟรช (≤ 1 ครั้งต่อช่วง · ฟอร์มที่ถูกแก้ ⇒ ปุ่มแทน) · รอบที่ดูใช้ไม่ได้แล้ว ⇒ ข้อความตามสภาพ + ลิงก์ทางเลือก (ไม่รีเฟรช)
// 🔴 นับเวลาด้วยตัวนับวินาทีของตัวเกาะ (ไม่อ่านนาฬิกา) · ไม่คิดวันของธุรกิจ · ไม่แสดงเวลาถือที่ · live region ตัวเดียว (book-live-note)
// O1 (r4): ไฟล์นี้ไม่ import next/navigation — router.refresh() อยู่ใน BookLiveRefresh ที่โหลดด้วย import() เมื่อต้องรีเฟรชครั้งแรกเท่านั้น
import { useEffect, useRef, useState, type ComponentType } from "react";
import { BOOK_LIVE_ERROR_STOP, BOOK_LIVE_IDLE_POLLS, BOOK_LIVE_MISMATCH_STOP, BOOK_LIVE_POLL_SEC, BOOK_LIVE_REFRESH_GAP_SEC, BOOK_LIVE_REVISIT_SEC, type BookLivePick } from "@/lib/platform/trips-public-core";

type Gone = "FULL" | "CLOSED" | "NOT_RUNNING" | "PAST";
export type BookLiveText = { updated: string; changed: string; refresh: string; alternatives: string; gone: Record<Gone, string>; switched: string; was: Record<Gone | "CHANGED", string> };
/** time = เวลาของรอบที่หน้าแสดง (ข้อความ live.switched) */
export type BookLiveProps = { href: string; sig: string; time: string; departAtMs: number | null; goneHrefs: Record<Gone, string>; text: BookLiveText };
type View = { state: "off" | "idle" | "changed" | "gone" | "paused"; note: string; pick: Gone | null };

const SEC = 1000;
const BTN = "inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold";
type Refresher = ComponentType<{ n: number }>;
let lazy: Promise<Refresher> | null = null;
/** ขอรีเฟรช: นับครั้ง + โหลดส่วนรีเฟรช (ครั้งเดียวต่อหน้า · โหลดไม่ได้ ⇒ ลองใหม่ครั้งถัดไป) */
function want(setN: (f: (x: number) => number) => void, setR: (f: () => Refresher) => void): void {
  setN((x) => x + 1);
  lazy ??= import("./BookLiveRefresh").then((m) => m.BookLiveRefresh);
  lazy.then(
    (R) => setR(() => R),
    () => void (lazy = null),
  );
}
const tokenOf = (href: string): string | null => new URL(href, "http://x").searchParams.get("t");
const goneOf = (pick: unknown): Gone => (pick === "FULL" || pick === "CLOSED" || pick === "NOT_RUNNING" ? pick : "PAST");

export function BookLive({ href, sig, time, goneHrefs, text }: BookLiveProps) {
  const [view, setView] = useState<View>({ state: "off", note: "", pick: null });
  const [n, setN] = useState(0);
  const [Refresh, setRefresh] = useState<Refresher | null>(null);
  const note = useRef<HTMLParagraphElement>(null);
  /** ตัวนับ (วินาทีของตัวเกาะ · รอบที่ถาม) — ไม่ใช่นาฬิกา */
  const c = useRef({ base: sig, sinceAsk: 0, sinceRefresh: BOOK_LIVE_REFRESH_GAP_SEC, idle: 0, errors: 0, limited: 0, mismatch: 0, afterRefresh: false, wait: 0, dirty: false, busy: false, done: false, gone: false, run: (manual: boolean) => void manual, from: null as { href: string; time: string } | null });

  useEffect(() => void (c.current.base = sig), [sig]);

  useEffect(() => {
    const k = c.current;
    setView((v) => (v.state === "off" ? { ...v, state: "idle" } : v));
    const show = (next: View) => setView(next);
    const switched = (f: { time: string }, s: keyof BookLiveText["was"]) => text.switched.replace("{from}", f.time).replace("{state}", text.was[s]).replace("{to}", time);
    // N5: คำขอที่ค้างตอนถอด/effect รันใหม่ ⇒ ยกเลิก และไม่แตะสถานะ/ไม่ refresh() (เช็ก aborted หลังทุก await)
    const ac = new AbortController();
    // manual = ปุ่ม "อัปเดตตัวเลข": ถามรอบที่ดูอยู่ก่อนเสมอ (R1) · ข้ามเงื่อนไขฟอร์มถูกแก้/ช่วงห่างรีเฟรช
    // T1 (r6): from = รอบที่ลูกค้าดูก่อนรีเฟรช — หลังรีเฟรชหน้าแสดงรอบอื่น ⇒ ถามสภาพรอบเดิมครั้งเดียวแล้วบอกชัด (live.switched · ไม่ย้ายเงียบ)
    const ask = async (manual = false, from: { href: string; time: string } | null = null) => {
      // r7 (C-15): บอกการสลับทันทีด้วยสภาพกลาง (was.CHANGED) ก่อนถาม · รอบเดิม FULL/CLOSED/NOT_RUNNING ⇒ ระบุสภาพ · 429/ผิดพลาด/ไม่ได้ถาม ⇒ ข้อความกลางคงอยู่ (ถามครั้งเดียว ไม่วน)
      if (from) show({ state: "idle", note: switched(from, "CHANGED"), pick: null });
      if (k.busy || k.done || k.wait > 0) return;
      k.busy = true;
      k.sinceAsk = 0;
      try {
        const askHref = from?.href ?? href; // ลิงก์สดจาก prop เท่านั้น (ของตอนนี้ หรือของรอบที่ดูก่อนรีเฟรช)
        const res = await fetch(askHref, { credentials: "omit", cache: "no-store", signal: ac.signal });
        const body: unknown = await res.json().catch(() => null);
        if (ac.signal.aborted) return;
        const b = body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
        if (res.status === 429) {
          // N4: 429 นับเป็นรอบ idle (แท็บที่ทิ้งไว้หยุดเสมอ) + ถอยห่าง 1·2·4·8·16 เท่าของรอบถาม (ไม่น้อยกว่า retryAfterSec)
          k.idle += 1;
          k.limited += 1;
          const after = typeof b.retryAfterSec === "number" && b.retryAfterSec > 0 ? Math.ceil(b.retryAfterSec) : 0;
          k.wait = Math.max(after, BOOK_LIVE_POLL_SEC * 2 ** Math.min(k.limited - 1, 4));
          return;
        }
        if (!res.ok || b.v !== 1 || typeof b.sig !== "string") throw new Error("live");
        if (from) return show({ state: "idle", note: switched(from, b.pick === "FULL" || b.pick === "CLOSED" || b.pick === "NOT_RUNNING" ? b.pick : "CHANGED"), pick: null });
        k.errors = 0;
        k.limited = 0;
        k.idle += 1;
        const fresh = b.sig !== k.base;
        if (k.afterRefresh) {
          k.afterRefresh = false;
          k.mismatch = fresh ? k.mismatch + 1 : 0;
          if (k.mismatch >= BOOK_LIVE_MISMATCH_STOP) {
            k.done = true;
            return show({ state: "paused", note: "", pick: null });
          }
        }
        // N6: ที่ว่างกลับมาเท่าที่หน้าแสดง ⇒ สภาพ changed กลับเป็นปกติ (ข้อความว่าง · ไม่ประกาศซ้ำ)
        if (!fresh) return setView((v) => (v.state === "changed" ? { state: "idle", note: "", pick: null } : v));
        const pick = (typeof b.pick === "string" ? b.pick : null) as BookLivePick | null;
        if (pick !== "OPEN" && pick !== "LOW") {
          const gone = goneOf(pick);
          k.done = k.gone = true;
          // R3 (r5): ปุ่มจองหลักของรอบที่ใช้ไม่ได้แล้ว ⇒ aria-disabled (การส่งถูกกันที่ block) · ตัวเลขเดิมคงไว้
          for (const b of document.querySelectorAll("[data-book-hold]")) b.setAttribute("aria-disabled", "true");
          return show({ state: "gone", note: text.gone[gone], pick: gone });
        }
        if (!manual && (k.dirty || k.sinceRefresh < BOOK_LIVE_REFRESH_GAP_SEC)) return show({ state: "changed", note: text.changed, pick: null });
        k.sinceRefresh = 0;
        k.afterRefresh = true;
        k.from = { href, time };
        want(setN, setRefresh);
        show({ state: "idle", note: text.updated, pick: null });
      } catch {
        if (ac.signal.aborted) return;
        k.errors += 1;
        if (k.errors >= BOOK_LIVE_ERROR_STOP) k.done = true;
      } finally {
        k.busy = false;
      }
    };
    const tick = () => {
      k.sinceAsk += 1;
      k.sinceRefresh += 1;
      if (k.wait > 0) k.wait -= 1;
      if (!document.hidden && k.sinceAsk >= BOOK_LIVE_POLL_SEC && k.idle < BOOK_LIVE_IDLE_POLLS) void ask();
    };
    k.run = (manual) => void ask(manual);
    const from = k.from;
    k.from = null;
    if (from && tokenOf(from.href) !== tokenOf(href)) void ask(false, from);
    // R2 (r5): หยุดเพราะผิดพลาดติดกัน ⇒ online/แท็บกลับมามองเห็น ล้างตัวนับแล้วถามใหม่ (ห่างครั้งก่อน ≥ รอบถาม · ซ่อนอยู่ ⇒ ไม่ถาม)
    const wake = (gap: number) => {
      if (document.hidden) return;
      if (k.errors >= BOOK_LIVE_ERROR_STOP) [k.errors, k.done, gap] = [0, false, BOOK_LIVE_POLL_SEC];
      if (k.sinceAsk >= gap) void ask();
    };
    const onVisible = () => wake(BOOK_LIVE_REVISIT_SEC);
    const onOnline = () => wake(Number.POSITIVE_INFINITY);
    const block = (e: Event) => void (k.gone && e.target instanceof Element && e.target.querySelector("[data-book-hold]") && (e.preventDefault(), e.stopPropagation()));
    const onShow = (e: PageTransitionEvent) => void (e.persisted && ask());
    const onActive = () => void (k.idle = 0);
    const inSelect = (e: Event) => e.target instanceof Element && e.target.closest("#book-select") !== null;
    const onEdit = (e: Event) => void (inSelect(e) && (k.dirty = true));
    const onSubmit = (e: Event) => void (inSelect(e) && (k.dirty = false));
    const timer = window.setInterval(tick, SEC);
    const subs: [EventTarget, string, EventListener][] = [[document, "visibilitychange", onVisible], [window, "pageshow", onShow as EventListener], [document, "input", onEdit], [document, "change", onEdit], [document, "submit", onSubmit], [window, "online", onOnline]];
    for (const a of ["pointerdown", "keydown", "scroll", "input"]) subs.push([window, a, onActive]);
    for (const [target, name, fn] of subs) target.addEventListener(name, fn, { passive: true });
    window.addEventListener("submit", block, true);
    return () => {
      ac.abort();
      window.removeEventListener("submit", block, true);
      window.clearInterval(timer);
      for (const [target, name, fn] of subs) target.removeEventListener(name, fn);
    };
  }, [href, text, time]);

  const update = () => {
    c.current.run(true);
    note.current?.focus(); // O3: ปุ่มจะหาย ⇒ โฟกัสไปกล่องสถานะ (ไม่ตกไป body)
  };
  return (
    <div data-testid="book-live" data-state={view.state} className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-2">
      <p ref={note} tabIndex={-1} data-testid="book-live-note" role="status" data-pick={view.pick ?? undefined} className="text-sm font-medium">
        {view.note}
      </p>
      {view.state === "changed" ? (
        <button data-testid="book-live-refresh" type="button" className={BTN} onClick={update}>
          {text.refresh}
        </button>
      ) : null}
      {view.state === "gone" && view.pick ? (
        <a data-testid="book-live-alternatives" href={goneHrefs[view.pick]} className={`${BTN} text-[color:var(--book-accent-ink,var(--color-accent))]`}>
          {text.alternatives}
        </a>
      ) : null}
      {Refresh ? <Refresh n={n} /> : null}
    </div>
  );
}

/** ป้าย "เครื่องของคุณใช้เวลา GMT…" — ส่วนต่างของเครื่อง ณ เวลาออกของรอบ (ms จาก prop) ต่างจากของร้าน ⇒ แสดง · คิดหลัง mount เท่านั้น (กันไฮเดรตไม่ตรง) */
export function BookTzDevice({ departAtMs, offsetMin, text }: { departAtMs: number | null; offsetMin: number; text: string }) {
  const [label, setLabel] = useState(null as string | null);
  useEffect(() => {
    if (departAtMs === null || !Number.isFinite(departAtMs)) return;
    const mine = -new Date(departAtMs).getTimezoneOffset();
    if (mine === offsetMin) return;
    const abs = Math.abs(mine);
    const mm = abs % 60;
    setLabel(text.replace("{offset}", `${mine < 0 ? "-" : "+"}${Math.floor(abs / 60)}${mm ? `:${String(mm).padStart(2, "0")}` : ""}`));
  }, [departAtMs, offsetMin, text]);
  return label ? (
    <span data-testid="book-tz-device" className="mt-1 block">
      {label}
    </span>
  ) : null;
}
