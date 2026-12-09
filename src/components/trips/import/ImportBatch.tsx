"use client";
// TRIPS T1.10d ▸ ขั้น 2–4 ของการนำเข้าหนึ่งไฟล์ (ภาพ 07-import ฉาก C D E · 07-import-states ฉาก H I J K)
//   ขั้น 2 จับคู่คอลัมน์ (ระบบเดาให้ · ช่องละคอลัมน์ · คอลัมน์อ่อนไหวล็อก) → ขั้น 3 ตรวจก่อนนำเข้า (previewTripImport · ยังไม่สร้างอะไร)
//   → ติ๊ก/ข้ามแถวเก็บไว้ที่จอ แล้วกด "ตรวจใหม่" ครั้งเดียว (มติรอบ 7 ข้อ 6 · ระหว่างตรวจกดซ้ำไม่ได้) → ขั้น 4 นำเข้า (applyTripImport วนด้วยคีย์เดิมจน APPLIED)
//   ผล/ค้างกลางทาง/ย้อน อ่านจาก getTripImport (โหลดหน้าใหม่ได้) · ข้อความรายแถว = reason/reasonEn ของบริการ (มติรอบ 7 ข้อ 3)
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { TripImportApplyResult, TripImportFail, TripImportIssue, TripImportPreviewResult, TripImportPreviewRow, TripImportView } from "@/lib/modules/trips";
import { TRIP_IMPORT_FIELDS, type TripImportFieldKey, type TripImportMapping } from "@/lib/modules/trips/import-fields";
import { isMoneyHeader, isSensitiveHeader } from "@/lib/modules/trips/import-core";
import { BTN, BTN_DG, BTN_PRI, BTN_SM, CARD, INK2, LNK, MUT, Note, Pill, SELECT, Steps, baht, importBase, requestTooLarge, useImpDates, type ImpKind, type PillTone } from "./ImportParts";
import ImportUndo, { BlockerList, type UndoAction, type UndoTarget } from "./ImportUndo";
import type { UploadAction } from "./ImportUpload";

type View = TripImportView & { samples?: string[][]; proposal?: TripImportMapping | null; sheets?: { name: string; rowCount: number }[] };
export type PreviewAction = (input: { batchId: string; mapping: TripImportMapping; options: Record<string, unknown> }) => Promise<TripImportPreviewResult | TripImportFail>;
export type ApplyAction = (input: { batchId: string; previewHash: string; idempotencyKey: string }) => Promise<TripImportApplyResult | TripImportFail>;
type Props = {
  view: View;
  unitSlug: string;
  tz: string;
  caps: { kinds: Record<ImpKind, boolean>; undo: Record<ImpKind, boolean> };
  actions: { preview: PreviewAction | null; apply: ApplyAction | null; undo: UndoAction | null; upload: UploadAction | null };
};
type Ticks = { skipRows: number[]; samePartyRows: number[]; noPriorPayment: boolean };
const sameTicks = (a: Ticks, b: Ticks) => a.noPriorPayment === b.noPriorPayment && a.skipRows.join(",") === b.skipRows.join(",") && a.samePartyRows.join(",") === b.samePartyRows.join(",");
const sortN = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);
const KEY_PREFIX = "trips-import-key:";
const newKey = () => {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return `imp${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}`;
};
/** T1.10d r2 (มติรอบ 8 ข้อ 7) ▸ ป้าย "กำลังนำเข้าไฟล์นี้" ในเบราว์เซอร์ (ใช้ร่วมทุกแท็บ) — ช่วงตรวจซ้ำก่อนเริ่มนำเข้ายังไม่มี claim บนเซิร์ฟเวอร์
 *  ⇒ รีเฟรช/เปิดแท็บอื่นระหว่างนั้นยังแสดง "กำลังนำเข้า" (ไม่กลับขั้น 2) · หมดอายุเอง 3 นาที (เกินเวลาของคำขอหนึ่งรอบ) */
const RUN_PREFIX = "trips-import-run:";
const RUN_TTL_MS = 180_000;
const runMark = {
  set: (id: string) => { try { window.localStorage.setItem(RUN_PREFIX + id, String(Date.now())); } catch { /* ไม่มีที่เก็บ ⇒ ข้าม */ } },
  clear: (id: string) => { try { window.localStorage.removeItem(RUN_PREFIX + id); } catch { /* ข้าม */ } },
  alive: (id: string) => { try { const v = Number(window.localStorage.getItem(RUN_PREFIX + id)); return Number.isFinite(v) && v > 0 && Date.now() - v < RUN_TTL_MS; } catch { return false; } },
};
const POLL_MS = 3000;
/** คีย์กันกดซ้ำของการนำเข้าไฟล์นี้ — เก็บในเครื่องเพื่อ "ทำต่อ" ด้วยคีย์เดิม (มติ: ทำต่อไม่สร้างซ้ำ) */
function keyOf(batchId: string): string {
  try {
    const k = window.localStorage.getItem(KEY_PREFIX + batchId);
    if (k && /^[A-Za-z0-9_-]{8,90}$/.test(k)) return k;
    const n = newKey();
    window.localStorage.setItem(KEY_PREFIX + batchId, n);
    return n;
  } catch {
    return newKey();
  }
}

