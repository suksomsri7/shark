"use client";
// TRIPS T1.5 รอบ b ▸ จอเช็กอินขึ้นเรือ (ภาพ 12b ก1–ก5 · สถานะ G1–G10) — จอเดียวใช้ทั้งไกด์ที่เปิดจากลิงก์ (actor=link) และพนักงานในแอป (actor=staff)
//   ข้อมูล/การส่งผ่าน transport (ลิงก์ = route /crew/<ร้าน>/api · พนักงาน = server action) · ผลทุกเหตุการณ์ตัดสินที่เซิร์ฟเวอร์ (บริการ a1)
//   ออฟไลน์ (ใบ §4 · M7): คิวในเครื่อง (IndexedDB) ส่งเมื่อ online + ทุก 30 วิ + ปุ่ม · ล้างคิวเฉพาะรายการที่ได้ผลจากเซิร์ฟเวอร์แล้ว · ลิงก์ใช้ไม่ได้/ปิดทริปแล้วคิวว่าง ⇒ ล้างฐานในเครื่อง
//   🔴 ไม่มีตัวเลขเงิน/เบอร์/เอกสาร/สุขภาพบนจอนี้ (ป้ายค้างชำระเป็น boolean) · ลิงก์ไกด์ไม่มีปุ่มยกเลิกเช็กอิน/ปิดทริป · ยกเลิกเช็กอิน = พนักงาน + ออนไลน์เท่านั้น
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useDepDates } from "../DepartureParts";
import OpsCamera from "./OpsCamera";
import { Center, G, ResIcon, Tag } from "./OpsParts";
import { deviceIdOf, newEventKey, openOpsStore, opsDbName, sha256Hex, sweepOpsStores, wipeOpsStore, type OpsStore, type QueueItem, type StoredMeta, type StoredRow } from "./ops-store";
import { useDialogFocus } from "./use-dialog-focus";

export type OpsRoster = Omit<StoredMeta, "expiresAt" | "savedAt"> & { rows: StoredRow[]; canUndo?: boolean; link?: { expiresAt: string } };
/** net = เครือข่ายล้ม (ไม่ได้คำตอบ) · status = รหัส HTTP ของคำตอบ (ลิงก์) หรือเทียบจากรหัสข้อผิดพลาด (พนักงาน) — มติรอบ 7 ข้อ 7 */
export type TFail = { ok: false; code: string; reason?: string | null; net?: boolean; status?: number; details?: Record<string, unknown> };
export type CheckinResultItem = { eventKey: string; result: string; reason?: string; bookingId?: string; checkedInPax?: number; checkinEpoch?: number; travelDate?: string };
export type OpsTransport = {
  actor: "link" | "staff";
  /** ส่วนกลางของชื่อฐานในเครื่อง (ร้านของลิงก์ / หน่วยของพนักงาน) */
  scope: string;
  /** รอบที่รู้ก่อนโหลด (พนักงาน) · ลิงก์ = จาก localStorage ของ selector */
  departureId: string | null;
  rememberDeparture?: (id: string) => void;
  maxBatch: number;
  roster(): Promise<{ ok: true; vm: OpsRoster } | TFail>;
  submit(events: Record<string, unknown>[]): Promise<{ ok: true; results: CheckinResultItem[]; departureClosed: string | null } | TFail>;
  undo?(i: { bookingId: string; paxCount: number; expectedCheckedInPax: number; eventKey: string; deviceId: string }): Promise<{ ok: true; checkedInPax: number; checkinEpoch: number } | TFail>;
  report(i: { incident?: string; equipment?: string }): Promise<{ ok: true } | TFail>;
  /** ลิงก์เต็มสำหรับปุ่ม "คัดลอกลิงก์ไปเปิดในเบราว์เซอร์" (G8) — มีเฉพาะตอนเพิ่งแลกโทเค็นในหน้านี้ */
  copyLink?: string | null;
};

type Denied = "EXPIRED" | "REVOKED" | "INVALID" | "CANCELLED" | "RATE" | "DRIVER" | "MULTI";
/** มติรอบ 7 ข้อ 2: คิวที่ยังไม่ถึงร้านตอนลิงก์ใช้ไม่ได้ — kept = คุกกี้หาย (เก็บคิว รอเปิดลิงก์เต็ม) · lost = ลิงก์ตายจริง (ลบแล้ว แจ้งร้าน) */
type Pending = { kind: "kept" | "lost"; items: { key: string; name: string; pax: number }[] };
type View = "home" | "list" | "finish";
type Sheet =
  | { kind: "book"; row: StoredRow; from: "scan" | "tap" }
  | { kind: "dup"; row: StoredRow }
  | { kind: "notThis"; date?: string }
  | { kind: "unreadable" }
  | { kind: "blocked"; code?: string }
  | { kind: "checking" }
  | null;
type Toast = { kind: "applied" | "queued" | "merged" | "error" | "undone" | "sent"; title: string; body?: string } | null;
type SyncNote = { eventKey: string; bookingId: string; code: "REJECTED" | "STALE_EPOCH" | "LATE_AFTER_CLOSE"; reason?: string };
const SYNC_MS = 30_000;
const VOUCHER_RE = /^[A-Za-z0-9-]{1,40}\.[A-Za-z0-9_-]{16}$/;
const BLOCKED = ["BOOKING_CANCELLED", "BOOKING_NOT_CONFIRMED", "BOOKING_ENDED", "REFUND_PENDING", "DEPARTURE_CANCELLED"];
const goneOf = (f: TFail): Denied | null => {
  if (f.code === "UNAUTHORIZED") return f.reason === "MULTI_LINK" ? "MULTI" : "INVALID";
  if (f.code === "FORBIDDEN" && f.reason === "DRIVER_CANNOT_CHECKIN") return "DRIVER";
  if (f.code === "LINK_GONE") return f.reason === "REVOKED" ? "REVOKED" : f.reason === "CANCELLED" ? "CANCELLED" : "EXPIRED";
  return null;
};
/** 4xx ทั้งก้อน (ไม่ใช่ 429) ⇒ ส่งซ้ำก็ไม่ผ่าน ⇒ หยุดลองเอง (มติรอบ 7 ข้อ 7) */
const clientErrOf = (f: TFail) => !f.net && typeof f.status === "number" && f.status >= 400 && f.status < 500 && f.status !== 429;

