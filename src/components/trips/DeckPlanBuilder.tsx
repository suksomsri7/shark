"use client";
// TRIPS L1.2 b2 ▸ ตัวสร้างผังเรือ (ภาพ 09 · 09b B3 B5 B10 · B8 STALE/ข้อผิดตรวจผัง/ดูเวอร์ชันที่ใช้อยู่) — วางแทนรายการเคบินอ่านอย่างเดียวของ b1 บนจอ ≥ 641
//   โหมด "วาดผัง" (ตาราง GRID · ลากวาง/ย้าย/ปรับขนาดแบบ snap · แป้นพิมพ์) · โหมด "รายการเคบิน" · สลับดาดฟ้า · แผงเคบิน/ดาดฟ้า/พื้นที่ไม่ขาย · แม่แบบเรือใหม่ (applyTemplate)
//   บันทึกร่างอัตโนมัติแบบหน่วง: saveDraftAction ทีละคำขอ (คิว · ไม่ซ้อน) · expectedRevision ล่าสุด · idempotencyKey ใหม่ทุกคำขอ (เน็ตหลุด ⇒ ส่งคำขอเดิมซ้ำด้วยคีย์เดิม = ตอบซ้ำได้)
//     → อ่านผังใหม่ (loadDeckPlanAction) เพื่อรู้ id/กุญแจของแถวใหม่ + ข้อผิด + checklist · STALE ⇒ หยุดบันทึก + "โหลดฉบับล่าสุด" (ไม่มีบันทึกทับ)
//   undo/redo ฝั่งเครื่อง (Ctrl+Z · Ctrl+Shift+Z/Ctrl+Y) · ปิดหน้าขณะยังไม่บันทึก ⇒ เตือน · อ่านอย่างเดียว (ไม่มีสิทธิ์/เวอร์ชันที่เผยแพร่/เรือถูกเก็บ) = ผังเดียวกันแต่ไม่มีที่แก้
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { DeckPlanVM } from "@/lib/modules/trips";
import { applyTemplateAction, loadDeckPlanAction, saveDraftAction } from "@/lib/modules/trips/liveaboard/deckplan-actions";
import DeckPlanCanvas, { type CanvasMetrics, type Sel } from "./DeckPlanCanvas";
import {
  addArea,
  addBerth,
  addCabin,
  addDeck,
  applyRefMap,
  docKey,
  docOf,
  fits,
  freeSpot,
  idsOf,
  snapValid,
  localBlocks,
  mapRef,
  moveDeck,
  patchArea,
  patchBerth,
  patchCabin,
  patchDeck,
  payloadOf,
  refMapOf,
  removeArea,
  removeBerth,
  removeCabin,
  removeDeck,
  setBerthCount,
  setLayout,
  toGrid,
  berthsOf,
  type Doc,
  type Lay,
} from "./DeckPlanDoc";
import type { DeckPlanPageVM } from "./DeckPlanParts";
import { AreaPanel, CabinPanel, Checklist, DeckPanel, ListMode, Sidebar, TemplatePicker, cabinRange, type Issue, type PaletteKind, type TypeVM } from "./DeckPlanPanels";
import { BTN, BTN_PRIMARY, ErrBox, Icon, isFail, newIdemKey, useName, type VFail } from "./VesselParts";

export type BuilderMode = "draw" | "list";
export type SaveState = { kind: "idle" | "dirty" | "saving" | "saved" | "blocked" | "failed" | "stale" | "stopped"; at?: number };
export type BuilderCtl = {
  /** บันทึกที่ค้างให้เสร็จ (ใช้ก่อนเปิดกล่องเผยแพร่) — true = ร่างบนเซิร์ฟเวอร์ตรงกับจอ */
  flush: () => Promise<boolean>;
  revision: () => number;
  setRevision: (r: number) => void;
  /** หยุดบันทึกอัตโนมัติ + รอคำขอที่ค้างให้จบ (ก่อนทิ้งร่าง · revision ล่าสุด) */
  stop: () => Promise<void>;
  /** ปลดการหยุดจาก stop() (ทิ้งร่างไม่สำเร็จ ⇒ แก้ต่อได้) */
  resume: () => void;
};

const SAVE_DELAY = 1100;
const SAVE_BLOCK_CODES = new Set(["DUP_CABIN_CODE", "DUP_CABIN_KEY", "DUP_BERTH_KEY", "DUP_BERTH_CODE", "ORPHAN_ROW", "BERTH_KEY_MOVED", "KEY_REUSED", "CABIN_TYPE_UNKNOWN", "CABIN_TYPE_OTHER_VESSEL"]);
const TERMINAL = new Set(["NOT_DRAFT", "VESSEL_ARCHIVED", "NOT_FOUND", "FORBIDDEN", "UNIT_NOT_TRIPS", "PLAN_LOCKED"]);
type Snap = { doc: Doc; label: string };
type PlanIssueLite = { level: string; code: string; messageTh: string; cabinId?: string };
type Attempt = { input: Record<string, unknown>; sent: Doc };