export default function ImportBatch({ view, unitSlug, tz, caps, actions }: Props) {
  const t = useTranslations("trips.import");
  const en = useLocale() === "en";
  const router = useRouter();
  const D = useImpDates(tz);
  const base = importBase(unitSlug);
  const kind = view.kind as ImpKind;
  const fields = TRIP_IMPORT_FIELDS[kind];
  const kindN = t(`kindNoun.${kind}`);
  const canImport = caps.kinds[kind] && !!actions.preview;
  const reasonOf = (x: { reason: string; reasonEn: string }) => (en ? x.reasonEn || x.reason : x.reason);

  // ── ขั้น 2: การจับคู่ ──
  const initialMap = (): Record<string, string> => {
    const src = view.mapping && Object.keys(view.mapping).length ? view.mapping : (view.proposal ?? {});
    const out: Record<string, string> = {};
    view.headers.forEach((h, i) => {
      const v = src[String(i)];
      out[String(i)] = isSensitiveHeader(h) ? "IGNORE" : typeof v === "string" ? v : "";
    });
    return out;
  };
  const [map, setMap] = useState<Record<string, string>>(initialMap);
  const [dateFormat, setDateFormat] = useState<string>(view.options?.dateFormat ?? "BE_DMY");
  const [onExisting, setOnExisting] = useState<string>(view.options?.onExisting ?? "SKIP");
  const used = new Set(Object.values(map).filter((v) => v && v !== "IGNORE"));
  const missing = fields.filter((f) => f.required && !used.has(f.key));
  const setCol = (i: number, v: string) =>
    setMap((m) => {
      const n = { ...m };
      if (v && v !== "IGNORE") for (const k of Object.keys(n)) if (n[k] === v) n[k] = "";
      n[String(i)] = v;
      return n;
    });
  const mappingOut = (): TripImportMapping => {
    const out: TripImportMapping = {};
    for (const [k, v] of Object.entries(map)) if (v) out[k] = v as TripImportFieldKey | "IGNORE";
    return out;
  };
  const hasDate = fields.some((f) => f.key === "date");

  // ── ขั้น 3: ผลตรวจ ──
  const [mode, setMode] = useState<"map" | "check" | "run">(view.status === "DRAFT" ? "map" : "run");
  const [preview, setPreview] = useState<TripImportPreviewResult | null>(null);
  const [checked, setChecked] = useState<Ticks>({ skipRows: view.options?.skipRows ?? [], samePartyRows: view.options?.samePartyRows ?? [], noPriorPayment: view.options?.noPriorPayment ?? false });
  const [ticks, setTicks] = useState<Ticks>(checked);
  const [checking, setChecking] = useState(false);
  const [fail, setFail] = useState<TripImportFail | null>(null);
  const [filter, setFilter] = useState<"all" | "problem" | "mustfix">("problem");
  const dirty = !sameTicks(ticks, checked);

  const runCheck = async (tk: Ticks) => {
    if (!actions.preview || checking) return;
    setChecking(true);
    setFail(null);
    try {
      const options = { dateFormat, onExisting, skipRows: tk.skipRows, samePartyRows: tk.samePartyRows, noPriorPayment: tk.noPriorPayment };
      const r = await actions.preview({ batchId: view.batchId, mapping: mappingOut(), options });
      if (r.ok) {
        setPreview(r);
        setChecked(tk);
        setMode("check");
      } else setFail(r);
    } catch {
      setFail({ ok: false, code: "UNAVAILABLE", reason: t("err.generic"), reasonEn: t("err.generic") });
    } finally {
      setChecking(false);
    }
  };

  // ── ขั้น 4: นำเข้า ──
  const [prog, setProg] = useState<{ done: number; failed: number; skipped: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [watching, setWatching] = useState(false); // แพ้การแข่ง (BUSY) ⇒ เฝ้าผลจากเซิร์ฟเวอร์
  const [elsewhere, setElsewhere] = useState(false); // ร่างที่เบราว์เซอร์นี้เพิ่งกดนำเข้า (รีเฟรช/แท็บอื่น)
  const stop = useRef(false);
  useEffect(() => {
    // หลังโหลด (ฝั่งเบราว์เซอร์เท่านั้น): ร่างที่มีป้ายกำลังนำเข้า ⇒ จอ "กำลังนำเข้า" + เฝ้าจนสถานะเปลี่ยน
    const on = view.status === "DRAFT" && !running && runMark.alive(view.batchId);
    const id = window.setTimeout(() => setElsewhere(on), 0);
    return () => window.clearTimeout(id);
  }, [view.status, view.batchId, running]);
  const serverBusy = (view.status === "APPLYING" || view.status === "UNDOING") && view.running === true;
  const poll = !running && (watching || elsewhere || serverBusy);
  useEffect(() => {
    if (!poll) return;
    const id = window.setInterval(() => {
      if (view.status === "DRAFT" && elsewhere && !runMark.alive(view.batchId)) setElsewhere(false);
      router.refresh();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [poll, router, view.status, view.batchId, elsewhere]);
  useEffect(() => {
    if (view.status !== "DRAFT") runMark.clear(view.batchId);
  }, [view.status, view.batchId]);
  const total = (view.summary?.create ?? preview?.summary.create ?? 0) as number;
  const runApply = async (hash: string) => {
    if (!actions.apply || running) return;
    setRunning(true);
    setFail(null);
    setWatching(false);
    setMode("run");
    stop.current = false;
    const key = keyOf(view.batchId);
    runMark.set(view.batchId);
    try {
      for (let i = 0; i < 200 && !stop.current; i++) {
        const r = await actions.apply({ batchId: view.batchId, previewHash: hash, idempotencyKey: key });
        if (!r.ok) {
          setFail(r);
          if (r.code === "BUSY") setWatching(true);
          else runMark.clear(view.batchId);
          if (r.code === "STALE_PREVIEW" || r.code === "HAS_MUST_FIX") setMode("check");
          break;
        }
        runMark.set(view.batchId);
        setProg({ done: r.done, failed: r.failed, skipped: r.skipped });
        if (r.status === "APPLIED") {
          runMark.clear(view.batchId);
          router.refresh();
          break;
        }
      }
    } catch {
      runMark.clear(view.batchId);
      setFail({ ok: false, code: "UNAVAILABLE", reason: t("err.generic"), reasonEn: t("err.generic") });
    } finally {
      setRunning(false);
    }
  };
  const [undoing, setUndoing] = useState<UndoTarget | null>(null);

  const title = (
    <div>
      <Link href={base} className={`mb-1 inline-block text-[13px] ${LNK}`}>
        {t("back")}
      </Link>
      <h2 className="text-[19px] font-bold leading-snug [overflow-wrap:anywhere] sm:text-[22px]">{`${t(`kind.${kind}`)} · ${view.fileName}`}</h2>
      {mode === "map" ? <p className="text-[13px]">{t("map.sub", { rows: view.rowCount, cols: view.columnCount })}</p> : null}
    </div>
  );
  const refreshLink = (
    <button type="button" data-testid="trips-import-refresh" className={`${LNK} mt-1 block text-[13px]`} onClick={() => router.refresh()}>
      {t("run.refresh")}
    </button>
  );
  const errNote = fail ? (
    <Note tone={fail.code === "BUSY" || fail.code === "STALE_PREVIEW" ? "warn" : "err"} testid="trips-import-error" extra={{ "data-code": fail.code }} role="alert">
      {reasonOf(fail)}
      {fail.code === "BUSY" ? (
        <>
          <span className="mt-1 block">{t("run.busyBody")}</span>
          {refreshLink}
        </>
      ) : null}
    </Note>
  ) : null;

  // ══════════ ผล / ค้างกลางทาง / ย้อน (สถานะไม่ใช่ร่าง) ══════════
  if (view.status !== "DRAFT") {
    return (
      <section data-testid="trips-import" className="flex min-w-0 flex-col gap-[18px]">
        {title}
        <Steps step={4} done={view.status !== "APPLYING" || undefined} />
        {errNote}
        {view.status === "APPLYING" ? (
          running || serverBusy || (prog && watching) ? (
            <>
              <Progress done={running ? (prog?.done ?? view.done) : view.done} failed={running ? (prog?.failed ?? view.failed) : view.failed} total={total} skipped={running ? (prog?.skipped ?? view.skipped) : view.skipped} kindN={kindN} live={!running} />
              {!running ? refreshLink : null}
            </>
          ) : view.purged ? (
            <Note tone="err" testid="trips-import-file-purged" title={t("run.incompleteTitle", { done: view.done, total, kind: kindN })}>
              <p>{t("run.purgedBody")}</p>
              {actions.undo && caps.undo[kind] ? (
                <button type="button" data-testid="trips-import-undo" className={`${BTN_DG} mt-2 min-h-11`} onClick={() => setUndoing({ batchId: view.batchId, kind, fileName: view.fileName, n: view.done, deadlineText: null })}>
                  {t("done.undoBtn")}
                </button>
              ) : null}
            </Note>
          ) : (
            <Note tone="warn" testid="trips-import-incomplete" title={t("run.incompleteTitle", { done: view.done, total, kind: kindN })}>
              <p>{t("run.incompleteBody")}</p>
              {actions.apply && caps.kinds[kind] ? (
                <button type="button" data-testid="trips-import-continue" className={`${BTN_PRI} mt-2`} onClick={() => runApply(view.previewHash ?? "")}>
                  {t("continue")}
                </button>
              ) : null}
            </Note>
          )
        ) : view.status === "UNDOING" ? (
          <Note tone="warn" testid={serverBusy ? "trips-import-undoing" : "trips-import-undo-halted"} title={serverBusy ? t("run.undoingNow") : t("status.UNDOING")}>
            {serverBusy ? refreshLink : null}
          </Note>
        ) : (
          <Result view={view} kind={kind} unitSlug={unitSlug} D={D} onUndo={actions.undo && caps.undo[kind] ? setUndoing : null} />
        )}
        {undoing && actions.undo ? <ImportUndo target={undoing} action={actions.undo} unitSlug={unitSlug} onClose={() => setUndoing(null)} /> : null}
      </section>
    );
  }

  // ══════════ ขั้น 4: เบราว์เซอร์นี้เพิ่งกดนำเข้า (รีเฟรช/แท็บอื่น · ยังไม่มีผลบนเซิร์ฟเวอร์) ══════════
  if (elsewhere && !running && mode !== "run") {
    return (
      <section data-testid="trips-import" data-elsewhere="true" className="flex min-w-0 flex-col gap-[18px]">
        {title}
        <Steps step={4} />
        <Note tone="info" testid="trips-import-running-elsewhere">
          {t("run.elsewhere")}
          {refreshLink}
        </Note>
        <Progress done={view.done} failed={view.failed} total={view.summary?.create ?? 0} skipped={0} kindN={kindN} live />
      </section>
    );
  }

  // ══════════ ขั้น 4 (เพิ่งกดนำเข้าในหน้านี้) ══════════
  if (mode === "run") {
    return (
      <section data-testid="trips-import" className="flex min-w-0 flex-col gap-[18px]">
        {title}
        <Steps step={4} />
        {errNote}
        <Progress done={prog?.done ?? 0} failed={prog?.failed ?? 0} total={preview?.summary.create ?? total} skipped={prog?.skipped ?? 0} kindN={kindN} />
      </section>
    );
  }

  // ══════════ ขั้น 2 จับคู่คอลัมน์ ══════════
  if (mode === "map" || !preview) {
    const sheets = view.sheets ?? [];
    return (
      <section data-testid="trips-import-mapping" className="flex min-w-0 flex-col gap-[18px]">
        {title}
        <Steps step={2} />
        {view.purged ? <Note tone="err">{t("map.purged")}</Note> : null}
        {errNote}
        <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <table data-testid="trips-import-map-table" className="block w-full border-collapse text-[13.5px] md:table">
              <thead className="hidden md:table-header-group">
                <tr>
                  <th className={TH}>{t("map.colFile")}</th>
                  <th className={TH}>{t("map.colSample")}</th>
                  <th className={`${TH} w-[250px]`}>{t("map.colUse")}</th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group">
                {view.headers.map((h, i) => {
                  const sens = isSensitiveHeader(h);
                  const v = map[String(i)] ?? "";
                  const smp = (view.samples?.[i] ?? []).filter(Boolean);
                  const moneyHint = kind === "BOOKINGS" && !sens && isMoneyHeader(h) && (v === "" || v === "IGNORE");
                  const reqMiss = missing.length > 0 && !sens && v === "";
                  return (
                    <tr key={i} className={CARD_ROW}>
                      <td className={TD}>
                        <b className="[overflow-wrap:anywhere]">{h || `#${i + 1}`}</b>
                      </td>
                      <td className={`${TD} ${sens ? MUT : INK2}`}>
                        <span className={`mr-1.5 text-[11.5px] ${MUT} md:hidden`}>{t("map.colSample")}</span>
                        <span className="[overflow-wrap:anywhere]">{sens ? t("map.sensitiveSample") : smp.length ? smp.join(" · ") : t("map.noSample")}</span>
                      </td>
                      <td className={TD}>
                        <select
                          data-testid={`trips-import-map-${i}`}
                          data-field={v}
                          data-sensitive={sens ? "true" : undefined}
                          aria-label={`${t("map.colUse")}: ${h}`}
                          disabled={sens || !canImport}
                          value={sens ? "IGNORE" : v}
                          onChange={(e) => setCol(i, e.target.value)}
                          className={`${SELECT} ${sens ? "bg-[color:var(--color-surface-2)] text-[color:var(--color-muted)]" : ""} ${reqMiss ? "!border-[1.5px] !border-[color:var(--color-danger)] text-[color:var(--color-danger)]" : ""}`}
                        >
                          {sens ? (
                            <option value="IGNORE">{t("map.sensitive")}</option>
                          ) : (
                            <>
                              <option value="">{t("map.choose")}</option>
                              {fields.map((f) => (
                                <option key={f.key} value={f.key}>
                                  {`${en ? f.labelEn : f.labelTh}${f.required ? " *" : ""}`}
                                </option>
                              ))}
                              <option value="IGNORE">{t("map.ignore")}</option>
                            </>
                          )}
                        </select>
                        {moneyHint ? <div className="mt-1 text-xs text-[color:var(--color-tag-amber)]">{t("map.moneyHint")}</div> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className={`mt-2 text-xs ${MUT}`}>{t("map.footnote")}</p>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {view.headers.some((h) => isSensitiveHeader(h)) ? (
              <Note tone="info" testid="trips-import-sensitive-note">
                {t("map.sensitiveNote", { cols: view.headers.filter((h) => isSensitiveHeader(h)).join(", ") })}
              </Note>
            ) : null}
            <div data-testid="trips-import-required" data-missing={missing.length} className={CARD}>
              <h4 className="text-sm font-bold">{t("map.required")}</h4>
              <ul className="flex list-none flex-col gap-0.5 text-[13.5px]">
                {fields
                  .filter((f) => f.required)
                  .map((f) => {
                    const ok = used.has(f.key);
                    return (
                      <li key={f.key} className={ok ? "" : "text-[color:var(--color-danger)]"}>
                        {ok ? "✓ " : "✗ "}
                        {en ? f.labelEn : f.labelTh}
                        {ok ? "" : ` — ${t("map.missing")}`}
                      </li>
                    );
                  })}
              </ul>
            </div>
            <div className={`${CARD} gap-2.5`}>
              {view.format === "XLSX" && sheets.length > 0 ? (
                <SheetPicker sheets={sheets} current={view.sheet ?? ""} kind={kind} upload={actions.upload} onDone={() => router.refresh()} />
              ) : null}
              {hasDate ? (
                <label className="flex min-w-0 flex-col gap-1">
                  <span className="text-[13px] font-bold">{t("map.dateFormat")}</span>
                  <select data-testid="trips-import-dateformat" value={dateFormat} onChange={(e) => setDateFormat(e.target.value)} className={SELECT} disabled={!canImport}>
                    {(["BE_DMY", "CE_DMY", "ISO"] as const).map((x) => (
                      <option key={x} value={x}>
                        {t(`map.df.${x}`)}
                      </option>
                    ))}
                  </select>
                  <span className={`text-[12.5px] ${MUT}`}>{t("map.dateHint")}</span>
                </label>
              ) : null}
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-[13px] font-bold">{t("map.onExisting", { kind: kindN })}</span>
                <select data-testid="trips-import-onexisting" value={onExisting} onChange={(e) => setOnExisting(e.target.value)} className={SELECT} disabled={!canImport}>
                  <option value="SKIP">{t("map.SKIP")}</option>
                  <option value="BLOCK">{t("map.BLOCK")}</option>
                </select>
                <span className={`text-[12.5px] ${MUT}`}>{t("map.onExistingHint")}</span>
              </label>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[color:var(--color-line)] pt-3.5">
          {canImport ? (
            <>
              <span className={`text-[13px] ${missing.length ? "text-[color:var(--color-danger)]" : INK2}`} role="status">
                {checking ? t("check.checking") : missing.length ? t("map.notReady") : t("map.ready")}
              </span>
              <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                <Link data-testid="trips-import-other-file" href={`${base}/new?kind=${kind}`} className={`${BTN} flex-1 sm:flex-none`}>
                  {t("map.otherFile")}
                </Link>
                <button type="button" data-testid="trips-import-check" disabled={missing.length > 0 || checking || view.purged} aria-busy={checking || undefined} onClick={() => runCheck(ticks)} className={`${BTN_PRI} flex-1 sm:flex-none`}>
                  {checking ? t("check.checking").split("…")[0] + "…" : t("map.next")}
                </button>
              </div>
            </>
          ) : (
            /* T1.10d r2 (มติรอบ 8 ข้อ 6) ▸ ไม่มีสิทธิ์นำเข้าชนิดนี้: ไม่มี "เลือกไฟล์อื่น"/ปุ่มตรวจ/ข้อความขั้นต่อไป ◂ */
            <span data-testid="trips-import-map-readonly" className={`text-[13px] ${INK2}`} role="status">
              {t("map.readonly")}
            </span>
          )}
        </div>
      </section>
    );
  }

  // ══════════ ขั้น 3 ตรวจก่อนนำเข้า ══════════
  return (
    <CheckStep
      {...{ view, kind, kindN, preview, ticks, setTicks, checked, dirty, checking, filter, setFilter, errNote, title, unitSlug, D, reasonOf }}
      onBack={() => setMode("map")}
      onRecheck={() => runCheck(ticks)}
      onApply={() => runApply(preview.previewHash)}
      canApply={!!actions.apply && caps.kinds[kind]}
    />
  );
}

const TH = "whitespace-nowrap border-b border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-2.5 py-2 text-left text-[12.5px] font-bold text-[color:var(--color-ink-soft)]";
const TD = "block border-0 px-0 py-0.5 align-top md:table-cell md:border-b md:border-[color:var(--color-line)] md:px-2.5 md:py-2.5";
const CARD_ROW = "mb-2.5 block rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-2 md:mb-0 md:table-row md:rounded-none md:border-0 md:p-0";

function SheetPicker({ sheets, current, kind, upload, onDone }: { sheets: { name: string; rowCount: number }[]; current: string; kind: ImpKind; upload: UploadAction | null; onDone: () => void }) {
  const t = useTranslations("trips.import");
  const en = useLocale() === "en";
  const [want, setWant] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file: File | undefined) => {
    if (!file || !want || !upload) return;
    setBusy(true);
    setErr(null);
    const fd = new FormData();
    fd.set("file", file);
    fd.set("kind", kind);
    fd.set("sheet", want);
    try {
      const r = await upload(fd);
      if (r.ok) {
        setWant(null);
        onDone();
      } else setErr(en ? r.reasonEn : r.reason);
    } catch (e) {
      setErr(requestTooLarge(e, file.size) ? t("upload.tooBigSent") : t("err.generic"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[13px] font-bold">{t("map.sheet")}</span>
      <select data-testid="trips-import-sheet" value={want ?? current} onChange={(e) => setWant(e.target.value === current ? null : e.target.value)} className={SELECT} disabled={!upload || busy}>
        {sheets.map((s) => (
          <option key={s.name} value={s.name}>
            {t("map.sheetRows", { name: s.name, n: s.rowCount })}
          </option>
        ))}
      </select>
      <span className={`text-[12.5px] ${MUT}`}>{t("map.sheetHint", { n: sheets.length })}</span>
      {want ? (
        <span className="flex flex-col gap-1">
          <span className="text-[12.5px]">{t("map.sheetPick", { name: want })}</span>
          <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => void pick(e.target.files?.[0])} className="text-[13px]" />
        </span>
      ) : null}
      {err ? <span className="text-[12.5px] text-[color:var(--color-danger)]">{err}</span> : null}
    </label>
  );
}

function Progress({ done, failed, total, skipped, kindN, live }: { done: number; failed: number; total: number; skipped: number; kindN: string; live?: boolean }) {
  const t = useTranslations("trips.import");
  const pct = total > 0 ? Math.min(100, Math.round(((done + failed) / total) * 100)) : 0;
  return (
    <div data-testid="trips-import-progress" data-done={done} data-total={total} data-live={live ? "true" : undefined} className="flex min-w-0 flex-col gap-3">
      <h3 className="text-lg font-bold">{t("run.title")}</h3>
      <div className="h-2.5 overflow-hidden rounded-full bg-[color:var(--color-line)]" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done + failed}>
        <i className="block h-full bg-[color:var(--color-ink)]" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[13px]" aria-live="polite">
        <b>{t("run.progress", { done: done + failed, total, kind: kindN })}</b> · {t("run.skipped", { n: skipped })}
        {live ? <span className={`block text-xs ${MUT}`}>{t("run.autoUpdate")}</span> : null}
      </p>
      <Note title={t("run.leaveTitle")}>{t("run.leaveBody")}</Note>
    </div>
  );
}

type CheckProps = {
  view: View;
  kind: ImpKind;
  kindN: string;
  preview: TripImportPreviewResult;
  ticks: Ticks;
  setTicks: (f: (t: Ticks) => Ticks) => void;
  checked: Ticks;
  dirty: boolean;
  checking: boolean;
  filter: "all" | "problem" | "mustfix";
  setFilter: (f: "all" | "problem" | "mustfix") => void;
  errNote: ReactNode;
  title: ReactNode;
  unitSlug: string;
  D: ReturnType<typeof useImpDates>;
  reasonOf: (x: { reason: string; reasonEn: string }) => string;
  onBack: () => void;
  onRecheck: () => void;
  onApply: () => void;
  canApply: boolean;
};
const needsApproval = (r: TripImportPreviewRow) => r.action === "CREATE" && r.issues.some((i) => i.code === "PRICE_NEEDS_APPROVAL");
function rowTone(r: TripImportPreviewRow): { tone: PillTone; key: string } {
  if (r.action === "SKIPPED") return { tone: "draft", key: "SKIPPED" };
  if (r.severity === "MUST_FIX") return { tone: "fix", key: "MUST_FIX" };
  if (r.action === "SKIP_EXISTS") return { tone: "draft", key: "SKIP_EXISTS" };
  if (r.action === "BLOCKED") return { tone: "fix", key: "BLOCKED" };
  if (needsApproval(r)) return { tone: "warn", key: "APPROVAL" };
  return { tone: "ok", key: "CREATE" };
}

function CheckStep(p: CheckProps) {
  const t = useTranslations("trips.import");
  const { preview, kind, kindN, ticks, setTicks, checked, dirty, checking } = p;
  const s = preview.summary;
  const rows = preview.rows;
  const skipN = checked.skipRows.length;
  const problem = rows.filter((r) => r.severity !== "OK" || r.action !== "CREATE");
  const mustRows = rows.filter((r) => r.severity === "MUST_FIX");
  const shown = p.filter === "all" ? rows : p.filter === "mustfix" ? mustRows : problem;
  const hidden = rows.length - shown.length;
  const approvalRows = rows.filter(needsApproval).map((r) => r.rowNo);
  const creating = rows.filter((r) => r.action === "CREATE" && r.severity !== "MUST_FIX");
  const pax = creating.reduce((n, r) => n + (r.pax ?? 0), 0);
  const amount = creating.reduce((n, r) => n + (r.gross ?? 0), 0);
  const isB = kind === "BOOKINGS";
  const moneyIssue = preview.batchIssues.find((i) => i.code === "MONEY_COLUMN_UNMAPPED");
  const blocked: string[] = [];
  if (s.mustFix > 0) blocked.push(t("check.bMustFix", { n: s.mustFix }));
  if (approvalRows.length) blocked.push(t("check.bApproval", { rows: approvalRows.join(", ") }));
  if (isB && !ticks.noPriorPayment) blocked.push(t("check.bNoPrior"));
  if (dirty) blocked.push(t("check.bDirty"));
  if (s.create === 0) blocked.push(t("check.bNothing"));
  const toggle = (key: "skipRows" | "samePartyRows", n: number) =>
    setTicks((x) => ({ ...x, [key]: x[key].includes(n) ? x[key].filter((y) => y !== n) : sortN([...x[key], n]) }));
  const todayIso = new Date().toISOString();

  return (
    <section data-testid="trips-import-preview" data-kind={kind} className="flex min-w-0 flex-col gap-[18px]">
      {p.title}
      <Steps step={3} />
      {p.errNote}
      <div data-testid="trips-import-summary" data-ready={Math.max(0, s.ready - skipN)} data-warn={s.warn} data-mustfix={s.mustFix} data-skip={skipN} className="grid min-w-0 grid-cols-2 gap-2.5 md:grid-cols-4">
        <Stat tone="ok" n={Math.max(0, s.ready - skipN)} label={t("check.ready")} />
        <Stat tone="warn" n={s.warn} label={t("check.warn")} />
        <Stat tone="fix" n={s.mustFix} label={t("check.mustFix")} />
        <Stat n={skipN} label={t("check.skipped")} />
      </div>
      {isB ? (
        <div className="flex min-w-0 flex-col gap-2">
          <Note tone="money" title={t("moneyNote.title")} testid="trips-import-money-note">
            {t("moneyNote.body")}
          </Note>
          <Note title={t("check.reminderTitle")} testid="trips-import-reminder-note">
            {t("check.reminderBody")}
            <Link href={`/app/u/${p.unitSlug}/trips/settings?section=msg`} className={LNK}>
              {t("check.reminderLink")}
            </Link>
          </Note>
          <Note title={t("check.reportTitle")} testid="trips-import-report-note">
            {t("check.reportBody", { date: p.D.date(todayIso) })}
          </Note>
        </div>
      ) : kind === "PRODUCTS" ? (
        <Note tone="info" title={t("check.productsDraftTitle")}>
          {t("check.productsDraftBody")}
        </Note>
      ) : null}
      {moneyIssue ? (
        <Note tone="warn" testid="trips-import-batch-issue-MONEY_COLUMN_UNMAPPED" title={p.reasonOf(moneyIssue)}>
          {t("check.moneyColBody")}
        </Note>
      ) : null}
      {isB ? (
        <label data-testid="trips-import-no-prior-payment" className="flex min-h-11 cursor-pointer items-start gap-2 rounded-[10px] border-[1.5px] border-[color:var(--color-ink)] bg-[color:var(--color-surface)] p-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-[color:var(--color-ink)]" checked={ticks.noPriorPayment} onChange={(e) => setTicks((x) => ({ ...x, noPriorPayment: e.target.checked }))} />
          <span>
            <b>{t("check.noPriorStrong")}</b>
            {t("check.noPriorRest")}
          </span>
        </label>
      ) : null}
      <div className="flex flex-wrap items-center gap-2.5">
        <div data-testid="trips-import-filter" role="group" aria-label={t("check.filterAria")} className="inline-flex max-w-full flex-wrap overflow-hidden rounded-[10px] border border-[color:var(--color-line)]">
          {(
            [
              ["all", t("check.filterAll", { n: rows.length })],
              ["problem", t("check.filterProblem", { n: problem.length })],
              ["mustfix", t("check.filterMustFix", { n: mustRows.length })],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" data-value={k} aria-pressed={p.filter === k} onClick={() => p.setFilter(k)} className={`inline-flex min-h-11 items-center whitespace-nowrap px-3.5 text-[13px] sm:min-h-10 ${p.filter === k ? "bg-[color:var(--color-ink)] font-bold text-[color:var(--color-surface)]" : ""}`}>
              {label}
            </button>
          ))}
        </div>
        <span className="hidden flex-1 sm:block" />
        {preview.issuesCsvReady ? (
          <a data-testid="trips-import-issues-csv" href={`${importBase(p.unitSlug)}/${p.view.batchId}/issues`} download className={BTN_SM}>
            {t("check.csv")}
          </a>
        ) : null}
      </div>
      <table data-testid="trips-import-preview-rows" className="block w-full border-collapse text-[13.5px] md:table">
        <thead className="hidden md:table-header-group">
          <tr>
            <th className={TH}>{t("check.colRow")}</th>
            <th className={TH}>{t("check.colItem", { kind: kindN })}</th>
            <th className={TH}>{t("check.colAction")}</th>
            <th className={TH}>{t("check.colResult")}</th>
            <th className={TH}>
              <span className="sr-only">{t("check.skipRow")}</span>
            </th>
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {shown.map((r) => {
            const tone = rowTone(r);
            const stripe = r.severity === "MUST_FIX" && r.action !== "SKIPPED" ? "border-l-4 border-l-[color:var(--color-danger)] md:border-l-0 md:[&>td:first-child]:shadow-[inset_3px_0_0_var(--color-danger)]" : r.severity === "WARN" ? "border-l-4 border-l-[color:var(--color-tag-amber)] md:border-l-0 md:[&>td:first-child]:shadow-[inset_3px_0_0_var(--color-tag-amber)]" : "";
            const skippedNow = ticks.skipRows.includes(r.rowNo);
            const sameNow = ticks.samePartyRows.includes(r.rowNo);
            const canSame = r.issues.some((i) => i.code === "PHONE_OTHER_CUSTOMER");
            return (
              <tr key={r.rowNo} data-testid="trips-import-prow" data-row={r.rowNo} data-severity={r.severity} data-action={r.action} className={`${CARD_ROW} ${stripe} ${r.action === "SKIPPED" || r.action === "SKIP_EXISTS" ? MUT : ""}`}>
                <td className={`${TD} inline-block w-auto md:table-cell`}>
                  <span className={`mr-1.5 text-[11.5px] ${MUT} md:hidden`}>{t("check.colRow")}</span>
                  {r.rowNo}
                </td>
                <td className={TD}>
                  {r.booker ? <b className="[overflow-wrap:anywhere]">{r.booker}</b> : null}
                  <div className={`${r.booker ? "text-[13px]" : "font-bold"} ${r.booker ? INK2 : ""} [overflow-wrap:anywhere]`}>
                    {p.D.label(r.label)}
                    {isB && r.gross !== null && r.gross !== undefined ? ` · ${baht(r.gross)}` : ""}
                  </div>
                </td>
                <td className={`${TD} inline-block w-auto md:table-cell`}>
                  <span className={`mr-1.5 text-[11.5px] ${MUT} md:hidden`}>{t("check.colAction")}</span>
                  <Pill tone={tone.tone}>{tone.key === "CREATE" ? t("action.CREATE", { kind: kindN }) : t(`action.${tone.key}`)}</Pill>
                </td>
                <td className={TD}>
                  {r.issues.map((i: TripImportIssue, k) => (
                    <div key={`${i.code}-${k}`} data-code={i.code} className={`mt-0.5 text-[13px] ${i.severity === "MUST_FIX" ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-tag-amber)]"}`}>
                      {p.reasonOf(i)}
                    </div>
                  ))}
                  {canSame ? (
                    <label data-testid="trips-import-same-party" className="mt-1.5 flex min-h-11 cursor-pointer items-start gap-2 text-[13px] sm:min-h-0">
                      <input type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-[color:var(--color-ink)]" checked={sameNow} onChange={() => toggle("samePartyRows", r.rowNo)} />
                      {t("check.samePerson")}
                    </label>
                  ) : null}
                  {needsApproval(r) && r.approvalRequestId ? (
                    <a data-testid="trips-import-approval-link" href="/app/approvals" className={`${LNK} text-[13px]`}>
                      {t("check.approvalLink")}
                    </a>
                  ) : null}
                </td>
                <td className={`${TD} pt-1.5 md:pt-2.5`}>
                  {r.severity === "MUST_FIX" || r.action === "SKIPPED" ? (
                    <button type="button" data-testid="trips-import-skip-row" data-row={r.rowNo} aria-pressed={skippedNow} onClick={() => toggle("skipRows", r.rowNo)} className={`${BTN_SM} whitespace-nowrap`}>
                      {skippedNow ? t("check.unskip") : t("check.skipRow")}
                    </button>
                  ) : null}
                </td>
              </tr>
            );
          })}
          {shown.length === 0 ? (
            <tr className="block md:table-row">
              <td colSpan={5} className={`${TD} ${MUT}`}>
                {t("check.noRows")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <p className={`text-xs ${MUT}`}>
        {hidden > 0 ? `${t("check.hidden", { n: hidden })} · ` : ""}
        {t("check.first200")}
      </p>
      <div data-testid="trips-import-confirm-bar" className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[color:var(--color-line)] pt-3.5">
        <div className="min-w-0 text-[13px]" role="status" aria-live="polite">
          <b>
            {t("check.willCreate", { n: s.create, kind: kindN })}
            {isB ? ` · ${t("check.willCreateMoney", { pax, amount: baht(amount) })}` : ""}
          </b>
          {checking ? (
            <div className={INK2}>{t("check.checking")}</div>
          ) : blocked.length ? (
            <div className="mt-0.5 text-[13px] text-[color:var(--color-danger)]">
              {t("check.blockedBy")} {blocked.join(" · ")}
            </div>
          ) : null}
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button type="button" className={`${BTN} flex-1 sm:flex-none`} onClick={p.onBack} disabled={checking}>
            {t("check.backToMap")}
          </button>
          <button type="button" data-testid="trips-import-recheck" className={`${BTN} flex-1 sm:flex-none`} onClick={p.onRecheck} disabled={checking} aria-busy={checking || undefined}>
            {checking ? "…" : t("check.recheck")}
          </button>
          <button type="button" data-testid="trips-import-apply" className={`${BTN_PRI} w-full sm:w-auto`} disabled={!p.canApply || checking || blocked.length > 0} onClick={p.onApply}>
            {t("check.apply", { n: s.create, kind: kindN })}
          </button>
        </div>
      </div>
    </section>
  );
}

function Stat({ tone, n, label }: { tone?: "ok" | "warn" | "fix"; n: number; label: string }) {
  const box =
    tone === "ok"
      ? "border-[color:color-mix(in_srgb,var(--color-tag-green)_28%,white)] bg-[color:var(--color-due-done-bg)]"
      : tone === "warn"
        ? "border-[color:color-mix(in_srgb,var(--color-tag-amber)_30%,white)] bg-[color:var(--color-due-soon-bg)]"
        : tone === "fix"
          ? "border-[color:color-mix(in_srgb,var(--color-danger)_25%,white)] bg-[color:var(--color-due-late-bg)]"
          : "border-[color:var(--color-line)]";
  const num = tone === "ok" ? "text-[color:var(--color-tag-green)]" : tone === "warn" ? "text-[color:var(--color-tag-amber)]" : tone === "fix" ? "text-[color:var(--color-danger)]" : "";
  return (
    <div className={`rounded-xl border px-3.5 py-2.5 ${box}`}>
      <div className={`text-2xl font-bold leading-tight tabular-nums ${num}`}>{n}</div>
      <div className={`text-[12.5px] ${INK2}`}>{label}</div>
    </div>
  );
}

function Result({ view, kind, unitSlug, D, onUndo }: { view: View; kind: ImpKind; unitSlug: string; D: ReturnType<typeof useImpDates>; onUndo: ((t: UndoTarget) => void) | null }) {
  const t = useTranslations("trips.import");
  const en = useLocale() === "en";
  const kindN = t(`kindNoun.${kind}`);
  const done = view.rows.filter((r) => r.status === "DONE" || r.status === "UNDONE" || r.status === "KEPT");
  const failed = view.rows.filter((r) => r.status === "FAILED");
  const review = failed.filter((r) => r.issues.some((i) => i.code === "NEEDS_REVIEW")).length;
  const amount = view.rows.filter((r) => r.status === "DONE").reduce((n, r) => n + (r.gross ?? 0), 0);
  const left = view.undoDeadline ? D.daysUntil(view.undoDeadline) : null;
  const canUndo = !!onUndo && view.status === "APPLIED" && !!view.undoDeadline && left !== null && left >= 0;
  const app = `/app/u/${unitSlug}/trips`;
  const linkOf = (r: View["rows"][number]) =>
    r.refType === "TripBooking" && r.refId ? `${app}/bookings?b=${encodeURIComponent(r.refId)}` : r.refType === "TripProduct" && r.refId ? `${app}/products?p=${encodeURIComponent(r.refId)}` : r.refType === "TripDeparture" && r.refId ? `${app}/departures?dep=${encodeURIComponent(r.refId)}` : null;
  const gotoHref = kind === "BOOKINGS" ? `${app}/bookings?ch=IMPORT&when=all` : kind === "PRODUCTS" ? `${app}/products` : `${app}/departures`;
  const isB = kind === "BOOKINGS";
  return (
    <div data-testid="trips-import-result" className="flex min-w-0 flex-col gap-3.5">
      {view.status === "UNDONE" ? (
        <Note tone="plain" title={t("done.undoneTitle", { date: D.dateTime(view.undoneAt) })} testid="trips-import-undone">
          {t("done.undoneBody", { reason: view.undoReason ?? "", n: view.undone, k: view.kept })}
        </Note>
      ) : failed.length ? (
        <Note tone="warn" title={t("done.failedTitle", { n: view.done, f: failed.length, r: review })}>
          {t("done.failedNote")}
        </Note>
      ) : (
        <Note tone="ok" title={t("done.title", { n: view.done, kind: kindN })}>
          {isB ? t("done.body", { skipped: view.skipped, failed: view.failed, amount: baht(amount) }) : t("done.bodyPlain", { skipped: view.skipped, failed: view.failed })}
        </Note>
      )}
      {view.halted ? (
        <Note tone="err" testid="trips-import-undo-halted" title={t("undo.haltedTitle")} role="alert">
          <BlockerList blockers={view.halted.blockers} />
        </Note>
      ) : null}
      {view.purged ? <p className={`text-xs ${MUT}`}>{t("done.purged")}</p> : null}
      {view.personalHidden ? (
        <Note tone="plain" testid="trips-import-personal-hidden">
          {t("done.hiddenNote")}
        </Note>
      ) : null}
      {done.length ? (
        <table data-testid="trips-import-result-rows" className="block w-full border-collapse text-[13.5px] md:table">
          <thead className="hidden md:table-header-group">
            <tr>
              <th className={TH}>{t("done.colRow")}</th>
              <th className={TH}>{t("done.colItem", { kind: t(`kind.${kind}`) })}</th>
              {isB ? <th className={`${TH} text-right`}>{t("done.colAmount")}</th> : null}
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {done.map((r) => {
              const href = linkOf(r);
              return (
                <tr key={r.rowNo} data-row={r.rowNo} data-status={r.status} className={`${CARD_ROW} ${r.status !== "DONE" ? MUT : ""}`}>
                  <td className={`${TD} inline-block w-auto md:table-cell`}>
                    <span className={`mr-1.5 text-[11.5px] ${MUT} md:hidden`}>{t("done.colRow")}</span>
                    {r.rowNo}
                  </td>
                  <td className={TD}>
                    {href && r.status === "DONE" ? (
                      <a data-testid="trips-import-created-link" href={href} className={LNK}>
                        {r.refCode ?? D.label(r.label)}
                      </a>
                    ) : (
                      <span className={r.status === "UNDONE" ? "line-through" : ""}>{r.refCode ?? D.label(r.label)}</span>
                    )}{" "}
                    <span className="[overflow-wrap:anywhere]">
                      {[r.booker, r.refCode ? D.label(r.label) : null].filter(Boolean).join(" · ")}
                    </span>
                    {view.personalHidden ? <span data-testid="trips-import-row-status">{t(`rowStatus.${r.status}`)}</span> : null}
                    {r.status === "KEPT" ? <div className="text-[12.5px] text-[color:var(--color-tag-amber)]">{(r.issues.at(-1) && (en ? r.issues.at(-1)!.reasonEn : r.issues.at(-1)!.reason)) || ""}</div> : null}
                  </td>
                  {isB ? (
                    <td className={`${TD} tabular-nums md:text-right`}>
                      <span className={`mr-1.5 text-[11.5px] ${MUT} md:hidden`}>{t("done.colAmount")}</span>
                      {r.gross !== null && r.gross !== undefined ? baht(r.gross) : "–"}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      {failed.length ? (
        <div data-testid="trips-import-failed-rows" className="flex min-w-0 flex-col gap-2">
          <b className="text-sm">{t("done.failedHead")}</b>
          <ul className="flex flex-col gap-1.5 text-[13.5px]">
            {failed.map((r) => (
              <li key={r.rowNo} data-row={r.rowNo} className="rounded-lg border border-[color:var(--color-line)] px-3 py-2">
                <b>{`${t("check.colRow")} ${r.rowNo}`}</b> · {[r.booker, D.label(r.label)].filter(Boolean).join(" · ") || t(`rowStatus.${r.status}`)}
                {r.issues.map((i, k) => (
                  <div key={k} data-code={i.code} className="text-[13px] text-[color:var(--color-danger)]">
                    {i.code === "NEEDS_REVIEW" ? <Pill tone="warn">{t("done.needsReview")}</Pill> : null} {en ? i.reasonEn : i.reason}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {view.status === "APPLIED" ? (
          <Link data-testid="trips-import-goto-bookings" href={gotoHref} className={BTN_PRI}>
            {t("done.goto", { kind: kindN })}
          </Link>
        ) : null}
        <Link href={importBase(unitSlug)} className={BTN}>
          {t("done.history")}
        </Link>
        {canUndo ? (
          <button
            type="button"
            data-testid="trips-import-undo"
            className={`${BTN_DG} min-h-11`}
            onClick={() => onUndo!({ batchId: view.batchId, kind, fileName: view.fileName, n: view.done, deadlineText: view.undoDeadline ? D.date(view.undoDeadline) : null })}
          >
            {t("done.undoBtn")}
          </button>
        ) : null}
      </div>
      {view.status === "APPLIED" && view.undoDeadline ? (
        left !== null && left >= 0 ? (
          <p className={`text-xs ${MUT}`}>
            {t("done.undoNote", { date: D.date(view.undoDeadline) })}
            {isB ? t("done.undoNoteBookings") : ""}
          </p>
        ) : (
          <p data-testid="trips-import-undo-expired" className={`text-xs ${MUT}`}>
            {t("undo.expiredTitle", { date: D.date(view.undoDeadline) })}
          </p>
        )
      ) : null}
    </div>
  );
}