export default function OpsScreen({ transport, initial }: { transport: OpsTransport; initial?: OpsRoster | null }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const D = useDepDates();
  const T = (l: { th: string; en: string | null }) => (locale === "en" && l.en ? l.en : l.th);
  const isLink = transport.actor === "link";

  const [phase, setPhase] = useState<"loading" | "ready" | "noCache" | "denied">(initial ? "ready" : "loading");
  const [denied, setDenied] = useState<Denied | null>(null);
  const [meta, setMeta] = useState<StoredMeta | null>(initial ? metaOf(initial) : null);
  const [rows, setRows] = useState<StoredRow[]>(initial?.rows ?? []);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [online, setOnline] = useState(true);
  const [storageOk, setStorageOk] = useState<boolean | null>(null);
  const [canUndo, setCanUndo] = useState(initial?.canUndo === true);
  const [view, setView] = useState<View>("home");
  const [filter, setFilter] = useState<"all" | "waiting" | "in">("all");
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [pick, setPick] = useState<number>(0);
  const [other, setOther] = useState(false);
  const [camera, setCamera] = useState(false);
  const [camDenied, setCamDenied] = useState(false);
  const [toast, setToast] = useState<Toast>(null);
  const [notes, setNotes] = useState<SyncNote[]>([]);
  const [syncErr, setSyncErr] = useState(false);
  const [undoStale, setUndoStale] = useState<{ row: StoredRow; a: number } | null>(null);
  const [incident, setIncident] = useState("");
  const [equipment, setEquipment] = useState("");
  const [busy, setBusy] = useState(false);
  const [reportErr, setReportErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [srvErr, setSrvErr] = useState(false);
  const [halted, setHalted] = useState(false);
  const storeRef = useRef<OpsStore | null>(null);
  const queueRef = useRef<QueueItem[]>([]);
  const rowsRef = useRef<StoredRow[]>([]);
  const haltedRef = useRef(false);
  const flushing = useRef(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const camRef = useRef<HTMLDivElement>(null);
  const deviceId = useMemo(() => (typeof window === "undefined" ? "ssr" : deviceIdOf()), []);
  queueRef.current = queue;
  rowsRef.current = rows;
  haltedRef.current = halted;
  // มติรอบ 7 ข้อ 10: แผ่นล่าง = กล่องโต้ตอบ (โฟกัสเข้า · Esc ปิด เว้นระหว่างส่ง · คืนโฟกัส)
  useDialogFocus(sheetRef, sheet?.kind ?? null, () => setSheet(null), busy);
  useDialogFocus(camRef, camDenied, () => setCamDenied(false));

  const setQueueBoth = (next: QueueItem[]) => {
    queueRef.current = next;
    setQueue(next);
  };
  const wipeAll = useCallback(async (depId: string | null) => {
    const s = storeRef.current;
    storeRef.current = null;
    if (s) await s.wipe();
    else if (depId) await wipeOpsStore(opsDbName(transport.scope, depId));
  }, [transport.scope]);
  const deny = useCallback(async (d: Denied, depId: string | null) => {
    if (d !== "RATE" && d !== "DRIVER") {
      // อ่านคิว/รายชื่อในเครื่องก่อนตัดสิน (หน้าเพิ่งเปิด ⇒ ยังไม่ได้เปิดฐาน)
      let s = storeRef.current;
      let q0 = queueRef.current;
      let rows0 = rowsRef.current;
      if (!s && depId) {
        s = await openOpsStore(opsDbName(transport.scope, depId));
        if (s) {
          const l = await s.load().catch(() => null);
          if (l) {
            q0 = mergeQueue(q0, l.queue);
            if (!rows0.length) rows0 = l.rows;
          }
        }
      }
      const items = q0.map((i) => {
        const row = rows0.find((r) => r.bookingId === i.bookingId);
        return { key: i.eventKey, name: row?.bookerShort ?? row?.code ?? "", pax: i.paxCount };
      });
      if ((d === "INVALID" || d === "MULTI") && q0.length) {
        // คุกกี้หาย/ไม่รู้ว่าลิงก์ไหน ⇒ เก็บคิวไว้ (เปิดลิงก์เต็มจากร้านอีกครั้งแล้วส่งได้) · ลบเองได้
        storeRef.current = s;
        setRows(rows0);
        setQueueBoth(q0);
        setPending({ kind: "kept", items });
        haltedRef.current = true; // ไม่ส่งเองซ้ำ (จะได้ 401 เดิม) จนเปิดลิงก์เต็มใหม่
        setHalted(true);
      } else {
        setPending(items.length ? { kind: "lost", items } : null);
        storeRef.current = null;
        if (s) await s.wipe();
        else if (depId) await wipeOpsStore(opsDbName(transport.scope, depId));
        setRows([]);
        setQueueBoth([]);
      }
    }
    setDenied(d);
    setPhase("denied");
  }, [transport.scope]);
  const dropKept = async () => {
    await wipeAll(meta?.departure.id ?? transport.departureId);
    setRows([]);
    setQueueBoth([]);
    setPending(null);
  };

  // ── โหลดครั้งแรก: ออนไลน์ ⇒ รายชื่อสด (+ เก็บในเครื่องเมื่อ X18 เปิด) · ไม่มีสัญญาณ ⇒ ของในเครื่อง ──
  const applyRoster = useCallback(async (vm: OpsRoster) => {
    const m = metaOf(vm);
    setMeta(m);
    setCanUndo(vm.canUndo === true);
    transport.rememberDeparture?.(vm.departure.id);
    let s = storeRef.current;
    let localRows: StoredRow[] = [];
    if (!s) {
      s = await openOpsStore(opsDbName(transport.scope, vm.departure.id));
      storeRef.current = s;
      setStorageOk(s !== null);
      if (s) {
        const local = await s.load();
        localRows = local.rows;
        setQueueBoth(mergeQueue(queueRef.current, local.queue));
      }
    }
    // มติรอบ 7 ข้อ 5: ร้านปิดแล้ว (รายชื่อจากเซิร์ฟเวอร์ว่าง) + คิวไม่ว่าง ⇒ คงรายชื่อเดิม ไม่เขียนรายชื่อว่างทับของในเครื่อง
    const keepLocal = !!vm.departure.closedAt && vm.rows.length === 0 && queueRef.current.length > 0;
    const nextRows = keepLocal ? (rowsRef.current.length ? rowsRef.current : localRows) : vm.rows;
    rowsRef.current = nextRows;
    setRows(nextRows);
    if (s) {
      if (vm.offlineCheckin && !(vm.departure.closedAt && queueRef.current.length === 0)) await s.saveRoster(m, nextRows).catch(() => undefined);
      else if (queueRef.current.length === 0) {
        await s.wipe();
        storeRef.current = null;
      }
    }
  }, [transport]);

  const load = useCallback(async () => {
    let r: Awaited<ReturnType<OpsTransport["roster"]>>;
    try {
      r = await transport.roster();
    } catch {
      r = { ok: false, code: "NET", net: true };
    }
    if (r.ok) {
      await applyRoster(r.vm);
      setOnline(true);
      setSrvErr(false);
      setPhase("ready");
      return true;
    }
    const gone = goneOf(r);
    if (gone) {
      await deny(gone, transport.departureId);
      return false;
    }
    if (r.code === "RATE_LIMITED") {
      await deny("RATE", null);
      return false;
    }
    // มติรอบ 7 ข้อ 7: เครือข่ายล้ม = ไม่มีสัญญาณ · เซิร์ฟเวอร์ตอบผิดพลาด = ข้อความผิดพลาด (ไม่ใช่ "ไม่มีสัญญาณ") — ทั้งคู่ใช้ของในเครื่องได้
    if (r.net) setOnline(false);
    else setSrvErr(true);
    const dep = transport.departureId;
    if (!dep) {
      setPhase("noCache");
      return false;
    }
    const s = await openOpsStore(opsDbName(transport.scope, dep));
    setStorageOk(s !== null);
    const local = s ? await s.load() : null;
    if (!s || !local?.meta) {
      setPhase("noCache");
      return false;
    }
    if (local.meta.expiresAt && local.meta.expiresAt < new Date().toISOString()) {
      storeRef.current = s;
      await deny("EXPIRED", dep);
      return false;
    }
    storeRef.current = s;
    setMeta(local.meta);
    setRows(local.rows);
    setQueueBoth(local.queue);
    setPhase("ready");
    return false;
  }, [transport, applyRoster, deny]);

  // ── ส่งคิว ──
  /** auto = ส่งเอง (ทุก 30 วิ/กลับมาออนไลน์) — หยุดเมื่อถูกปฏิเสธทั้งก้อน (4xx) จนผู้ใช้กดส่งเอง */
  const flush = useCallback(async (auto = false): Promise<{ results: CheckinResultItem[] } | null> => {
    if (flushing.current || queueRef.current.length === 0 || (auto && haltedRef.current)) return null;
    flushing.current = true;
    try {
      const batch = queueRef.current.slice(0, transport.maxBatch);
      let r: Awaited<ReturnType<OpsTransport["submit"]>>;
      try {
        r = await transport.submit(batch.map((i) => ({ eventKey: i.eventKey, bookingId: i.bookingId, paxCount: i.paxCount, deviceId: i.deviceId, epoch: i.epoch, deviceAt: i.deviceAt })));
      } catch {
        r = { ok: false, code: "NET", net: true };
      }
      if (!r.ok) {
        const gone = goneOf(r);
        if (gone) {
          await deny(gone, meta?.departure.id ?? transport.departureId);
          return null;
        }
        if (r.net) setOnline(false);
        else if (clientErrOf(r)) {
          haltedRef.current = true;
          setHalted(true);
        } else setSrvErr(true);
        setSyncErr(true);
        return null;
      }
      setOnline(true);
      setSyncErr(false);
      setSrvErr(false);
      haltedRef.current = false;
      setHalted(false);
      const got = new Set(r.results.map((x) => x.eventKey));
      const byKey = new Map(batch.map((i) => [i.eventKey, i]));
      const newNotes: SyncNote[] = [];
      setRows((prev) => {
        const next = prev.map((row) => ({ ...row }));
        const idx = new Map(next.map((row, i) => [row.bookingId, i]));
        for (const res of r.results) {
          const it = byKey.get(res.eventKey);
          const bid = res.bookingId ?? it?.bookingId;
          if (bid && typeof res.checkedInPax === "number" && idx.has(bid)) {
            const row = next[idx.get(bid) as number];
            row.checkedInPax = res.checkedInPax;
            if (typeof res.checkinEpoch === "number") row.checkinEpoch = res.checkinEpoch;
          }
          if (res.result === "REJECTED" && it) newNotes.push({ eventKey: res.eventKey, bookingId: it.bookingId, code: res.reason === "STALE_EPOCH" ? "STALE_EPOCH" : "REJECTED", reason: res.reason });
          if (res.result === "LATE_AFTER_CLOSE" && it) newNotes.push({ eventKey: res.eventKey, bookingId: it.bookingId, code: "LATE_AFTER_CLOSE" });
        }
        return next;
      });
      if (newNotes.length) setNotes((n) => [...n, ...newNotes]);
      const rest = queueRef.current.filter((i) => !got.has(i.eventKey));
      setQueueBoth(rest);
      await storeRef.current?.dropQueue([...got]).catch(() => undefined);
      if (r.departureClosed) setMeta((m) => (m ? { ...m, departure: { ...m.departure, closedAt: r.departureClosed } } : m));
      // M7: ปิดแล้ว + คิวว่าง ⇒ ลบรายชื่อในเครื่อง
      if (r.departureClosed && rest.length === 0 && storeRef.current) {
        await storeRef.current.wipe();
        storeRef.current = null;
      }
      return { results: r.results };
    } finally {
      flushing.current = false;
    }
  }, [transport, deny, meta]);

  useEffect(() => {
    // มติรอบ 7 ข้อ 6: กวาดฐานในเครื่องที่ลิงก์หมดอายุ/เก่ากว่า 7 วัน (ข้ามฐานของรอบที่เปิดอยู่)
    void sweepOpsStores(new Date(), transport.departureId ? [opsDbName(transport.scope, transport.departureId)] : []).catch(() => 0);
    if (!initial) void load();
    else void applyRoster(initial);
    const on = () => {
      setOnline(true);
      void flush(true);
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    if (typeof navigator !== "undefined" && navigator.onLine === false) setOnline(false);
    const iv = window.setInterval(() => {
      if (navigator.onLine !== false) void flush(true);
    }, SYNC_MS);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.clearInterval(iv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!toast) return;
    const h = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(h);
  }, [toast]);

  // ── ค่าที่แสดง ──
  const queuedOf = (bid: string) => queue.filter((i) => i.bookingId === bid).reduce((m, i) => Math.max(m, i.paxCount), 0);
  const effOf = (r: StoredRow) => Math.min(r.seats, Math.max(r.checkedInPax, queuedOf(r.bookingId)));
  const totalSeats = rows.reduce((s, r) => s + r.seats, 0);
  const totalIn = rows.reduce((s, r) => s + effOf(r), 0);
  const arrived = rows.filter((r) => effOf(r) > 0).length;
  const closedAt = meta?.departure.closedAt ?? null;
  const offlineAllowed = meta?.offlineCheckin === true && storageOk !== false;
  // พนักงาน: canUndo = มีสิทธิ์ trips.ops.checkin (ตัวโหลด) — ไม่มี ⇒ ดูอย่างเดียว
  const canCheckin = !closedAt && (online || offlineAllowed) && (isLink || canUndo);
  const lateCount = closedAt ? queue.length : 0;
  const nameOf = (r: StoredRow) => r.bookerShort ?? t("ops.noName");
  const paxText = (r: StoredRow) => r.paxTypes.map((p) => `${p.qty} ${T(p.label)}`).join(" ");
  const pickupText = (r: StoredRow) => (r.pickup ? `${r.pickup.place} ${r.pickup.time}` : t("ops.selfArrive"));
  const sorted = useMemo(() => {
    const list = [...rows];
    list.sort((a, b) => {
      const wa = effOf(a) >= a.seats ? 1 : 0;
      const wb = effOf(b) >= b.seats ? 1 : 0;
      if (wa !== wb) return wa - wb;
      const ta = a.pickup?.time ?? "99:99";
      const tb = b.pickup?.time ?? "99:99";
      return ta === tb ? (a.bookerShort ?? a.code).localeCompare(b.bookerShort ?? b.code) : ta.localeCompare(tb);
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, queue]);
  const qn = q.trim().toLowerCase();
  const shown = sorted.filter((r) => (filter === "waiting" ? effOf(r) < r.seats : filter === "in" ? effOf(r) > 0 : true) && (!qn || (r.bookerShort ?? "").toLowerCase().includes(qn) || r.code.toLowerCase().includes(qn)));
  const queuedIds = new Set(queue.map((i) => i.bookingId));

  // ── เช็กอิน ──
  const doCheckin = async (row: StoredRow, n: number) => {
    if (!canCheckin || busy) return;
    setBusy(true);
    const item: QueueItem = { eventKey: newEventKey(deviceId), bookingId: row.bookingId, paxCount: n, deviceId, epoch: row.checkinEpoch, deviceAt: new Date().toISOString() };
    const next = [...queueRef.current, item];
    setQueueBoth(next);
    await storeRef.current?.putQueue([item]).catch(() => undefined);
    setSheet(null);
    setOther(false);
    const r = online ? await flush() : null;
    const res = r?.results.find((x) => x.eventKey === item.eventKey);
    if (!res) setToast({ kind: "queued", title: t("ops.toast.queued", { name: nameOf(row), n }), body: t("ops.toast.queuedBody") });
    else if (res.result === "APPLIED") setToast({ kind: "applied", title: t("ops.toast.applied", { name: nameOf(row), n: res.checkedInPax ?? n }) });
    else if ((res.result === "NO_EFFECT" || res.result === "DUPLICATE") && (res.checkedInPax ?? 0) >= n) setToast({ kind: "merged", title: t("ops.toast.merged", { name: nameOf(row), n: res.checkedInPax ?? n }), body: t("ops.toast.mergedBody", { a: res.checkedInPax ?? n, b: row.seats }) });
    else if (res.result === "LATE_AFTER_CLOSE") setToast({ kind: "queued", title: t("ops.toast.queued", { name: nameOf(row), n }), body: t("ops.reasons.DEPARTURE_CLOSED") });
    else setToast({ kind: "error", title: t("ops.sync.notCounted"), body: res.reason ? reasonText(res.reason) : undefined });
    setBusy(false);
  };
  const reasonText = (r: string) => (["WRONG_DEPARTURE", "NOT_THIS_TRIP", "BOOKING_NOT_FOUND", "INVALID_QR", "QR_NOT_SUPPORTED", "BOOKING_CANCELLED", "BOOKING_NOT_CONFIRMED", "BOOKING_ENDED", "REFUND_PENDING", "DEPARTURE_CANCELLED", "STALE_EPOCH", "BAD_EPOCH", "NOT_HIGHER", "DEPARTURE_CLOSED"].includes(r) ? t(`ops.reasons.${r}`) : t("ops.toast.error"));
  const doUndo = async (row: StoredRow, n: number) => {
    if (!transport.undo || !online || busy) return;
    setBusy(true);
    try {
      if (queueRef.current.some((i) => i.bookingId === row.bookingId)) await flush();
      const cur = rows.find((r) => r.bookingId === row.bookingId) ?? row;
      const r = await transport.undo({ bookingId: row.bookingId, paxCount: n, expectedCheckedInPax: cur.checkedInPax, eventKey: newEventKey(deviceId), deviceId });
      if (r.ok) {
        setRows((prev) => prev.map((x) => (x.bookingId === row.bookingId ? { ...x, checkedInPax: r.checkedInPax, checkinEpoch: r.checkinEpoch } : x)));
        setSheet(null);
        setToast({ kind: "undone", title: t("ops.toast.undone", { name: nameOf(row), n: r.checkedInPax }) });
      } else if (r.code === "STALE") {
        const a = Number(r.details?.checkedInPax ?? row.checkedInPax);
        setRows((prev) => prev.map((x) => (x.bookingId === row.bookingId ? { ...x, checkedInPax: a, checkinEpoch: Number(r.details?.checkinEpoch ?? x.checkinEpoch) } : x)));
        setSheet(null);
        setUndoStale({ row, a });
      } else if (r.net) {
        setOnline(false);
        setToast({ kind: "error", title: t("ops.undoOffline") });
      } else setToast({ kind: "error", title: t("ops.toast.error"), body: r.reason ? reasonText(r.reason) : undefined });
    } catch {
      setToast({ kind: "error", title: t("ops.undoOffline") });
    } finally {
      setBusy(false);
    }
  };
  const openRow = (row: StoredRow, from: "scan" | "tap") => {
    const e = effOf(row);
    if (from === "scan" && e >= row.seats) {
      setSheet({ kind: "dup", row });
      return;
    }
    setPick(e >= row.seats ? (canUndo && !isLink ? 0 : e) : row.seats); // ภาพ ก4b: ค่าเริ่มของยกเลิก = 0 (ไม่มา)
    setOther(false);
    setSheet({ kind: "book", row, from });
  };
  const onScan = async (text: string) => {
    setCamera(false);
    const dg = await sha256Hex(text);
    const hit = dg ? rows.find((r) => r.voucherDigest === dg) : undefined;
    if (hit) return openRow(hit, "scan");
    if (!online || closedAt) return setSheet(VOUCHER_RE.test(text) ? { kind: "notThis" } : { kind: "unreadable" });
    setSheet({ kind: "checking" });
    try {
      const r = await transport.submit([{ eventKey: newEventKey(deviceId), qr: text.slice(0, 80), paxCount: 0, deviceId, epoch: 0, deviceAt: new Date().toISOString() }]);
      if (!r.ok) {
        const gone = goneOf(r);
        if (gone) return void (await deny(gone, meta?.departure.id ?? null));
        if (!r.net) {
          // มติรอบ 7 ข้อ 7: เซิร์ฟเวอร์ตอบผิดพลาด ≠ ไม่ใช่รอบนี้/ไม่มีสัญญาณ
          setSheet(null);
          return setToast({ kind: "error", title: t("ops.toast.error"), body: t("ops.net.error") });
        }
        setOnline(false);
        return setSheet(VOUCHER_RE.test(text) ? { kind: "notThis" } : { kind: "unreadable" });
      }
      const res = r.results[0];
      const reason = res?.reason ?? "";
      if (reason === "INVALID_QR" || reason === "QR_NOT_SUPPORTED") return setSheet({ kind: "unreadable" });
      if (BLOCKED.includes(reason)) return setSheet({ kind: "blocked", code: reason });
      if (res && (res.result === "NO_EFFECT" || res.result === "APPLIED" || res.result === "DUPLICATE") && res.bookingId) {
        await load();
        return setSheet(null);
      }
      return setSheet({ kind: "notThis", date: res?.travelDate });
    } catch {
      setOnline(false);
      setSheet(VOUCHER_RE.test(text) ? { kind: "notThis" } : { kind: "unreadable" });
    }
  };
  const sendReport = async () => {
    if (busy) return;
    setBusy(true);
    setReportErr(null);
    try {
      const r = await transport.report({ ...(incident.trim() ? { incident } : {}), ...(equipment.trim() ? { equipment } : {}) });
      if (r.ok) {
        setToast({ kind: "sent", title: t("ops.toast.sent"), body: t("ops.finish.afterSubmit") });
        setView("home");
      } else if (r.net) setReportErr(t("ops.finish.offline"));
      else {
        const gone = goneOf(r);
        if (gone) return void (await deny(gone, meta?.departure.id ?? null));
        setReportErr(r.reason && ["NOTE_HAS_CONTACT", "NOTE_TOO_LONG", "LINK_QUOTA"].includes(r.reason) ? t(`ops.errors.${r.reason}`) : t("ops.toast.error"));
      }
    } catch {
      setReportErr(t("ops.finish.offline"));
    } finally {
      setBusy(false);
    }
  };
  const copyLink = async () => {
    if (!transport.copyLink) return;
    try {
      await navigator.clipboard.writeText(transport.copyLink);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  // ═══════════════ แสดงผล ═══════════════
  const actor = isLink ? "link" : "staff";
  if (phase === "loading")
    return (
      <div data-testid="trips-ops" data-actor={actor} data-phase="loading" className={G.page}>
        <p role="status" className="p-6 text-center text-[color:var(--color-ink-soft)]">
          {t("ops.loading")}
        </p>
      </div>
    );
  if (phase === "denied" && denied) {
    const key = denied.toLowerCase();
    const pendingView = pending?.items.length ? (
      <div data-testid={pending.kind === "kept" ? "trips-ops-kept-queue" : "trips-ops-lost-queue"} data-n={pending.items.length} className="flex w-full flex-col gap-2.5 text-left">
        <div role="alert" className={pending.kind === "kept" ? G.note : G.noteDanger}>
          <b className="block">{pending.kind === "kept" ? t("ops.pending.keptTitle", { n: pending.items.length }) : t("ops.pending.lostTitle", { n: pending.items.length })}</b>
          {pending.kind === "kept" ? t("ops.pending.keptBody") : t("ops.pending.lostBody")}
        </div>
        <ul className="flex flex-col overflow-hidden rounded-[14px] border-2 border-[color:var(--color-ink)]">
          {pending.items.map((i) => (
            <li key={i.key} className="flex items-center gap-2.5 border-b border-[color:var(--color-line)] px-3 py-2.5 text-base last:border-b-0">
              <b className="min-w-0 flex-1 [overflow-wrap:anywhere]">{i.name || t("ops.noName")}</b>
              <span>{t("ops.people", { n: i.pax })}</span>
            </li>
          ))}
        </ul>
        {pending.kind === "kept" ? (
          <button type="button" data-testid="trips-ops-kept-drop" className={G.btnSm} onClick={() => void dropKept()}>
            {t("ops.pending.drop")}
          </button>
        ) : null}
      </div>
    ) : null;
    return (
      <div data-testid="trips-ops" data-actor={actor} className={G.page}>
        <Center testid="trips-ops-denied" code={denied} icon={denied === "EXPIRED" ? "◷" : denied === "INVALID" || denied === "RATE" || denied === "MULTI" || denied === "DRIVER" ? "!" : "✕"} danger={denied === "REVOKED" || denied === "CANCELLED"} title={t(`ops.denied.${key}`)} body={pending?.kind === "lost" && (denied === "REVOKED" || denied === "EXPIRED" || denied === "CANCELLED") ? t("ops.pending.wipedBody") : t(`ops.denied.${key}Body`)}>
          {pendingView}
          {denied === "RATE" ? (
            <button type="button" className={G.btn} onClick={() => window.location.reload()}>
              {t("ops.denied.reload")}
            </button>
          ) : isLink ? (
            <button type="button" className={G.btn} onClick={() => window.close()}>
              {t("ops.denied.closePage")}
            </button>
          ) : null}
        </Center>
      </div>
    );
  }
  if (phase === "noCache" || !meta)
    return (
      <div data-testid="trips-ops" data-actor={actor} className={G.page}>
        <NetBar state={srvErr ? "error" : "offline"} text={srvErr ? t("ops.net.error") : t("ops.net.offline")} queued={0} />
        <Center testid={srvErr ? "trips-ops-error" : "trips-ops-no-cache"} icon={srvErr ? "!" : "↓"} title={srvErr ? t("ops.loadError.title") : t("ops.noCache.title")} body={srvErr ? t("ops.loadError.body") : t("ops.noCache.body")}>
          <button type="button" className={G.btnPri} onClick={() => void load()}>
            {t("ops.denied.reload")}
          </button>
        </Center>
      </div>
    );

  const dep = meta.departure;
  const when = t("ops.when", { date: D.short(dep.localDate), time: dep.timeText });
  const netState = closedAt && queue.length ? "late" : online && srvErr ? "error" : online ? "online" : "offline";
  const netText = closedAt && queue.length ? t("ops.net.late", { n: queue.length }) : online && srvErr ? t("ops.net.error") : online ? (queue.length ? t("ops.net.queued", { n: queue.length }) : t("ops.net.online")) : !offlineAllowed ? t("ops.net.offlineOff") : queue.length ? t("ops.net.offlineQueued", { n: queue.length }) : t("ops.net.offline");
  const net = <NetBar state={netState} text={netText} queued={queue.length} action={online && queue.length && !closedAt ? () => void flush() : undefined} actionText={t("ops.net.sendNow")} />;
  const head = (small: string, title: string, sub?: string) => (
    <div data-testid="trips-ops-head" className={G.hd}>
      <small className={G.hdSmall}>{small}</small>
      <h1 className={G.hdTitle}>{title}</h1>
      {sub ? <div className={G.hdWhen}>{sub}</div> : null}
    </div>
  );
  const syncBlock = (
    <>
      {notes.length ? (
        <div data-testid="trips-ops-sync-result" className="flex flex-col gap-2.5">
          <div className="flex flex-col overflow-hidden rounded-[14px] border-2 border-[color:var(--color-ink)]">
            {notes.map((n) => {
              const row = rows.find((r) => r.bookingId === n.bookingId);
              return (
                <div key={n.eventKey} data-code={n.code} className="flex flex-col gap-1 border-b border-[color:var(--color-line)] px-3 py-2.5 last:border-b-0">
                  <div className="flex items-center justify-between gap-2">
                    <b>{row ? nameOf(row) : t("ops.noName")}</b>
                    <Tag kind="danger">{n.code === "LATE_AFTER_CLOSE" ? t("ops.tag.late") : t("ops.sync.notCounted")}</Tag>
                  </div>
                  <span className="text-[15px] text-[color:var(--color-ink-soft)]">{n.code === "STALE_EPOCH" ? t("ops.sync.staleEpoch") : n.code === "LATE_AFTER_CLOSE" ? t("ops.reasons.DEPARTURE_CLOSED") : n.reason && n.reason !== "STALE_EPOCH" ? reasonText(n.reason) : t("ops.sync.rejected")}</span>
                </div>
              );
            })}
          </div>
          <button type="button" className={G.btn} onClick={() => setNotes([])}>
            {t("ops.sync.ack")}
          </button>
        </div>
      ) : null}
      {syncErr && queue.length ? (
        <div data-testid="trips-ops-sync-error" data-halt={halted ? "true" : "false"} className="flex flex-col gap-2.5">
          <div role="alert" className="rounded-[14px] bg-[color:var(--color-danger)] px-3.5 py-3 font-bold text-[color:var(--color-surface)]">
            {halted ? t("ops.sync.halted", { n: queue.length }) : t("ops.sync.failed", { n: queue.length })}
            <small className="block font-normal">{halted ? t("ops.sync.haltedBody") : online && !srvErr ? t("ops.sync.failedBody") : srvErr ? t("ops.sync.errorBody") : t("ops.sync.failedBody")}</small>
          </div>
          <button type="button" className={G.btn} onClick={() => void flush()}>
            {t("ops.sync.retryNow")}
          </button>
        </div>
      ) : null}
    </>
  );

  // ── หลังร้านปิด (ก5b) ──
  if (closedAt) {
    return (
      <div data-testid="trips-ops" data-actor={actor} className={G.page}>
        <div data-testid="trips-ops-closed" className="flex flex-1 flex-col">
          {head(`${D.short(dep.localDate)} · ${T(dep.title)}`, t("ops.closed.title"), t("ops.closed.at"))}
          {net}
          <div className={G.body}>
            {syncBlock}
            {queue.length ? (
              <>
                <div className={G.note}>
                  <b className="block">{t("ops.closed.pending")}</b>
                  {t("ops.closed.pendingBody")}
                </div>
                <div data-testid="trips-ops-late-queue" className="flex flex-col overflow-hidden rounded-[14px] border-2 border-[color:var(--color-ink)]">
                  {queue.map((i) => {
                    const row = rows.find((r) => r.bookingId === i.bookingId);
                    return (
                      <div key={i.eventKey} className="flex items-center gap-2.5 border-b border-[color:var(--color-line)] px-3 py-2.5 text-base last:border-b-0">
                        <b className="min-w-0 flex-1 [overflow-wrap:anywhere]">{row ? nameOf(row) : t("ops.noName")}</b>
                        <span>{t("ops.people", { n: i.paxCount })}</span>
                        <Tag kind="muted" testid="trips-ops-tag-late">
                          {t("ops.tag.late")}
                        </Tag>
                      </div>
                    );
                  })}
                </div>
                <button type="button" data-testid="trips-ops-send-late" className={G.btnPri} disabled={!online || busy} onClick={() => void flush()}>
                  {t("ops.closed.sendNow")}
                </button>
              </>
            ) : null}
            {/* มติรอบ 7 ข้อ 5: รายชื่อจากร้านว่างหลังปิด ⇒ ไม่แสดง "0 จาก 0" */}
            <div data-testid="trips-ops-closed-summary" data-empty={rows.length ? "false" : "true"} className={`${G.count} !border`}>
              <span className="text-base font-bold">{rows.length ? t("ops.closed.summary") : t("ops.closed.title")}</span>
              {rows.length ? (
                <span className="text-[34px] font-bold leading-none tabular-nums">
                  {totalIn} <small className="text-[22px] text-[color:var(--color-ink-soft)]">{t("ops.count.of", { b: totalSeats })}</small>
                </span>
              ) : (
                <span className="text-[15px] text-[color:var(--color-ink-soft)]">{t("ops.closed.doneBody")}</span>
              )}
              <div className="flex flex-wrap justify-between gap-2 text-[15px] text-[color:var(--color-ink-soft)]">
                {rows.length ? <span>{t("ops.closed.noShow", { n: Math.max(0, totalSeats - totalIn) })}</span> : null}
                {meta.expiresAt ? <span>{t("ops.closed.expires", { time: fmtLocal(meta.expiresAt) })}</span> : null}
              </div>
            </div>
            <p className={G.hint}>{queue.length ? t("ops.closed.wipeHint") : t("ops.closed.wiped")}</p>
          </div>
        </div>
      </div>
    );
  }

  const scanBtn = (cls: string) => (
    <button type="button" data-testid="trips-ops-scan" className={cls} disabled={!canCheckin} onClick={() => setCamera(true)}>
      <span aria-hidden className="relative h-[26px] w-[26px] flex-none rounded border-[3px] border-current after:absolute after:inset-[5px] after:bg-current" />
      {t("ops.scan")}
    </button>
  );
  const rowView = (r: StoredRow) => {
    const e = effOf(r);
    const full = e >= r.seats;
    return (
      <div key={r.bookingId} data-testid="trips-ops-row" data-booking={r.code} data-checked={e} data-seats={r.seats} className="flex min-h-[76px] items-center gap-3 border-b border-[color:var(--color-line)] py-3">
        <div className="min-w-0 flex-1">
          <b className="block text-lg leading-[1.3] [overflow-wrap:anywhere]">{nameOf(r)}</b>
          <span className="text-[15px] text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
            {paxText(r)} · {pickupText(r)}
          </span>
          {r.docsIncomplete || (r.unpaid && true) || e > 0 || queuedIds.has(r.bookingId) ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {r.docsIncomplete ? (
                <Tag kind="danger" testid="trips-ops-tag-docs">
                  {t("ops.tag.docs")}
                </Tag>
              ) : null}
              {r.unpaid ? (
                <Tag kind="danger" testid="trips-ops-tag-due">
                  {t("ops.tag.due")}
                </Tag>
              ) : null}
              {e > 0 ? (
                <Tag kind={full ? "fill" : "ink"} testid="trips-ops-tag-in">
                  {t("ops.tag.in", { a: e, b: r.seats })}
                </Tag>
              ) : null}
              {queuedIds.has(r.bookingId) ? (
                <Tag kind="muted" testid="trips-ops-tag-queued">
                  {t("ops.tag.queued")}
                </Tag>
              ) : null}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          data-testid="trips-ops-checkin"
          aria-label={`${t("ops.checkin")} ${nameOf(r)}`}
          disabled={!canCheckin && !(full && canUndo && online)}
          onClick={() => openRow(r, "tap")}
          className={`flex min-h-14 w-16 flex-none flex-col items-center justify-center rounded-[14px] border-2 border-[color:var(--color-ink)] text-center text-sm font-bold leading-tight disabled:border-[color:var(--color-line)] disabled:text-[color:var(--color-muted)] ${full ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : e > 0 ? "shadow-[inset_0_-14px_0_var(--color-line)]" : ""}`}
        >
          {full ? (
            <>
              <b className="text-xl">✓</b>
              {t("ops.people", { n: e })}
            </>
          ) : e > 0 ? (
            <>
              <b>
                {e}/{r.seats}
              </b>
              {t("ops.add")}
            </>
          ) : (
            t("ops.checkin")
          )}
        </button>
      </div>
    );
  };

  // ── แผ่นล่าง ──
  const sheetView = () => {
    if (!sheet) return null;
    if (sheet.kind === "checking")
      return (
        <div className={G.sheetDim}>
          <div ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("ops.res.checking")} className={G.sheet}>
            <p role="status">{t("ops.res.checking")}</p>
          </div>
        </div>
      );
    if (sheet.kind === "book") {
      const r = rows.find((x) => x.bookingId === sheet.row.bookingId) ?? sheet.row;
      const e = effOf(r);
      const undoMode = e >= r.seats && !isLink && canUndo;
      const linkFull = e >= r.seats && isLink;
      const opts = undoMode ? Array.from({ length: e }, (_, i) => i) : Array.from({ length: Math.max(0, r.seats - e) }, (_, i) => e + 1 + i);
      const four = opts.length > 4 ? [...opts.slice(0, 3), opts[opts.length - 1] as number] : opts;
      return (
        <div className={G.sheetDim} onClick={(ev) => ev.target === ev.currentTarget && setSheet(null)}>
          <div data-testid={sheet.from === "scan" ? "trips-ops-result" : "trips-ops-booking"} data-result={sheet.from === "scan" ? "ok" : undefined} ref={sheetRef} tabIndex={-1} className={G.sheet} role="dialog" aria-modal="true" aria-label={nameOf(r)}>
            <div className="flex items-start gap-3">
              <ResIcon kind={e > 0 ? (e >= r.seats ? "ok" : "outline") : sheet.from === "scan" ? "ok" : "outline"}>{e >= r.seats || sheet.from === "scan" ? "✓" : r.seats}</ResIcon>
              <div className="min-w-0">
                <h2 className={G.h2}>{linkFull ? `${nameOf(r)} · ${t("ops.tag.in", { a: e, b: r.seats })}` : nameOf(r)}</h2>
                <span className={G.m}>
                  {r.code} · {e > 0 ? t("ops.tag.in", { a: e, b: r.seats }) : `${paxText(r)} · ${pickupText(r)}`}
                </span>
              </div>
            </div>
            {r.docsIncomplete || r.unpaid ? (
              <div className="flex flex-wrap gap-1.5">
                {r.docsIncomplete ? <Tag kind="danger">{t("ops.tag.docsAsk")}</Tag> : null}
                {r.unpaid ? <Tag kind="danger">{t("ops.tag.due")}</Tag> : null}
              </div>
            ) : null}
            {linkFull ? (
              <>
                <p className={G.m}>{t("ops.linkCannotLower")}</p>
                <div data-testid="trips-ops-ask-shop" className={G.note}>
                  <b className="block">{t("ops.askShop")}</b>
                  {t("ops.askShopHint")}
                </div>
                <button type="button" className={G.btnSm} onClick={() => setSheet(null)}>
                  {t("ops.close")}
                </button>
              </>
            ) : (
              <>
                <div>
                  <div className={G.fl}>
                    {undoMode ? t("ops.pax.fixTitle") : t("ops.pax.title")} <span className={G.flSpan}>{undoMode ? t("ops.pax.now", { n: e }) : t("ops.pax.booked", { n: r.seats })}</span>
                  </div>
                  {other ? (
                    <label className="flex flex-col gap-1">
                      <span className="sr-only">{t("ops.pax.otherLabel")}</span>
                      <input data-testid="trips-ops-pax-other" type="number" inputMode="numeric" min={undoMode ? 0 : e + 1} max={undoMode ? e - 1 : r.seats} value={pick} onChange={(ev) => setPick(Math.max(0, Math.min(r.seats, Math.trunc(Number(ev.target.value) || 0))))} className="min-h-16 w-full rounded-[14px] border-2 border-[color:var(--color-ink)] px-4 text-2xl font-bold" />
                    </label>
                  ) : (
                    <div data-testid="trips-ops-pax" role="radiogroup" aria-label={t("ops.pax.title")} className="grid grid-cols-4 gap-2">
                      {four.map((n) => (
                        <button key={n} type="button" role="radio" aria-checked={pick === n} onClick={() => setPick(n)} className={`flex min-h-16 flex-col items-center justify-center rounded-[14px] border-2 border-[color:var(--color-ink)] text-2xl font-bold leading-[1.1] ${pick === n ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : ""}`}>
                          {n}
                          {!undoMode && n === r.seats ? <small className="text-[13px] font-semibold">{t("ops.pax.all")}</small> : null}
                          {undoMode && n === 0 ? <small className="text-[13px] font-semibold">{t("ops.pax.none")}</small> : null}
                        </button>
                      ))}
                      {opts.length > 4 ? (
                        <button type="button" onClick={() => setOther(true)} className="flex min-h-16 items-center justify-center rounded-[14px] border-2 border-dashed border-[color:var(--color-ink)] text-base font-bold">
                          {t("ops.pax.other")}
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
                {undoMode ? (
                  <>
                    <button type="button" data-testid="trips-ops-undo" className={G.btnDanger} disabled={!online || busy || pick >= e} onClick={() => void doUndo(r, pick)}>
                      {t("ops.undo", { n: pick })}
                    </button>
                    <button type="button" className={G.btnSm} onClick={() => setSheet(null)}>
                      {t("ops.close")}
                    </button>
                    <p className={G.hint}>{online ? t("ops.undoHint") : t("ops.undoOffline")}</p>
                  </>
                ) : (
                  <>
                    <button type="button" data-testid="trips-ops-confirm" className={G.btnPri} disabled={!canCheckin || busy || pick <= e || pick > r.seats} onClick={() => void doCheckin(r, pick)}>
                      {t("ops.confirm", { n: pick })}
                    </button>
                    <button type="button" data-testid="trips-ops-cancel" className={G.btnSm} onClick={() => (sheet.from === "scan" ? (setSheet(null), setCamera(true)) : setSheet(null))}>
                      {sheet.from === "scan" ? t("ops.notThis") : t("ops.close")}
                    </button>
                    {r.unpaid ? <p className={G.hint}>{t("ops.dueHint")}</p> : null}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      );
    }
    const kind = sheet.kind === "dup" ? "duplicate" : sheet.kind === "notThis" ? "not-this-trip" : sheet.kind === "unreadable" ? "unreadable" : "blocked";
    return (
      <div className={G.sheetDim} onClick={(ev) => ev.target === ev.currentTarget && setSheet(null)}>
        <div ref={sheetRef} tabIndex={-1} data-testid="trips-ops-result" data-result={kind} className={G.sheet} role="dialog" aria-modal="true" aria-label={sheet.kind === "dup" ? t("ops.res.duplicate") : sheet.kind === "notThis" ? t("ops.res.notThisTrip") : sheet.kind === "unreadable" ? t("ops.res.unreadable") : t("ops.res.blocked")}>
          <div className="flex items-start gap-3">
            {sheet.kind === "dup" ? <ResIcon kind="outline">{effOf(sheet.row)}</ResIcon> : sheet.kind === "unreadable" ? <ResIcon kind="outline">?</ResIcon> : <ResIcon kind="danger">{sheet.kind === "notThis" ? "✕" : "!"}</ResIcon>}
            <div className="min-w-0">
              <h2 className={G.h2}>{sheet.kind === "dup" ? t("ops.res.duplicate") : sheet.kind === "notThis" ? t("ops.res.notThisTrip") : sheet.kind === "unreadable" ? t("ops.res.unreadable") : t("ops.res.blocked")}</h2>
              <span className={G.m}>
                {sheet.kind === "dup"
                  ? t("ops.res.duplicateBody", { name: nameOf(sheet.row), a: effOf(sheet.row), b: sheet.row.seats })
                  : sheet.kind === "notThis"
                    ? `${!isLink && sheet.date ? `${t("ops.res.wrongDate", { date: D.short(sheet.date) })} · ` : ""}${t("ops.res.notThisTripBody")}`
                    : sheet.kind === "unreadable"
                      ? t("ops.res.unreadableBody")
                      : t("ops.res.blockedBody")}
              </span>
            </div>
          </div>
          {sheet.kind === "unreadable" ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" className={G.btnSm} onClick={() => (setSheet(null), setCamera(true))}>
                {t("ops.retry")}
              </button>
              <button type="button" className={`${G.btnSm} !bg-[color:var(--color-ink)] !text-[color:var(--color-surface)]`} onClick={() => (setSheet(null), setView("list"))}>
                {t("ops.tapName")}
              </button>
            </div>
          ) : (
            <button type="button" className={G.btnPri} onClick={() => (setSheet(null), setCamera(true))}>
              {t("ops.next")}
            </button>
          )}
        </div>
      </div>
    );
  };

  const toastView = toast ? (
    // มติรอบ 7 ข้อ 10: toast อยู่บนจอ ไม่บังแถบปุ่มสแกนที่ติดล่าง
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[80] mx-auto w-full max-w-[480px] px-[18px]">
      <div data-testid="trips-ops-toast" data-kind={toast.kind} role="status" className={`flex items-start gap-2.5 rounded-[14px] px-3.5 py-3 text-base font-bold text-[color:var(--color-surface)] ${toast.kind === "error" ? "bg-[color:var(--color-danger)]" : "bg-[color:var(--color-ink)]"}`}>
        <span aria-hidden className="text-xl">
          {toast.kind === "error" ? "!" : "✓"}
        </span>
        <span>
          {toast.title}
          {toast.body ? <small className="block text-sm font-normal opacity-90">{toast.body}</small> : null}
        </span>
      </div>
    </div>
  ) : null;

  const camDeniedView = camDenied ? (
    <div className={G.sheetDim}>
      <div ref={camRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("ops.cameraDenied.title")} className={G.sheet}>
        <Center testid="trips-ops-camera-denied" icon="◎" title={t("ops.cameraDenied.title")} body={t("ops.cameraDenied.body")}>
          <button type="button" className={G.btnPri} onClick={() => (setCamDenied(false), setView("list"))}>
            {t("ops.tapName")}
          </button>
          <button type="button" className={G.btnSm} onClick={() => (setCamDenied(false), setCamera(true))}>
            {t("ops.cameraDenied.retry")}
          </button>
        </Center>
      </div>
    </div>
  ) : null;

  const undoStaleView = undoStale ? (
    <div data-testid="trips-ops-undo-stale" role="alert" className="rounded-[14px] bg-[color:var(--color-danger)] px-3.5 py-3 font-bold text-[color:var(--color-surface)]">
      ! {t("ops.undoStale")}
      <small className="block font-normal">{t("ops.undoStaleBody", { name: nameOf(undoStale.row), a: undoStale.a, b: undoStale.row.seats })}</small>
      <button type="button" className="mt-2 min-h-11 rounded-lg border-2 border-current px-3 text-sm" onClick={() => setUndoStale(null)}>
        {t("ops.sync.ack")}
      </button>
    </div>
  ) : null;

  const storageNotes = (
    <>
      {meta.otherDay ? <div data-testid="trips-ops-other-day" className={G.noteDanger}>{t("ops.otherDay", { date: D.short(dep.localDate) })}</div> : null}
      {meta.offlineCheckin && storageOk === false ? (
        <div data-testid="trips-ops-no-storage" className="flex flex-col gap-2.5">
          <div className={G.noteDanger}>
            <b className="block">{t("ops.noStorage.title")}</b>
            {t("ops.noStorage.body")}
          </div>
          {transport.copyLink ? (
            <button type="button" className={G.btn} onClick={() => void copyLink()}>
              {copied ? t("ops.noStorage.copied") : t("ops.noStorage.copy")}
            </button>
          ) : null}
        </div>
      ) : null}
      {!meta.offlineCheckin && !online ? (
        <div data-testid="trips-ops-offline-off" className={G.noteDanger}>
          <b className="block">{t("ops.offlineOff.title")}</b>
          {t("ops.offlineOff.body")}
        </div>
      ) : null}
    </>
  );

  // ── จบงาน (ก5) ──
  if (view === "finish") {
    const noShow = rows.filter((r) => effOf(r) < r.seats);
    return (
      <div data-testid="trips-ops" data-actor={actor} className={G.page}>
        <div data-testid="trips-ops-finish-screen" className="flex flex-1 flex-col">
          {head(`${D.short(dep.localDate)} · ${T(dep.title)}`, t("ops.finish.title"))}
          {net}
          <div className={G.body}>
            <div data-testid="trips-ops-summary" className="grid grid-cols-2 gap-2.5">
              <div className="rounded-[14px] border-2 border-[color:var(--color-ink)] p-3">
                <span className="text-[15px] font-bold">{t("ops.finish.came")}</span>
                <b className="block text-[34px] leading-[1.1]">{totalIn}</b>
                <span className="text-[15px] font-bold">{t("ops.finish.comePeople", { n: arrived })}</span>
              </div>
              <div className="rounded-[14px] border-2 border-[color:var(--color-danger)] p-3 text-[color:var(--color-danger)]">
                <span className="text-[15px] font-bold">{t("ops.finish.noShow")}</span>
                <b className="block text-[34px] leading-[1.1]">{Math.max(0, totalSeats - totalIn)}</b>
                <span className="text-[15px] font-bold">{t("ops.finish.people")}</span>
              </div>
            </div>
            {noShow.length ? (
              <div className="flex flex-col overflow-hidden rounded-[14px] border-2 border-[color:var(--color-ink)]">
                {noShow.map((r) => (
                  <div key={r.bookingId} className="flex items-center gap-2.5 border-b border-[color:var(--color-line)] px-3 py-2.5 text-base last:border-b-0">
                    <b className="min-w-0 flex-1 [overflow-wrap:anywhere]">{nameOf(r)}</b>
                    {effOf(r) === 0 ? t("ops.finish.noShowAll") : t("ops.finish.partly", { a: effOf(r), b: r.seats })}
                  </div>
                ))}
              </div>
            ) : null}
            <label className="block">
              <div className={G.fl}>
                {t("ops.finish.incident")} <span className={G.flSpan}>{t("ops.finish.counter", { n: [...incident].length })}</span>
              </div>
              <textarea data-testid="trips-ops-note-incident" className={G.ta} maxLength={500} value={incident} onChange={(e) => setIncident(e.target.value)} />
            </label>
            <label className="block">
              <div className={G.fl}>
                {t("ops.finish.equipment")} <span className={G.flSpan}>{t("ops.finish.optional")}</span>
              </div>
              <textarea data-testid="trips-ops-note-equipment" className={G.ta} maxLength={500} value={equipment} onChange={(e) => setEquipment(e.target.value)} />
            </label>
            <p className={G.hint}>{t("ops.finish.noPersonal")}</p>
            {reportErr ? (
              <div role="alert" className={G.noteDanger}>
                {reportErr}
              </div>
            ) : null}
          </div>
          <div className={G.foot}>
            <button type="button" data-testid="trips-ops-submit" className={G.btnPri} disabled={busy || !online} onClick={() => void sendReport()}>
              {t("ops.finish.submit")}
            </button>
            <span className="text-center text-sm text-[color:var(--color-ink-soft)]">{t("ops.finish.afterSubmit")}</span>
            <button type="button" className={G.btnSm} onClick={() => setView("home")}>
              {t("ops.back")}
            </button>
          </div>
        </div>
        {toastView}
      </div>
    );
  }

  // ── รายชื่อ (ก2) ──
  if (view === "list") {
    const nWait = rows.filter((r) => effOf(r) < r.seats).length;
    const nIn = rows.filter((r) => effOf(r) > 0).length;
    return (
      <div data-testid="trips-ops" data-actor={actor} className={G.page}>
        {head(`${D.short(dep.localDate)} · ${dep.timeText}`, t("ops.listTitle", { a: totalIn, b: totalSeats }))}
        {net}
        <div className={`${G.body} !gap-3`}>
          {syncBlock}
          {undoStaleView}
          {storageNotes}
          <label className="flex min-h-[52px] items-center gap-2 rounded-xl border-2 border-[color:var(--color-ink)] px-3.5">
            <span aria-hidden className="text-[22px]">
              ⌕
            </span>
            <input data-testid="trips-ops-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ops.search")} aria-label={t("ops.search")} className="min-w-0 flex-1 bg-transparent text-[17px] outline-none" />
          </label>
          <div data-testid="trips-ops-filter" data-filter={filter} role="group" aria-label={t("ops.filter.aria")} className="grid grid-cols-3 overflow-hidden rounded-xl border-2 border-[color:var(--color-ink)]">
            {(["all", "waiting", "in"] as const).map((f, i) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`flex min-h-12 items-center justify-center px-1 text-center text-[15px] font-bold ${i ? "border-l-2 border-[color:var(--color-ink)]" : ""} ${filter === f ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : ""}`}>
                {t(`ops.filter.${f}`, { n: f === "all" ? rows.length : f === "waiting" ? nWait : nIn })}
              </button>
            ))}
          </div>
          <div data-testid="trips-ops-list" className="flex flex-col border-t-2 border-[color:var(--color-ink)]">
            {shown.map(rowView)}
            {!shown.length ? <p className="py-4 text-center text-[color:var(--color-ink-soft)]">{t("ops.emptyList")}</p> : null}
          </div>
          {meta.truncated ? <p className={G.hint}>{t("ops.truncated")}</p> : null}
          <p className={G.hint}>{t("ops.sortHint")}</p>
        </div>
        <div className={G.footSticky}>
          {scanBtn(G.btnPri)}
          <button type="button" data-testid="trips-ops-list-back" className={G.btnSm} onClick={() => setView("home")}>
            {t("ops.back")}
          </button>
        </div>
        {sheetView()}
        {camera ? <OpsCamera onCode={(c) => void onScan(c)} onClose={() => setCamera(false)} onDenied={() => (setCamera(false), setCamDenied(true))} onTapInstead={() => (setCamera(false), setView("list"))} /> : null}
        {camDeniedView}
        {toastView}
      </div>
    );
  }

  // ── หน้าแรกของรอบ (ก1) ──
  return (
    <div data-testid="trips-ops" data-actor={actor} className={G.page}>
      {head(isLink ? t("ops.role.guide", { shop: meta.shopName }) : t("ops.role.staff", { shop: meta.shopName }), T(dep.title), when)}
      {net}
      <div className={G.body}>
        {syncBlock}
        {undoStaleView}
        {storageNotes}
        <div data-testid="trips-ops-count" className={G.count}>
          <span className="text-base font-bold">{t("ops.count.title")}</span>
          <span className="text-[44px] font-bold leading-none tabular-nums">
            {totalIn} <small className="text-[22px] font-bold text-[color:var(--color-ink-soft)]">{t("ops.count.of", { b: totalSeats })}</small>
          </span>
          <div className="h-3 overflow-hidden rounded-md bg-[color:var(--color-line)]" aria-hidden>
            <i className="block h-full bg-[color:var(--color-ink)]" style={{ width: `${totalSeats ? Math.round((totalIn * 100) / totalSeats) : 0}%` }} />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-[15px] text-[color:var(--color-ink-soft)]">
            <span>{t("ops.count.bookings", { a: arrived, b: rows.length })}</span>
            <span>{t("ops.count.waiting", { n: Math.max(0, totalSeats - totalIn) })}</span>
          </div>
        </div>
        {scanBtn(G.btnPri)}
        <button type="button" data-testid="trips-ops-list-open" className={G.btn} onClick={() => setView("list")}>
          {t("ops.listOpen")}
        </button>
        {meta.offlineCheckin ? (
          <div data-testid="trips-ops-offline-hint" className={G.note}>
            <b className="block">{t("ops.offlineHint.title")}</b>
            {t("ops.offlineHint.body")}
          </div>
        ) : null}
        {isLink && meta.expiresAt ? <div className={G.noteMuted}>{t("ops.linkUntil", { time: fmtLocal(meta.expiresAt) })}</div> : null}
      </div>
      <div className={G.foot}>
        <button type="button" data-testid="trips-ops-finish" className={G.btn} onClick={() => setView("finish")}>
          {t("ops.finishOpen")}
        </button>
      </div>
      {sheetView()}
      {camera ? <OpsCamera onCode={(c) => void onScan(c)} onClose={() => setCamera(false)} onDenied={() => (setCamera(false), setCamDenied(true))} onTapInstead={() => (setCamera(false), setView("list"))} /> : null}
      {camDeniedView}
      {toastView}
    </div>
  );

  /** เวลาของลิงก์ (เขตเวลาของเครื่อง · ไกด์อยู่พื้นที่เดียวกับร้าน) */
  function fmtLocal(iso: string): string {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return "";
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return `${D.short(ymd)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
}

function NetBar({ state, text, queued, action, actionText }: { state: "online" | "offline" | "late" | "error"; text: string; queued: number; action?: () => void; actionText?: string }) {
  const cls =
    state === "offline"
      ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]"
      : state === "error"
        ? "bg-[color:var(--color-danger)] text-[color:var(--color-surface)]"
      : state === "late"
        ? "border-b-2 border-[color:var(--color-ink)] bg-[color:var(--color-surface-2)]"
        : "border-b border-[color:var(--color-line)]";
  return (
    <div data-testid="trips-ops-net" data-state={state} data-queued={queued} role="status" className={`flex min-h-11 items-center gap-2.5 px-[18px] py-2.5 text-[15px] font-bold ${cls}`}>
      <i aria-hidden className={`h-3 w-3 flex-none rounded-full ${state === "offline" || state === "error" ? "bg-[color:var(--color-surface)] shadow-[0_0_0_3px_rgba(255,255,255,.35)]" : "bg-[color:var(--color-ink)]"}`} />
      <span className="min-w-0 flex-1">{text}</span>
      {action ? (
        <button type="button" onClick={action} className="inline-flex min-h-11 items-center rounded-[10px] border-2 border-current px-3 text-[15px]">
          {actionText}
        </button>
      ) : null}
    </div>
  );
}

const metaOf = (vm: OpsRoster): StoredMeta => ({
  departure: vm.departure,
  shopName: vm.shopName,
  offlineCheckin: vm.offlineCheckin,
  otherDay: vm.otherDay,
  truncated: vm.truncated,
  expiresAt: vm.link?.expiresAt ?? null,
  savedAt: new Date().toISOString(),
});
const mergeQueue = (a: QueueItem[], b: QueueItem[]): QueueItem[] => {
  const m = new Map<string, QueueItem>();
  for (const i of [...a, ...b]) m.set(i.eventKey, i);
  return [...m.values()].sort((x, y) => x.deviceAt.localeCompare(y.deviceAt));
};
