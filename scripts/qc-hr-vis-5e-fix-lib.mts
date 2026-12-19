// QC HR VIS-5e · fix round (2 Dec) — checks F-* of qc-hr-vis-5e.mts · ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
//   rows 5 · 7 · 11 · 12 · 14 · B11 display · en plurals of ledger/hr-briefs/hr-brief-VIS-5e-FIX.md, judged on what the real pages/components render (Next request scope + lane DB) or on pure vectors ·
//   pure controls of the judges opened for this round live in the core lib / a-lib (cDialogOk · aSysCondOk · vis5eEnPluralOk) · contract + walker list: ledger/wo-notes/hr-VIS-5e-FIX-oracle.md
import { createRequire } from "node:module";
import { join } from "node:path";
import { type Any, type Def, ROOT, rd, errText, fileAt, srcFiles, qc4Env, makeFixtures, cleanupFx, residueOf, dbDate, tagOf } from "./qc-hr-lib.mjs";
import { C_DIALOG, cDialogOk, VIS5E_PLURAL_BLOCKS, pinnedBase, vis5eOk, hunksAt, flatJ, TH, EN, type Hk } from "./qc-hr-vis-5e-lib.mjs";
import { renderPage, renderTree, inScope, loadClientSet, h, textOfHtml, elOf, idsWith, type Rendered } from "./qc-hr-vis-5-lib.mjs";
import { retiredAt, retiredLine } from "./qc-hr-retired.mjs"; // ORACLE-EDIT (audit 1214 POST3 · COMMON §H.1) ▸ F-C12 file freeze ◂
import { mmIsMainFile } from "./qc-hr-main-merge-set.mjs"; // ORACLE-EDIT (audit 1214 POST3) ▸ F-N1 live freeze re-pinned through the main-merge set ◂
import { F2_DEFS, f2Run } from "./qc-hr-vis-5e-fix2-lib.mjs"; // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ▸ fix round 2 (F2-*) rides on the F section: registered below, run at the end of fRun ◂

/** head the fix round starts from (merge branch after the lane-D oracle) — env QC_VIS5E_FIX_BASE */
export const VIS5E_FIX_BASE = "e6e03919b0cad4254b40ab17018727da0a075b7e";
const d = (id: string, g: string, sev: "C" | "M", base: "RED" | "GREEN", t: string): Def => [id, g, sev === "C" ? "CRITICAL" : "MAJOR", base, t];
export const F_DEFS: Def[] = [
 d("F-P1", "plurals", "M", "RED", "[pure] every en value of the lane A/B/C blocks with a counted noun ({n} days · times · shifts · changes · people · items · branches …) rendered by next-intl: n=1 → no «1 days» · n=2 and n=0 → exactly the text of today · th value of those keys byte-identical to the fix base"),
 d("F-N1", "fix judges", "M", "GREEN", "[pure] [control] cDialogOk on the REAL shared dialog: the optional cancelLabel prop (both spellings) accepted · refused: unmarked · lane A · other default · required prop · a second change · pending text · no label change · [live] the dialog file is unchanged or accepted"),
 d("F-R5", "row 5", "M", "RED", "[render] RosterBoard (props of the real roster page, publish allowed) with the dialogs open: the generate AND the publish sheet have a cancel button «Cancel» on en · «ยกเลิก» on th"),
 d("F-C5", "row 5", "M", "GREEN", "[render] [control] the shared ConfirmDialog without the new prop (every other module): cancel button «ยกเลิก» on th and en, as today"),
 d("F-R11", "row 11", "M", "RED", "[render] HrTodayBoard: the bar of a leave row shows exactly «<shift> 12:00–20:00» (th · en) · the leave type is still in the status column · bars of normal / late rows unchanged"),
 d("F-R12a", "row 12", "M", "RED", "[render] time report + OT report (th · en): every cell of a minute column (rows + totals; 0 · 18 · 60 · 3374 · 10080) prints hours/minutes in ONE format per column («H ชม. [M นาที]» / «H h [M min]» or «H:MM») with the right value — no raw minutes · the SCREEN header of those columns has no «(นาที)» / «(min)» (the rest of the label and every other header unchanged)"),
 d("F-C12", "row 12", "C", "GREEN", "[pure] [control] CSV/XLSX input of the same DTO still carries the raw minutes AND the catalog headers with «(นาที)» / «(min)» (reportTable th + en · CSV text) and reports.ts / reports-rules.ts are byte-identical to the fix base"),
 d("F-R12b", "row 12", "M", "RED", "[db] run page of a branch manager (hr-run2-minutes): worked / unpaid leave / holiday columns print hours/minutes in ONE format per column, no raw minutes · right values · no ฿"),
 d("F-R7", "row 7", "M", "RED", "[db] payroll page, viewer × ?view= matrix (engine 1 and 2 shops): a view that is not in the viewer's own sub-nav shows an existing no-access text (hr.hub.noAccess | hr.ytd.err_NO wording) and no form/table/button — never an empty page · a view in the sub-nav does not show it"),
 d("F-C7", "row 7", "C", "GREEN", "[db] [control] no new access: the sub-nav of every viewer is exactly today's list"),
 d("F-C1", "R1 inventory", "M", "GREEN", "[db] [control] payroll page rendered for the payroll-key viewer and for the same keys linked to an employee (payrollSelf): identical hr-run2* ids on 4 states (draft + drawer + flash · empty period · approved) · together they show every hr-run2* row the inventory no longer hides from payrollSelf · hr-run2-excluded shows only for the branch-limited payroll viewer ⇒ its row keeps payrollSelf in hiddenFor"),
 d("F-R14", "row 14", "M", "RED", "[db] HR system page, 14 viewers (th · en): the link to /app/settings/connections is there exactly when the destination serves the viewer — asked from the destination itself: hidden when BOTH its actions (link / unlink, empty form, nothing written) throw ForbiddenError, shown otherwise"),
 d("F-R4", "B11 display (R4)", "C", "RED", "[db] v1 «กลับรายการ» dialog of the real payroll page (engine-1 shop run view · engine-2 shop ?view=history): its action redirects back to the payroll page with a code (?r2=, no reason text in the URL) and the page that opens shows ONE line — refusal = today's RUN2_MSG text in role=alert · success = hr.run2.reversed in role=status (th · en) · stored row as before"),
 d("F-Z1", "residue", "M", "GREEN", "[db] fix-round fixtures removed"),
];
F_DEFS.push(...F2_DEFS); // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ◂
type Chk = (id: string, ok: boolean, want: string, got: string) => void;
const L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok";
const j = (p: string | null): Any => { try { return JSON.parse(p ?? "{}"); } catch { return {}; } };
const req = createRequire(join(ROOT, "src", "qc-vis5e-fix-anchor.cjs"));