export default function DeckPlanBuilder({
  unitSlug,
  page,
  editable,
  mode,
  ctl,
  onLive,
  onStatus,
  onPublish,
  toolbarRight,
  paused = false,
}: {
  unitSlug: string;
  page: DeckPlanPageVM;
  editable: boolean;
  mode: BuilderMode;
  ctl: MutableRefObject<BuilderCtl | null>;
  onLive: (vm: DeckPlanVM) => void;
  onStatus: (s: SaveState) => void;
  onPublish: () => void;
  /** ปุ่มของหน้าผังที่วางท้ายแถบเครื่องมือ (ทิ้งร่าง) */
  toolbarRight?: ReactNode;
  /** กล่องเผยแพร่เปิดอยู่ ⇒ ปิดแป้นลัด + บันทึกอัตโนมัติ */
  paused?: boolean;
}) {
  const t = useTranslations("trips.vessels.builder");
  const tv = useTranslations("trips.vessels");
  const nm = useName();
  const vesselId = page.vessel.id;
  const versionId = page.vm.version?.id ?? "";
  const verNo = page.vm.version?.version ?? null;

  const [vm, setVm] = useState<DeckPlanVM>(page.vm);
  const [doc, setDoc] = useState<Doc>(() => docOf(page.vm));
  const docRef = useRef(doc);
  const savedKey = useRef(docKey(doc));
  const rev = useRef(page.vm.version?.revision ?? 0);
  const past = useRef<Snap[]>([]);
  const future = useRef<Snap[]>([]);
  const lastCo = useRef<{ key: string; at: number } | null>(null);
  const unsaved = useRef<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<void> | null>(null);
  const attempt = useRef<Attempt | null>(null);
  /** stale = มีคนบันทึกก่อน · reload = ผังบนเซิร์ฟเวอร์ไม่ตรงกับจอ (INVALID_INPUT / อ่านผังหลังบันทึกไม่ได้) ⇒ ต้องโหลดฉบับล่าสุด · stopped = หยุดถาวร/ระหว่างทิ้งร่าง */
  const halted = useRef<"stale" | "reload" | "stopped" | null>(null);
  const pausedRef = useRef(paused);
  const leaving = useRef(false);
  const [haltWhy, setHaltWhy] = useState<"stale" | "reload">("stale");
  const [cut, setCut] = useState(false);
  const lastAt = useRef<number | null>(null);
  const [, setTick] = useState(0);
  const [status, setStatusS] = useState<SaveState>({ kind: "idle" });
  const [fail, setFail] = useState<VFail | null>(null);
  const [serverIssues, setServerIssues] = useState<PlanIssueLite[]>([]);
  const [staleList, setStaleList] = useState<string[] | null>(null);
  const [deckRef, setDeckRef] = useState<string | null>(doc.decks[0]?.ref ?? null);
  const [sel, setSel] = useState<Sel>(null);
  const [tplBusy, setTplBusy] = useState(false);
  const [tplFail, setTplFail] = useState<VFail | null>(null);
  const metrics = useRef<CanvasMetrics | null>(null);
  const [pal, setPal] = useState<{ p: PaletteKind; sx: number; sy: number; x: number; y: number; moving: boolean } | null>(null);
  const [drop, setDrop] = useState<{ lay: Lay; ok: boolean } | null>(null);

  const types = vm.cabinTypes as TypeVM[];
  const deck = doc.decks.find((d) => d.ref === deckRef) ?? doc.decks[0] ?? null;
  const setStatus = useCallback(
    (s: SaveState) => {
      setStatusS(s);
      onStatus(s);
    },
    [onStatus],
  );
  const dirty = () => docKey(docRef.current) !== savedKey.current;

  // ═══════════════ บันทึก (คิวเดียว) ═══════════════
  /** บันทึกสำเร็จ ⇒ อ่านผังใหม่ (ลองซ้ำ 1 ครั้ง) แล้วจับคู่แถวใหม่ + ตัดภาพ undo/redo ที่อ้างแถวซึ่งเซิร์ฟเวอร์ไม่มีแล้ว · อ่านไม่ได้ ⇒ false (ต้องโหลดฉบับล่าสุด · ห้ามส่ง tempId ซ้ำ) */
  const afterSaved = useCallback(
    async (sent: Doc, revision: number): Promise<boolean> => {
      rev.current = revision;
      attempt.current = null;
      setServerIssues([]);
      setFail(null);
      let v: Awaited<ReturnType<typeof loadDeckPlanAction>> | null = null;
      for (let i = 0; i < 2 && (!v || isFail(v)); i++) v = await loadDeckPlanAction(unitSlug, { vesselId, versionId }).catch(() => null);
      if (!v || isFail(v)) return false;
      const { ok: _ok, ...plain } = v;
      void _ok;
      const m = refMapOf(sent, plain);
      const sentMapped = applyRefMap(sent, m);
      docRef.current = applyRefMap(docRef.current, m);
      const ids = idsOf(plain);
      const prune = (xs: Snap[]) => {
        const mapped = xs.map((x) => ({ ...x, doc: applyRefMap(x.doc, m) }));
        let k = -1;
        mapped.forEach((x, i) => {
          if (!snapValid(x.doc, ids)) k = i;
        });
        return { list: mapped.slice(k + 1), cut: k >= 0 };
      };
      const pp = prune(past.current);
      const ff = prune(future.current);
      past.current = pp.list;
      future.current = ff.list;
      if (pp.cut || ff.cut) setCut(true);
      setDoc(docRef.current);
      setSel((x) => (x && x.kind === "cabin" ? { ...x, ref: mapRef(x.ref, m) ?? x.ref } : x));
      setDeckRef((d) => mapRef(d, m));
      savedKey.current = docKey(sentMapped);
      setVm(plain);
      onLive(plain);
      return true;
    },
    [unitSlug, vesselId, versionId, onLive],
  );
  const haltReload = useCallback(() => {
    halted.current = "reload";
    setHaltWhy("reload");
    setStaleList([...unsaved.current]);
  }, []);

  const runSave = useCallback(async (): Promise<void> => {
    if (halted.current || !editable || pausedRef.current) return;
    if (inflight.current) {
      await inflight.current;
      return runSave();
    }
    const job = (async () => {
      // คำขอที่เน็ตหลุดค้างไว้ ⇒ ส่งซ้ำด้วยคีย์เดิมก่อน (บริการตอบซ้ำได้ ไม่ STALE ตัวเอง)
      const retry = attempt.current;
      const d = retry ? retry.sent : docRef.current;
      const nLabels = unsaved.current.length; // รายการแก้ที่คำขอนี้ครอบ (ที่แก้ระหว่างบันทึกยังค้างอยู่)
      if (!retry && docKey(d) === savedKey.current) {
        setStatus({ kind: "saved", ...(lastAt.current ? { at: lastAt.current } : {}) });
        return;
      }
      if (!retry && localBlocks(d).length) {
        setStatus({ kind: "blocked" });
        return;
      }
      const input = retry?.input ?? { versionId, expectedRevision: rev.current, idempotencyKey: newIdemKey("dpsave"), plan: payloadOf(d) };
      setStatus({ kind: "saving" });
      let r: Awaited<ReturnType<typeof saveDraftAction>>;
      try {
        r = await saveDraftAction(unitSlug, input);
      } catch {
        attempt.current = { input, sent: d };
        setFail({ ok: false, code: "UNKNOWN" });
        setStatus({ kind: "failed" });
        return;
      }
      if (isFail(r)) {
        attempt.current = null;
        if (r.code === "STALE") {
          halted.current = "stale";
          setHaltWhy("stale");
          setStaleList([...unsaved.current]);
          setStatus({ kind: "stale" });
          return;
        }
        if (r.code === "INVALID_INPUT") {
          // ผังที่ส่งไม่ตรงกับร่างบนเซิร์ฟเวอร์ (แถว/กุญแจ) — ลองซ้ำไม่ช่วย ⇒ หยุด + โหลดฉบับล่าสุด
          haltReload();
          setStatus({ kind: "stale" });
          return;
        }
        if (r.code === "PLAN_INVALID") {
          const iss = Array.isArray(r.details?.issues) ? (r.details.issues as PlanIssueLite[]) : [];
          setServerIssues(iss);
          setStatus({ kind: "blocked" });
          return;
        }
        setFail(r);
        if (TERMINAL.has(r.code)) {
          halted.current = "stopped";
          setStatus({ kind: "stopped" });
        } else setStatus({ kind: "failed" });
        return;
      }
      const synced = await afterSaved(d, r.revision);
      unsaved.current = retry ? unsaved.current : unsaved.current.slice(nLabels);
      if (!synced) {
        haltReload();
        setStatus({ kind: "stale" });
        return;
      }
      lastAt.current = Date.now();
      setStatus({ kind: "saved", at: lastAt.current });
    })();
    inflight.current = job;
    try {
      await job;
    } finally {
      inflight.current = null;
    }
    // มีการแก้ระหว่างบันทึก ⇒ บันทึกต่อ (ไม่ซ้อน)
    if (!halted.current && !attempt.current && dirty() && !localBlocks(docRef.current).length) schedule(300);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- schedule/status อ่านผ่าน ref
  }, [editable, unitSlug, versionId, afterSaved, setStatus]);

  const schedule = useCallback(
    (ms = SAVE_DELAY) => {
      if (timer.current) clearTimeout(timer.current);
      if (halted.current || !editable || pausedRef.current) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        void runSave();
      }, ms);
    },
    [editable, runSave],
  );

  /** แก้เอกสาร + ประวัติ undo (coalesce = แก้ช่องเดิมติดกันรวมเป็นขั้นเดียว) */
  const commit = useCallback(
    (next: Doc, label: string, coalesce?: string) => {
      if (!editable || halted.current === "stopped") return;
      const now = Date.now();
      const same = coalesce && lastCo.current?.key === coalesce && now - lastCo.current.at < 1500;
      if (!same) past.current = [...past.current.slice(-99), { doc: docRef.current, label }];
      lastCo.current = coalesce ? { key: coalesce, at: now } : null;
      future.current = [];
      docRef.current = next;
      setDoc(next);
      if (unsaved.current[unsaved.current.length - 1] !== label) unsaved.current.push(label);
      setTick((x) => x + 1);
      if (halted.current) return;
      setStatus({ kind: localBlocks(next).length ? "blocked" : "dirty" });
      schedule();
    },
    [editable, schedule, setStatus],
  );
  const undo = useCallback(async () => {
    if (inflight.current) await inflight.current; // ให้รู้ผลบันทึกก่อน (ภาพที่ใช้ไม่ได้แล้วถูกตัด)
    const s = past.current.pop();
    if (!s || halted.current === "stopped") return;
    future.current.push({ doc: docRef.current, label: s.label });
    docRef.current = s.doc;
    setDoc(s.doc);
    lastCo.current = null;
    unsaved.current.push(t("undid", { what: s.label }));
    setTick((x) => x + 1);
    if (!halted.current) {
      setStatus({ kind: "dirty" });
      schedule();
    }
  }, [schedule, setStatus, t]);
  const redo = useCallback(async () => {
    if (inflight.current) await inflight.current;
    const s = future.current.pop();
    if (!s || halted.current === "stopped") return;
    past.current.push({ doc: docRef.current, label: s.label });
    docRef.current = s.doc;
    setDoc(s.doc);
    lastCo.current = null;
    unsaved.current.push(s.label);
    setTick((x) => x + 1);
    if (!halted.current) {
      setStatus({ kind: "dirty" });
      schedule();
    }
  }, [schedule, setStatus]);

  // ตัวควบคุมให้หน้าผัง (เผยแพร่/ทิ้งร่าง)
  useEffect(() => {
    ctl.current = {
      flush: async () => {
        if (!editable) return true;
        if (timer.current) {
          clearTimeout(timer.current);
          timer.current = null;
        }
        if (inflight.current) await inflight.current;
        if (!halted.current && (dirty() || attempt.current)) await runSave();
        if (inflight.current) await inflight.current;
        return !halted.current && !attempt.current && !dirty() && !localBlocks(docRef.current).length;
      },
      revision: () => rev.current,
      setRevision: (r) => {
        rev.current = r;
      },
      stop: async () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        if (!halted.current) halted.current = "stopped";
        if (inflight.current) await inflight.current;
      },
      resume: () => {
        if (halted.current !== "stopped") return;
        halted.current = null;
        if (dirty()) schedule(300);
      },
    };
    return () => {
      ctl.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctl, editable, runSave, schedule]);

  // แป้นพิมพ์: undo/redo (ไม่แย่งช่องพิมพ์)
  useEffect(() => {
    if (!editable) return;
    const h = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        void undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        void redo();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [editable, undo, redo]);

  // ปิดหน้า/ออกจากหน้าขณะยังไม่บันทึก ⇒ เตือน
  useEffect(() => {
    if (!editable) return;
    const h = (e: BeforeUnloadEvent) => {
      if (halted.current === "stopped" || leaving.current) return;
      if (dirty() || inflight.current || attempt.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable]);
  // ออกจากหน้าด้วยลิงก์ในแอป (next/link ไม่เกิด beforeunload): มีงานที่ส่งได้ ⇒ บันทึกก่อนแล้วค่อยไป · บันทึกไม่ได้ (ข้อผิด/ล้ม/หยุด) ⇒ ถามยืนยัน
  const exitRef = useRef<(href: string) => Promise<void>>(async () => undefined);
  exitRef.current = async (href: string) => {
    const savable = !halted.current && !localBlocks(docRef.current).length && !serverIssues.length;
    if (savable && (dirty() || inflight.current || attempt.current)) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      setStatus({ kind: "saving" });
      if (inflight.current) await inflight.current;
      if (!halted.current && (dirty() || attempt.current)) await runSave();
      if (inflight.current) await inflight.current;
    }
    const left = halted.current !== "stopped" && (dirty() || !!attempt.current);
    if (left && !window.confirm(t("leaveConfirm"))) return;
    leaving.current = true;
    window.location.assign(href);
  };
  useEffect(() => {
    if (!editable) return;
    const h = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
      const pending = halted.current !== "stopped" && (dirty() || !!inflight.current || !!attempt.current || !!timer.current);
      if (!pending) return;
      e.preventDefault();
      e.stopPropagation();
      void exitRef.current(url.href);
    };
    document.addEventListener("click", h, true);
    return () => document.removeEventListener("click", h, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable]);
  useEffect(() => {
    pausedRef.current = paused;
    if (!paused && dirty() && !halted.current) schedule(300);
    if (paused && timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);
  // หลุดจากหน้า (unmount) ขณะมีงานค้างที่ส่งได้ ⇒ ยิงบันทึกทันที (ไม่รอหน่วง · ไม่รอผล)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (!editable || halted.current || leaving.current) return;
      const fire = () => {
        const d = docRef.current;
        if (halted.current || docKey(d) === savedKey.current || localBlocks(d).length) return;
        void saveDraftAction(unitSlug, { versionId, expectedRevision: rev.current, idempotencyKey: newIdemKey("dpsave"), plan: payloadOf(d) }).catch(() => undefined);
      };
      if (inflight.current) void inflight.current.then(fire);
      else fire();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ═══════════════ แม่แบบ / ผังว่าง ═══════════════
  const serverEmpty = vm.decks.length === 0 && vm.cabins.length === 0;
  const docEmpty = doc.decks.length === 0 && doc.cabins.length === 0;
  const applyTpl = async (n: 6 | 8 | 10 | 12, typeId: string | null) => {
    setTplBusy(true);
    setTplFail(null);
    try {
      const r = await applyTemplateAction(unitSlug, { versionId, expectedRevision: rev.current, idempotencyKey: newIdemKey("dptpl"), template: n, ...(typeId ? { cabinTypeId: typeId } : {}) });
      if (isFail(r)) {
        if (r.code === "STALE") {
          halted.current = "stale";
          setHaltWhy("stale");
          setStaleList([]);
          setStatus({ kind: "stale" });
        }
        setTplFail(r);
        return;
      }
      rev.current = r.revision;
      const v = await loadDeckPlanAction(unitSlug, { vesselId, versionId });
      if (isFail(v)) {
        window.location.reload();
        return;
      }
      const { ok: _ok, ...plain } = v;
      void _ok;
      const next = docOf(plain);
      past.current = [...past.current, { doc: docRef.current, label: t("lTemplate", { n }) }];
      future.current = [];
      docRef.current = next;
      savedKey.current = docKey(next);
      setDoc(next);
      setVm(plain);
      onLive(plain);
      setDeckRef(next.decks[0]?.ref ?? null);
      setStatus({ kind: "saved", at: Date.now() });
    } catch {
      setTplFail({ ok: false, code: "UNKNOWN" });
    } finally {
      setTplBusy(false);
    }
  };
  const blank = () => {
    const r = addDeck(docRef.current, { th: t("mainDeckTh"), en: t("mainDeckEn") });
    commit(r.doc, t("lAddDeck"));
    setDeckRef(r.ref);
  };

  // ═══════════════ การแก้ ═══════════════
  const defType = (types.find((x) => x.status === "ACTIVE" && x.code === "STD") ?? types.find((x) => x.status === "ACTIVE") ?? types[0])?.id ?? "";
  const addCabinAt = (deckR: string, typeId: string, at?: Lay) => {
    const r = addCabin(docRef.current, deckR, typeId || defType, at);
    commit(r.doc, t("lAddCabin", { code: r.doc.cabins.find((c) => c.ref === r.ref)?.code ?? "" }));
    setDeckRef(deckR);
    setSel({ kind: "cabin", ref: r.ref });
  };
  const addAreaAt = (deckR: string, at?: Lay) => {
    const r = addArea(docRef.current, deckR, { th: t("newAreaTh"), en: t("newAreaEn") }, at);
    commit(r.doc, t("lAddArea"));
    setSel({ kind: "area", ref: r.key });
  };
  const delSel = (s: NonNullable<Sel>) => {
    if (s.kind === "cabin") {
      const c = docRef.current.cabins.find((x) => x.ref === s.ref);
      commit(removeCabin(docRef.current, s.ref), t("lDelCabin", { code: c?.code ?? "" }));
    } else commit(removeArea(docRef.current, s.ref), t("lDelArea"));
    setSel(null);
  };
  const dupCabin = (ref: string) => {
    const c = docRef.current.cabins.find((x) => x.ref === ref);
    if (!c) return;
    const r = addCabin(docRef.current, c.deck, c.cabinTypeId, undefined, c);
    commit(r.doc, t("lDupCabin", { code: c.code }));
    setSel({ kind: "cabin", ref: r.ref });
  };

  // ลากจากแถบซ้าย (pointer events บน window) · คลิก/แป้นพิมพ์ = วางในช่องว่างแรก
  const targetAt = (p: PaletteKind, x: number, y: number): { lay: Lay; ok: boolean } | null => {
    const m = metrics.current;
    if (!m || !deck) return null;
    const r = m.el.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    const w = Math.min(2, m.cols);
    const lay = { x: Math.round((x - r.left - m.padL) / m.cellW - w / 2), y: Math.floor((y - r.top - m.padT) / m.cellH), w, h: 1 };
    lay.x = Math.max(0, Math.min(m.cols - w, lay.x));
    lay.y = Math.max(0, Math.min(m.rows, lay.y));
    void p;
    return { lay, ok: fits(docRef.current, deck.ref, lay) };
  };
  const onPaletteDown = (p: PaletteKind, e: PointerEvent<HTMLElement>) => {
    if (!deck) return;
    e.preventDefault();
    setPal({ p, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, moving: false });
  };
  const onPaletteKey = (p: PaletteKind) => {
    if (!deck) return;
    if (p.kind === "cabin") addCabinAt(deck.ref, p.typeId);
    else addAreaAt(deck.ref);
  };
  useEffect(() => {
    if (!pal) return;
    const mv = (e: globalThis.PointerEvent) => {
      const moving = pal.moving || Math.abs(e.clientX - pal.sx) + Math.abs(e.clientY - pal.sy) > 5;
      setPal({ ...pal, x: e.clientX, y: e.clientY, moving });
      setDrop(moving ? targetAt(pal.p, e.clientX, e.clientY) : null);
    };
    const up = (e: globalThis.PointerEvent) => {
      const p = pal;
      setPal(null);
      setDrop(null);
      if (!deck) return;
      const tg = p.moving ? targetAt(p.p, e.clientX, e.clientY) : null;
      if (p.moving && !tg) return; // ปล่อยนอกผัง = ยกเลิก
      const at = tg && tg.ok ? tg.lay : tg ? freeSpot(docRef.current, deck.ref) : undefined;
      if (p.p.kind === "cabin") addCabinAt(deck.ref, p.p.typeId, at);
      else addAreaAt(deck.ref, at);
    };
    const cancel = () => {
      setPal(null);
      setDrop(null);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pal, deck]);

  // ═══════════════ ข้อผิด/ตรวจ ═══════════════
  const known = useMemo(() => new Set(Object.keys(page.berthCodes)), [page.berthCodes]);
  const newRefs = useMemo(() => {
    const s = new Set<string>();
    for (const c of doc.cabins) {
      if (!c.id) s.add(c.ref);
      else if (!berthsOf(doc, c.ref).some((b) => b.berthKey && known.has(b.berthKey)) && page.versions.some((v) => v.status !== "DRAFT")) s.add(c.ref);
    }
    return s;
  }, [doc, known, page.versions]);
  const isDraft = vm.version?.status === "DRAFT";
  const issues: Issue[] = useMemo(() => {
    if (!isDraft) return [];
    const out: Omit<Issue, "no">[] = [];
    const codeOf = (ref: string) => doc.cabins.find((c) => c.ref === ref)?.code ?? "";
    for (const b of localBlocks(doc)) {
      if (b.kind === "codeDup") out.push({ code: "DUP_CABIN_CODE", level: "save", refs: b.refs, codes: [b.code ?? ""] });
      else if (b.kind === "codeEmpty") out.push({ code: "CODE_EMPTY", level: "save", refs: b.refs, codes: b.refs.map(codeOf) });
      else out.push({ code: b.kind === "deckName" ? "DECK_NAME" : "AREA_NAME", level: "save", refs: [], codes: [] });
    }
    const group = (list: PlanIssueLite[], fromServerSave: boolean) => {
      const by = new Map<string, PlanIssueLite[]>();
      for (const i of list) by.set(i.code, [...(by.get(i.code) ?? []), i]);
      for (const [code, xs] of by) {
        if (code === "DUP_CABIN_CODE" && out.some((o) => o.code === code)) continue;
        if (code === "W28") {
          out.push({ code, level: "warn", refs: [], codes: [], message: xs[0]?.messageTh });
          continue;
        }
        const refs = [...new Set(xs.flatMap((x) => (x.cabinId && doc.cabins.some((c) => c.ref === x.cabinId) ? [x.cabinId] : [])))];
        if (!refs.length && xs.some((x) => x.cabinId) && !fromServerSave) continue; // เคบินที่อ้างถูกลบในจอแล้ว (รอบันทึกถัดไป)
        out.push({ code, level: SAVE_BLOCK_CODES.has(code) ? "save" : "publish", refs, codes: refs.map(codeOf), message: xs[0]?.messageTh });
      }
    };
    group(serverIssues, true);
    group(vm.issues as PlanIssueLite[], false);
    if (!doc.berths.some((b) => b.sellable) && !out.some((o) => o.code === "NO_SELLABLE_BERTH")) out.push({ code: "NO_SELLABLE_BERTH", level: "publish", refs: [], codes: [] });
    const order = (x: Omit<Issue, "no">) => (x.level === "save" ? 0 : x.level === "publish" ? 1 : 2);
    let n = 0;
    return out.sort((a, b) => order(a) - order(b)).map((x) => ({ ...x, no: x.level === "warn" ? 0 : ++n }));
  }, [doc, serverIssues, vm.issues, isDraft]);
  const badges = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const i of issues) if (i.level !== "warn") for (const r of i.refs) m.set(r, [...(m.get(r) ?? []), i.no]);
    return m;
  }, [issues]);
  const sellable = doc.berths.filter((b) => b.sellable).length;
  const g = page.vessel.maxGuests;
  const labelOf = (i: Issue): { title: string; detail: string } => {
    const codes = cabinRange(i.codes.filter(Boolean));
    const title = tv.has(`issue.${i.code}`) ? tv(`issue.${i.code}`) : t.has(`iss.${i.code}`) ? t(`iss.${i.code}`) : tv("issue.OTHER");
    const c0 = doc.cabins.find((c) => c.ref === i.refs[0]);
    const detail =
      i.code === "DUP_CABIN_CODE"
        ? t("d.DUP_CABIN_CODE", { code: i.codes[0] ?? "", n: i.refs.length })
        : i.code === "CABIN_NO_BERTHS"
          ? t("d.CABIN_NO_BERTHS", { codes })
          : i.code === "DOUBLE_SELL_PER_BERTH"
            ? t("d.DOUBLE_SELL_PER_BERTH", { codes })
            : i.code === "BED_KIND_MISMATCH"
              ? t("d.BED_KIND_MISMATCH", { codes, bed: c0 ? tv(`bed.${c0.bedType}`) : "" })
              : i.code === "OVER_MAX_GUESTS"
                ? t("d.OVER_MAX_GUESTS", { s: sellable, g })
                : i.code === "CABIN_TYPE_ARCHIVED"
                  ? t("d.CABIN_TYPE_ARCHIVED", { codes })
                  : i.code === "NO_SELLABLE_BERTH"
                    ? t("d.NO_SELLABLE_BERTH")
                    : i.code === "CODE_EMPTY" || i.code === "DECK_NAME" || i.code === "AREA_NAME"
                      ? t(`d.${i.code}`)
                      : i.code === "W28"
                        ? t("d.W28", { s: sellable, l: page.vessel.licenceCapacity ?? 0 })
                        : codes
                          ? t("d.OTHER", { codes })
                          : t("d.OTHER_NONE");
    return { title, detail };
  };
  const ck = vm.checklist;
  const checks = isDraft
    ? [
        { ok: !issues.some((i) => i.code === "DUP_CABIN_CODE" || i.code === "CODE_EMPTY"), text: t("chkCodes") },
        { ok: sellable > 0 && sellable <= g, text: sellable > g ? t("chkOver", { s: sellable, g }) : t("chkBerths", { s: sellable, g }) },
        {
          ok: ck.repointReady === null ? null : ck.repointReady,
          text: ck.repointReady === null ? t("chkImpactLater") : ck.repointReady ? t("chkImpactNone") : t("chkImpactSome"),
          sub: ck.repointReady === null ? t("chkImpactLaterSub") : undefined,
        },
        { ok: null, text: t("chkPrice"), sub: t("chkPriceSub") },
      ]
    : [];
  const pickIssue = (ref: string) => {
    const c = doc.cabins.find((x) => x.ref === ref);
    if (!c) return;
    setDeckRef(c.deck);
    setSel({ kind: "cabin", ref });
  };

  // ═══════════════ แสดงผล ═══════════════
  if (!vm.version) return <p className="rounded-2xl border border-dashed border-[color:var(--color-line)] px-5 py-8 text-center text-sm text-[color:var(--color-muted)]">{tv("plan.noVersion")}</p>;
  const name = nm(page.vessel.name, page.vessel.code);
  const live = editable && !staleList && status.kind !== "stopped";
  const showTemplates = editable && serverEmpty && docEmpty;
  const selCabin = sel?.kind === "cabin" ? doc.cabins.find((c) => c.ref === sel.ref) ?? null : null;
  const selArea = sel?.kind === "area" ? doc.decks.flatMap((d) => d.areas).find((a) => a.key === sel.ref) ?? null : null;
  const vmCabin = selCabin?.id ? vm.cabins.find((c) => c.id === selCabin.id) : undefined;
  const nC = doc.cabins.length;
  const nB = doc.berths.length;
  const baseVer = page.versions.find((v) => v.id === vm.version?.basedOnVersionId) ?? null;
  const typeNew = `/app/u/${unitSlug}/trips/products/vessels/cabin-types/new?vessel=${encodeURIComponent(vesselId)}`;
  const publishLabel = isDraft && verNo ? tv("plan.publish", { v: verNo }) : null;

  const banner = staleList ? (
    <div data-testid="trips-builder-stale" data-why={haltWhy} role="alert" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-5 py-4 md:flex-row md:items-start md:justify-between">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 text-[color:var(--color-danger)]">
          <Icon name="warn" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <b className="text-sm text-[color:var(--color-danger)]">{haltWhy === "reload" ? t("reloadTitle") : t("staleTitle")}</b>
          <span className="text-[13px] text-[color:var(--color-ink-soft)]">{haltWhy === "reload" ? (staleList.length ? t("reloadBody") : t("reloadBodyNone")) : staleList.length ? t("staleBody") : t("staleBodyNone")}</span>
          {staleList.length ? (
            <ul data-testid="trips-builder-stale-list" className="list-disc pl-5 text-[13px] text-[color:var(--color-ink)]">
              {staleList.slice(0, 8).map((s, i) => (
                <li key={i}>{s}</li>
              ))}
              {staleList.length > 8 ? <li>{t("staleMore", { n: staleList.length - 8 })}</li> : null}
            </ul>
          ) : null}
        </div>
      </div>
      <button type="button" data-testid="trips-builder-reload" onClick={() => window.location.reload()} className={`${BTN_PRIMARY} shrink-0`}>
        <Icon name="reload" /> {t("reloadLatest")}
      </button>
    </div>
  ) : status.kind === "blocked" && issues.some((i) => i.level === "save") ? (
    <div data-testid="trips-builder-blocked" role="alert" className="flex min-w-0 items-start gap-2.5 rounded-2xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-5 py-4">
      <span className="mt-0.5 text-[color:var(--color-danger)]">
        <Icon name="warn" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <b className="text-sm text-[color:var(--color-danger)]">{t("blockedTitle", { what: labelOf(issues.find((i) => i.level === "save")!).title })}</b>
        <span className="text-[13px] text-[color:var(--color-ink-soft)]">{t("blockedBody")}</span>
      </div>
    </div>
  ) : fail ? (
    <ErrBox
      fail={fail}
      testid="trips-builder-error"
      extra={
        status.kind === "failed" ? (
          <button type="button" data-testid="trips-builder-retry" onClick={() => void runSave()} className={`${BTN} mt-2 self-start`}>
            <Icon name="reload" /> {t("retry")}
          </button>
        ) : status.kind === "stopped" ? (
          <button type="button" onClick={() => window.location.reload()} className={`${BTN} mt-2 self-start`}>
            <Icon name="reload" /> {t("reloadPage")}
          </button>
        ) : null
      }
    />
  ) : null;

  if (showTemplates)
    return (
      <div className="@container flex min-w-0 flex-col gap-5" data-testid="trips-builder" data-mode={mode} data-editable="1">
        {banner}
        <TemplatePicker vesselName={name} maxGuests={g} types={types} busy={tplBusy} onApply={(n, ty) => void applyTpl(n, ty)} onBlank={blank} err={<ErrBox fail={tplFail} testid="trips-builder-tpl-error" />} />
        <div className="flex min-h-40 items-center justify-center rounded-2xl border border-[color:var(--color-line)] px-5 py-10 text-center text-[13px] text-[color:var(--color-muted)]" style={{ backgroundImage: "radial-gradient(var(--color-line) 1px, transparent 1px)", backgroundSize: "16px 16px" }}>
          {t("emptyHint")}
        </div>
      </div>
    );

  const panelCol = (
    <div className="flex min-w-0 flex-col gap-4 @min-[700px]:@max-[999px]:grid @min-[700px]:@max-[999px]:grid-cols-2 @min-[700px]:@max-[999px]:items-start">
      {selCabin ? (
        <CabinPanel
          doc={doc}
          cabin={selCabin}
          types={types}
          editable={live}
          isNew={newRefs.has(selCabin.ref)}
          verNo={verNo}
          profile={vmCabin?.profile ?? null}
          onPatch={(p, what) => {
            commit(patchCabin(docRef.current, selCabin.ref, p), t(`lCabin.${what}`, { code: p.code ?? selCabin.code }), what === "code" ? `code:${selCabin.ref}` : undefined);
            if (p.deck) setDeckRef(p.deck);
          }}
          onBerthCount={(n) => commit(setBerthCount(docRef.current, selCabin.ref, n), t("lBerths", { code: selCabin.code, n }))}
          onBerth={(ref, p) => commit(patchBerth(docRef.current, ref, p), t("lBerth", { code: selCabin.code }))}
          onAddBerth={() => commit(addBerth(docRef.current, selCabin.ref), t("lBerths", { code: selCabin.code, n: berthsOf(doc, selCabin.ref).length + 1 }))}
          onRemoveBerth={(ref) => commit(removeBerth(docRef.current, ref), t("lBerths", { code: selCabin.code, n: berthsOf(doc, selCabin.ref).length - 1 }))}
          onDuplicate={() => dupCabin(selCabin.ref)}
          onDelete={() => delSel({ kind: "cabin", ref: selCabin.ref })}
        />
      ) : selArea ? (
        <AreaPanel
          area={selArea}
          editable={live}
          onLabel={(l) => commit(patchArea(docRef.current, selArea.key, { label: l }), t("lArea"), `area:${selArea.key}`)}
          onDuplicate={() => {
            const d = doc.decks.find((x) => x.areas.some((a) => a.key === selArea.key));
            if (!d) return;
            const r = addArea(docRef.current, d.ref, selArea.label, undefined, selArea);
            commit(r.doc, t("lAddArea"));
            setSel({ kind: "area", ref: r.key });
          }}
          onDelete={() => delSel({ kind: "area", ref: selArea.key })}
        />
      ) : deck ? (
        <DeckPanel
          doc={doc}
          deck={deck}
          editable={live}
          onName={(n) => commit(patchDeck(docRef.current, deck.ref, { name: n }), t("lDeckName"), `deck:${deck.ref}`)}
          onMove={(dir) => commit(moveDeck(docRef.current, deck.ref, dir), t("lDeckOrder"))}
          onCanvas={(c) => commit(patchDeck(docRef.current, deck.ref, { canvas: { ...deck.canvas, ...c } }), t("lGrid"))}
          onToGrid={() => commit(toGrid(docRef.current, deck.ref), t("lGrid"))}
          onDelete={() => {
            commit(removeDeck(docRef.current, deck.ref), t("lDelDeck", { name: nm(deck.name, "") }));
            setDeckRef(docRef.current.decks[0]?.ref ?? null);
          }}
        />
      ) : null}
      {isDraft ? <Checklist issues={issues} checks={checks} canPublish={page.canPublish && editable} publishLabel={publishLabel} publishDisabled={status.kind === "stale" || status.kind === "stopped"} onPublish={onPublish} onPick={pickIssue} labelOf={labelOf} /> : null}
    </div>
  );

  const deckBox = deck ? (
    <section data-testid="trips-builder-deckbox" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[color:var(--color-line)] px-4 py-4" style={{ backgroundImage: "radial-gradient(var(--color-line) 1px, transparent 1px)", backgroundSize: "16px 16px", backgroundColor: "var(--color-surface-2)" }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <span className="flex flex-wrap items-baseline gap-2">
          <b className="text-base text-[color:var(--color-ink)]">{nm(deck.name, "—")}</b>
          <span className="text-[13px] text-[color:var(--color-muted)]">
            {t("deckMeta", { c: doc.cabins.filter((c) => c.deck === deck.ref).length, b: doc.berths.filter((b) => doc.cabins.some((c) => c.ref === b.cabin && c.deck === deck.ref)).length })}
            {deck.areas.length ? ` · ${t("areasN", { n: deck.areas.length })}` : ""}
          </span>
        </span>
        <span className="text-[12px] text-[color:var(--color-muted)]">{t("sternBow")}</span>
      </div>
      {deck.canvas.mode === "GRID" ? (
        <DeckPlanCanvas
          doc={doc}
          deck={deck}
          types={new Map(types.map((x) => [x.id, x]))}
          sel={sel}
          editable={live}
          newRefs={newRefs}
          badges={badges}
          dropTarget={drop}
          metrics={metrics}
          onSelect={setSel}
          onLayout={(ref, kind, l, how) => {
            const c = kind === "cabin" ? docRef.current.cabins.find((x) => x.ref === ref) : null;
            commit(setLayout(docRef.current, ref, l), how === "resize" ? t("lResize", { what: c?.code ?? t("area") }) : t("lMove", { what: c?.code ?? t("area") }));
          }}
          onDelete={delSel}
          keysOff={paused}
        />
      ) : (
        <p data-testid="trips-builder-nongrid" className="rounded-xl bg-[color:var(--color-surface)] px-4 py-6 text-center text-[13px] text-[color:var(--color-ink-soft)]">
          {deck.canvas.mode === "IMAGE" ? t("imageDeckNote") : t("listDeckNote")}
        </p>
      )}
      <p className="px-1 text-[12px] text-[color:var(--color-muted)]">{live ? t("canvasHint") : t("canvasHintRo")}</p>
    </section>
  ) : (
    <section className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[color:var(--color-line)] px-5 py-10 text-center">
      <b className="text-sm text-[color:var(--color-ink)]">{tv("plan.emptyTitle")}</b>
      {live ? (
        <button type="button" onClick={blank} className={BTN}>
          <Icon name="plus" /> {t("addDeck")}
        </button>
      ) : null}
    </section>
  );

  const toolbar = live ? (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" data-testid="trips-builder-undo" disabled={!past.current.length} onClick={() => void undo()} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[color:var(--color-line)] px-3 text-[13px] disabled:text-[color:var(--color-muted)]" title="Ctrl+Z">
        ↶ {t("undo")}
      </button>
      <button type="button" data-testid="trips-builder-redo" disabled={!future.current.length} onClick={() => void redo()} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[color:var(--color-line)] px-3 text-[13px] disabled:text-[color:var(--color-muted)]" title="Ctrl+Shift+Z">
        ↷ {t("redo")}
      </button>
      {cut ? (
        <span data-testid="trips-builder-undo-cut" className="text-[12px] text-[color:var(--color-muted)]">
          {t("undoCut")}
        </span>
      ) : null}
      {toolbarRight ? <span className="ml-auto">{toolbarRight}</span> : null}
    </div>
  ) : null;

  return (
    <div className="@container flex min-w-0 flex-col gap-4" data-testid="trips-builder" data-mode={mode} data-editable={editable ? "1" : "0"} data-rev={rev.current} data-status={status.kind}>
      {banner}
      {mode === "draw" ? (
        <div className="grid min-w-0 gap-5 @min-[1000px]:grid-cols-[176px_minmax(0,1fr)_272px]">
          <div className="flex min-w-0 flex-col gap-4">
            <Sidebar
              doc={doc}
              deckRef={deck?.ref ?? null}
              types={types}
              editable={live}
              draw
              newTypeHref={typeNew}
              onDeck={(r) => {
                setDeckRef(r);
                setSel(null);
              }}
              onAddDeck={() => {
                const r = addDeck(docRef.current, { th: t("newDeckTh", { n: doc.decks.length + 1 }), en: t("newDeckEn", { n: doc.decks.length + 1 }) });
                commit(r.doc, t("lAddDeck"));
                setDeckRef(r.ref);
                setSel(null);
              }}
              onPaletteDown={onPaletteDown}
              onPaletteKey={onPaletteKey}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {toolbar}
            {deckBox}
          </div>
          {panelCol}
        </div>
      ) : (
        <div className="grid min-w-0 gap-5 @min-[1000px]:grid-cols-[minmax(0,1fr)_280px]">
          <div className="flex min-w-0 flex-col gap-3">
            {toolbar}
            <ListMode
              doc={doc}
              types={types}
              editable={live}
              sel={selCabin?.ref ?? null}
              newRefs={newRefs}
              badges={badges}
              title={isDraft && verNo ? t("listTitleDraft", { v: verNo, c: nC, b: nB }) : t("listTitle", { v: verNo ?? 0, c: nC, b: nB })}
              sub={baseVer ? t("listBase", { b: baseVer.berths }) : null}
              onSelect={(ref) => setSel({ kind: "cabin", ref })}
              onType={(ref, ty) => commit(patchCabin(docRef.current, ref, { cabinTypeId: ty }), t("lCabin.type", { code: doc.cabins.find((c) => c.ref === ref)?.code ?? "" }))}
              onAdd={(d) => addCabinAt(d, defType)}
              onDuplicate={dupCabin}
              onDelete={(ref) => delSel({ kind: "cabin", ref })}
              onBerth={(ref, p) => commit(patchBerth(docRef.current, ref, p), t("lBerth", { code: doc.cabins.find((c) => c.ref === doc.berths.find((b) => b.ref === ref)?.cabin)?.code ?? "" }))}
              onAddBerth={(ref) => commit(addBerth(docRef.current, ref), t("lBerths", { code: doc.cabins.find((c) => c.ref === ref)?.code ?? "", n: berthsOf(doc, ref).length + 1 }))}
            />
          </div>
          {panelCol}
        </div>
      )}
      {pal?.moving ? (
        <div aria-hidden="true" className="pointer-events-none fixed z-50 rounded-lg border-2 border-dashed border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] px-3 py-2 text-[13px] font-bold text-[color:var(--color-accent)] shadow-lg" style={{ left: pal.x + 8, top: pal.y + 8 }}>
          {pal.p.kind === "cabin" ? nm(types.find((x) => x.id === (pal.p as { typeId: string }).typeId)?.name, t("cabin")) : t("area")}
        </div>
      ) : null}
    </div>
  );
}