// ═════════════ plurals ═════════════
const NOUNS = "days|times|shifts|changes|people|items|branches|employees|warnings|requests|months|columns|lines|slots|fixes|minutes|persons|staff members";
/** keys (with the counted variable) that print a plural noun right behind a placeholder: `{n} [up to two words] days` */
function counted(en: Record<string, unknown>): { key: string; v: string }[] {
 return Object.entries(en).flatMap(([key, val]) => (typeof val === "string" && VIS5E_PLURAL_BLOCKS.some((b) => key.startsWith(`hr.${b}.`)) ? [...val.matchAll(new RegExp(`\\{(\\w+)\\} (?:[a-z-]+ ){0,2}?(?:${NOUNS})\\b`, "g"))].map((m) => ({ key, v: m[1]! })) : []));
}
/** pure: what is wrong with the en value `now` whose base value was `was` */
export function pluralBad(was: string, now: string, v: string): string | null {
 const NI = req("next-intl"), tags = (s: string) => s.replace(/<\/?\w+>/g, ""), vars = [...new Set([...was.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))];
 const say = (s: string, one: string, n: number) => { try { return String(NI.createTranslator({ locale: "en", messages: { k: tags(s) }, timeZone: "Asia/Bangkok", onError: (e: Any) => { throw e; } })("k", Object.fromEntries(vars.map((x) => [x, x === one ? n : 2])))); } catch (e) { return `throw ${errText(e).slice(0, 40)}`; } };
 const lit = (n: number) => tags(was).replace(/\{(\w+)\}/g, (_m, x: string) => String(x === v ? n : 2));
 for (const n of [2, 0, 7]) if (say(now, v, n) !== lit(n)) return `n=${n}: «${say(now, v, n).slice(0, 50)}» ≠ today's text`;
 const one = say(now, v, 1), m = new RegExp(`(?<![\\d.,])1 (?:[a-z-]+ ){0,2}?(?:${NOUNS})\\b`).exec(one);
 return m ? `«${m[0]}»` : one.startsWith("throw") ? one : null;
}

// ═════════════ hours/minutes columns ═════════════
/** pure: cells of one column → problems ([] = one hours/minutes format, right values) */
export function hmBad(cells: { min: number; text: string }[], lc: "th" | "en"): string[] {
 const fam = cells.map(({ min, text }) => {
  const t = text.trim(), c = /^([\d,]+):([0-5]\d)$/.exec(t), w = (lc === "th" ? /^([\d,]+) ชม\.(?: (\d{1,2}) (นาที|น\.))?$/ : /^([\d,]+) (?:h|hrs?)(?: (\d{1,2}) (min|m))?$/).exec(t), m = c ?? w;
  if (!m) return { k: "raw", bad: `${min}→«${t}»` };
  const got = Number(m[1]!.replace(/,/g, "")) * 60 + Number(m[2] ?? 0);
  return { k: c ? "colon" : `words:${w![3] ?? ""}`, bad: got === min && Number(m[2] ?? 0) < 60 ? "" : `${min}→«${t}» (= ${got} min)` };
 });
 const ks = new Set(fam.map((f) => (f.k === "words:" ? "words" : f.k.split(":")[0]!))), units = new Set(fam.map((f) => f.k).filter((k) => /^words:./.test(k)));
 return [...fam.map((f) => f.bad).filter(Boolean), ...(ks.size > 1 || units.size > 1 ? [`mixed formats ${[...ks, ...units].join("/")}`] : [])];
}

// ═════════════ dialogs open (SSR) ═════════════
/** run `f` while every ConfirmDialog renders its open state (its only `useState(false)` answers true) */
async function dialogsOpen<T>(f: () => Promise<T>): Promise<T> {
 const R = req("react"), orig = R.useState;
 R.useState = (init: unknown) => { const r = orig(init); return init === false && /\bat ConfirmDialog\b/.test((new Error().stack ?? "").split("\n").slice(2, 4).join("\n")) ? [true, r[1]] : r; };
 // ORACLE-EDIT (audit 1214 POST3 · test environment only) ▸ the shared dialog now renders through createPortal(…, document.body) once mounted (origin/main f8907e7ca · bc7cde314);
 //   forcing its useState(false) flags open also forces "mounted", and server rendering has no document ⇒ ReferenceError before any text. While open-forced: a stand-in
 //   document.body and createPortal = render in place (what the browser shows inside <body>). The judged texts are unchanged ◂
 const RD = req("react-dom"), origPortal = RD.createPortal, g = globalThis as Any, hadDoc = "document" in g, origDoc = g.document;
 RD.createPortal = (node: unknown) => node;
 if (!hadDoc) g.document = { body: {} };
 try { return await f(); } finally { R.useState = orig; RD.createPortal = origPortal; if (!hadDoc) delete g.document; else g.document = origDoc; }
}
const cancelOf = (sheet: string) => [...sheet.matchAll(/<button\b[^>]*type="button"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => textOfHtml(m[1]!)).join("/") || "∅";

export async function fRun(x: { BASE: string; chk: Chk; imp: (s: string) => Promise<Any>; SUITE: string }): Promise<void> {
 const { BASE, chk, imp, SUITE } = x, PIN = pinnedBase(VIS5E_FIX_BASE, BASE, "QC_VIS5E_FIX_BASE");
 const thN = flatJ(j(rd(TH))), enN = flatJ(j(rd(EN))), thP = flatJ(j(fileAt(PIN, TH))), enP = flatJ(j(fileAt(PIN, EN)));
 // F-P1
 {
  const src = [...srcFiles("src/lib/modules/hr"), ...srcFiles("src/app/app/me"), ...srcFiles("src/app/app/sys/[id]/hr"), "src/app/app/sys/[id]/page.tsx"].map((f) => rd(f)).join("\n"), used = (k: string) => new RegExp(`\\b${k.split(".").pop()!.replace(/[^\w]/g, "")}\\b`).test(src);
  const list = counted(enP).filter((c) => used(c.key)), bad = list.flatMap(({ key, v }) => { const b = pluralBad(String(enP[key]), String(enN[key] ?? ""), v); return [...(b ? [`${key}{${v}}: ${b}`] : []), ...(thN[key] !== thP[key] ? [`${key}: th changed`] : [])]; });
  const good = "{n, plural, one {# day} other {# days}} left", ctl = pluralBad("{n} days left", good, "n") === null && pluralBad("{n} days left", "{n} days left", "n") !== null && pluralBad("{n} days left", "{n, plural, one {# day} other {# day}} left", "n") !== null && pluralBad("{n} days left", "{n, plural, one {# days} other {# days}} left", "n") !== null && pluralBad("{n} times · {m} min", "{n, plural, one {# time} other {# times}} · {m} min", "n") === null && list.length >= 40;
  chk("F-P1", !bad.length && ctl, "no «1 days»", `${bad.length} of ${list.length}: ${L(bad, 70)} control=${ctl}`);
 }
 // F-N1
 {
  const src = fileAt(PIN, C_DIALOG) ?? "", M = " // HR VIS-5e · C ◂", put = (dflt: string, lab: string, type = "  cancelLabel?: string;") => src.replace("  testId?: string;\n};", `  testId?: string;\n${type}${M}\n};`).replace("  testId,\n}: Props)", `  testId,\n  ${dflt},${M}\n}: Props)`).replace("\n                  ยกเลิก\n", `\n                  ${lab}{/* HR VIS-5e · C ◂ */}\n`);
  const hs = (mark = "HR VIS-5e · C ◂"): Hk[] => [1, 2, 3].map(() => ({ added: [`x // ${mark}`], removed: [] })), J = (n: string, hh = hs()) => cDialogOk(src, n, hh), ok1 = put('cancelLabel = "ยกเลิก"', "{cancelLabel}"), ok2 = put("cancelLabel", '{cancelLabel ?? "ยกเลิก"}');
  const bad = [...([["default", ok1], ["nullish", ok2]] as const).filter(([, n]) => J(n) !== true).map(([k, n]) => `refused:${k}:${J(n)}`),
   ...([["same", src], ["otherDefault", put('cancelLabel = "Cancel"', "{cancelLabel}")], ["required", put('cancelLabel = "ยกเลิก"', "{cancelLabel}", "  cancelLabel: string;")], ["noDefault", put("cancelLabel", "{cancelLabel}")], ["labelKept", put('cancelLabel = "ยกเลิก"', "ยกเลิก")], ["pendingText", ok1.replace("กำลังทำรายการ…", "Working…")], ["classChanged", ok1.replace("btn btn-ghost text-sm\" onClick={() => setOpen(false)}", "btn text-sm\" onClick={() => setOpen(false)}")], ["overlayClose", ok1.replace("onClick={() => setOpen(false)}\n        >", ">")], ["extraProp", ok1.replace("  testId?: string;", "  testId?: string;\n  foo?: string;")]] as const).filter(([, n]) => J(n) === true).map(([k]) => `accepted:${k}`),
   ...(J(ok1, hs("x")) === true ? ["accepted:unmarked"] : []), ...(J(ok1, hs("HR VIS-5e · A ◂")) === true ? ["accepted:laneA"] : []), ...(new Set([src, ok1, ok2]).size !== 3 || !/cancelLabel\?/.test(ok1) ? ["control patch did not apply"] : [])];
  const live0 = rd(C_DIALOG) === (fileAt(BASE, C_DIALOG) ?? "") || vis5eOk(BASE, C_DIALOG), live = live0 === true || mmIsMainFile(C_DIALOG) ? true : live0; // ORACLE-EDIT (audit 1214 POST3) ▸ the shared dialog was rebuilt by the audited accounting release on origin/main (f8907e7ca · bc7cde314: portal to <body>, focus trap, controlled mode — the VIS-5e cancelLabel prop kept): byte-equal to the pinned release (MM_MAINS) = main's own · any other edit still fails ◂
  const hm = [hmBad([{ min: 0, text: "0 ชม." }, { min: 18, text: "0 ชม. 18 นาที" }, { min: 10080, text: "168 ชม." }], "th").length === 0, hmBad([{ min: 0, text: "0:00" }, { min: 3374, text: "56:14" }], "en").length === 0, hmBad([{ min: 60, text: "1 h 0 min" }, { min: 18, text: "0 h 18 min" }], "en").length === 0, hmBad([{ min: 0, text: "0" }, { min: 18, text: "18" }, { min: 60, text: "1 ชม. 0 นาที" }], "th").length > 0, hmBad([{ min: 10080, text: "10080 min" }], "en").length > 0, hmBad([{ min: 60, text: "1:00" }, { min: 18, text: "0 h 18 min" }], "en").length > 0, hmBad([{ min: 3374, text: "56 ชม. 41 นาที" }], "th").length > 0, hmBad([{ min: 90, text: "90 นาที" }], "th").length > 0];
  if (hm.includes(false)) bad.push(`hm judge ${hm.map(Number).join("")}`);
  chk("F-N1", !bad.length && live === true, "all controls", `${L(bad)} live=${live} hunks=${hunksAt(BASE, C_DIALOG).length}`);
 }
 await loadClientSet();
 // F-C5
 const CD = await imp("@/components/ui/ConfirmDialog"), plain = async (lc: "th" | "en") => (CD.__err ? `err ${CD.__err}` : await dialogsOpen(async () => cancelOf(elOf((await renderTree(h(CD.default, { triggerLabel: "t", title: "T", confirmLabel: "OK", action: async () => undefined, testId: "qc-dlg" }), lc)).html, "qc-dlg-sheet"))));
 const c5 = { th: await plain("th"), en: await plain("en") };
 chk("F-C5", c5.th === "ยกเลิก" && c5.en === "ยกเลิก", "«ยกเลิก» both", JSON.stringify(c5));
 // F-R11
 {
  const HU = await imp("@/lib/modules/hr/hub-ui"), slot = (o: Any) => ({ slotKey: "s", dayId: null, shift: { name: "Pm", startMin: 720, endMin: 1200, crossesMidnight: false }, inAt: null, outAt: null, method: null, breaks: [], status: "ON_TIME", phase: "DONE", final: true, stored: true, stale: false, lateMin: 0, earlyOutMin: 0, workedMin: 480, otMin: 0, missingOut: false, leave: null, ...o });
  const row = (id: string, o: Any) => ({ employeeId: id, name: `QC ${id}`, initial: "Q", position: null, borrowed: false, slots: [slot(o)] });
  const board = { day: "2026-11-14", prevDay: "2026-11-13", nextDay: "2026-11-15", todayKey: "2026-11-20", unitSel: "all", units: [], canClockFor: false, alerts: [], totals: { workedMin: 0, counts: {} }, rows: [row("lv", { status: "LEAVE", workedMin: 0, leave: { label: "QCLeaveType", pending: false } }), row("ok", { inAt: "2026-11-14T05:00:00.000Z", outAt: "2026-11-14T13:00:00.000Z" }), row("late", { status: "LATE", lateMin: 9, inAt: "2026-11-14T05:09:00.000Z", outAt: "2026-11-14T13:00:00.000Z" })] };
  const bad: string[] = [];
  for (const lc of ["th", "en"] as const) {
   const r = HU.__err ? { html: "", err: String(HU.__err) } : await renderTree(h(HU.HrTodayBoard, { board }), lc);
   if (r.err) { bad.push(`${lc} ${r.err}`); continue; }
   for (const id of ["lv", "ok", "late"]) {
    const el = elOf(r.html, `hr-hub-board-row-${id}`), bars = [...el.matchAll(/<span\b[^>]*style="left:[^"]*width:[^"]*"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => textOfHtml(m[1]!));
    if (bars.length !== 1 || bars[0] !== "Pm 12:00–20:00") bad.push(`${lc} ${id}: bar «${bars.join("/")}»`);
    if (id === "lv" && !textOfHtml(el.slice(el.lastIndexOf("shrink-0 items-center"))).includes("QCLeaveType")) bad.push(`${lc} lv: leave type gone from the status column`);
   }
  }
  chk("F-R11", !bad.length, "«Pm 12:00–20:00»", L(bad));
 }
 // F-R12a · F-C12
 {
  const RU = await imp("@/lib/modules/hr/reports-ui"), RR = await imp("@/lib/modules/hr/reports-rules"), bad: string[] = [], c12: string[] = [], VAL = [0, 18, 60, 3374, 10080];
  if (RU.__err || RR.__err) { bad.push(String(RU.__err ?? RR.__err)); c12.push(String(RR.__err ?? "ui import")); } else for (const rep of ["time", "ot"]) for (const lc of ["th", "en"] as const) {
   const cols = RR.REPORT_CATALOG[rep].columns as Any[], mins = cols.filter((c) => /Min$/.test(c.key)).map((c) => c.key as string), val = (n: number) => Object.fromEntries(cols.map((c) => [c.key, c.cls === "$" ? "1.00" : /Min$/.test(c.key) ? String(n) : c.sum ? "2" : "x"]));
   const rows = VAL.map((n, i) => ({ employeeId: `qcE${i}`, values: val(n) })), totals = val(VAL.reduce((a, b) => a + b, 0)), dto = { ok: true, report: rep, period: "2026-11", unitId: null, columns: cols.map((c) => ({ key: c.key, label: lc === "en" ? c.en : c.th })), rows, totals, warnings: [], notes: [] };
   const r = await renderTree(h(RU.HrReportsSection, { systemId: "S", viewer: { role: "OWNER", unitAccess: [], permissions: {}, userId: "qc-vis5e-f" }, allowed: [rep], report: rep, period: "2026-11", unitId: null, units: [], dto }), lc);
   if (r.err) bad.push(`${rep}/${lc} ${r.err}`);
   const cells = (id: string) => [...elOf(r.html, id).matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((m) => textOfHtml(m[1]!));
   for (const k of mins) { const i = cols.findIndex((c) => c.key === k), list = [...VAL.map((n, q) => ({ min: n, text: cells(`hr-report-row-qcE${q}`)[i] ?? "∅" })), { min: Number(totals[k]), text: cells("hr-report-totals")[i] ?? "∅" }], b = hmBad(list, lc); if (b.length) bad.push(`${rep}/${lc} ${k}: ${L(b, 2)}`); }
   const ths = [...elOf(r.html, "hr-report-table").matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((m) => textOfHtml(m[1]!)), UNIT = /\s*\((?:นาที|min)\)$/; // row 12 ruling 2 Dec: header changed at render time only
   const hb = cols.flatMap((c, i) => { const label = String(lc === "en" ? c.en : c.th), want = mins.includes(c.key) ? label.replace(UNIT, "") : label; return ths[i] === want ? [] : [`«${ths[i]}» want «${want}»`]; });
   if (hb.length) bad.push(`${rep}/${lc} header ${hb.length}: ${L(hb, 2)}`);
   if (!mins.some((k) => UNIT.test(String(cols.find((c) => c.key === k)![lc])))) c12.push(`${rep}/${lc}: catalog has no unit in its headers (control)`);
   if (!mins.length) bad.push(`${rep}: no minute column (catalog changed?)`);
   const tb: string[][] = RR.reportTable({ report: rep, keys: cols.map((c) => c.key), rows: rows.map((q) => q.values), totals, locale: lc }), csv = new TextDecoder().decode(RR.reportBytes(tb, "CSV")), at = tb.findIndex((l) => l.includes("3374")), i0 = tb[at]?.indexOf("3374") ?? -1;
   if (at < 0 || !VAL.every((n) => tb.some((l) => l[i0] === String(n))) || !csv.includes("10080") || /\d (ชม\.|h\b)|56:14/.test(csv)) c12.push(`${rep}/${lc}`);
   if (JSON.stringify(tb[0]) !== JSON.stringify(cols.map((c) => (lc === "en" ? c.en : c.th))) || !cols.every((c) => csv.split(/\r?\n/)[0]!.includes(String(lc === "en" ? c.en : c.th)))) c12.push(`${rep}/${lc}: file header changed`);
  }
  const retC12 = retiredAt("qc-hr-vis-5e", "F-C12.files"); if (retC12) console.log(retiredLine(retC12)); /* ORACLE-EDIT (audit 1214 POST3 · COMMON §H.1) 19 Dec ▸ F-C12: the byte freeze of reports.ts · reports-rules.ts vs the fix base is RETIRED once VIS-5e's merge ab48e25f3 is an ancestor (POST3 tax-year = PAID by actual pay date) · raw minutes + catalog headers in reportTable/CSV (th + en) stay judged ◂ */
  if (!retC12) for (const f of ["src/lib/modules/hr/reports.ts", "src/lib/modules/hr/reports-rules.ts"]) if (rd(f) !== (fileAt(PIN, f) ?? "∅")) c12.push(`${f.split("/").pop()} changed`);
  chk("F-R12a", !bad.length, "one hours/minutes format per column", `${bad.length}: ${L(bad, 8)}`);
  chk("F-C12", !c12.length, "raw minutes in the files", L(c12));
 }
 try { await fDb(chk, imp, SUITE, thN, enN); } catch (e) { console.log(`🔴 fix-round DB part: ${errText(e)} ${(e as Error)?.stack?.split("\n").slice(1, 3).join(" | ")}`); }
 await f2Run(x); // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ◂ fix round 2
}

/** sub-nav of the payroll page per viewer, today (fix base) — engine 2 shop / engine 1 shop */
const ALLV = ["run", "hours", "adjust", "profiles", "docs", "ytd", "history"];
async function fDb(chk: Chk, imp: (s: string) => Promise<Any>, SUITE: string, thN: Record<string, unknown>, enN: Record<string, unknown>): Promise<void> {
 const { P, coreHash } = await qc4Env(SUITE), SYS = (await import("@/lib/modules/system/service" as string)) as Any;
 const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q"), SLUG = `qc-hr-v5ef-${tag}`, fx = makeFixtures(P, coreHash, SLUG);
 const mute = async <T,>(f: () => Promise<T>): Promise<T> => { const e = console.error; console.error = () => undefined; try { return await f(); } finally { console.error = e; } };
 try {
  const T = await fx.newTenant("", "QC V5eF shop"), U1 = await fx.newUnit(T, `QCV5eF one ${tag}`, "u1"), U2 = await fx.newUnit(T, `QCV5eF two ${tag}`, "u2");
  const S1 = (await SYS.createSystem(T, "HR", `HR ${tag}`)).id as string, S2 = (await SYS.createSystem(T, "HR", `HRv2 ${tag}`)).id as string;
  for (const s of [S1, S2]) for (const u of [U1, U2]) await SYS.linkUnit(T, s, u).catch(() => undefined);
  await P.appSystem.update({ where: { id: S2 }, data: { settings: { hrPayroll: { engineVersion: 2 } } } });
  const PK = { "hr.payroll.read": true, "hr.payroll.create": true, "hr.payroll.approve": true, "hr.payroll.pay": true, "hr.payroll.reverse": true };
  const mk = (k: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>) => fx.mkUser(T, k, `QCV5eF ${k} ${tag}`, r, ua, p);
  const W: Record<string, Any> = { owner: await mk("owner", "OWNER", [], {}), pay: await mk("pay", "STAFF", [], PK), paySelf: await mk("payself", "STAFF", [], PK), payU1: await mk("payu1", "STAFF", [U1], PK), mgr: await mk("mgr", "MANAGER", [], {}), mgrU1: await mk("mgru1", "MANAGER", [U1], {}), key: await mk("key", "STAFF", [], { "hr.employee.create": true }), member: await mk("member", "STAFF", [], {}), kiosk: await mk("kiosk", "STAFF", [U1], { "hr.attendance.create": true }),
   stock: await mk("stock", "STAFF", [], { "hr.payadjust.request": true }), linker: await mk("linker", "STAFF", [], { "systems.link.create": true }), unlinker: await mk("unlinker", "STAFF", [U1], { "systems.link.delete": true }), sysAll: await mk("sysall", "STAFF", [], { "systems.*": true }), hrAll: await mk("hrall", "STAFF", [], { "hr.*": true }) };
  const e1 = await fx.mkEmp(T, S2, `QCV5eF e1 ${tag}`, { unitId: U1, startDate: "2020-01-01" }), e2 = await fx.mkEmp(T, S2, `QCV5eF e2 ${tag}`, { unitId: U1, startDate: "2020-01-01" });
  const e4 = await fx.mkEmp(T, S2, `QCV5eF e4 ${tag}`, { unitId: U2, startDate: "2020-01-01" }); await fx.mkEmp(T, S2, `QCV5eF e5 ${tag}`, { unitId: U1, startDate: "2020-01-01", linkedUserId: W.paySelf.id });
  await fx.mkEmp(T, S1, `QCV5eF e3 ${tag}`, { unitId: U1, startDate: "2020-01-01" });
  // ── row 5 · roster dialogs ──
  {
   const RP = await imp("@/app/app/sys/[id]/hr/roster/page"), RB = await imp("@/lib/modules/hr/roster-ui"), bad: string[] = [], wk = new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10);
   for (const lc of ["th", "en"] as const) {
    const pg: Rendered = RP.__err ? { html: "", client: [], clientText: "", err: String(RP.__err) } : await mute(() => renderPage(RP, W.owner.cookie, `/app/sys/${S2}/hr/roster`, { id: S2 }, { week: wk }, lc)), p = pg.client.find((c) => c.name === "roster-ui.tsx")?.props;
    if (!p) { bad.push(`${lc} page: ${pg.err || "no RosterBoard"}`); continue; }
    const r = await dialogsOpen(() => renderTree(h(RB.RosterBoard, { ...p, board: { ...p.board, canPublish: true, unpublishedCount: 2 } }), lc)), want = lc === "en" ? "Cancel" : "ยกเลิก";
    for (const id of ["hr-roster-generate-sheet", "hr-roster-publish-confirm-sheet"]) { const s = elOf(r.html, id), got = s ? cancelOf(s) : `no sheet ${r.err}`; if (got !== want) bad.push(`${lc} ${id.replace(/hr-roster-|-sheet/g, "")}: «${got}»`); }
   }
   chk("F-R5", !bad.length, "Cancel · ยกเลิก", L(bad));
  }
  // ── row 12 · minutes of a branch manager ──
  const PG = await imp("@/app/app/sys/[id]/hr/payroll/page"), payPage = (sys: string, w: Any, sp: Record<string, string>, lc: "th" | "en" = "th"): Promise<Rendered> => (PG.__err ? Promise.resolve({ html: "", client: [], clientText: "", err: String(PG.__err) }) : mute(() => renderPage(PG, w.cookie, `/app/sys/${sys}/hr/payroll`, { id: sys }, sp, lc)));
  {
   const run = (await P.hrPayrollRun.create({ data: { tenantId: T, systemId: S2, periodKey: "2025-06", payDate: new Date("2025-06-30T03:00:00Z"), engineVersion: 2 } })).id as string, day = { tenantId: T, systemId: S2, periodKey: "2025-06", unitId: U1, dayClass: "WORKDAY", dayStatus: "WORKED", sourcesJson: {}, inputHash: "qc", digest: "qc", builtAt: new Date() };
   for (const e of [e1, e2]) await P.hrPayrollItem.create({ data: { tenantId: T, systemId: S2, runId: run, employeeId: e, grossSatang: 100, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 100 } });
   for (let q = 2; q <= 8; q++) await P.hrWorkDay.create({ data: { ...day, employeeId: e1, date: dbDate(`2025-06-0${q}`), workMin: 1440 } }); await P.hrWorkDay.create({ data: { ...day, employeeId: e1, date: dbDate("2025-06-09"), unpaidLeaveMin: 45, holidayWorkMin: 485 } }); await P.hrWorkDay.create({ data: { ...day, employeeId: e2, date: dbDate("2025-06-02"), workMin: 495, unpaidLeaveMin: 0, holidayWorkMin: 0 } });
   const bad: string[] = [];
   for (const lc of ["th", "en"] as const) {
    const r = await payPage(S2, W.mgrU1, { period: "2025-06" }, lc), el = elOf(r.html, "hr-run2-minutes"), rows = [...el.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((c) => textOfHtml(c[1]!))).filter((c) => c.length >= 5), of = (n: string) => rows.find((c) => c[0]!.includes(`QCV5eF ${n} `)) ?? [];
    if (rows.length !== 2) { bad.push(`${lc}: rows=${rows.length} ${r.err}`); continue; }
    for (const [k, i, a, b] of [["worked", 2, 10080, 495], ["unpaid", 3, 45, 0], ["holiday", 4, 485, 0]] as const) { const x = hmBad([{ min: a, text: of("e1")[i] ?? "∅" }, { min: b, text: of("e2")[i] ?? "∅" }], lc); if (x.length) bad.push(`${lc} ${k}: ${L(x, 2)}`); }
    if (/฿/.test(el)) bad.push(`${lc}: money in the minutes table`);
   }
   chk("F-R12b", !bad.length, "one hours/minutes format per column", L(bad));
  }
  // ── R1 · payrollSelf = payroll officer ──
  {
   const run = async (periodKey: string, status: string) => { const id = (await P.hrPayrollRun.create({ data: { tenantId: T, systemId: S2, periodKey, payDate: new Date(`${periodKey}-28T03:00:00Z`), engineVersion: 2, status } })).id as string; for (const e of [e1, e4]) await P.hrPayrollItem.create({ data: { tenantId: T, systemId: S2, runId: id, employeeId: e, grossSatang: 100, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 100, snapshotJson: { flags: ["SSO_MIN_BASE"], ytdOpening: "MISSING" } } }); return id; };
   await run("2025-04", "DRAFT"); await run("2025-05", "APPROVED");
   const STATES: Record<string, string>[] = [{ period: "2025-04", emp: e1, r2: "done" }, { period: "2025-07" }, { period: "2025-05" }], idsOf = async (w: Any) => { const o: string[][] = []; for (const sp of STATES) { const r = await payPage(S2, w, sp); o.push(r.err ? [r.err] : [...new Set([...idsWith(r.html, "hr-run2-"), ...(r.html.includes('data-testid="hr-run2"') ? ["hr-run2"] : [])])].sort()); } return o; };
   const a = await idsOf(W.pay), b = await idsOf(W.paySelf), u = await idsOf(W.payU1), seen = new Set(a.flat()), bad: string[] = [], inv = ((j(rd("scripts/hr-ui-inventory.json")).rows ?? []) as Any[]).filter((r) => r.page === "/app/sys/[id]/hr/payroll" && /^hr-run2(-|$)/.test(r.testid)), shown = (id: string) => [...seen].some((x) => (id.endsWith("*") ? x.startsWith(id.slice(0, -1)) : x === id));
   if (JSON.stringify(a) !== JSON.stringify(b)) bad.push("payroll and payrollSelf see different ids");
   const open = inv.filter((r) => !(r.hiddenFor ?? []).includes("payrollSelf")).map((r) => String(r.testid)), shut = inv.filter((r) => (r.hiddenFor ?? []).includes("payrollSelf")).map((r) => String(r.testid));
   bad.push(...open.filter((x) => !shown(x)).map((x) => `${x}: open in the inventory, not rendered`), ...shut.filter(shown).map((x) => `${x}: rendered but hiddenFor payrollSelf`));
   if (shut.sort().join() !== "hr-run2-excluded,hr-run2-minutes" || open.length !== 23) bad.push(`open=${open.length} hidden=${shut.join(",")}`);
   if (!u.flat().includes("hr-run2-excluded")) bad.push("control: branch-limited payroll viewer has no hr-run2-excluded");
   await P.hrPayrollRun.deleteMany({ where: { tenantId: T, systemId: S2, periodKey: { in: ["2025-04", "2025-05"] } } }); // an APPROVED later run would (rightly) refuse the 2025-02 reversal of F-R4
   chk("F-C1", !bad.length, "same ids · inventory = page", L(bad, 8));
  }
  // ── row 7 · no-access line + nav unchanged ──
  {
   const NAV: Record<string, [string, string]> = { owner: ["run,hours,adjust,profiles,docs,ytd,history", "run,hours,adjust,profiles,docs,ytd"], pay: ["run,hours,adjust,profiles,docs,ytd,history", "run,hours,adjust,profiles,docs,ytd"], payU1: ["run,hours,adjust,profiles,history", "run,hours,adjust,profiles"], mgr: ["run,hours,adjust", "run,hours,adjust"], mgrU1: ["run,hours,adjust", "run,hours,adjust"], stock: ["run,adjust", "run,adjust"], key: ["run,hours", "run,hours"], member: ["404", "404"] }, bad: string[] = [], nav: string[] = [], seen: Record<string, [string, string]> = {}, KEYS = ["hr.hub.noAccess", "hr.ytd.err_NO"];
   for (const k of Object.keys(NAV)) for (const [i, s] of [S2, S1].entries()) for (const lc of (k === "payU1" ? ["th", "en"] : ["th"]) as ("th" | "en")[]) for (const v of ALLV) {
    const r = await payPage(s, W[k], { view: v, period: "2025-06" }, lc), ids = idsWith(r.html, "hr-pay-view-").map((x) => x.slice(12)).join(","), at = `${k}/v${i ? 1 : 2}/${v}/${lc}`;
    if (v === "run" && lc === "th") { (seen[k] ??= ["", ""])[i] = r.err ? "404" : ids; if ((r.err ? "404" : ids) !== NAV[k]![i]) nav.push(`${at}: ${r.err ? "404" : ids}`); }
    if (r.err) { if (NAV[k]![i] !== "404") bad.push(`${at}: ${r.err.slice(0, 60)}`); continue; }
    const n0 = r.html.lastIndexOf('data-testid="hr-pay-view-'), body = r.html.slice(r.html.indexOf("</nav>", n0) + 6), txt = textOfHtml(body), no = KEYS.map((q) => String((lc === "en" ? enN : thN)[q] ?? "∅")).some((q) => txt.includes(q)), on = ids.split(",").includes(v) || (v === "history" && ids.includes("profiles")); // ?view=history of an engine-1 shop still renders for payroll viewers (ruling r2 §3)
    if (on && no) bad.push(`${at}: no-access line on an allowed view`);
    if (on && !txt) bad.push(`${at}: allowed view empty`);
    if (!on && !no) bad.push(`${at}: ${txt ? `no no-access line «${txt.slice(0, 40)}»` : "EMPTY page"}`);
    if (!on && /<(form|table|input|select|button|textarea)\b/.test(body)) bad.push(`${at}: controls on a refused view`);
   }
   chk("F-R7", !bad.length, "no-access line on every refused view", `${bad.length}: ${L(bad, 8)}`);
   chk("F-C7", !nav.length, "sub-nav as today", nav.length ? `${L(nav, 4)} seen=${JSON.stringify(seen)}` : "same");
  }
  // ── row 14 · connections link ──
  {
   const HP = await imp("@/app/app/sys/[id]/page"), SA = await imp("@/lib/actions/systems"), bad: string[] = [], ans: string[] = [], links0 = await P.appSystemUnit.count({ where: { tenantId: T } });
   const refuses = async (f: Any, w: Any): Promise<boolean | string> => { try { await inScope(w.cookie, "/app/settings/connections", () => f(new FormData())); return false; } catch (e) { return (e as Any)?.name === "ForbiddenError" ? true : `?${errText(e).slice(0, 60)}`; } };
   for (const [k, w] of Object.entries(W)) {
    const a = await refuses(SA.linkUnitAction, w), b = await refuses(SA.unlinkUnitAction, w), want = !(a === true && b === true);
    if (typeof a === "string" || typeof b === "string") { bad.push(`${k}: destination ${a}/${b}`); continue; }
    ans.push(`${k}=${want ? 1 : 0}`);
    for (const lc of ["th", "en"] as const) { const r = await mute(() => renderPage(HP, w.cookie, `/app/sys/${S1}`, { id: S1 }, {}, lc)), has = /href="\/app\/settings\/connections"/.test(r.html); if (r.err) bad.push(`${k}/${lc}: ${r.err.slice(0, 60)}`); else if (has !== want) bad.push(`${k}/${lc}: link ${has ? "shown" : "hidden"}, destination ${want ? "serves" : "refuses"}`); }
   }
   if ((await P.appSystemUnit.count({ where: { tenantId: T } })) !== links0) bad.push("the probe changed a link");
   if (!ans.some((x) => x.endsWith("=0")) || !ans.some((x) => x.endsWith("=1"))) bad.push("matrix is one-sided");
   chk("F-R14", !bad.length, "link ⇔ destination serves", `${L(bad, 8)} · serves ${ans.join(",")}`);
  }
  // ── B11 display ──
  {
   const bad: string[] = [], PAY = (await import("@/lib/modules/hr/payroll" as string)) as Any, RUI = await imp("@/lib/modules/hr/payroll-run-ui");
   const roleLines = (html: string, role: string) => [...html.matchAll(new RegExp(`<(p|div|section|span)\\b[^>]*\\srole="${role}"[^>]*>([\\s\\S]*?)</\\1>`, "g"))].map((m) => textOfHtml(m[2]!));
   for (const [i, sys] of [S1, S2].entries()) {
    const v: Record<string, string> = i ? { view: "history" } : {}, tg = i ? "v2shop" : "v1shop", mkRun = async (periodKey: string, status: string, journalEntryId: string | null) => (await P.hrPayrollRun.create({ data: { tenantId: T, systemId: sys, periodKey, payDate: new Date(`${periodKey}-28T03:00:00Z`), status, journalEntryId } })).id as string;
    const noJv = await mkRun("2025-01", "APPROVED", null), okRun = await mkRun("2025-02", "PAID", `qcje${tag}`), note = String(PAY.RUN2_REVERSE_TEXT.NO_JV), pg = await payPage(sys, W.owner, { ...v, period: "2025-06" });
    for (const [name, run, role, want] of [["refusal", noJv, "alert", { th: note, en: note }], ["success", okRun, "status", { th: String(thN["hr.run2.reversed"]), en: String(enN["hr.run2.reversed"]) }]] as [string, string, string, Record<string, string>][]) {
     const dlg = pg.client.find((c) => c.name === "ConfirmDialog.tsx" && c.props?.fields?.runId === run && c.props?.reasonField)?.props;
     if (!dlg) { bad.push(`${tg}/${name}: no reverse dialog ${pg.err}`); continue; }
     const fd = new FormData(); for (const [k, q] of Object.entries(dlg.fields as Record<string, string>)) fd.append(k, q); fd.append("reason", "ทดสอบ qc");
     let url = "";
     try { const r = await inScope(W.owner.cookie, `/app/sys/${sys}/hr/payroll`, () => dlg.action(fd)); bad.push(`${tg}/${name}: no redirect (result ${JSON.stringify(r)})`); } catch (e) { const g = String((e as Any)?.digest ?? ""); if (g.startsWith("NEXT_REDIRECT")) url = g.split(";").slice(2, -2).join(";"); else bad.push(`${tg}/${name}: THROW ${errText(e).slice(0, 60)}`); }
     const st = (await P.hrPayrollRun.findUnique({ where: { id: run }, select: { status: true } }))?.status; if (st !== (name === "success" ? "REVERSED" : "APPROVED")) bad.push(`${tg}/${name}: stored ${st}`);
     if (!url) continue;
     const u = new URL(url, "http://x"), sp = Object.fromEntries(u.searchParams.entries());
     if (u.pathname !== `/app/sys/${sys}/hr/payroll` || !/^[\w.]{1,40}$/.test(sp.r2 ?? "") || /[฀-๿]/.test(decodeURIComponent(url))) bad.push(`${tg}/${name}: url ${url.slice(0, 120)}`);
     for (const lc of ["th", "en"] as const) { const q = await payPage(sys, W.owner, sp, lc), hit = roleLines(q.html, role).filter((t) => t.includes(want[lc]!)); if (hit.length !== 1) bad.push(`${tg}/${name}/${lc}: «${want[lc]!.slice(0, 24)}» in role=${role} ×${hit.length} ${q.err}`); }
    }
   }
   if (!RUI.__err && (Object.values(PAY.RUN2_REVERSE_TEXT) as string[]).some((t) => RUI.RUN2_MSG[RUI.run2MsgCode(t)] !== t)) bad.push("a reverse refusal has no RUN2_MSG code");
   chk("F-R4", !bad.length, "one line, right text, code in the URL", `${bad.length}: ${L(bad, 8)}`);
  }
 } finally {
  for (const t of fx.tenants) for (const m of ["hrWorkDay"]) await P[m].deleteMany({ where: { tenantId: t } }).catch((e: unknown) => console.log(`  ⚠ cleanup ${m}: ${errText(e).slice(0, 80)}`));
  await cleanupFx(P, fx, SLUG);
  const res = await residueOf(P, fx, SLUG, "qc-hr-v5ef-");
  for (const t of fx.tenants) { const n = await P.hrWorkDay.count({ where: { tenantId: t } }).catch(() => -1); if (n !== 0) res.push(`hrWorkDay=${n}`); }
  chk("F-Z1", !res.length, "none", res.join(",") || "none");
 }
}
