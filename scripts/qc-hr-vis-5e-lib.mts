// QC HR VIS-5e shared allowlist VIS5E_ALLOW (brief hr-brief-VIS-5e.md §7.8 · §8 lane table) + ticket-base pin · notes hr-VIS-5e-oracle.md §4 / "VIS5E_ALLOW + base pins 20 Nov" · ⚠️ ORACLE-EDIT only
// HR VIS-5e oracle (controller · 20 Nov) ▸ one predicate for every older suite that freezes files VIS-5e lanes touch (priv-2 S4/S5 · h4.3-lib S1.6 · vis-5a S2/S3/S5 · vis-5-lib S1/S2/S5 (5b/5c) · leave-3 ST2/ST3) ◂
//   A file is accepted only when it belongs to exactly one lane's list AND:
//   · fresh file (absent at base): "HR VIS-5e" in lines 1–3 · only names in the lane's `fresh` list
//   · edited file (present at base): ≥1 hunk and EVERY hunk adds a line with "HR VIS-5e" and "◂" · a hunk whose marker names another lane ("HR VIS-5e · B") is refused (cross-lane)
//   · older oracle edited by the controller (ORACLE_EDITS): every hunk adds a line with "ORACLE-EDIT (HR VIS-5e" and "◂"
//   · messages th/en: every changed leaf key is under hr.datefield (C0) or is a NEW key (absent at base) under one lane block (A–D) · changed values of existing keys outside hr.datefield are refused
//   · inventory: every added/changed row has wo "VIS-5e" and no base row is gone
//   Pure core `vis5eJudge` (inputs given) is what qc-hr-vis-5e X-N1… exercises; `vis5eOk(base, f)` builds the inputs from git.
import { execFileSync } from "node:child_process";
import { ROOT, rd } from "./qc-hr-lib.mjs";

export const MK5E = "HR VIS-5e", OE5E = "ORACLE-EDIT (HR VIS-5e";
const H = "src/lib/modules/hr/", TH = "src/messages/th/common.json", EN = "src/messages/en/common.json", INV = "scripts/hr-ui-inventory.json";
const git = (a: string[]) => { try { return execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const gitOk = (a: string[]) => { try { execFileSync("git", a, { cwd: ROOT, stdio: "ignore" }); return true; } catch { return false; } };

/** pre-ticket base of VIS-5e = merge-base of lane C0 (wip/hr-vis-5e-c0) with session/hr when the ticket started */
export const VIS5E_TICKET_BASE = "747095210cfdebde89460d0aa942234ec4fec414";
/** pinned ticket base when it is an ancestor of HEAD (lane · session/hr · later branches), else `fallback` (merge-base) — env `QC_VIS5E_TICKET_BASE` overrides */
export function pinnedBase(pin: string, fallback: string, env?: string): string {
 if (env && process.env[env]) return process.env[env]!;
 return gitOk(["merge-base", "--is-ancestor", pin, "HEAD"]) ? pin : fallback;
}

export type Lane = "C0" | "A" | "B" | "C" | "D" | "T";
type LaneDef = { files: string[]; pattern?: RegExp; fresh: string[]; blocks: string[]; data?: string[] };
const PG = "src/app/app/sys/[id]/hr/";
/** brief §8 lane table (file ownership · one owner per file) · T = controller tools lane (walker/seed/matrix) */
export const VIS5E_ALLOW: Record<Lane, LaneDef> = {
 C0: { files: [], fresh: [`${H}date-fields.tsx`, `${H}date-fields-rules.ts`, "scripts/qc-hr-vis-5e.mts", "scripts/qc-hr-vis-5e-lib.mts"], blocks: ["datefield"] },
 A: {
  files: [`${H}ui.tsx`, "src/app/app/sys/[id]/page.tsx", "src/components/module-tabs.tsx", `${H}hub-ui.tsx`, `${H}overview-ui.tsx`, `${H}InboxBatch.tsx`, `${H}BulkLeaveApprovals.tsx`, `${H}PinField.tsx`, `${H}lifecycle-ui.tsx`, `${H}labor-ui.tsx`, `${H}law-ui.tsx`],
  // every HR page under sys/[id]/hr except the two settings pages (VIS-5d) · hr/payroll/page.tsx moves to lane B only by a controller edit of this line (brief §8 last paragraph)
  pattern: /^src\/app\/app\/sys\/\[id\]\/hr\/(?!settings\/page\.tsx$|settings\/law\/page\.tsx$)(?:.+\/)?page\.tsx$/,
  fresh: [], blocks: ["nav", "hub", "inbox", "legacy", "life", "labor"],
 },
 B: { files: ["payroll-ui", "payroll-run-ui", "RunRowActions", "PayAdjustForm", "PayAdjustRowActions", "ClaimGiveBack", "stock-charge-ui", "work-entries-ui", "attendance-pay-ui", "bank-files/ui", "filings/ui", "payroll-opening-ui", "reports-ui", "payslip-ui"].map((x) => `${H}${x}.tsx`), fresh: [], blocks: ["run2", "payview", "payadj", "stock", "we", "attpay", "bank", "filing", "ytd", "report"] },
 C: { files: [...["attendance-ui", "correction-ui", "roster-ui", "ot-ui", "self-ui", "KioskClock", "MobileClock", "EmployeeProfileForm", "people-ui", "line-ui"].map((x) => `${H}${x}.tsx`), `${H}people-rules.ts`], pattern: /^src\/app\/app\/me\/hr\/.+\.tsx$/, fresh: [], blocks: ["attendance", "correction", "roster", "ot", "self", "kiosk", "people", "line"] }, // HR VIS-5e · C ▸ controller ruling R3 20 Nov: + hr.line (line-ui is a lane-C file) ◂
 D: { files: [`${H}actions.ts`, `${H}payroll-actions.ts`, "src/app/app/approvals/page.tsx"], fresh: [], blocks: ["leave"] },
 T: { files: ["scripts/walk-hr.mts", "scripts/seed-hr-walk.mts"], fresh: ["scripts/walk-hr-lib.mts"], blocks: [], data: ["scripts/walk-hr-matrix.json"] },
};
VIS5E_ALLOW.A.pattern = /^src\/app\/app\/sys\/\[id\]\/hr\/(?!settings\/page\.tsx$|settings\/law\/page\.tsx$|payroll\/page\.tsx$)(?:.+\/)?page\.tsx$/; VIS5E_ALLOW.B.files.push(`${PG}payroll/page.tsx`); // HR VIS-5e · B oracle 20 Nov ▸ lane work order + brief §8 last paragraph: hr/payroll/page.tsx moves from lane A to lane B (B3 result codes paid/reversed · lane B adds its own `wrap`) — KEEP this line when the lane branches are merged ◂
/** older oracles the controller edits for VIS-5e (every hunk "ORACLE-EDIT (HR VIS-5e … ◂") */
export const VIS5E_ORACLE_EDITS = ["priv-2", "h4.3-lib", "vis-5a", "vis-5-lib", "vis-5c", "leave-3", "vis-5d" /* ORACLE-EDIT (HR VIS-5e · controller) 20 Nov integration: + qc-hr-vis-5d (arrived with session/hr) ◂ */].map((x) => `scripts/qc-hr-${x}.mts`);
/** the ticket's own oracle files (lane C0 fresh · later lanes add marked sections) */
VIS5E_ORACLE_EDITS.push("scripts/qc-hr-h0.1.mts", "scripts/qc-hr-h0.2.mts", "scripts/qc-hf-hr-privacy.mts"); // HR VIS-5e · B oracle 20 Nov ▸ R-B2 (controller ruling): these three older oracles get narrow ORACLE-EDITs (literal in source OR lane-B key with th = literal) ◂
export const VIS5E_OWN_ORACLES = ["scripts/qc-hr-vis-5e.mts", "scripts/qc-hr-vis-5e-lib.mts"];
export const LANES = Object.keys(VIS5E_ALLOW) as Lane[];
export const laneOf = (f: string): Lane | null => LANES.find((l) => VIS5E_ALLOW[l].files.includes(f) || VIS5E_ALLOW[l].fresh.includes(f) || (VIS5E_ALLOW[l].data ?? []).includes(f) || !!VIS5E_ALLOW[l].pattern?.test(f)) ?? null;
const LANE_TAG = /HR VIS-5e(?:\s*·\s*|\s+)(?:lane\s+)?(C0|A|B|C|D|T)\b/;
const isMsg = (f: string) => f === TH || f === EN;

// ═════════════ HR VIS-5e ▸ shared helpers of the ORACLE-EDIT round 20 Nov (takeover) — this block is byte-identical on every lane that carries it (merge = keep one copy) ◂ ═════════════
import { createRequire as createRequire5e } from "node:module"; // HR VIS-5e ◂ shared (takeover)
import { join as join5e } from "node:path"; // HR VIS-5e ◂ shared (takeover)
/** HR VIS-5e ◂ shared (takeover) · the C0 date/time fields are client components that read useLocale()/useTranslations() ⇒ an older suite that renders a server part with its own renderToStaticMarkup (no next-intl provider) throws as soon as a lane swaps a native input for a C0 field.
 *  Such a suite wraps the node it renders with this: the real NextIntlClientProvider · the real message file of `locale` (the file src/i18n/request.ts serves) · a missing key prints ‹MISSING:ns.key› (never silently empty). Nothing else about the render changes. */
export function vis5eIntlWrap(node: unknown, locale: string = "th"): unknown {
 const rq = createRequire5e(join5e(ROOT, "src", "qc-vis5e-anchor.cjs")), lc = locale === "en" ? "en" : "th"; // same CJS instances as the app modules
 let messages: unknown = {};
 try { messages = JSON.parse(rd(`src/messages/${lc}/common.json`) || "{}"); } catch { messages = {}; }
 return rq("react").createElement(rq("next-intl").NextIntlClientProvider, { locale: lc, messages, timeZone: "Asia/Bangkok", onError: () => undefined, getMessageFallback: ({ namespace, key }: { namespace?: string; key: string }) => `‹MISSING:${namespace ?? ""}.${key}›` }, node);
}
/** HR VIS-5e ◂ shared (takeover) · older "these files are unchanged since base" checks: a changed file passes only when it is NAMED for that check below AND `judge` (= vis5eOk at the check's base) accepts it — a file of one VIS-5e lane whose every hunk adds a line "HR VIS-5e … ◂" naming no other lane, or a listed older oracle whose every hunk is "ORACLE-EDIT (HR VIS-5e … ◂". Everything else stays "changed". */
export const vis5eFrozenOk = (f: string, files: readonly string[], judge: (f: string) => true | string): boolean => files.includes(f) && judge(f) === true;
/** HR VIS-5e ◂ shared (takeover) · explicit file list per older check ("<suite> <check id>") — one table for all lanes so the edit of a check is the same text on every lane; a file is still accepted only through its own lane's marker (vis5eFrozenOk) */
export const VIS5E_FROZEN_SRC: Record<string, string[]> = {
 "vis-5a S1": [`${H}bank-files/ui.tsx`, `${H}filings/ui.tsx`], // lane B (outside the VIS-5d cards)
 "preprod-1 PP1-ST2": [`${H}attendance-pay-ui.tsx`, `${H}reports-ui.tsx`, /* lane B */ `${H}correction-ui.tsx`, `${H}ot-ui.tsx` /* lane C */],
 "h3.6 S1.6": [`${H}payroll-ui.tsx`, `${H}bank-files/ui.tsx`, "scripts/qc-hf-hr-privacy.mts"], // lane B · the R-B2 oracle edit (OT-7)
 "h3.9 S1.5": [`${H}payroll-ui.tsx`, `${H}bank-files/ui.tsx`, "scripts/qc-hf-hr-privacy.mts"], // lane B · the R-B2 oracle edit (OT-7)
};
export const vis5eFrozen = (check: string, f: string, base: string): boolean => vis5eFrozenOk(f, VIS5E_FROZEN_SRC[check] ?? [], (x) => vis5eOk(base, x)); // HR VIS-5e ◂ shared (takeover)
/** HR VIS-5e ◂ shared (takeover) · older suites edited in this round (every hunk "ORACLE-EDIT (HR VIS-5e … ◂") */
VIS5E_ORACLE_EDITS.push(...[...["preprod-1", "preprod-1b", "h3.6", "h3.9", "h2.2", "h1.1"].map((x) => `scripts/qc-hr-${x}.mts`), "scripts/qc-hf-hr-privacy.mts" /* the R-B2 edit (lane B lists it too — named here so the table below is self-contained on every lane) */].filter((x) => !VIS5E_ORACLE_EDITS.includes(x)));
/** HR VIS-5e ◂ shared (takeover) · pure controls of the two helpers (qc-hr-vis-5e X-N10) — returns the names of the cases that went wrong */
export function vis5eSharedControls(): string[] {
 const bad: string[] = [], yes = () => true as const, no = () => "refused", F = `${H}reports-ui.tsx`;
 if (vis5eFrozenOk(`${H}payroll-rules.ts`, [F], yes)) bad.push("frozen:unlisted file accepted");
 if (vis5eFrozenOk(F, [F], no)) bad.push("frozen:unmarked/cross-lane hunk accepted");
 if (vis5eFrozen("no such check", F, "HEAD")) bad.push("frozen:unknown check accepted");
 if (Object.values(VIS5E_FROZEN_SRC).flat().some((f) => laneOf(f) === null && !VIS5E_ORACLE_EDITS.includes(f))) bad.push("frozen:list names a file of no lane");
 if (!vis5eFrozenOk(F, [F], yes)) bad.push("frozen:listed + judged file refused");
 try {
  const rq = createRequire5e(join5e(ROOT, "src", "qc-vis5e-anchor.cjs")), React = rq("react"), NI = rq("next-intl"), RDS = rq("react-dom/server");
  const Probe = () => React.createElement("i", null, `${NI.useLocale()}|${NI.useTranslations("hr.datefield")("qcNoSuchKey")}`), err = console.error;
  console.error = () => undefined;
  try {
   let bare = ""; try { bare = String(RDS.renderToStaticMarkup(React.createElement(Probe))); } catch { bare = "THROW"; }
   if (bare !== "THROW") bad.push(`intl:probe renders without a provider (${bare.slice(0, 30)})`);
   const th = String(RDS.renderToStaticMarkup(vis5eIntlWrap(React.createElement(Probe), "th"))), en = String(RDS.renderToStaticMarkup(vis5eIntlWrap(React.createElement(Probe), "en")));
   if (!th.includes("th|‹MISSING:hr.datefield.qcNoSuchKey›") || !en.includes("en|")) bad.push(`intl:wrapped probe «${th.slice(0, 60)}» «${en.slice(0, 20)}»`);
  } finally { console.error = err; }
 } catch (e) { bad.push(`intl:${String((e as Error)?.message ?? e).slice(0, 60)}`); }
 return bad;
}
// ═════════════ HR VIS-5e ▸ end of the shared takeover block ◂ ═════════════

export type Hk = { added: string[]; removed: string[] };
export type Judge = { file: string; isNew: boolean; head3?: string; hunks?: Hk[]; keys?: { key: string; isNew: boolean }[]; rows?: { added: { wo?: string }[]; gone: number } };
/** pure core: true = accepted · string = why refused */
export function vis5eJudge(j: Judge): true | string {
 const hs = j.hunks ?? [];
 const every = (pred: (l: string) => boolean) => hs.length > 0 && hs.every((h) => h.added.some(pred));
 if (VIS5E_ORACLE_EDITS.includes(j.file)) return !j.isNew && every((l) => l.includes(OE5E) && l.includes("◂")) || "oracle edit: a hunk without ORACLE-EDIT (HR VIS-5e … ◂";
 if (isMsg(j.file)) {
  const ks = j.keys ?? [], blocks = LANES.filter((l) => l !== "C0").flatMap((l) => VIS5E_ALLOW[l].blocks);
  const bad = ks.filter((k) => !k.key.startsWith("hr.datefield.") && !(k.isNew && blocks.some((b) => k.key.startsWith(`hr.${b}.`))));
  return (ks.length > 0 && !bad.length) || `messages: ${bad.length ? `key ${bad[0]!.key}${bad[0]!.isNew ? " outside VIS-5e blocks" : " (existing key changed)"}` : "no change"}`;
 }
 if (j.file === INV) { const r = j.rows ?? { added: [], gone: 0 }; return (!r.gone && r.added.length > 0 && r.added.every((x) => x.wo === "VIS-5e")) || `inventory: ${r.gone ? `${r.gone} base row(s) gone` : "row without wo VIS-5e"}`; }
 const lane = laneOf(j.file);
 if (!lane) return "not in any VIS-5e lane";
 const d = VIS5E_ALLOW[lane];
 if ((d.data ?? []).includes(j.file)) return true; // JSON rows (no comment syntax) — judged by the walker self-test (lane T)
 if (j.isNew) return (d.fresh.includes(j.file) && (j.head3 ?? "").includes(MK5E)) || (d.fresh.includes(j.file) ? "new file: no HR VIS-5e in lines 1–3" : "new file not in the lane's fresh list");
 if (!every((l) => l.includes(MK5E) && l.includes("◂"))) return "a hunk without HR VIS-5e … ◂ on an added line";
 const claim = hs.flatMap((h) => h.added.map((l) => LANE_TAG.exec(l)?.[1]).filter(Boolean)) as string[];
 const cross = VIS5E_OWN_ORACLES.includes(j.file) ? undefined : claim.find((c) => c !== lane); // the ticket's own oracle files carry every lane's sections (COMMON §G one file) — no cross-lane rule for them
 return !cross || `cross-lane: file of lane ${lane}, hunk claims lane ${cross}`;
}

// ═════════════ HR VIS-5e · A ▸ lane A (page frame · language · hub) — helpers of the A-* checks in qc-hr-vis-5e.mts (oracle writer lane A · 20 Nov) · pure (strings in → verdict out) so every rule has a synthetic negative control (A-N1) ◂ ═════════════
import { stripComments as aStrip, fileAt as aFileAt, srcFiles as aSrcFiles, flat, jsonOf, importsOf, errText, type Any } from "./qc-hr-lib.mjs"; // HR VIS-5e · A ◂
// ruling C3 + OQ10 (controller · 20 Nov): /app/approvals gets ONE lane-A hunk (HR pending count + link) ⇒ the file is judged under lane A, not lane D (lane D is not part of this round — give it back if D opens) // HR VIS-5e · A ◂
VIS5E_ALLOW.A.files.push("src/app/app/approvals/page.tsx"); VIS5E_ALLOW.D.files = VIS5E_ALLOW.D.files.filter((f) => f !== "src/app/app/approvals/page.tsx"); // HR VIS-5e · A ◂
export const A_SYS = "src/app/app/sys/[id]/page.tsx", A_APPROVALS = "src/app/app/approvals/page.tsx", A_TABS = "src/components/module-tabs.tsx", A_UI = `${H}ui.tsx`, A_PG = "src/app/app/sys/[id]/hr"; // HR VIS-5e · A ◂
/** HR VIS-5e · A ◂ mop-up 21 Nov (controller rulings): (1) settings/law/page.tsx — ONE narrow lane-A change (the "As of" date line, aLawPageOk) · (3) TemplateRowsEditor.tsx (VIS-5d r2 M1 / r3 V3) is a lane-A file · (2) labor-ui.tsx (already lane A) is named for the two older checks that freeze it */
export const A_LAW = "src/app/app/sys/[id]/hr/settings/law/page.tsx", A_TRE = `${H}TemplateRowsEditor.tsx`, A_LABOR = `${H}labor-ui.tsx`; // HR VIS-5e · A ◂ mop-up 21 Nov
VIS5E_ALLOW.A.files.push(A_LAW, A_TRE); // HR VIS-5e · A ◂ mop-up 21 Nov
(VIS5E_FROZEN_SRC["preprod-1 PP1-ST2"] ??= []).push(A_LABOR); VIS5E_FROZEN_SRC["h4.3 S1.7"] = [A_LABOR]; // HR VIS-5e · A ◂ mop-up 21 Nov (shared table · lane-A entries added here so the shared block stays byte-identical on every lane)
/** HR pages that are NOT lane A: payroll (lane B · brief §8 last paragraph) · the two settings pages (VIS-5d) */
export const A_NOT_PAGES = ["payroll/page.tsx", "settings/page.tsx", "settings/law/page.tsx"].map((p) => `${A_PG}/${p}`);
/** lane-A src files (brief §8 row A) — `withShared` adds the two shared files (sys/[id]/page.tsx: HR branch only · approvals: one hunk) */
export const aFiles = (withShared = false): string[] => [...new Set([...VIS5E_ALLOW.A.files, ...aSrcFiles(A_PG).filter((f) => f.endsWith("/page.tsx") && !A_NOT_PAGES.includes(f))])].filter((f) => withShared || (f !== A_SYS && f !== A_APPROVALS && f !== A_LAW /* HR VIS-5e · A ◂ mop-up: one-hunk file like the two shared ones — judged by A-S1 + A-S13 only */));
/** Thai letters/marks only — "฿" (U+0E3F) is not language (money stays "฿x.00" — OQ1) */
export const A_THAI = /[ก-ฺเ-๛]/;
/** code only: block + JSX + line comments blanked (line numbers kept — JSDoc continuation lines are comments here, whole-file scan) */
export const aCode = (s: string) => aStrip(s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")));
/** body of `function <name>(` up to the first column-0 `}` · "" when absent */
export function aBody(src: string, name: string): string { const i = src.search(new RegExp(`function\\s+${name}\\s*\\(`)); if (i < 0) return ""; const j = src.indexOf("\n}", i); return src.slice(i, j < 0 ? src.length : j + 2); }
const aBlank = (src: string, name: string) => { const b = aBody(src, name); return b ? src.replace(b, b.replace(/[^\n]/g, " ")) : src; };
/** bodies frozen by older suites (C6: hrTabs labels are compared by h2.2 S1.3 · h2.5 · h2.11 S12.1 · h3.9 S1.8 · qc-hr-roster NM-3 · priv-3 S3 sha · vis-5b S3 sha) — Thai stays there; en comes from hrTabsFor */
export const A_FROZEN_THAI: Record<string, string[]> = { [`${H}ui.tsx`]: ["hrTabs"] };
/** bodies frozen by priv-3 S3 (sha of HrOtSection = base) — its formatThaiDate cannot move without an ORACLE-EDIT · HR VIS-5e · A ◂ takeover 20 Nov: the owner keeps the leave page (new OQ6), so the OT list on the en leave page still prints Thai-format dates until priv-3 S3 is re-pinned (controller item — see notes) */
export const A_FROZEN_DATE: Record<string, string[]> = { [`${H}ui.tsx`]: ["HrOtSection"] };
/** L1 L2 L4 L5 L9 · line numbers of Thai literals in code (named exceptions blanked) */
export function aThaiLines(file: string, src: string): number[] { let c = aCode(src); for (const n of A_FROZEN_THAI[file] ?? []) c = aBlank(c, n); return c.split("\n").flatMap((l, i) => (A_THAI.test(l) ? [i + 1] : [])); }
/** L10 · Thai-only date output: formatThaiDate* / formatDateTh calls · toLocaleDateString("th-TH" · toLocaleString("th-TH", {…day|month|year|weekday…}) — times/numbers via th-TH print the same as en (ruling R5) */
export function aDateLines(file: string, src: string): number[] {
 let c = aCode(src); for (const n of A_FROZEN_DATE[file] ?? []) c = aBlank(c, n); // HR VIS-5e · A ◂
 return c.split("\n").flatMap((l, i) => (/\b(formatThaiDate|formatThaiDateTime|formatThaiDateLong|formatDateTh)\s*\(/.test(l) || /toLocaleDateString\(\s*["'`]th-TH/.test(l) || /toLocaleString\(\s*["'`]th-TH[^)]*\b(day|month|year|weekday)\b/.test(l) ? [i + 1] : []));
}
/** D11 · native date/time/month inputs left (C0 components only) */
export const aNativeLines = (src: string): number[] => aCode(src).split("\n").flatMap((l, i) => (/\btype=\{?["'`](date|time|month|datetime-local)["'`]/.test(l) ? [i + 1] : []));
/** Y1 · <ModuleTabs …/> tags without `wrap` */
export const aNoWrap = (src: string): string[] => [...aCode(src).matchAll(/<ModuleTabs\b(?:(?!\/>)[\s\S])*\/>/g)].map((m) => m[0]).filter((t) => !/\swrap(\s|=|\/)/.test(t)).map((t) => t.replace(/\s+/g, " ").slice(0, 60));
const A_MARK = /HR VIS-5e\s*·\s*A\b[^\n]*◂/;
/** lane-A diff hygiene for one file: every hunk adds a line "HR VIS-5e · A … ◂" · sys/[id]/page.tsx: every hunk names the HR branch ("HR" / hr.) · module-tabs: every hunk is about `wrap` */
export function aHunkOk(file: string, hs: Hk[]): true | string {
 const i = hs.findIndex((h) => !h.added.some((l) => A_MARK.test(l)));
 if (i >= 0) return `hunk ${i + 1}/${hs.length} without "HR VIS-5e · A … ◂"`;
 if (file === A_SYS) { const j = hs.findIndex((h) => !h.added.some((l) => /"HR"|\bhr\.|\bHr[A-Z]/.test(aCode(l)))); if (j >= 0) return `sys page hunk ${j + 1} outside the HR branch`; }
 if (file === A_LAW) return aLawPageOk(hs); // HR VIS-5e · A ◂ mop-up 21 Nov
 if (file === A_TABS) { const j = hs.findIndex((h) => !h.added.some((l) => /\bwrap\b/.test(aCode(l)))); if (j >= 0) return `module-tabs hunk ${j + 1} not in the wrap branch`; }
 return true;
}
/** OQ10 (ruling C3): one marked code hunk, additions only, link to the HR inbox (/hr/requests) + a count, no Thai literal · one extra import-only hunk tolerated (an import cannot sit inside the JSX hunk — ruling R2) */
export function aApprovalsOk(hs: Hk[]): true | string {
 if (!hs.length) return "no hunk";
 if (hs.some((h) => h.removed.length)) return "removes/changes existing lines";
 const imp = (h: Hk) => h.added.every((l) => /^\s*(import\b|$|\/\/)/.test(l)), code = hs.filter((h) => !imp(h));
 if (code.length !== 1 || hs.length > 2) return `${hs.length} hunks (${code.length} code)`;
 if (!hs.every((h) => h.added.some((l) => A_MARK.test(l)))) return "unmarked hunk";
 const body = aCode(code[0]!.added.join("\n"));
 return !/\/hr\/requests/.test(body) ? "no link to /hr/requests" : A_THAI.test(body) ? "Thai literal" : !/count|total|decidable|pending/i.test(body) ? "no count" : true;
}
/** HR VIS-5e · A ◂ OQ6 (owner ruling 20 Nov takeover — replaces the redirect): the leave page STAYS — no redirect to the request page from it, and it still renders the old leave + OT sections */
export const aLeaveStaysOk = (src: string): true | string => { const c = aCode(src); return /\b(redirect|permanentRedirect)\(\s*[`"'][^`"']*\/hr\/requests/.test(c) || /\b(redirect|permanentRedirect)\([^)\n]*requests/i.test(c) ? "redirects to the request page" : !/<HrLeaveSection\b/.test(c) ? "HrLeaveSection gone" : !/<HrOtSection\b/.test(c) ? "HrOtSection gone" : true; }; // HR VIS-5e · A ◂
/** HR VIS-5e · A ◂ OQ6 (takeover): the "ใบลา" tab (label looked up in the frozen hrTabs) still points at …/hr/leave in the list a viewer gets */
export const aLeaveTabOk = (frozen: { href: string; label: string }[], shown: { href: string; label: string }[], sid = "S"): true | string => { const want = `/app/sys/${sid}/hr/leave`, f = frozen.find((t) => t.label === "ใบลา"); return !f ? "hrTabs has no «ใบลา» tab" : f.href !== want ? `«ใบลา» → ${f.href}` : !shown.some((t) => t.href === want) ? "owner tab list has no …/hr/leave" : shown.some((t) => t.href === want && /requests/.test(t.href)) ? "leave tab → requests" : true; }; // HR VIS-5e · A ◂
/** "th value of a moved key = the old literal": normalised Thai segments of the value must occur in the old-text corpus (placeholders {x} / ${…} / JSX {…} → one gap mark) */
export const aNorm = (s: string) => s.replace(/\$\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, "\u0001").replace(/\{[^{}]*\}/g, "\u0001").replace(/[“”]/g, '"').replace(/\s+/g, " ");
export function aOldText(value: string, corpus: string): true | string {
 const segs = aNorm(value).split("\u0001").map((s) => s.trim()).filter((s) => A_THAI.test(s));
 const miss = segs.find((s) => !corpus.includes(s));
 return !miss || `«${miss.slice(0, 40)}» not in the old text`;
}
/** owner/brief wording that is NEW Thai text (not a moved literal): OQ7 card · Y8 legend · Y9 labour-card label · Y6 select-all */
export const A_NEW_TEXT = ["ยังไม่มีสิทธิ์ — ติดต่อเจ้าของร้าน", "สาย / ยังไม่มา", "วันนี้", "เลือกทั้งหมด", "คำขอพนักงานรอตัดสิน {n} รายการ →"]; // HR VIS-5e · A ◂ + approvals link (controller ruling 20 Nov · en "HR requests waiting: {n} →")
/** old-text corpus at `base`: lane-A files (+ shared) · layout.tsx · systems.ts-built "ระบบ<label>" · every th message value · A_NEW_TEXT
 *  HR VIS-5e · A ◂ ORACLE-EDIT round 20 Nov (takeover) A-S3: + the same text with only white space normalised — aNorm blanks every `{…}`, so a literal inside a one-line object (`{ href, label: "ลงเวลา", desc: "เข้า/ออกงาน + ประวัติ" }`, BASE ui.tsx:1060-1063) was invisible */
export function aCorpus(base: string, thBase: Record<string, unknown>): string {
 const hrLabel = /code:\s*"HR"[^}]*label:\s*"([^"]+)"/.exec(aFileAt(base, "src/lib/systems.ts") ?? "")?.[1] ?? "";
 return aNorm([...aFiles(true), "src/app/app/layout.tsx"].map((f) => aFileAt(base, f) ?? "").join("\n") + `\nระบบ${hrLabel}\n` + Object.values(thBase).map(String).join("\n") + "\n" + A_NEW_TEXT.join("\n")) + "\n" + aRaw(base); // HR VIS-5e · A ◂ takeover: + raw text (object literals)
}
const aRaw = (base: string) => [...aFiles(true), "src/app/app/layout.tsx"].map((f) => aFileAt(base, f) ?? "").join("\n").replace(/[“”]/g, '"').replace(/\s+/g, " "); // HR VIS-5e · A ◂ takeover
/** controller ruling R4/R8 (20 Nov): qc-hr-vis-5b S10 is edited by the controller's oracle writer (ORACLE-EDIT (HR VIS-5e …) hunks) */
VIS5E_ORACLE_EDITS.push("scripts/qc-hr-vis-5b.mts"); // HR VIS-5e · A ◂
/** R4/R8 · the only sys/[id]/page.tsx lines lane A may REPLACE (old literal stays for the other modules) → hr.nav th value that must equal the old text */
export const A_SYS_OLD: { removed: string; keep: string; th: () => string }[] = [ // HR VIS-5e · A ◂
 { removed: 'desc={`ระบบ${def?.label ?? ""}`}', keep: "ระบบ${def?.label", th: () => `ระบบ${/code:\s*"HR"[^}]*label:\s*"([^"]+)"/.exec(rd("src/lib/systems.ts"))?.[1] ?? "∅"}` },
 { removed: "จัดการการเชื่อมระบบ →", keep: "จัดการการเชื่อมระบบ →", th: () => "จัดการการเชื่อมระบบ →" },
];
/** R4/R8 · a sys-page hunk is the narrow L2/L3 change: marked "HR VIS-5e · A … ◂" · every removed line is one of A_SYS_OLD · every added code line names "HR" · for each removed line an added line keeps the old literal (non-HR modules) and reads an hr.nav key whose th value = the old text */
export function aSysLineOk(h: Hk, th: Record<string, unknown> = flat(jsonOf(TH) ?? {})): true | string {
 if (!h.added.some((l) => A_MARK.test(l))) return "unmarked";
 const olds = h.removed.map((r) => A_SYS_OLD.find((o) => o.removed === r.trim()));
 if (!h.removed.length || olds.some((o) => !o)) return "changes a line outside the HR description / link";
 const code = h.added.map((l) => aCode(l).trim()).filter(Boolean);
 if (code.some((l) => !/"HR"/.test(l))) return "added line outside the HR branch";
 for (const o of olds) {
  const ok = code.some((l) => l.includes(o!.keep) && [...l.matchAll(/\b\w+\(\s*["'`]([\w.]+)["'`]\s*\)/g)].some((m) => (th[`hr.nav.${m[1]}`] ?? (m[1]!.startsWith("hr.nav.") ? th[m[1]!] : undefined)) === o!.th()));
  if (!ok) return `no hr.nav key with th = «${o!.th()}» next to the kept literal`;
 }
 return true;
}
/** HR VIS-5e · A ◂ ORACLE-EDIT round 20 Nov (takeover) · R4/R8 make lane A KEEP the old Thai literal on the two replaced sys-page lines (other modules still print it) ⇒ older "no Thai literal on added lines" checks (vis-5b S5 · vis-5d I4) read the added line through this: inside a hunk that passes aSysLineOk the kept literals (A_SYS_OLD.keep) are removed, nothing else — any OTHER Thai on the line is still seen */
export const aSysKeep = (file: string, h: Hk, line: string, th?: Record<string, unknown>): string => (file === A_SYS && aSysLineOk(h, th) === true ? A_SYS_OLD.reduce((l, o) => l.split(o.keep).join(""), line) : line); // HR VIS-5e · A ◂
/** HR VIS-5e · A ◂ ORACLE-EDIT round 20 Nov (takeover) · vis-5b S6 "every hr-hub-* id in code has a VIS-5b row": an id that did not exist in `srcAtTicketBase` (the pre-VIS-5e text of the same files) and has an inventory row wo "VIS-5e" on the same page is VIS-5e's id, not a VIS-5b id without a row */
export const aNewIdRow = (id: string, page: string, rows: { page?: string; testid?: string; wo?: string }[], srcAtTicketBase: string): boolean => !srcAtTicketBase.includes(id.replace(/\*$/, "")) && rows.some((r) => r.page === page && r.wo === "VIS-5e" && r.testid === id); // HR VIS-5e · A ◂
/** HR VIS-5e · A ◂ text of `files` at the frozen VIS-5e ticket base (not merge-base: after the lanes merge, merge-base already contains the VIS-5e ids) */
export const aTicketSrc = (files: string[]): string => { const tb = pinnedBase(VIS5E_TICKET_BASE, git(["merge-base", "HEAD", "session/hr"]), "QC_VIS5E_TICKET_BASE"); return files.map((f) => aFileAt(tb, f) ?? "").join("\n"); }; // HR VIS-5e · A ◂
export const aVis5eId = (id: string, page: string, files: string[]): boolean => aNewIdRow(id, page, ((jsonOf(INV) ?? {}).rows ?? []) as Any[], aTicketSrc(files)); // HR VIS-5e · A ◂ live inputs of aNewIdRow (inventory file · sources at the ticket base)
/** HR VIS-5e · A ◂ mop-up 21 Nov · ruling 1: the ONLY change lane A may make on settings/law/page.tsx = the "As of" date (Gregorian on en, th unchanged): every hunk marked "HR VIS-5e · A … ◂" · a removed line is the asOf line or an import line · an added code line is the asOf line or an import line · nothing else on the page (VIS-5d owns it) */
export function aLawPageOk(hs: Hk[]): true | string {
 if (!hs.length) return "no hunk";
 const isImp = (l: string) => /^\s*import\b/.test(l), asOf = (l: string) => /\bt\(\s*["'`]asOf["'`]/.test(l);
 for (const [i, h] of hs.entries()) {
  if (!h.added.some((l) => A_MARK.test(l))) return `law page hunk ${i + 1} unmarked`;
  if (h.removed.some((l) => l.trim() && !isImp(l) && !asOf(l))) return `law page hunk ${i + 1} removes a line that is not the asOf line`;
  if (h.added.map((l) => aCode(l)).some((l) => l.trim() && !isImp(l) && !asOf(l))) return `law page hunk ${i + 1} adds a line that is not the asOf line`;
 }
 return hs.filter((h) => h.added.some(asOf)).length === 1 || "the asOf line must change exactly once";
}
/** HR VIS-5e · A ◂ mop-up · per-file narrow judges that vis5eOk applies on top of the lane/marker rule (so EVERY older suite refuses anything else in these files) */
export const VIS5E_NARROW: Record<string, (hs: Hk[]) => true | string> = { [A_LAW]: aLawPageOk }; // HR VIS-5e · A ◂ mop-up 21 Nov
/** HR VIS-5e · A ◂ mop-up · Y10 (brief: scope note printed twice in the labour card of a limited viewer — "print once"): static proxy, the walker's LIMITED-NOTE decides — in LaborCardView the month line `{month.partial && <span …smallGroup…}` may no longer be printed on `month.partial` alone (it repeats the note of hr-labor-note when the head count is the same) · the note block stays · the month line is not simply deleted (H4.2-FIX1 (b): a different month head count must still be told) */
export function aLaborNoteOk(body: string): true | string {
 const c = aCode(body);
 if (!/data-testid="hr-labor-note"/.test(c)) return "hr-labor-note gone";
 if (/\{\s*month\.partial\s*&&\s*<span\b/.test(c)) return "month smallGroup line still printed on month.partial alone (duplicate of the note)";
 return (c.match(/t\(\s*["'`]smallGroup["'`]/g) ?? []).length >= 3 || "month / previous-month smallGroup line deleted";
}
/** HR VIS-5e · A ◂ mop-up · VIS-5d r1 N5: the read-only LaborSettingsCard (viewer cannot edit) names its reason — a translator call with a key the BASE body did not use, placed in the read-only branch (after `) : (`) or behind `!edit &&` */
export function aRoReasonOk(body: string, baseBody: string): true | string {
 const c = aCode(body), keys = (x: string) => [...x.matchAll(/\bt\(\s*["'`]([\w.]+)["'`]/g)].map((m) => m[1]!), old = new Set(keys(aCode(baseBody)));
 const i = c.indexOf(") : ("), ro = (i < 0 ? "" : c.slice(i)) + [...c.matchAll(/\{\s*!edit\s*&&[^\n]*/g)].map((m) => m[0]).join("\n");
 const fresh = keys(ro).filter((k) => !old.has(k));
 return fresh.length > 0 || "read-only branch has no new reason text";
}
/** HR VIS-5e · A ◂ mop-up · ruling 4 (static proxy — the result line is client state after a press, not reachable by a static render): the inbox result line shows the employee NAME, never the request id — no `?? id` fallback · the names of the sent requests are kept when they are sent (the `send` body reads employeeName; the items are the viewer's own list, so no new data reaches the viewer) · the result block prints no raw `r.id` */
export function aInboxNameOk(src: string): true | string {
 const c = aCode(src);
 if (/employeeName\s*\?\?\s*(?:r\.)?id\b/.test(c)) return "name falls back to the request id";
 const i = c.search(/const\s+send\s*=/), j = i < 0 ? -1 : c.indexOf("start(", i);
 if (i < 0 || j < 0 || !/employeeName/.test(c.slice(i, j))) return "send() does not keep the names of the sent requests";
 const k = c.indexOf('data-testid="hr-inbox-result"'), blk = k < 0 ? "" : c.slice(k, k + 2400).replace(/key=\{(?:`[^`]*`|[^}]*)\}/g, "");
 return !blk ? "hr-inbox-result gone" : /\$\{\s*r\.id\s*\}|\{\s*r\.id\s*\}/.test(blk) ? "result line prints r.id" : true;
}
/** HR VIS-5e · A ▸ the lane-A section of qc-hr-vis-5e.mts (A-S1…A-S12 · A-R1…A-R3 · A-N1) — `chk` = that suite's registry · no DB (env loaded only so src/lib/env.ts parses at import) ◂ */
export async function aRun(x: { BASE: string; chk: (id: string, ok: boolean, want: string, got: string) => void; imp: (s: string) => Promise<Any>; SUITE: string }): Promise<void> {
 const { BASE, chk, imp, SUITE } = x, V5 = (await import("./qc-hr-vis-5-lib.mjs" as string)) as Any; // HR VIS-5e · A ◂
 const L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok", all = (r: Record<string, unknown>) => Object.values(r).every((v) => v === true), fails = (r: Record<string, unknown>) => Object.entries(r).filter(([, v]) => v !== true).map(([k, v]) => (typeof v === "string" ? `${k}:${v}` : k)).join(",") || "all";
 // ui.tsx / PinField / BulkLeaveApprovals reach src/lib/env.ts (zod at import) ⇒ the same QC env loading as qc4Env (QC_ENV_FILE ??= .env.qc · never .env) — nothing is queried, no DB connection is opened
 process.env.QC_ENV_FILE ??= ".env.qc"; if (process.env.QC_ENV_FILE !== ".env") ((await import("./qc-env-guard.mjs" as string)) as Any).loadLegacyQcEnv(SUITE);
 const files: string[] = aFiles(), filesS: string[] = aFiles(true), at = (f: string) => aFileAt(BASE, f), short = (f: string) => f.replace(H, "").replace("src/app/app/sys/[id]/", "").replace("src/", "");
 const changedSrc = [...new Set([...git(["diff", "--name-only", BASE, "--", "src"]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", "src"]).split("\n")].filter(Boolean))];
 // A-S1 hygiene
 const s1: string[] = [];
 for (const f of filesS.filter((x) => x !== A_APPROVALS && changedSrc.includes(x))) { const v = at(f) === null ? "new file" : aHunkOk(f, aHunks(BASE, f)); if (v !== true) s1.push(`${short(f)}: ${v}`); }
 for (const f of changedSrc.filter((x) => !filesS.includes(x))) if (aHunks(BASE, f).some((hk: Any) => hk.added.some((l: string) => /HR VIS-5e\s*·\s*A\b/.test(l)))) s1.push(`${short(f)}: lane-A claim outside lane A`);
 chk("A-S1", !s1.length, "lane-A hunks marked · HR branch · wrap branch", L(s1, 4));
 // A-S2 Thai literals
 const s2 = files.flatMap((f) => { const n = aThaiLines(f, rd(f)); return n.length ? [`${short(f)}:${n.slice(0, 8).join(",")}${n.length > 8 ? `…(${n.length})` : ""}`] : []; });
 chk("A-S2", !s2.length, "no Thai literal", L(s2, 8));
 // A-S3 messages
 const thB = flat(JSON.parse(at(TH) ?? "{}")), enB = flat(JSON.parse(at(EN) ?? "{}")), thN = flat(jsonOf(TH) ?? {}), enN = flat(jsonOf(EN) ?? {});
 const blk = /^hr\.(nav|hub|inbox|legacy|life|labor)\./, newTh = Object.keys(thN).filter((k) => blk.test(k) && !(k in thB)), newEn = Object.keys(enN).filter((k) => blk.test(k) && !(k in enB));
 const corpus: string = aCorpus(BASE, thB), reworded = newTh.map((k) => [k, aOldText(String(thN[k]), corpus)] as const).filter(([, v]) => v !== true).map(([k, v]) => `${k} ${v}`);
 const s3 = { nav: Object.keys(thN).some((k) => k.startsWith("hr.nav.")) || "hr.nav absent", parity: (newTh.every((k) => k in enN) && newEn.every((k) => k in thN)) || `th-only ${newTh.filter((k) => !(k in enN)).slice(0, 2)} en-only ${newEn.filter((k) => !(k in thN)).slice(0, 2)}`,
  nonEmpty: [...newTh.map((k) => thN[k]), ...newEn.map((k) => enN[k])].every((v) => typeof v === "string" && v.trim() !== ""), enNoThai: newEn.filter((k) => A_THAI.test(String(enN[k]))).slice(0, 3).join(",") || true, oldText: !reworded.length || L(reworded, 3) };
 chk("A-S3", all(s3), "all", `${fails(s3)} new=${newTh.length}`);
 // A-S4 dates
 const s4 = files.flatMap((f) => { const n = aDateLines(f, rd(f)); return n.length ? [`${short(f)}:${n.slice(0, 6).join(",")}${n.length > 6 ? `…(${n.length})` : ""}`] : []; });
 chk("A-S4", !s4.length, "locale-aware dates only", L(s4, 8));
 // A-S5 D11 in ui.tsx (+ any lane-A file)
 const ui = rd(A_UI), uc = aCode(ui), tagWith = (tag: string, attr: RegExp) => [...uc.matchAll(new RegExp(`<${tag}\\b(?:(?!/>)[\\s\\S])*/>`, "g"))].some((m) => attr.test(m[0]));
 const s5 = { native: files.flatMap((f) => aNativeLines(rd(f)).map((n: number) => `${short(f)}:${n}`)).slice(0, 6).join(",") || true, imp: importsOf(uc).some((i) => i.spec === "./date-fields" || i.spec === "@/lib/modules/hr/date-fields"),
  from: tagWith("HrDateField", /name="fromDate"/), to: tagWith("HrDateField", /name="toDate"/), start: tagWith("HrTimeField", /name=\{`start-\$\{\w+\}`\}[\s\S]*testId=\{`hr-sched-start-\$\{\w+\}`\}|testId=\{`hr-sched-start-\$\{\w+\}`\}[\s\S]*name=\{`start-\$\{\w+\}`\}/), end: tagWith("HrTimeField", /name=\{`end-\$\{\w+\}`\}[\s\S]*testId=\{`hr-sched-end-\$\{\w+\}`\}|testId=\{`hr-sched-end-\$\{\w+\}`\}[\s\S]*name=\{`end-\$\{\w+\}`\}/) };
 chk("A-S5", all(s5), "all", fails(s5));
 // A-S6 wrap
 const s6 = files.filter((f) => f.startsWith(A_PG) || f === A_UI).flatMap((f) => aNoWrap(rd(f)).map((t: string) => `${short(f)}: ${t}`));
 chk("A-S6", !s6.length, "wrap everywhere", L(s6, 8));
 // A-S7 nav labels (C6)
 const UIM = await imp("@/lib/modules/hr/ui"), own = { role: "OWNER", unitAccess: [], permissions: {}, userId: "qc-vis5e-a" };
 const tabsAt = async (lc: "th" | "en") => { await V5.renderTree(V5.h("i", null), lc); try { return (await UIM.hrTabsFor("S", own, false)) as { href: string; label: string }[]; } catch (e) { return errText(e); } };
 const old = UIM.__err ? [] : (UIM.hrTabs("S") as { href: string; label: string }[]), tTh = UIM.__err ? UIM.__err : await tabsAt("th"), tEn = UIM.__err ? UIM.__err : await tabsAt("en");
 const navEn = new Set(Object.entries(enN).filter(([k]) => k.startsWith("hr.nav.")).map(([, v]) => String(v)));
 type Tab = { href: string; label: string }; const T1 = (typeof tTh === "string" ? [] : tTh) as Tab[], T2 = (typeof tEn === "string" ? [] : tEn) as Tab[]; // HR VIS-5e · A ◂
 const s7 = typeof tTh === "string" || typeof tEn === "string" ? { load: `${tTh}`.slice(0, 60) || `${tEn}`.slice(0, 60) } as Record<string, true | string> : {
  frozen: aCode(aBody(ui, "hrTabs")) === aCode(aBody(at(A_UI) ?? "", "hrTabs")) || "hrTabs body changed",
  th: (T1.length === old.length && T1.every((t: Tab, i: number) => t.href === old[i]!.href && t.label === old[i]!.label)) || `th=${T1.map((t: Tab) => t.label).join("/")}`,
  en: (T2.length === old.length && T2.every((t: Tab, i: number) => t.href === old[i]!.href && !A_THAI.test(t.label) && navEn.has(t.label)) && new Set(T2.map((t: Tab) => t.label)).size === T2.length) || `en=${T2.map((t: Tab) => t.label).join("/")}`,
  control: (T1.length > 0 && T1.some((t: Tab, i: number) => t.label !== T2[i]?.label)) || "th = en",
 };
 chk("A-S7", all(s7), "all", fails(s7));
 // A-S8 L2 HR description
 const sysC = aCode(rd(A_SYS)), descExpr = [...sysC.matchAll(/desc=\{([^\n]*)\}/g)].map((m) => m[1]!).join(" ¦ "), hrLabel = /code:\s*"HR"[^}]*label:\s*"([^"]+)"/.exec(rd("src/lib/systems.ts"))?.[1] ?? "∅";
 const s8 = { nav: /["'`]hr\.nav["'`]|["'`]hr\.nav\./.test(sysC) || "no hr.nav translator", desc: /"HR"/.test(descExpr) || `desc=${descExpr.slice(0, 60)}`, oldText: Object.entries(thN).some(([k, v]) => k.startsWith("hr.nav.") && v === `ระบบ${hrLabel}`) || `no hr.nav th = «ระบบ${hrLabel}»` };
 const sysH = aHunks(BASE, A_SYS), rem = sysH.flatMap((x) => x.removed.map((r) => r.trim())); // HR VIS-5e · A ◂ R4/R8
 Object.assign(s8, { link: Object.entries(thN).some(([k, v]) => k.startsWith("hr.nav.") && v === "จัดการการเชื่อมระบบ →") || "no hr.nav th = «จัดการการเชื่อมระบบ →» (L3 · R8)", replaced: A_SYS_OLD.every((o) => rem.includes(o.removed)) || "desc line / link text not replaced", narrow: sysH.filter((x) => x.removed.length).map((x) => aSysLineOk(x, thN)).find((v) => v !== true) ?? true });
 chk("A-S8", all(s8), "all", fails(s8));
 // A-Y10 (mop-up 21 Nov · was info-only): the labour-card scope note is printed once · HR VIS-5e · A ◂
 const labNow = rd(A_LABOR), labBase = aFileAt(BASE, A_LABOR) ?? "", y10 = aLaborNoteOk(aBody(labNow, "LaborCardView")); // HR VIS-5e · A ◂
 chk("A-Y10", y10 === true, "note once", String(y10)); // HR VIS-5e · A ◂
 // A-S14 VIS-5d r1 N5 · read-only labour settings card names its reason · HR VIS-5e · A ◂
 const s14 = aRoReasonOk(aBody(labNow, "LaborSettingsCard"), aBody(labBase, "LaborSettingsCard")); // HR VIS-5e · A ◂
 chk("A-S14", s14 === true, "reason line in the read-only branch", String(s14)); // HR VIS-5e · A ◂
 // A-S13 ruling 1 · "As of" date on the statutory page · HR VIS-5e · A ◂
 const lawH = aHunks(BASE, A_LAW), s13 = { date: !aDateLines(A_LAW, rd(A_LAW)).length || `law page:${aDateLines(A_LAW, rd(A_LAW)).join(",")} Thai-only date`, asOf: /\bt\(\s*["'`]asOf["'`]/.test(aCode(rd(A_LAW))) || "asOf line gone", narrow: !lawH.length || aLawPageOk(lawH), thKept: thN["hr.law.asOf"] === thB["hr.law.asOf"] && enN["hr.law.asOf"] === enB["hr.law.asOf"] || "hr.law.asOf message changed" }; // HR VIS-5e · A ◂
 chk("A-S13", all(s13), "locale-aware As-of date · only that line", fails(s13)); // HR VIS-5e · A ◂
 // A-S15 ruling 4 · inbox result line shows the name · HR VIS-5e · A ◂
 const s15 = aInboxNameOk(rd(`${H}InboxBatch.tsx`)); // HR VIS-5e · A ◂
 chk("A-S15", s15 === true, "name, never the request id", String(s15)); // HR VIS-5e · A ◂
 // A-S9 OQ6 (owner ruling 20 Nov takeover): the leave page stays · HR VIS-5e · A ◂
 const leaveP = `${A_PG}/leave/page.tsx`, s9 = { page: aLeaveStaysOk(rd(leaveP)), tabTh: UIM.__err ? String(UIM.__err).slice(0, 60) : aLeaveTabOk(old, T1), tabEn: UIM.__err ? true : aLeaveTabOk(old, T2), hubCard: /\/hr\/leave`/.test(aCode(aBody(ui, "HrHub"))) || "HrHub leave card no longer links …/hr/leave" }; // HR VIS-5e · A ◂
 chk("A-S9", all(s9), "leave page kept · tab → /hr/leave · no redirect to /hr/requests", fails(s9)); // HR VIS-5e · A ◂
 // A-S10 OQ7
 const hub = aCode(aBody(ui, "HrHub")), hubB = aCode(aBody(at(A_UI) ?? "", "HrHub")), inv = ((jsonOf(INV) ?? {}).rows ?? []) as Any[];
 const cardKeys = newTh.filter((k) => String(thN[k]).includes("ติดต่อเจ้าของร้าน")), used = cardKeys.filter((k) => hub.includes(`"${k.split(".").pop()}"`) || hub.includes(k.replace(/^hr\.\w+\./, "")));
 const newIds = [...hub.matchAll(/data-testid=["']([\w-]+)["']/g)].map((m) => m[1]!).filter((id) => !hubB.includes(id));
 const s10 = { key: cardKeys.length > 0 || "no new key with «ติดต่อเจ้าของร้าน»", used: used.length > 0 || "key not used in HrHub", testid: (newIds.length > 0 && newIds.every((id) => inv.some((r) => r.testid === id && r.wo === "VIS-5e"))) || `ids=${newIds.join("/") || "none"}` };
 chk("A-S10", all(s10), "all", fails(s10));
 // A-S11 OQ10
 const s11 = aApprovalsOk(aHunks(BASE, A_APPROVALS));
 chk("A-S11", s11 === true, "one marked hunk · link + count", String(s11));
 // A-S12 testid ↔ inventory
 const idsIn = (s: string) => [...s.matchAll(/data-testid=["']([\w-]+)["']|testId=["']([\w-]+)["']|data-testid=\{`([\w-]+)\$\{/g)].map((m) => m[1] ?? m[2] ?? `${m[3]}*`);
 const addIds = filesS.flatMap((f) => (at(f) === null ? [] : aHunks(BASE, f).flatMap((hk: Any) => idsIn(aCode(hk.added.join("\n"))))));
 const noRow = [...new Set(addIds)].filter((id) => !inv.some((r) => r.wo === "VIS-5e" && (r.testid === id || (id.endsWith("*") && r.testid.startsWith(id.slice(0, -1))))) && !idsIn(filesS.map((f) => at(f) ?? "").join("\n")).includes(id));
 const baseSrc = filesS.map((f) => aCode(at(f) ?? "")).join("\n"), nowSrc = filesS.map((f) => aCode(rd(f))).join("\n"), invB = ((JSON.parse(at(INV) ?? "{}").rows ?? []) as Any[]);
 const gone = [...new Set(invB.map((r) => String(r.testid).replace(/\*$/, "")).filter((id) => id.length > 6 && baseSrc.includes(id) && !nowSrc.includes(id)))];
 chk("A-S12", !noRow.length && !gone.length, "rows for new ids · base ids kept", `noRow=${L(noRow, 4)} gone=${L(gone, 4)}`);
 // A-R1 InboxBatch
 const IB = await imp("@/lib/modules/hr/InboxBatch"), lv = (id: string, from: string) => ({ id, type: "LEAVE", employeeId: `e-${id}`, employeeName: `Somchai ${id}`, unitId: null, createdAt: "2026-11-14T03:00:00.000Z", ageDays: 1, canDecide: true, blocker: null, batchable: true,
  detail: { category: "SICK", days: "1", fromDate: from, halfDay: null, hours: null, needsAttachment: false, policyName: null, toDate: from, reason: null }, impact: { balance: null, duty: null, othersOff: [] } });
 const adj = { id: "adj1", type: "ADJUSTMENT", employeeId: "e-adj", employeeName: "Mint Adj", unitId: null, createdAt: "2026-11-14T03:00:00.000Z", ageDays: 0, canDecide: true, blocker: null, batchable: false, detail: { amountSatang: 15000, consent: null, kind: "BONUS", note: null, periodKey: "2026-11", source: "MANUAL" }, impact: { targetPeriod: "2026-11" } };
 const items = [lv("l1", "2026-11-14"), lv("l2", "2026-12-01"), adj], ib = async (lc: "th" | "en", sel: boolean) => (IB.__err ? { html: "", err: IB.__err } : await V5.renderTree(V5.h(IB.default, { systemId: "S", items, selectable: sel }), lc));
 const reason = (html: string, el: string) => { const d = V5.attrOf(el, "aria-describedby"), t = V5.attrOf(el, "title"); return !!t.trim() || (!!d && d.split(/\s+/).every((x: string) => { const m = new RegExp(`<(\\w+)\\b[^>]*\\sid="${x}"[^>]*>([\\s\\S]*?)</\\1>`).exec(html); return !!m && V5.textOfHtml(m[2]!) !== ""; })); };
 const r1: Record<string, true | string> = {};
 for (const sel of [false, true]) {
  const en = await ib("en", sel), th = await ib("th", sel), tag = sel ? "hub" : "req";
  r1[`${tag}En`] = en.err || th.err || (!A_THAI.test(V5.textOfHtml(en.html)) && !en.html.includes("‹MISSING")) || `en Thai «${(V5.textOfHtml(en.html).match(/\S*[ก-ฺเ-๛]+\S*/g) ?? []).slice(0, 3).join(" ")}»`;
  r1[`${tag}ThCtl`] = /14\s*พ\.ย\./.test(V5.textOfHtml(th.html)) || "th date absent";
  const chk1 = V5.elOf(th.html, "hr-inbox-check-adj1"); r1[`${tag}AdjCheck`] = !chk1 || !/\sdisabled=/.test(chk1) || reason(th.html, chk1) || "disabled without reason";
  if (sel) { const bar = V5.elOf(th.html, "hr-inbox-batch"), lab = /<label\b[\s\S]*?<\/label>/.exec(bar)?.[0] ?? "", want = String(thN["hr.inbox.batch.selectAll"] ?? "∅");
   r1.y6 = V5.textOfHtml(lab).includes(want) || `label «${V5.textOfHtml(lab)}»`;
   r1.barReason = ["hr-inbox-batch-approve", "hr-inbox-batch-reject"].every((id) => { const e = V5.elOf(th.html, id); return !!e && (!/\sdisabled=/.test(e) || reason(th.html, e)); }) || "bar button without reason"; }
 }
 chk("A-R1", all(r1), "all", fails(r1));
 // A-R2 PinField
 const PF = await imp("@/lib/modules/hr/PinField"), pin = async (lc: "th" | "en", hasPin: boolean) => (PF.__err ? { html: "", err: PF.__err } : await V5.renderTree(V5.h(PF.default, { systemId: "S", employeeId: "E", hasPin }), lc));
 const p0 = { th: await pin("th", false), en: await pin("en", false) }, p1 = { th: await pin("th", true), en: await pin("en", true) }, all2 = (r: Any) => `${r.html} ${V5.unent(r.html)}`;
 const r2 = { err: [p0.th, p0.en, p1.th, p1.en].map((r) => r.err).filter(Boolean).join(";").slice(0, 60) || true, en: (!A_THAI.test(V5.unent(p0.en.html) + V5.unent(p1.en.html)) && !/‹MISSING/.test(p0.en.html + p1.en.html)) || "en has Thai/missing",
  th: ["PIN ลงเวลาเอง (4-6 หลัก)", "เช่น 1234", "บันทึก PIN"].every((s) => all2(p0.th).includes(s)) && all2(p1.th).includes("ตั้งไว้แล้ว — พิมพ์ใหม่เพื่อเปลี่ยน") || "th ≠ old literals" };
 chk("A-R2", all(r2), "all", fails(r2));
 // A-R3 BulkLeaveApprovals
 const BL = await imp("@/lib/modules/hr/BulkLeaveApprovals"), bl = async (lc: "th" | "en") => (BL.__err ? { html: "", err: BL.__err } : await V5.renderTree(V5.h(BL.default, { systemId: "S", items: [{ id: "l1", label: "Somchai · Sick", meta: "1 day" }] }), lc));
 const b0 = { th: await bl("th"), en: await bl("en") }, btns = [...b0.th.html.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]).filter((b) => /\sdisabled=/.test(b));
 const r3 = { err: b0.th.err || b0.en.err || true, en: (!A_THAI.test(V5.textOfHtml(b0.en.html)) && !/‹MISSING/.test(b0.en.html)) || "en has Thai/missing", th: ["เลือกทั้งหมด (0/1)", "อนุมัติที่เลือก (0)", "ไม่อนุมัติที่เลือก (0)"].every((s) => V5.textOfHtml(b0.th.html).includes(s)) || "th ≠ old literals",
  reason: (btns.length > 0 && btns.every((b) => reason(b0.th.html, b))) || `disabled=${btns.length} without reason` };
 chk("A-R3", all(r3), "all", fails(r3));
 // A-N1 synthetic negative controls (each REFUSED) + accept cases (not vacuous)
 const hk = (added: string[], removed: string[] = []) => ({ added, removed }), M = "// HR VIS-5e · A ◂";
 const thX = { "hr.nav.desc": "ระบบพนักงาน HR", "hr.nav.links": "จัดการการเชื่อมระบบ →", "hr.nav.bad": "ระบบ HR" }, oldD = 'desc={`ระบบ${def?.label ?? ""}`}', goodD = 'desc={sys.type === "HR" && tNav ? tNav("desc") : `ระบบ${def?.label ?? ""}`}'; // HR VIS-5e · A ◂ R4/R8 controls
 const refuse: [string, boolean][] = [
  ["thai", aThaiLines("x.tsx", `const a = "ทดสอบ";`).length === 1], ["jsxThai", aThaiLines("x.tsx", `<p>\n  ทดสอบ\n</p>`).length === 1], ["date", aDateLines("x.tsx", "x = formatThaiDate(d);").length === 1], ["thDate", aDateLines("x.tsx", `d.toLocaleDateString("th-TH", { timeZone: "UTC" })`).length === 1],
  ["thMonth", aDateLines("x.tsx", `d.toLocaleString("th-TH", { month: "short" })`).length === 1], ["otOutsideBody", aDateLines(A_UI, `function HrOtSectionX() {\n formatThaiDate(d)\n}\n`).length === 1], ["native", aNativeLines(`<input type="date" name="a" />`).length === 1], ["nowrap", aNoWrap(`<ModuleTabs items={t} />`).length === 1],
  ["unmarked", aHunkOk(`${H}hub-ui.tsx`, [hk([`x ${M}`]), hk(["y"])]) !== true], ["laneB", aHunkOk(`${H}hub-ui.tsx`, [hk(["x // HR VIS-5e · B ◂"])]) !== true], ["sysNonHr", aHunkOk(A_SYS, [hk([`<Foo /> ${M}`])]) !== true], ["tabsNonWrap", aHunkOk(A_TABS, [hk([`const a = 1; ${M}`])]) !== true],
  ["appr0", aApprovalsOk([]) !== true], ["appr2", aApprovalsOk([hk([`<a href="/hr/requests">{n}</a> ${M}`]), hk([`<b>{count}</b> ${M}`])]) !== true], ["apprRemove", aApprovalsOk([hk([`<a href={"/hr/requests"}>{count}</a> ${M}`], ["old"])]) !== true],
  ["apprNoLink", aApprovalsOk([hk([`<span>{count}</span> ${M}`])]) !== true], ["apprThai", aApprovalsOk([hk([`<a href={"/hr/requests"}>คำขอ {count}</a> ${M}`])]) !== true], ["leaveRedirect", aLeaveStaysOk("export default async function P() { redirect(`/app/sys/${id}/hr/requests`); return <><HrLeaveSection systemId={id} /><HrOtSection systemId={id} /></>; }") !== true], // HR VIS-5e · A ◂ OQ6 takeover
  ["leaveRedirectVar", aLeaveStaysOk("permanentRedirect(requestsHref); <HrLeaveSection systemId={id} /><HrOtSection systemId={id} />") !== true], ["leaveNoSection", aLeaveStaysOk("export default function P() { return <HrOtSection systemId={id} />; }") !== true], ["leaveNoOt", aLeaveStaysOk("export default function P() { return <HrLeaveSection systemId={id} />; }") !== true], // HR VIS-5e · A ◂
  ["leaveTabMoved", aLeaveTabOk([{ href: "/app/sys/S/hr/requests", label: "ใบลา" }], [{ href: "/app/sys/S/hr/requests", label: "Leave" }]) !== true], ["leaveTabHidden", aLeaveTabOk([{ href: "/app/sys/S/hr/leave", label: "ใบลา" }], [{ href: "/app/sys/S/hr/requests", label: "Requests" }]) !== true], ["leaveTabGone", aLeaveTabOk([{ href: "/app/sys/S/hr/requests", label: "คำขอ" }], []) !== true], // HR VIS-5e · A ◂
  ["objLiteralReworded", aOldText("เข้า/ออกงาน และ ประวัติ", `desc: "เข้า/ออกงาน + ประวัติ" }`) !== true], ["sysKeepExtraThai", /[ก-ฺเ-๛]/.test(aSysKeep(A_SYS, hk([`${goodD} ${M}`], [oldD]), `${goodD} + "ทดสอบ"`, thX))], ["sysKeepBadHunk", /[ก-ฺเ-๛]/.test(aSysKeep(A_SYS, hk([goodD], [oldD]), goodD, thX))], ["sysKeepOtherFile", /[ก-ฺเ-๛]/.test(aSysKeep(A_UI, hk([`${goodD} ${M}`], [oldD]), goodD, thX))], // HR VIS-5e · A ◂ takeover
  ["idOldAtBase", !aNewIdRow("hr-hub-x", "/app/sys/[id]", [{ page: "/app/sys/[id]", testid: "hr-hub-x", wo: "VIS-5e" }], `data-testid="hr-hub-x"`)], ["idNoRow", !aNewIdRow("hr-hub-x", "/app/sys/[id]", [{ page: "/app/sys/[id]", testid: "hr-hub-x", wo: "VIS-5b" }], "")], ["idOtherPage", !aNewIdRow("hr-hub-x", "/app/sys/[id]", [{ page: "/other", testid: "hr-hub-x", wo: "VIS-5e" }], "")], // HR VIS-5e · A ◂ takeover ["reworded", aOldText("ใบลารออนุมัติแล้ว {n}", aNorm("ใบลารออนุมัติ (${pending.length})")) !== true],
 ];
 const accept: [string, boolean][] = [
  ["comment", aThaiLines("x.tsx", `// ทดสอบ\n/** ทดสอบ\n * ทดสอบ */\n{/* ทดสอบ */}\nconst b = "฿1";`).length === 0], ["hrTabsFrozen", aThaiLines(A_UI, `export function hrTabs(s: string) {\n  return [{ label: "ภาพรวม" }];\n}\n`).length === 0],
  ["thNumber", aDateLines("x.tsx", `n.toLocaleString("th-TH", { maximumFractionDigits: 2 })`).length === 0], ["otBody", aDateLines(A_UI, `export async function HrOtSection() {\n formatThaiDate(d)\n}\n`).length === 0], ["wrap", aNoWrap(`<ModuleTabs items={t} wrap />`).length === 0],
  ["marked", aHunkOk(`${H}hub-ui.tsx`, [hk([`x ${M}`], ["old"])]) === true], ["sysHr", aHunkOk(A_SYS, [hk([`desc={sys.type === "HR" ? tNav("desc") : d} ${M}`], ["old"])]) === true],
  ["appr1", aApprovalsOk([hk([`import { x } from "@/lib/modules/hr/inbox"; ${M}`]), hk([`{hrCount > 0 && <a href={\`/app/sys/\${s}/hr/requests\`}>{t("x", { n: hrCount })}</a>} ${M}`])]) === true],
  ["leaveOk", aLeaveStaysOk("export default async function P({ params }) { const { id } = await params; if (!sys) notFound(); return <><HrLeaveSection systemId={id} /><HrOtSection systemId={id} /></>; }") === true], ["leaveTabOk", aLeaveTabOk([{ href: "/app/sys/S/hr/leave", label: "ใบลา" }], [{ href: "/app/sys/S/hr/leave", label: "Leave" }]) === true], // HR VIS-5e · A ◂ OQ6 takeover
  ["objLiteral", aOldText("เข้า/ออกงาน + ประวัติ", `{ href: x, label: "ลงเวลา", desc: "เข้า/ออกงาน + ประวัติ" }`) === true], ["sysKeep", !/[ก-ฺเ-๛]/.test(aSysKeep(A_SYS, hk([`${goodD} ${M}`], [oldD]), goodD, thX))], ["idNew", aNewIdRow("hr-hub-x", "/app/sys/[id]", [{ page: "/app/sys/[id]", testid: "hr-hub-x", wo: "VIS-5e" }], "hr-hub-y")], // HR VIS-5e · A ◂ takeover ["oldText", aOldText("{n} รออนุมัติ", aNorm("value: `${pending.length} รออนุมัติ`,")) === true],
 ];
 refuse.push(["sysUnmarked", aSysLineOk(hk([goodD], [oldD]), thX) !== true], ["sysOtherLine", aSysLineOk(hk([`{!isChat && sys.type !== "HR" && ( ${M}`], ["{!isChat && ("]), thX) !== true], ["sysWrongKey", aSysLineOk(hk([goodD.replace('"desc"', '"bad"') + ` ${M}`], [oldD]), thX) !== true],
  ["sysDropsOld", aSysLineOk(hk([`desc={sys.type === "HR" ? tNav("desc") : ""} ${M}`], [oldD]), thX) !== true], ["sysNonHrAdd", aSysLineOk(hk([`${goodD} ${M}`, "const x = 1;"], [oldD]), thX) !== true]);
 accept.push(["sysDesc", aSysLineOk(hk([`${goodD} ${M}`], [oldD]), thX) === true], ["sysLink", aSysLineOk(hk([`{sys.type === "HR" && tNav ? tNav("links") : "จัดการการเชื่อมระบบ →"} ${M}`], ["          จัดการการเชื่อมระบบ →"]), thX) === true]);
 { const lw = '          {allBranches ? "" : ` · ${t("sharedBranch")}`} · {t("asOf", { day: formatThaiDate(`${view.onDay}T00:00:00+07:00`) })}', lwNew = `          {allBranches ? "" : \` · \${t("sharedBranch")}\`} · {t("asOf", { day: dayLabel(view.onDay, locale) })} {/* HR VIS-5e · A ◂ */}`, imp0 = 'import { formatThaiDate, thaiDateKey } from "@/lib/ui/date";', imp1 = `import { thaiDateKey } from "@/lib/ui/date"; ${M}`; // HR VIS-5e · A ◂ mop-up 21 Nov controls
  const lab = (x: string) => `function LaborCardView() {\n const notes = [t("estimateNote"), ...(m.partial ? [t("smallGroup", { n: 1 })] : [])];\n return (<section>\n ${x}\n {month.prev.partial && <span>{t("smallGroup", { n: 2 })}</span>}\n <div data-testid="hr-labor-note" role="note">{notes}</div></section>);\n}\n`, ro0 = 'function LaborSettingsCard() {\n return (<section>{t("settingsDesc")}{edit ? (<form>{t("save")}</form>) : (<dl>{t("targetLabel")}</dl>)}</section>);\n}\n';
  const ib = (name: string, sendBody: string, li: string) => `const nameOf = (id: string) => ${name};\nconst send = (ids: string[]) => { ${sendBody} start(async () => {}); };\nreturn (<div data-testid="hr-inbox-result"><li key={\`\${r.type}:\${r.id}\`}>${li}</li></div>);`;
  refuse.push(["lawUnmarked", aLawPageOk([hk([lwNew.replace(/ \{\/\*.*$/, "")], [lw])]) !== true], ["lawOtherLine", aLawPageOk([hk([lwNew], [lw]), hk([`<p>{t("howPicked")}</p> ${M}`], ["<p>x</p>"])]) !== true], ["lawExtraAdd", aLawPageOk([hk([lwNew, `const x = 1; ${M}`], [lw])]) !== true], ["lawNoAsOf", aLawPageOk([hk([imp1], [imp0])]) !== true], ["lawTwice", aLawPageOk([hk([lwNew], [lw]), hk([lwNew], [])]) !== true],
   ["lawThaiDate", aDateLines(A_LAW, lw).length === 1], ["y10Base", aLaborNoteOk(lab('{month.partial && <span>{t("smallGroup", { n: 3 })}</span>}')) !== true], ["y10Deleted", aLaborNoteOk(lab("")) !== true], ["y10NoNote", aLaborNoteOk(lab("{same ? null : <span>{t(\"smallGroup\", { n: 3 })}</span>}").replace("hr-labor-note", "x")) !== true],
   ["roBase", aRoReasonOk(ro0, ro0) !== true], ["roInEditBranch", aRoReasonOk(ro0.replace('{t("save")}', '{t("save")}{t("roNote")}'), ro0) !== true], ["roOldKey", aRoReasonOk(ro0.replace("<dl>", '<dl>{t("settingsDesc")}'), ro0) !== true],
   ["ibBase", aInboxNameOk(ib("byId.get(id)?.employeeName ?? id", "", "{nameOf(r.id)}")) !== true], ["ibBlank", aInboxNameOk(ib('byId.get(id)?.employeeName ?? ""', "", "{nameOf(r.id)}")) !== true], ["ibRawId", aInboxNameOk(ib('names.current.get(id) ?? "—"', "for (const x of list) names.current.set(x.id, x.employeeName);", "{`${nameOf(r.id)} ${r.id}`}")) !== true]);
  accept.push(["lawOk", aLawPageOk([hk([imp1], [imp0]), hk([lwNew], [lw])]) === true], ["lawOkOneHunk", aLawPageOk([hk([lwNew], [lw])]) === true], ["lawDateOk", aDateLines(A_LAW, lwNew).length === 0], ["y10Ok", aLaborNoteOk(lab('{month.partial && !(m.partial && m.excludedHeadcount === month.excludedHeadcount) && <span>{t("smallGroup", { n: 3 })}</span>}')) === true],
   ["roOk", aRoReasonOk(ro0.replace("<dl>", '<p>{t("roNote")}</p><dl>'), ro0) === true], ["roOkGuard", aRoReasonOk(ro0.replace("</section>", '{!edit && <p>{t("roNote")}</p>}</section>'), ro0) === true], ["ibOk", aInboxNameOk(ib('names.current.get(id) ?? byId.get(id)?.employeeName ?? "—"', "for (const x of list) names.current.set(x.id, x.employeeName);", "{nameOf(r.id)}")) === true]); }
 const nBad = [...refuse.filter(([, ok]) => !ok).map(([n]) => `accepted:${n}`), ...accept.filter(([, ok]) => !ok).map(([n]) => `refused:${n}`)];
 chk("A-N1", !nBad.length, `${refuse.length} refused · ${accept.length} accepted`, L(nBad, 6));
}
/** -U0 hunks of a file vs base (same reader as vis5eOk) */
export const aHunks = (base: string, f: string): Hk[] => hunksAt(base, f);

const hunksAt = (base: string, f: string): Hk[] => {
 const out: Hk[] = [];
 for (const l of git(["diff", "-U0", base, "--", f]).split("\n")) {
  if (l.startsWith("@@")) out.push({ added: [], removed: [] });
  else if (out.length && l.startsWith("+") && !l.startsWith("+++")) out.at(-1)!.added.push(l.slice(1));
  else if (out.length && l.startsWith("-") && !l.startsWith("---")) out.at(-1)!.removed.push(l.slice(1));
 }
 return out;
};
const flatJ = (o: unknown, p = ""): Record<string, unknown> => (o && typeof o === "object" && !Array.isArray(o) ? Object.assign({}, ...Object.entries(o as Record<string, unknown>).map(([k, v]) => flatJ(v, p ? `${p}.${k}` : k))) : { [p]: o });
const atBase = (base: string, f: string): string | null => (gitOk(["cat-file", "-e", `${base}:${f}`]) ? git(["show", `${base}:${f}`]) : null);
/** changed leaf keys of a messages file vs base (isNew = absent at base) */
export function vis5eKeys(base: string, f: string): { key: string; isNew: boolean }[] {
 try { const a = flatJ(JSON.parse(atBase(base, f) ?? "{}")), b = flatJ(JSON.parse(rd(f) || "{}")); return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => ({ key: k, isNew: !(k in a) })); } catch { return [{ key: "∅json", isNew: false }]; }
}
/** one message key acceptable for VIS-5e (for suites that judge key by key, e.g. vis-5-lib msgStatics) */
export const vis5eKeyOk = (k: { key: string; isNew: boolean }) => vis5eJudge({ file: TH, isNew: false, keys: [k] }) === true;
/** git-backed: true | reason */
export function vis5eOk(base: string, f: string): true | string {
 const b = atBase(base, f), isNew = b === null;
 if (isMsg(f)) return vis5eJudge({ file: f, isNew, keys: vis5eKeys(base, f) });
 if (f === INV) {
  const rows = (s: string | null) => { try { return (JSON.parse(s ?? "{}").rows ?? []) as { page: string; testid: string; wo?: string }[]; } catch { return []; } };
  const was = rows(b), now = rows(rd(f)), key = (r: { page: string; testid: string }) => `${r.page}\u0000${r.testid}`, wasM = new Map(was.map((r) => [key(r), JSON.stringify(r)])), nowK = new Set(now.map(key));
  return vis5eJudge({ file: f, isNew, rows: { added: now.filter((r) => wasM.get(key(r)) !== JSON.stringify(r)), gone: was.filter((r) => !nowK.has(key(r))).length } });
 }
 const v5 = vis5eJudge({ file: f, isNew, head3: isNew ? rd(f).split("\n").slice(0, 3).join("\n") : undefined, hunks: isNew ? undefined : hunksAt(base, f) }); // HR VIS-5e · A ◂ mop-up 21 Nov: + per-file narrow judge (next line)
 return v5 === true && !isNew && VIS5E_NARROW[f] ? VIS5E_NARROW[f]!(hunksAt(base, f)) : v5; // HR VIS-5e · A ◂ mop-up 21 Nov: a file with a narrow rule (settings/law/page.tsx) passes only the ruled change
}
export const vis5eAccepts = (base: string, f: string) => vis5eOk(base, f) === true;

// ═════════════ lane B helpers (HR VIS-5e · B oracle · 20 Nov) — payroll · documents · reports · used by qc-hr-vis-5e §lane B + the C5 ORACLE-EDITs (priv-2 S2 · vis-5a K4) · every export is prefixed v5eB / V5EB ◂ ═════════════
import { createRequire as createRequireB } from "node:module"; // HR VIS-5e · B ◂
import { jsonOf as jsonOfB, stripComments as stripB, fileAt as fileAtB, qc4Env as qc4EnvB } from "./qc-hr-lib.mjs"; // HR VIS-5e · B ◂
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyB = any;
const reqB = createRequireB(import.meta.url);
let tsMod: AnyB = null;
const tsB = (): AnyB => (tsMod ??= reqB("typescript"));
/** lane-B files (brief §8 + hr/payroll/page.tsx moved above) */
export const V5EB_FILES: string[] = VIS5E_ALLOW.B.files;
export const V5EB_BLOCKS: string[] = VIS5E_ALLOW.B.blocks;
/** VIS-5d settings cards inside lane-B files (qc-hr-vis-5d CARD_FNS) — a lane-B hunk there must name its VIS-5d review item ("VIS-5d …") */
export const V5EB_CARDS: Record<string, string[]> = { [`${H}payroll-run-ui.tsx`]: ["PayrollEngineCard"], [`${H}work-entries-ui.tsx`]: ["WorkSettingsCard"], [`${H}attendance-pay-ui.tsx`]: ["AttendancePayPolicyCard"], [`${H}bank-files/ui.tsx`]: ["BankSettingsCard"], [`${H}filings/ui.tsx`]: ["FilingSettingsCard"] };
/** companion files lane B must not touch (frozen engines · CSV/PDF texts · shared date helpers · lane D actions) */
export const V5EB_FROZEN = [`${H}pay-run-view.ts`, `${H}scope.ts`, `${H}reports.ts`, `${H}reports-rules.ts`, `${H}period-label.ts`, "src/lib/ui/date.ts", `${H}payslip-pdf.tsx`, `${H}filings/cert-pdf.tsx`, `${H}bank-files/codes.ts`, `${H}filings/texts.ts`, `${H}payroll.ts`, `${H}payroll-actions.ts`, `${H}payroll-rules.ts`, "src/components/account-v2/DateInput.tsx"];
/** Thai letters/marks (฿ U+0E3F is a currency sign, not language) */
export const V5EB_THAI = /[ก-ฺเ-๛]/;
/** named exceptions of B-L1 (exact BASE literals) */
export const V5EB_TH_KEEP: [string, string, string][] = [ // R-B2 (controller 20 Nov): the h0.1 / h0.2 / hf-hr-privacy literals left this list (those checks accept the key form) — only the data value stays
 ["filings/ui.tsx", "สำนักงานใหญ่", "deptName default VALUE (submitted data · statutory head-office name)"],
];
export const v5eBNorm = (s: string) => s.replace(/\s+/g, " ").trim();
/** message value → comparable form: ICU {x} → ◇ · rich tags dropped */
export const v5eBMsgNorm = (s: string) => v5eBNorm(s.replace(/<\/?[\w-]+>/g, "").replace(/\{[^{}]*\}/g, "◇"));
const srcFileB = (src: string): AnyB => { const ts = tsB(); return ts.createSourceFile("x.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); };
const lineOfB = (sf: AnyB, n: AnyB) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
export type LitB = { text: string; line: number; kind: string; rt?: string }; // HR VIS-5e · B ◂ ORACLE-EDIT round 20 Nov (takeover) B-L3: rt = the JSX run as React renders it (see v5eBJsxText)
/** HR VIS-5e · B ◂ takeover B-L3 · JSX white space as React renders it: a text made only of white space WITH a line break is dropped · otherwise lines are trimmed (start of every line but the first, end of every line but the last), empty lines dropped, the rest joined by one space */
export const v5eBJsxText = (t: string): string => (/^\s*$/.test(t) && /[\r\n]/.test(t) ? "" : ((ls) => ls.map((l, i) => { let x = l.replace(/\t/g, " "); if (i > 0) x = x.replace(/^ +/, ""); if (i < ls.length - 1) x = x.replace(/ +$/, ""); return x; }).filter((x) => x !== "").join(" "))(t.split(/\r\n|\n|\r/))); // HR VIS-5e · B ◂
/** Thai-bearing literals of a TSX source — comments never count: string · template (${…}→◇) · regex · JSX child runs (text + {expr}→◇ joined, broken by elements) · normalised */
export function v5eBLiterals(src: string): LitB[] {
 if (!src) return [];
 const ts = tsB(), sf = srcFileB(src), out: LitB[] = [];
 const push = (t: string, n: AnyB, kind: string, rt?: string) => { const x = v5eBNorm(t); if (V5EB_THAI.test(x)) out.push({ text: x, line: lineOfB(sf, n), kind, ...(rt !== undefined ? { rt: v5eBNorm(rt) } : {}) }); }; // HR VIS-5e · B ◂ takeover B-L3: + rt
 const visit = (n: AnyB): void => {
  if (ts.isImportDeclaration(n)) return;
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) push(n.text, n, "str");
  else if (ts.isTemplateExpression(n)) push(n.head.text + n.templateSpans.map((s: AnyB) => `◇${s.literal.text}`).join(""), n, "tpl");
  else if (ts.isRegularExpressionLiteral(n)) push(n.text, n, "re");
  if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
   let run = "", rt = "", first: AnyB = null; // HR VIS-5e · B ◂ takeover B-L3: rt = render-true twin of run ({" "} = its text · line-break-only text dropped)
   const flush = () => { if (first) push(run, first, "jsx", rt); run = ""; rt = ""; first = null; }; // HR VIS-5e · B ◂
   for (const c of n.children) {
    if (ts.isJsxText(c)) { run += c.text; rt += v5eBJsxText(c.text); first ??= c; } else if (ts.isJsxExpression(c)) { if (c.expression) { run += "◇"; rt += ts.isStringLiteral(c.expression) || ts.isNoSubstitutionTemplateLiteral(c.expression) ? c.expression.text : "◇"; first ??= c; } } else flush(); // HR VIS-5e · B ◂
   }
   flush();
  }
  ts.forEachChild(n, visit);
 };
 visit(sf);
 return out;
}
/** [start, end] lines (1-based) of the named function declarations */
export function v5eBFnRanges(src: string, names: string[]): [number, number][] {
 if (!src || !names.length) return [];
 const ts = tsB(), sf = srcFileB(src), out: [number, number][] = [];
 const visit = (n: AnyB): void => { if (ts.isFunctionDeclaration(n) && n.name && names.includes(n.name.text)) out.push([lineOfB(sf, n), sf.getLineAndCharacterOfPosition(n.end).line + 1]); ts.forEachChild(n, visit); };
 visit(sf);
 return out;
}
type ElB = { tag: string; line: number; attrs: Record<string, string | null> };
/** JSX opening/self-closing elements with attributes resolved to text: string → text · template → head+spans (${const} resolved, else ◇) · {ident} → const string · other expressions → null */
export function v5eBElements(src: string): ElB[] {
 if (!src) return [];
 const ts = tsB(), sf = srcFileB(src), consts = new Map<string, string>(), out: ElB[] = [];
 const strOf = (e: AnyB): string | null => {
  if (!e) return null;
  if (ts.isParenthesizedExpression(e)) return strOf(e.expression);
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
  if (ts.isTemplateExpression(e)) return e.head.text + e.templateSpans.map((s: AnyB) => (ts.isIdentifier(s.expression) && consts.has(s.expression.text) ? consts.get(s.expression.text) : "◇") + s.literal.text).join("");
  if (ts.isIdentifier(e)) return consts.get(e.text) ?? null;
  return null;
 };
 const pre = (n: AnyB): void => { if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) { const s = strOf(n.initializer); if (s !== null && !consts.has(n.name.text)) consts.set(n.name.text, s); } ts.forEachChild(n, pre); };
 pre(sf);
 const visit = (n: AnyB): void => {
  if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
   const attrs: Record<string, string | null> = {};
   for (const a of n.attributes.properties) if (ts.isJsxAttribute(a)) { const k = a.name.getText(sf), i = a.initializer; attrs[k] = !i ? "" : ts.isStringLiteral(i) ? i.text : ts.isJsxExpression(i) ? strOf(i.expression) : null; }
   out.push({ tag: n.tagName.getText(sf), line: lineOfB(sf, n), attrs });
  }
  ts.forEachChild(n, visit);
 };
 visit(sf);
 return out;
}
const T44B = /(^|\s)(min-h-11|min-h-\[44px\]|h-11|size-11|min-h-\[2\.75rem\]|h-\[44px\])(\s|$)/;
/** B7: buttons / submit buttons / confirm triggers / summaries / button-like links without a 44 px class (lines inside `skip` ranges ignored · unresolvable class = not judged) */
export function v5eBTap44(src: string, skip: [number, number][] = []): string[] {
 const bad: string[] = [];
 for (const e of v5eBElements(src)) {
  if (skip.some(([s, x]) => e.line >= s && e.line <= x)) continue;
  const has = (k: string) => k in e.attrs;
  let cls: string | null;
  if (e.tag === "ConfirmDialog") cls = has("triggerClassName") ? e.attrs.triggerClassName! : "btn btn-ghost text-sm";
  else if (e.tag === "SubmitButton") cls = has("className") ? e.attrs.className! : "btn";
  else if (["button", "summary"].includes(e.tag)) cls = has("className") ? e.attrs.className! : "";
  else if (["Link", "a"].includes(e.tag)) { cls = e.attrs.className ?? null; if (cls === null || !/rounded-full|(^|\s)btn(\s|$)|(^|\s)border(\s|$)/.test(cls)) continue; }
  else continue;
  if (cls === null || /(^|\s)sr-only(\s|$)/.test(cls) || (e.tag === "button" && e.attrs.type === "hidden")) continue;
  if (!T44B.test(cls.replace(/◇/g, " "))) bad.push(`${e.tag}@${e.line}`);
 }
 return bad;
}
/** D11: native date/time/month/datetime-local inputs + the account-v2 DateInput (Thai C.E. text on every locale) */
export function v5eBNative(src: string): string[] {
 return v5eBElements(src).filter((e) => (e.tag === "input" && /^(date|time|month|datetime-local)$/.test(e.attrs.type ?? "")) || e.tag === "DateInput").map((e) => `${e.tag}${e.attrs.type ? `[${e.attrs.type}]` : ""}@${e.line}`);
}
/** D11 pins: an Hr*Field element with this name (template name: its head) and test id */
export const v5eBField = (src: string, tag: RegExp, name: string, testId?: string) => v5eBElements(src).some((e) => tag.test(e.tag) && ((e.attrs.name ?? "").replace(/◇.*$/, "") === name) && (testId === undefined || e.attrs.testId === testId));
/** D1–D9 ISO on screen: raw period/day/date fields as ICU values of a translator call, as JSX children, file times through bkkTime, `งวด ${periodKey}` titles */
export function v5eBIsoSites(src: string): string[] {
 const F = "(?:periodKey|runPeriodKey|period|day|payDay|asOfDay|consentAt|runStatus)", hits: string[] = [];
 const icu = new RegExp(`\\b(?:period|day|date|asOf|status)\\s*:\\s*(?:[\\w$]+(?:\\?\\.|!\\.|\\.))*${F}\\b(?!\\s*\\(|\\??\\.\\w|\\w)`), jsx = new RegExp(`(?<![=$])\\{\\s*(?:[\\w$]+(?:\\?\\.|!\\.|\\.))+${F}\\s*\\}`);
 stripB(src).split("\n").forEach((l, i) => {
  const tcall = /\b[tT]\w*\(\s*["'`]/.test(l);
  if (tcall && (icu.test(l) || /\bperiod\s*:\s*periodKey\b(?!\s*\()/.test(l))) hits.push(`icu@${i + 1}`);
  if (jsx.test(l) || /(?<![=$(\w])\{(?:periodKey|payDay|asOfDay)\}/.test(l)) hits.push(`jsx@${i + 1}`);
  if (/\b(?:at|until|when)\s*:\s*bkkTime\(/.test(l)) hits.push(`bkkTime@${i + 1}`);
  if (/งวด \$\{periodKey\}/.test(l)) hits.push(`title@${i + 1}`);
 });
 return hits;
}
/** translator keys used with a literal first argument, scope-aware (const X = [await] getTranslations|useTranslations("ns" | { namespace })) → "ns.key" */
export function v5eBKeys(src: string): string[] {
 if (!src) return [];
 const ts = tsB(), sf = srcFileB(src), out = new Set<string>();
 const nsOf = (e: AnyB): string | null => {
  if (e && ts.isAwaitExpression(e)) e = e.expression;
  if (!e || !ts.isCallExpression(e) || !ts.isIdentifier(e.expression) || !/^(getTranslations|useTranslations)$/.test(e.expression.text)) return null;
  const a = e.arguments[0];
  if (a && ts.isStringLiteral(a)) return a.text;
  if (a && ts.isObjectLiteralExpression(a)) for (const p of a.properties) if (ts.isPropertyAssignment(p) && p.name.getText(sf) === "namespace" && ts.isStringLiteral(p.initializer)) return p.initializer.text;
  return null;
 };
 const visit = (n: AnyB, env: Map<string, string | null>): void => {
  let e = env;
  if (ts.isFunctionLike(n)) { e = new Map(env); for (const p of n.parameters ?? []) if (ts.isIdentifier(p.name)) e.set(p.name.text, null); }
  if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) { const ns = nsOf(n.initializer); if (ns) env.set(n.name.text, ns); }
  if (ts.isCallExpression(n)) {
   const c = n.expression, id = ts.isIdentifier(c) ? c.text : ts.isPropertyAccessExpression(c) && ts.isIdentifier(c.expression) && /^(rich|markup|raw)$/.test(c.name.text) ? c.expression.text : null, a = n.arguments[0];
   const ns = id ? e.get(id) : null;
   if (ns && a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a))) out.add(`${ns}.${a.text}`);
  }
  ts.forEachChild(n, (c: AnyB) => visit(c, e));
 };
 visit(sf, new Map());
 return [...out];
}
/** literal data-testid / testId values ("x-*" for templates) */
export const v5eBTestIds = (src: string) => [...new Set(v5eBElements(src).flatMap((e) => [e.attrs["data-testid"], e.attrs.testId]).filter((x): x is string => typeof x === "string" && x !== "").map((x) => x.replace(/◇.*$/, "*")))];
/** diff hunks with base line numbers */
export function v5eBHunks(base: string, f: string): { a: number; an: number; added: string[] }[] {
 const out: { a: number; an: number; added: string[] }[] = [];
 for (const l of git(["diff", "-U0", base, "--", f]).split("\n")) {
  const m = /^@@ -(\d+)(?:,(\d+))? \+/.exec(l);
  if (m) out.push({ a: Number(m[1]), an: m[2] === undefined ? 1 : Number(m[2]), added: [] });
  else if (out.length && l.startsWith("+") && !l.startsWith("+++")) out.at(-1)!.added.push(l.slice(1));
 }
 return out;
}
/** th messages flattened under hr.<block> */
export const v5eBMsgs = (lc: "th" | "en"): Record<string, unknown> => { const o: Record<string, unknown> = {}; const hr = (jsonOfB(lc === "th" ? TH : EN) ?? {}).hr ?? {}; for (const b of V5EB_BLOCKS) Object.assign(o, flatJ(hr[b] ?? {}, `hr.${b}`)); return o; };
export const v5eBAllHr = (lc: "th" | "en", src?: string): Record<string, unknown> => flatJ(((src !== undefined ? (() => { try { return JSON.parse(src); } catch { return {}; } })() : jsonOfB(lc === "th" ? TH : EN)) ?? {}).hr ?? {}, "hr");
/** L11 · C5: the PAY_SCOPE_EXCLUDED_TEXT note shown through a lane-B message key whose th value IS the constant (en non-empty, no Thai, keeps {n}) — returns the leaf the file uses, or null */
export function v5eBNoteKey(src: string): string | null {
 const note = /export\s+const\s+PAY_SCOPE_EXCLUDED_TEXT\s*=\s*"([^"]*)"/.exec(rd(`${H}scope.ts`))?.[1];
 if (!note) return null;
 const th = v5eBMsgs("th"), en = v5eBMsgs("en"), code = stripB(src);
 for (const [k, v] of Object.entries(th)) {
  const e = en[k], leaf = k.split(".").pop()!;
  if (v === note && typeof e === "string" && e.trim() && !V5EB_THAI.test(e) && e.includes("{n}") && new RegExp(`\\b\\w*\\(\\s*["'\`]${leaf}["'\`]`).test(code)) return leaf;
 }
 return null;
}
/** C5 predicate for older suites: the file shows the note through the constant (used outside its import) OR through such a key */
export const v5eBNoteOk = (src: string) => stripB(src).split("\n").some((l) => !/^\s*import\b/.test(l) && /\bPAY_SCOPE_EXCLUDED_TEXT\b/.test(l)) || v5eBNoteKey(src) !== null; // a kept import alone does not count
/** C5 for qc-hr-vis-5a K4: the element with this test id is followed (≤ 300 chars) by a call of the note key */
export const v5eBNoteNear = (src: string, id: string) => { const k = v5eBNoteKey(src); return !!k && new RegExp(`data-testid="${id}"[\\s\\S]{0,300}\\b\\w*\\(\\s*["'\`]${k}["'\`]`).test(src); };
/** R-B2 (controller 20 Nov): a literal an older suite reads from the source may instead be shown through a lane-B key whose th value IS that literal (en non-empty, no Thai) and which the snippet calls — returns the leaf, or null */
export function v5eBKeyOf(src: string, literal: string): string | null {
 const th = v5eBMsgs("th"), en = v5eBMsgs("en"), code = stripB(src);
 for (const [k, v] of Object.entries(th)) { const e = en[k], leaf = k.split(".").pop()!; if (v === literal && typeof e === "string" && e.trim() && !V5EB_THAI.test(e) && new RegExp(`\\b\\w*\\(\\s*["'\`]${leaf}["'\`]`).test(code)) return leaf; }
 return null;
}
/** R-B2: `fragment` still in the code (old check, comments stripped) OR the key form of the whole `literal` */
export const v5eBLitOk = (src: string, literal: string, fragment = literal) => stripB(src).includes(fragment) || v5eBKeyOf(src, literal) !== null; // comments do not count (a comment kept h0.2 S5.5 green in the off-by-one control)
/** R-B2: `attr="literal"` (old check) OR `attr={x("leaf")}` with the key form */
export const v5eBAttrOk = (src: string, attr: string, literal: string) => stripB(src).includes(`${attr}="${literal}"`) || ((k) => !!k && new RegExp(`${attr}=\\{\\s*\\w*\\(\\s*["'\`]${k}["'\`]`).test(src))(v5eBKeyOf(src, literal));
/** next-intl translator over the real message files (vectors of the run-screen text helpers) */
export function v5eBTranslator(lc: "th" | "en", ns: string): (k: string, v?: Record<string, unknown>) => string {
 const NI = reqB("next-intl"), messages = jsonOfB(lc === "th" ? TH : EN) ?? {};
 const tr = NI.createTranslator({ locale: lc, messages, namespace: ns, timeZone: "Asia/Bangkok", onError: () => undefined, getMessageFallback: ({ key }: AnyB) => `‹MISSING:${key}›` });
 return (k, v) => tr(k, v);
}
/** OQ9 · B4 judge — run2ReviewSplit(review) + run2DraftTexts(t, split) vectors (also fed reference-bad implementations as the negative control) */
export const V5EB_WARN = ["WORKED_ON_LEAVE", "UNPLANNED", "HOLIDAY_LEAVE", "RECEIVABLE", "RECEIVABLE_ATT", "YTD_OPENING"];
export const V5EB_FIX = ["PENDING_LEAVE", "YTD_REBUILD"];
export function v5eBJudgeDraft(split: AnyB, texts: AnyB, tOf: (lc: "th" | "en") => AnyB): string[] {
 const bad: string[] = [], call = (f: AnyB, ...a: AnyB[]) => { try { return typeof f === "function" ? f(...a) : "∅fn"; } catch (e) { return `throw:${String((e as Error)?.message ?? e).slice(0, 30)}`; } };
 const rv = (cs: string[]) => cs.map((code) => ({ code, day: null, employeeId: "e", name: "n" }));
 const sv: [string[], number, number][] = [[[], 0, 0], [V5EB_WARN, 0, V5EB_WARN.length], [V5EB_FIX, V5EB_FIX.length, 0], [["PENDING_LEAVE", "YTD_OPENING", "UNPLANNED", "PENDING_LEAVE"], 2, 2], [["SOMETHING_NEW"], 1, 0]];
 for (const [cs, fix, warn] of sv) { const r = call(split, rv(cs)); if (!r || r.fix !== fix || r.warn !== warn) bad.push(`split(${cs.join("+") || "∅"})=${JSON.stringify(r)}`); }
 const zero = /(^|[^\d.,])0([^\d.,]|$)/;
 const tv: [number, number, RegExp[], RegExp[]][] = [ // fix · warn · th must · th must-not
  [0, 0, [/พร้อมอนุมัติ/], [/ต้องแก้|เตือน|ต้องตรวจ/, /\d/]],
  [2, 3, [/ต้องแก้ 2/, /เตือน 3/], [zero]],
  [0, 3, [/เตือน 3/], [/ต้องแก้/, /ก่อนอนุมัติ/, zero]],
  [2, 0, [/ต้องแก้ 2/], [/เตือน/, zero]],
  [1, 12, [/ต้องแก้ 1(?!\d)/, /เตือน 12/], [zero]],
 ];
 for (const [fix, warn, must, not] of tv) for (const lc of ["th", "en"] as const) {
  const r = call(texts, tOf(lc), { fix, warn }), b = String(r?.banner ?? "∅"), s = String(r?.step ?? "∅"), all = `${b} ${s}`;
  const ok = typeof r?.banner === "string" && typeof r?.step === "string" && !/‹MISSING|∅|throw:/.test(all) && !zero.test(all) &&
   (lc === "th" ? must.every((m) => m.test(b)) && not.every((m) => !m.test(b)) : !V5EB_THAI.test(all) && [fix, warn].filter((n) => n > 0).every((n) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(b)) && (fix + warn > 0 || !/\d/.test(b))) &&
   (fix === 0 ? !/\d/.test(s) : new RegExp(`(^|\\D)${fix}(\\D|$)`).test(s));
  if (!ok) bad.push(`${lc} ${fix}/${warn}→«${b.slice(0, 40)}»|«${s.slice(0, 20)}»`);
 }
 return bad;
}
/** Y14 · OQ5 judge — run2WorkedDays(days, id): null ("—") when the period has no rows / the person has no day with workMin > 0 */
export function v5eBJudgeDays(f: AnyB): string[] {
 const m = new Map([["a", 3], ["z", 0]]), call = (...a: AnyB[]) => { try { return typeof f === "function" ? f(...a) : "∅fn"; } catch { return "throw"; } };
 const v: [AnyB, string, AnyB][] = [[null, "a", null], [m, "a", 3], [m, "b", null], [m, "z", null], [new Map(), "a", null], [new Map([["a", 22]]), "a", 22]];
 return v.filter(([d, id, w]) => call(d, id) !== w).map(([d, id, w]) => `${d === null ? "null" : `map${d.size}`}/${id}→${String(call(d, id))}≠${w}`);
}
/** HR VIS-5e · B ◂ O17 (owner ruling 20 Nov · takeover) · text of each <td> of the <tr> carrying `testid`, keyed by the column keys in table order */
export const v5eBCells = (html: string, testid: string, keys: string[]): Record<string, string> => { const m = new RegExp(`<tr\\b[^>]*data-testid="${testid}"[^>]*>([\\s\\S]*?)</tr>`).exec(html); const td = m ? [...m[1]!.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1]!.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim()) : []; return Object.fromEntries(keys.map((k, i) => [k, td[i] ?? "∅"])); }; // HR VIS-5e · B ◂
/** HR VIS-5e · B ◂ O17 judge (pure · controller ruling 20 Nov, 2nd: ALL THREE deduction-type cells) — on the payroll report employee SSO · deductions · withholding tax print as negative amounts like the pay-run page (payroll-run-ui.tsx:135-138 totals · :142 rows · baht() :30) — screen only. Inputs = cells of: a paid row (sso 750.00 · deduct 500.00 · wht 100.00) · a row where the three are 0.00 · a row whose money is hidden (blank) · the totals row · the same row on the tax-month report (control: unchanged) */
export const V5EB_O17_NEG: [string, string][] = [["ssoEmployee", "750.00"], ["deduct", "500.00"], ["wht", "100.00"]]; // HR VIS-5e · B ◂
export function v5eBJudgeSso(c: { row: Record<string, string>; zero: Record<string, string>; blank: Record<string, string>; totals: Record<string, string>; tax: Record<string, string> }): string[] {
 const bad: string[] = [];
 for (const [k, amt] of V5EB_O17_NEG) { // HR VIS-5e · B ◂ three cells, one rule
  const neg = new RegExp(`^[-−]\\s?฿${amt.replace(".", "\\.")}$`);
  if (!neg.test(c.row[k] ?? "")) bad.push(`row ${k} «${c.row[k]}» (want «-฿${amt}»)`);
  if (!neg.test(c.totals[k] ?? "")) bad.push(`totals ${k} «${c.totals[k]}»`);
  if (c.zero[k] !== "฿0.00") bad.push(`zero ${k} «${c.zero[k]}» (want «฿0.00» — no minus on zero)`);
  if (c.blank[k] !== "") bad.push(`hidden ${k} cell «${c.blank[k]}» (want blank)`);
 }
 for (const [k, want] of [["ssoEmployer", "฿750.00"], ["gross", "฿30,000.00"], ["net", "฿28,650.00"]] as const) if (c.row[k] !== want) bad.push(`${k} «${c.row[k]}» (want «${want}» unchanged)`);
 if (c.tax.ssoEmployee !== "฿750.00") bad.push(`tax-month ssoEmployee «${c.tax.ssoEmployee}» (control: only the payroll report changes)`);
 if (c.tax.wht !== undefined && c.tax.wht !== "∅" && c.tax.wht !== "฿100.00") bad.push(`tax-month wht «${c.tax.wht}» (control: only the payroll report changes)`);
 return bad;
}
/** qc-hr-vis-5e §lane B — every check of the lane (id · ok · want · got) · base = merge-base · imp = the oracle's safe dynamic import */
export async function v5eBRun(base: string, imp: (s: string) => Promise<AnyB>): Promise<[string, boolean, string, string][]> {
 const out: [string, boolean, string, string][] = [], L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok";
 const all = (r: Record<string, unknown>) => Object.values(r).every((v) => v === true), fails = (r: Record<string, unknown>) => Object.entries(r).filter(([, v]) => v !== true).map(([k, v]) => (typeof v === "string" ? `${k}:${v}` : k)).join(",") || "all";
 const FB = V5EB_FILES, now = (f: string) => rd(f), was = (f: string) => fileAtB(base, f) ?? "", nm = (f: string) => f.replace(H, "").replace("src/app/app/sys/[id]/hr/", "");
 const RUI = `${H}payroll-run-ui.tsx`, PUI = `${H}payroll-ui.tsx`, PAGE = "src/app/app/sys/[id]/hr/payroll/page.tsx", FIL = `${H}filings/ui.tsx`, cards = (f: string, s: string) => v5eBFnRanges(s, V5EB_CARDS[f] ?? []);
 const s1: string[] = [];
 for (const f of FB) { const cr = cards(f, was(f)); for (const k of v5eBHunks(base, f)) { const m = k.added.filter((l) => /HR VIS-5e\s*·\s*B\b/.test(l) && l.includes("◂")), hi = k.a + Math.max(k.an, 1) - 1; if (!m.length) s1.push(`${nm(f)}@${k.a}:unmarked`); else if (cr.some(([s, e]) => k.a <= e && hi >= s) && !m.some((l) => l.includes("VIS-5d"))) s1.push(`${nm(f)}@${k.a}:card`); } }
 const fz = V5EB_FROZEN.filter((f) => (fileAtB(base, f) ?? "∅") !== (rd(f) || "∅"));
 out.push(["B-S1", !s1.length && !fz.length && laneOf(PAGE) === "B" && laneOf(RUI) === "B", "marked · cards named · companions unchanged · page in lane B", `hunks=${L(s1)} frozen=${L(fz)} pageLane=${laneOf(PAGE)}`]);
 const keep = (f: string, t: string) => V5EB_TH_KEEP.some(([s, x]) => f.endsWith(s) && x === t), l1: string[] = [];
 for (const f of FB) { const b = new Set(v5eBLiterals(was(f)).map((x) => x.text)); for (const x of v5eBLiterals(now(f))) if (!(keep(f, x.text) && b.has(x.text))) l1.push(`${nm(f)}:${x.line}«${x.text.slice(0, 16)}»`); }
 out.push(["B-L1", !l1.length, "none outside V5EB_TH_KEEP", `${l1.length}: ${L(l1, 8)}`]);
 const l2 = FB.flatMap((f) => { const c = stripB(now(f)); return [/["'`]th-TH["'`]/, /\bformatThaiDate\w*\(/, /\bbeDate\(/, /account-v2\/DateInput/].filter((r) => r.test(c)).map((r) => `${nm(f)}:${r.source.slice(0, 18)}`); });
 out.push(["B-L2", !l2.length, "none", L(l2)]);
 const thAll = new Set(Object.values(v5eBAllHr("th")).filter((v): v is string => typeof v === "string").map(v5eBMsgNorm)), lost = new Set<string>();
 for (const f of FB) { const n = new Set(v5eBLiterals(now(f)).map((x) => x.text)); for (const x of v5eBLiterals(was(f))) if (!n.has(x.text) && !thAll.has(x.text) && !(x.rt !== undefined && thAll.has(x.rt)) /* HR VIS-5e · B ◂ takeover B-L3: or the th value equals the run as React renders it (render identical to base) */) lost.add(`${nm(f)}«${x.text.slice(0, 20)}»`); }
 const tB = v5eBMsgs("th"), eB = v5eBMsgs("en"), par = [...Object.keys(tB).filter((k) => !(k in eB)), ...Object.keys(eB).filter((k) => !(k in tB))];
 const vb = [...Object.entries(tB).filter(([, v]) => typeof v !== "string" || !v.trim()), ...Object.entries(eB).filter(([, v]) => typeof v !== "string" || !v.trim() || V5EB_THAI.test(v.replace(/฿/g, "")))].map(([k]) => k);
 out.push(["B-L3", !lost.size && !par.length && !vb.length, "moved = old text · parity · en clean", `lost=${L([...lost], 5)} parity=${L(par, 4)} values=${L(vb, 4)}`]);
 const thF = v5eBAllHr("th"), enF = v5eBAllHr("en"), l4 = FB.flatMap((f) => v5eBKeys(now(f)).filter((k) => k.startsWith("hr.") && (typeof thF[k] !== "string" || typeof enF[k] !== "string")).map((k) => `${nm(f)}:${k}`));
 out.push(["B-L4", !l4.length, "all exist", L(l4)]);
 const nk = { run: v5eBNoteKey(now(RUI)), ui: v5eBNoteKey(now(PUI)) }, cu = [RUI, PUI].filter((f) => /PAY_SCOPE_EXCLUDED_TEXT\s*\./.test(stripB(now(f)))).map(nm), csv = /PAY_SCOPE_EXCLUDED_TEXT\.replace/.test(rd(`${H}reports.ts`));
 out.push(["B-L5", !!nk.run && !!nk.ui && !cu.length && csv, "key = constant · constant only in CSV", `key run=${nk.run} ui=${nk.ui} constantOnScreen=${L(cu)} csv=${csv}`]);
 const d1 = FB.flatMap((f) => v5eBIsoSites(now(f)).map((x) => `${nm(f)}:${x}`));
 out.push(["B-D1", !d1.length, "none", `${d1.length}: ${L(d1, 10)}`]);
 const DF = /^HrDateField$/, MF = /^HrMonthField$/, YF = /^HrYearField$/, nat = FB.flatMap((f) => v5eBNative(now(f)).map((x) => `${nm(f)}:${x}`));
 const pins: [string, RegExp, string, string?][] = [[`${H}PayAdjustForm.tsx`, MF, "periodKey"], [`${H}RunRowActions.tsx`, MF, "periodKey"], [`${H}RunRowActions.tsx`, DF, "payDate"], [`${H}bank-files/ui.tsx`, DF, "beff"], [`${H}payroll-opening-ui.tsx`, DF, "asof_"], [RUI, DF, "payDate"], [RUI, DF, "paidOn", "hr-markpaid-date"], [`${H}stock-charge-ui.tsx`, DF, "consentAt", "hr-stock-consent-at"], [`${H}reports-ui.tsx`, MF, "period", "hr-report-period"], [`${H}reports-ui.tsx`, DF, "period", "hr-report-period"]];
 const pm = pins.filter(([f, t, n, id]) => !v5eBField(now(f), t, n, id)).map(([f, t, n]) => `${nm(f)}:${t.source.slice(1, -1)}[${n}]`), st = v5eBElements(now(`${H}stock-charge-ui.tsx`)).find((e) => DF.test(e.tag) && e.attrs.name === "consentAt");
 out.push(["B-D3", !nat.length && !pm.length && !!st && "required" in st.attrs && "max" in st.attrs, "no native · fields pinned", `native=${L(nat, 6)} missing=${L(pm, 6)} consentAt=${st ? Object.keys(st.attrs).join("/") : "∅"}`]);
 const fs = now(FIL), fe = v5eBElements(fs), fk = v5eBKeys(fs), bulk = /\bt\(\s*["']bulk["']\s*,\s*\{\s*year:\s*([^}]*)\}/.exec(stripB(fs))?.[1] ?? "∅";
 const d4 = { ty: v5eBField(fs, YF, "ty", "hr-taxcert-year"), fpMonth: v5eBField(fs, MF, "fp", "hr-filing-period"), fpYear: v5eBField(fs, YF, "fp", "hr-filing-period"), noText: !fe.some((e) => e.tag === "input" && /^(ty|fp)$/.test(e.attrs.name ?? "") && e.attrs.type !== "hidden"),
  hiddenTy: fe.some((e) => e.tag === "input" && e.attrs.type === "hidden" && e.attrs.name === "ty"), ceKeys: !fk.some((k) => /ค\.ศ\.|ปปปป/.test(String(thF[k] ?? ""))) || fk.filter((k) => /ค\.ศ\.|ปปปป/.test(String(thF[k] ?? ""))).join("/"), bulkYear: (/yearFieldText|toBuddhistYear|locale|lang/.test(bulk) && !/^\s*ty\s*\+\s*543\s*$/.test(bulk)) || `year:${bulk.trim().slice(0, 24)}` };
 out.push(["B-D4", all(d4), "all", fails(d4)]);
 if (!process.env.SESSION_SECRET) await qc4EnvB("qc-hr-vis-5e"); // env only (the run-screen module validates env on import) · no query
 const RU2 = rd(RUI) ? await imp("@/lib/modules/hr/payroll-run-ui") : { __err: "absent" }, rc = stripB(now(RUI)), calls = (n: string) => (rc.match(new RegExp(`(?<!function\\s)\\b${n}\\(`, "g")) ?? []).length;
 const v1 = RU2.__err ? [`import ${RU2.__err}`] : v5eBJudgeDays(RU2.run2WorkedDays), z0 = /t\(\s*["']days["']\s*,\s*\{\s*n:\s*days\.get\([^)]*\)\s*\?\?\s*0/.test(rc);
 out.push(["B-V1", !v1.length && !z0 && calls("run2WorkedDays") >= 2, "vectors · used · no ?? 0", `${L(v1, 4)} zeroDays=${z0} uses=${calls("run2WorkedDays")}`]);
 const pg = stripB(now(PAGE)), code = (k: string) => new RegExp(`\\b${k}:\\s*async[\\s\\S]*?run2Back\\([^;]*?r\\.ok\\s*\\?\\s*"(\\w+)"`).exec(pg)?.[1] ?? "∅", ok2 = /const r2Ok\s*=\s*\[([^\]]*)\]/.exec(pg)?.[1] ?? "";
 const M2 = (RU2.RUN2_MSG ?? {}) as Record<string, string>, mc = RU2.run2MsgCode;
 const v2 = { pay: code("pay") === "paid" || code("pay"), reverse: code("reverse") === "reversed" || code("reverse"), create: code("create") === "created", approve: code("approve") === "approved", r2Ok: ["created", "done", "approved", "synced", "paid", "reversed"].every((c) => ok2.includes(`"${c}"`)) || ok2.slice(0, 60),
  thPaid: tB["hr.run2.paid"] === "บันทึกว่าจ่ายแล้ว", thRev: tB["hr.run2.reversed"] === "กลับรายการแล้ว", en: ["paid", "reversed"].every((k) => typeof eB[`hr.run2.${k}`] === "string" && !V5EB_THAI.test(String(eB[`hr.run2.${k}`]))),
  msg: !RU2.__err && !("paid" in M2) && !("reversed" in M2) && typeof mc === "function" && Object.values(M2).every((v) => !["paid", "reversed"].includes(mc(v))) };
 out.push(["B-V2", all(v2), "all", fails(v2)]);
 const v3 = RU2.__err ? [`import ${RU2.__err}`] : v5eBJudgeDraft(RU2.run2ReviewSplit, RU2.run2DraftTexts, (lc: "th" | "en") => v5eBTranslator(lc, "hr.run2")), old3 = /t\(\s*["'](banner_DRAFT|stepReviewSub)["']\s*,\s*\{\s*n:\s*reviewN\s*\}/.test(rc);
 out.push(["B-V3", !v3.length && !old3 && calls("run2DraftTexts") >= 1 && calls("run2ReviewSplit") >= 1, "vectors · used", `${L(v3, 4)} oldBanner=${old3} uses=${calls("run2DraftTexts")}/${calls("run2ReviewSplit")}`]);
 const fl = /<\w+\b(?:(?!>)[\s\S])*?data-testid="hr-run2-flash"(?:(?!>)[\s\S])*?>/.exec(rc)?.[0] ?? "", an = /<section\b[^>]*\bid="hr-run2"[^>]*>/.exec(rc)?.[0] ?? "";
 out.push(["B-V4", /\bborder\b/.test(fl) && /\brounded/.test(fl) && /\bscroll-mt-/.test(an), "box · scroll-mt", `flash=${/\bborder\b/.test(fl)}/${/\brounded/.test(fl)} anchor=${/\bscroll-mt-/.test(an)}`]);
 out.push(["B-W1", /<ModuleTabs\b[^>]*\bwrap\b/.test(pg), "wrap", (/<ModuleTabs\b[^>]*>/.exec(pg)?.[0] ?? "∅").slice(0, 80)]);
 const t44 = FB.flatMap((f) => v5eBTap44(now(f), cards(f, now(f))).map((x) => `${nm(f)}:${x}`));
 out.push(["B-T44", !t44.length, "all ≥ 44 px", `${t44.length}: ${L(t44, 10)}`]);
 const cmp = (s: string) => (stripB(s).match(/maximumFractionDigits:\s*0\b|\bnotation\s*:|compactDisplay/g) ?? []).length, two = (s: string) => /minimumFractionDigits:\s*(?:2\b|whole \? 0 : 2)|\bformatBaht\(/.test(stripB(s));
 const m1 = FB.filter((f) => cmp(now(f)) > cmp(was(f)) || (two(was(f)) && !two(now(f)))).map(nm);
 out.push(["B-M1", !m1.length, "฿x.00 kept", L(m1)]);
 const inv = ((jsonOfB(INV) ?? {}).rows ?? []) as AnyB[], has = (id: string, wo?: string) => inv.some((r) => (r.testid === id || (String(r.testid).endsWith("*") && id.startsWith(String(r.testid).slice(0, -1)))) && (!wo || r.wo === wo));
 const idN = new Set(FB.flatMap((f) => v5eBTestIds(now(f)))), idW = new Set(FB.flatMap((f) => v5eBTestIds(was(f)))), fresh = [...idN].filter((i) => !idW.has(i) && !has(i, "VIS-5e")), gone = [...idW].filter((i) => !idN.has(i) && has(i));
 out.push(["B-I1", !fresh.length && !gone.length, "rows · kept", `new=${L(fresh)} gone=${L(gone)}`]);
 // B-O17 (owner ruling 20 Nov · takeover): payroll report shows SSO (employee) negative — render of HrReportsSection with a synthetic DTO (no DB) · HR VIS-5e · B ◂
 { const V5 = (await import("./qc-hr-vis-5-lib.mjs" as string)) as AnyB, RU3 = await imp("@/lib/modules/hr/reports-ui"), RR = await imp("@/lib/modules/hr/reports-rules"); // HR VIS-5e · B ◂
  const money: Record<string, string> = { gross: "30000.00", add: "0.00", deduct: "500.00", ssoEmployee: "750.00", ssoEmployer: "750.00", wht: "100.00", net: "28650.00" }, o17: string[] = [];
  if (RU3.__err || RR.__err) o17.push(`import ${RU3.__err ?? RR.__err}`); else {
   const cellsOf = async (report: string) => { const def = RR.REPORT_CATALOG[report], keys: string[] = def.columns.map((x: AnyB) => x.key), val = (m: Record<string, string>, hide = false) => Object.fromEntries(def.columns.map((x: AnyB) => [x.key, x.cls === "$" ? (hide ? "" : (m[x.key] ?? "1.00")) : x.key === "status" ? "PAID" : "x"]));
    const rows = [{ employeeId: "qcE1", values: val(money) }, { employeeId: "qcE2", values: val({ ...money, ssoEmployee: "0.00", ssoEmployer: "0.00", deduct: "0.00", wht: "0.00" }) }, { employeeId: "qcE3", values: val(money, true) }], totals = val(money);
    const dto = { ok: true, report, period: def.period === "year" ? "2026" : def.period === "day" ? "2026-11-14" : "2026-11", unitId: null, columns: def.columns.map((x: AnyB) => ({ key: x.key, label: x.th })), rows, totals: def.totals ? totals : null, warnings: [], notes: [] };
    const r = await V5.renderTree(V5.h(RU3.HrReportsSection, { systemId: "S", viewer: { role: "OWNER", unitAccess: [], permissions: {}, userId: "qc-vis5e-b" }, allowed: [report], report, period: dto.period, unitId: null, units: [], dto }), "th");
    const shown = keys.filter((k) => !(report === "payroll-month" && k === "engine")), cell = (id: string) => v5eBCells(r.html, id, shown);
    return { err: r.err as string, row: cell("hr-report-row-qcE1"), zero: cell("hr-report-row-qcE2"), blank: cell("hr-report-row-qcE3"), totals: cell("hr-report-totals"), keys, rows, totalsV: totals }; };
   const tax = await cellsOf("tax-month");
   for (const rep of ["payroll-month", "payroll-year"]) { const c = await cellsOf(rep); if (c.err) o17.push(`${rep} render ${c.err.slice(0, 80)}`); else o17.push(...v5eBJudgeSso({ ...c, tax: tax.row }).map((x) => `${rep}: ${x}`));
    const table: string[][] = RR.reportTable({ report: rep, keys: c.keys, rows: c.rows.map((x: AnyB) => x.values), totals: c.totalsV, locale: "th" }), csv = new TextDecoder().decode(RR.reportBytes(table, "CSV")); // control: the file of the same DTO keeps the stored sign
    if (["750.00", "500.00", "100.00"].some((a) => !table.some((l) => l.includes(a)) || !csv.includes(a)) || /[-−](750|500|100)\.00/.test(csv)) o17.push(`${rep}: CSV changed`); }
  }
  out.push(["B-O17", !o17.length, "SSO (employee) · deductions · withholding tax negative on screen · CSV unchanged", L([...new Set(o17)], 12)]); } // HR VIS-5e · B ◂
 // B-N1 controls (pure · synthetic)
 const W = new Set(V5EB_WARN), gSplit = (r: { code: string }[]) => ({ fix: r.filter((x) => !W.has(x.code)).length, warn: r.filter((x) => W.has(x.code)).length });
 const FT: Record<string, Record<string, string>> = { th: { R: "ร่าง · พร้อมอนุมัติ", F: "ต้องแก้ {n}", W: "เตือน {n}" }, en: { R: "Draft · ready to approve", F: "{n} to fix", W: "{n} warnings" } };
 const fT = (lc: string) => (k: string, v?: AnyB) => (FT[lc]![k] ?? "‹MISSING›").replace("{n}", String(v?.n));
 const gTexts = (t: AnyB, s: { fix: number; warn: number }) => ({ banner: s.fix + s.warn ? [s.fix ? t("F", { n: s.fix }) : "", s.warn ? t("W", { n: s.warn }) : ""].filter(Boolean).join(" · ") : t("R"), step: s.fix ? t("F", { n: s.fix }) : "" });
 const oldTexts = (_t: AnyB, s: { fix: number; warn: number }) => ({ banner: `ร่าง · ต้องตรวจ ${s.fix + s.warn} รายการก่อนอนุมัติ`, step: `ต้องตรวจ ${s.fix + s.warn}` });
 const tsx = ["const b = \"btn min-h-11\";", "export const X = () => (<>", "<SubmitButton>x</SubmitButton>", "<SubmitButton className=\"min-h-[44px]\">y</SubmitButton>", "<ConfirmDialog triggerLabel=\"z\" />", "<button className={b}>q</button>", "<Link href=\"/\" className=\"rounded-full border px-3 py-1\">s</Link>", "<Link href=\"/\">plain</Link>",
  "<input type=\"date\" name=\"a\" /><HrDateField name={`asof_${id}`} testId=\"t1\" /><DateInput name=\"p\" /><input type=\"text\" name=\"q\" />", "</>);"].join("\n");
 const n1: Record<string, true | string> = {
  lit: ((s) => s === "ทดสอบ|ก ◇ ข|สวัสดี ◇ ครับ" || s)(v5eBLiterals("const a = \"ทดสอบ\"; // ไทย\nconst c = `ก ${x} ข`;\nexport const C = () => <p>{/* ไทย */}ok ฿5 <b>สวัสดี {x} ครับ</b></p>;").map((x) => x.text).join("|")),
  jsxWs: ((x) => (x[0]?.rt === v5eBMsgNorm("{m}: ลา {n} วัน · ทำงาน {h} ชม.") && x[0]?.text !== x[0]?.rt && x[1]?.rt === v5eBMsgNorm("{a} · {b} {c}{d} · งวด {e} · {f}") && x[1]?.rt !== v5eBMsgNorm("{a} · {b} {c} {d} · งวด {e} · {f}") && x[2]?.rt === v5eBMsgNorm("ยินยอม: {a} {b}") && x[0]?.rt !== v5eBMsgNorm("{m}: ลา {n} วันทำงาน {h} ชม.")) || JSON.stringify(x.map((y) => y.rt)))(v5eBLiterals("export const C = () => (<><span>\n  {m}: ลา{\" \"}\n  {n} วัน · ทำงาน {h} ชม.\n</span><i>\n {a} · {b} {c}\n {d} · งวด {e} · {/* x */}{f}\n</i><b>\n ยินยอม:{\" \"}\n {a} {/* x */}\n {b}\n</b></>);")), // HR VIS-5e · B ◂ takeover B-L3 control: render-true run = th value (accepted) · a th value with an extra / missing space ≠ rt (refused)
  sso: ((g) => { const row = { ssoEmployee: "-฿750.00", deduct: "−฿500.00", wht: "-฿100.00", ssoEmployer: "฿750.00", gross: "฿30,000.00", net: "฿28,650.00" }, z = { ssoEmployee: "฿0.00", deduct: "฿0.00", wht: "฿0.00" }, bl = { ssoEmployee: "", deduct: "", wht: "" }, ok = { row, zero: z, blank: bl, totals: { ssoEmployee: "−฿750.00", deduct: "-฿500.00", wht: "−฿100.00" }, tax: { ssoEmployee: "฿750.00", wht: "฿100.00" } }; // HR VIS-5e · B ◂ O17 controls (ruling 2: three cells): today's render (all positive) · ONLY SSO negative (the first reading) · each of the three left positive in the row / in the totals · minus on zero · minus on a hidden cell · employer / gross flipped · tax report flipped → all refused; the reference-good cells pass
   const badOnes = [{ ...ok, row: { ...row, ssoEmployee: "฿750.00", deduct: "฿500.00", wht: "฿100.00" } }, { ...ok, row: { ...row, deduct: "฿500.00", wht: "฿100.00" }, totals: { ...ok.totals, deduct: "฿500.00", wht: "฿100.00" } }, { ...ok, row: { ...row, ssoEmployee: "฿750.00" } }, { ...ok, row: { ...row, deduct: "฿500.00" } }, { ...ok, row: { ...row, wht: "฿100.00" } }, { ...ok, totals: { ...ok.totals, wht: "฿100.00" } }, { ...ok, totals: { ...ok.totals, deduct: "฿500.00" } }, { ...ok, totals: { ...ok.totals, ssoEmployee: "฿750.00" } },
    { ...ok, zero: { ...z, deduct: "-฿0.00" } }, { ...ok, zero: { ...z, ssoEmployee: "−฿0.00" } }, { ...ok, blank: { ...bl, wht: "-" } }, { ...ok, row: { ...row, ssoEmployer: "-฿750.00" } }, { ...ok, row: { ...row, gross: "-฿30,000.00" } }, { ...ok, tax: { ssoEmployee: "-฿750.00", wht: "฿100.00" } }, { ...ok, tax: { ssoEmployee: "฿750.00", wht: "-฿100.00" } }];
   return (g(ok).length === 0 && badOnes.every((b) => g(b).length > 0) && v5eBCells('<tr data-testid="r1" class="x"><td class="a">A</td><td><b>-฿1.00</b></td></tr>', "r1", ["k1", "k2", "k3"]).k2 === "-฿1.00") || "sso judge"; })(v5eBJudgeSso),
  norm: (v5eBMsgNorm("ไม่สำเร็จ: {reason}") === "ไม่สำเร็จ: ◇" && v5eBMsgNorm("ทำไม่สำเร็จ: {reason}") !== "ไม่สำเร็จ: ◇") || "norm",
  iso: ((s) => s === "icu@1|jsx@2|bkkTime@6|title@7" || s)(v5eBIsoSites("t(\"p\", { period: c.periodKey })\n<span>{d.day}</span>\nt(\"p\", { period: periodLabel(c.periodKey, l) })\n<li key={d.day}>\nhref={`?p=${r.periodKey}`}\nt(\"a\", { at: bkkTime(f.createdAt) })\ntitle={`อนุมัติรอบจ่ายงวด ${periodKey}?`}").join("|")),
  t44: ((s) => s === "SubmitButton@3|ConfirmDialog@5|Link@7" || s)(v5eBTap44(tsx).join("|")), native: ((s) => s === "input[date]@9|DateInput@9" || s)(v5eBNative(tsx).join("|")),
  field: (v5eBField(tsx, /^HrDateField$/, "asof_", "t1") && !v5eBField(tsx, /^HrDateField$/, "asof_", "t2") && !v5eBField(tsx, /^HrMonthField$/, "asof_")) || "field",
  keys: ((k) => k === "hr.run2.a|hr.x.c" || k)(v5eBKeys("const t = await getTranslations(\"hr.run2\");\nt(\"a\");\nfunction f(t: T) { return t(\"b\"); }\nconst u = useTranslations({ namespace: \"hr.x\" }); u.rich(\"c\");").join("|")),
  money: (/maximumFractionDigits:\s*0\b|\bnotation\s*:|compactDisplay/.test("x.toLocaleString(\"en-US\", { notation: \"compact\" })") && !/maximumFractionDigits:\s*0\b|\bnotation\s*:|compactDisplay/.test("x.toLocaleString(\"en-US\", { minimumFractionDigits: 2, maximumFractionDigits: 2 })")) || "money",
  attr: (v5eBAttrOk('<ConfirmDialog triggerLabel="อนุมัติ" />', "triggerLabel", "อนุมัติ") && !v5eBAttrOk('<ConfirmDialog triggerLabel={t("approve")} />', "triggerLabel", "อนุมัติ‹qc-no-such-th›") && !v5eBAttrOk('<ConfirmDialog triggerLabel={label} />', "triggerLabel", "อนุมัติ")) || "attr", // HR VIS-5e · B ◂ takeover (h0.1 S7.7 uses v5eBAttrOk): literal ok · key call whose th ≠ the literal refused · a bare variable refused
  mark: (/HR VIS-5e\s*·\s*B\b/.test("x // HR VIS-5e · B ◂") && !/HR VIS-5e\s*·\s*B\b/.test("x // HR VIS-5e ◂") && !/HR VIS-5e\s*·\s*B\b/.test("x // HR VIS-5e · A ◂")) || "mark",
  draftGood: ((b) => !b.length || b.join(","))(v5eBJudgeDraft(gSplit, gTexts, fT)), draftBadSplit: v5eBJudgeDraft(() => ({ fix: 1, warn: 0 }), gTexts, fT).length > 0 || "accepted", draftOld: v5eBJudgeDraft(gSplit, oldTexts, fT).length > 0 || "accepted",
  daysGood: ((b) => !b.length || b.join(","))(v5eBJudgeDays((m: Map<string, number> | null, id: string) => ((m?.get(id) ?? 0) > 0 ? m!.get(id)! : null))), daysOld: v5eBJudgeDays((m: Map<string, number> | null, id: string) => (m ? (m.get(id) ?? 0) : null)).length > 0 || "accepted",
 };
 out.push(["B-N1", all(n1), "all controls", fails(n1)]);

 return out;
}

// ═════════════ lane C (oracle writer · 20 Nov) ═════════════ HR VIS-5e · C ◂
// HR VIS-5e · C ▸ helpers of the lane-C section of qc-hr-vis-5e (ids C-*) + the settings-card guard used by qc-hr-vis-5d S2 (ORACLE-EDIT) ·
//   TS AST, not regexes: literals = StringLiteral / NoSubstitutionTemplate / template parts / JsxText (comments never count) ·
//   JSX elements with their attribute initialiser text (whitespace-normalised) ◂
import ts from "typescript"; // HR VIS-5e · C ◂
import { randomBytes } from "node:crypto"; // HR VIS-5e · C ◂
import { readdirSync } from "node:fs"; // HR VIS-5e · C ◂
import { join } from "node:path"; // HR VIS-5e · C ◂
import { srcFiles as lcSrcFiles, fileAt, flat, jsonOf, stripComments, importsOf } from "./qc-hr-lib.mjs"; // HR VIS-5e · C ◂
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- HR VIS-5e · C ▸ rendered props / module records (same as qc-hr-lib Any) ◂
type LcAny = any;
/** HR VIS-5e · C ▸ lane-C files (VIS5E_ALLOW.C list + every .tsx under src/app/app/me/hr) ◂ */
export const laneCFiles = (): string[] => [...VIS5E_ALLOW.C.files, ...lcSrcFiles("src/app/app/me/hr").filter((f) => VIS5E_ALLOW.C.pattern!.test(f)).sort()];
const lcSf = (src: string) => ts.createSourceFile("x.tsx", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const lcLine = (sf: ts.SourceFile, n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
/** HR VIS-5e · C ▸ every string / template part / JSX text that matches `re` (default: Thai) — comments are not nodes, so never counted ◂ */
export function laneCLiterals(src: string, re = /[฀-๿]/): { line: number; text: string }[] {
 const sf = lcSf(src), out: { line: number; text: string }[] = [];
 const visit = (n: ts.Node) => {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isJsxText(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) { if (re.test(n.text)) out.push({ line: lcLine(sf, n), text: n.text.trim() }); }
  ts.forEachChild(n, visit);
 };
 visit(sf);
 return out;
}
/** HR VIS-5e · C ▸ base literal fragments for "th of a moved key = old literal": template `${x}` and JSX `{x}` become `{}` · trimmed ◂ */
export function laneCFragments(src: string): string[] {
 const sf = lcSf(src), out = new Set<string>();
 const visit = (n: ts.Node) => {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isJsxText(n)) out.add(n.text.replace(/\s+/g, " ").trim());
  else if (ts.isTemplateExpression(n)) out.add([n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join("{}").replace(/\s+/g, " ").trim());
  else if (ts.isJsxElement(n)) { const t = n.children.map((c) => (ts.isJsxText(c) ? c.text : ts.isJsxExpression(c) ? "{}" : "\u0000")).join(""); if (!t.includes("\u0000")) out.add(t.replace(/\s+/g, " ").trim()); }
  ts.forEachChild(n, visit);
 };
 visit(sf);
 return [...out].filter(Boolean);
}
export type LcEl = { tag: string; line: number; attrs: Record<string, string>; spread: boolean };
/** HR VIS-5e · C ▸ JSX opening/self-closing elements · attrs = initialiser text, whitespace collapsed ("" for a bare attribute, `"x"` / `{expr}` kept as written) ◂ */
export function laneCElements(src: string): LcEl[] {
 const sf = lcSf(src), out: LcEl[] = [];
 const visit = (n: ts.Node) => {
  if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
   const attrs: Record<string, string> = {}; let spread = false;
   for (const a of n.attributes.properties) { if (ts.isJsxAttribute(a)) attrs[a.name.getText(sf)] = a.initializer ? a.initializer.getText(sf).replace(/\s+/g, " ").trim() : ""; else spread = true; }
   out.push({ tag: n.tagName.getText(sf), line: lcLine(sf, n), attrs, spread });
  }
  ts.forEachChild(n, visit);
 };
 visit(sf);
 return out;
}
/** HR VIS-5e · C ▸ [first, last] 1-based lines of a top-level function / const by name (same rule as qc-hr-vis-5d fnLines) ◂ */
export function laneCFnRange(src: string, name: string): [number, number] | null {
 const sf = lcSf(src); let r: [number, number] | null = null;
 for (const s of sf.statements) {
  if (ts.isFunctionDeclaration(s) && s.name?.text === name) r = [lcLine(sf, s), sf.getLineAndCharacterOfPosition(s.end).line + 1];
  if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (d.name.getText(sf) === name) r = [lcLine(sf, s), sf.getLineAndCharacterOfPosition(s.end).line + 1];
 }
 return r;
}
/** HR VIS-5e · C ▸ D11: native kind → C0 component · attribute map native → component prop ◂ */
export const LC_KIND_COMP: Record<string, string> = { date: "HrDateField", time: "HrTimeField", month: "HrMonthField", "datetime-local": "HrDateTimeField" };
export const LC_ATTR_MAP: Record<string, string> = { name: "name", defaultValue: "defaultValue", value: "value", min: "min", max: "max", step: "step", required: "required", disabled: "disabled", form: "form", id: "id", "data-testid": "testId", "aria-label": "label" };
/** HR VIS-5e · C ▸ native date/time/month/datetime-local inputs of a source (type written as a literal) ◂ */
export const laneCNativeInputs = (src: string) => laneCElements(src).filter((e) => e.tag === "input" && /^["{`']*(date|time|month|datetime-local)["}`']*$/.test(e.attrs.type ?? "")).map((e) => ({ ...e, kind: (e.attrs.type ?? "").replace(/[^a-z-]/g, "") }));

/** HR VIS-5e · C ▸ settings-card guard (brief VIS-5e-LANES "line-ui.tsx:186 … one marked hunk; nothing else inside settings cards") —
 *   the ONLY VIS-5e hunks accepted inside a VIS-5d card function: the swaps listed here (lane, file, card, removed native line, the one component element + its exact props).
 *   Lanes add entries by ORACLE-EDIT (controller ruling) · used by qc-hr-vis-5d S2 and by C-S7 / C-N1 of qc-hr-vis-5e ◂ */
export type LcSwap = { lane: Lane; file: string; fn: string; removed: RegExp; comp: string; props: Record<string, string>; optional: string[] };
export const VIS5E_CARD_SWAPS: LcSwap[] = [
 { lane: "C", file: `${H}line-ui.tsx`, fn: "LineSettingsCard", removed: /<input\b(?=[^>]*\bname="digestAt")(?=[^>]*\btype="time")[^>]*data-testid="hr-line-settings-digest"/, comp: "HrTimeField",
  props: { name: '"digestAt"', defaultValue: "{policy.digestAt}", step: "{60}", disabled: "{!canSave}", testId: '"hr-line-settings-digest"' }, optional: ["label", "className"] }, // HR VIS-5e · C ◂
];
/** HR VIS-5e · C ▸ pure: one hunk inside card `fn` of `file` → true | why refused (controller ruling R4 20 Nov) ·
 *   every in-card hunk: "HR VIS-5e … ◂" on an added line and no lane tag other than the file's owner (LANES l.21: marked in-card leftovers of the owning lane are fine) ·
 *   a hunk that touches a date/time input (native type=date|time|month|datetime-local or an Hr*Field, added or removed) must be EXACTLY a listed swap, each at most once ·
 *   `used` counts accepted swaps per entry ◂ */
const LC_DT = /\btype=\{?["'`](date|time|month|datetime-local)["'`]|<Hr(Date|Time|Month|DateTime|Year)Field\b/;
export function vis5eCardHunkOk(file: string, fn: string, h: { added: string[]; removed: string[] }, used: Map<LcSwap, number> = new Map()): true | string {
 if (!h.added.some((l) => l.includes(MK5E) && l.includes("◂"))) return "unmarked";
 const owner = laneOf(file), claim = h.added.map((l) => LANE_TAG.exec(l)?.[1]).find((c) => c && c !== owner);
 if (claim) return `claims lane ${claim} (file of lane ${owner ?? "none"})`;
 if (![...h.added, ...h.removed].some((l) => LC_DT.test(l))) return true; // HR VIS-5e · C ▸ R4: marked owning-lane leftover (class / reason line / wording) ◂
 const sw = VIS5E_CARD_SWAPS.find((x) => x.file === file && x.fn === fn);
 if (!sw) return `date/time input change inside VIS-5d card ${fn} (no swap listed)`;
 if (h.removed.length !== 1 || !sw.removed.test(h.removed[0]!)) return `removed ≠ the one native line (${h.removed.length})`;
 const code = h.added.join("\n").replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
 const sf = lcSf(`<>${code}</>`), top = (sf.statements[0] as ts.ExpressionStatement | undefined)?.expression;
 if (!top || !ts.isJsxFragment(top) || (sf as unknown as { parseDiagnostics?: unknown[] }).parseDiagnostics?.length) return "added lines are not one JSX element";
 const kids = top.children.filter((c) => !(ts.isJsxText(c) && !c.text.trim()));
 if (kids.length !== 1 || !ts.isJsxSelfClosingElement(kids[0]!) || kids[0].tagName.getText(sf) !== sw.comp) return `added ≠ exactly one <${sw.comp} …/>`;
 const el = laneCElements(`<>${code}</>`).find((e) => e.tag === sw.comp)!;
 const nw = (x: string | undefined) => (x ?? "∅").replace(/\s+/g, ""), bad = [...Object.entries(sw.props).filter(([k, v]) => nw(el.attrs[k]) !== nw(v)).map(([k]) => `prop ${k}`), ...Object.keys(el.attrs).filter((k) => !(k in sw.props) && !sw.optional.includes(k)).map((k) => `extra ${k}`), ...(el.spread ? ["spread"] : [])];
 if (bad.length) return bad.join(",");
 const n = (used.get(sw) ?? 0) + 1; used.set(sw, n);
 return n === 1 || `second hunk for ${sw.comp} in ${fn}`;
}
/** HR VIS-5e · C ▸ lane-C ticket base = session/hr when lane C was cut (e2831c861 · C0 + VIS-5c + VIS-5d in) — "what did lane C change" checks pin it (pinnedBase: kept after the merge) ◂ */
export const VIS5E_C_TICKET_BASE = "e2831c8610c29c6088ca65b2190d498ac537fc32";
/** HR VIS-5e · C ▸ ruled NEW th wording for lane-C keys (value → ruling; compared after `{x}` → `{}` and space folding) — controller ruling R7 20 Nov ◂ */
export const VIS5E_C_NEW_TH: Record<string, string> = { "แผนก": "R7: prefix word of the drawer sub-line (D2)", "แผนก{}": "R7: prefix word + department", "แผนก {}": "R7: prefix word + department" };
/** HR VIS-5e · C ▸ R7(b): visible text of every mockup `ledger/design-hr/*.body.html` (tags/scripts/styles dropped, entities decoded, spaces folded) — a NEW th value is accepted when it appears verbatim here ◂ */
export function laneCMockupText(dir = "ledger/design-hr"): string {
 let names: string[] = [];
 try { names = readdirSync(join(ROOT, dir)).filter((n) => n.endsWith(".body.html")).sort(); } catch { return ""; }
 return names.map((n) => rd(`${dir}/${n}`).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, " ")).join(" ¦ ");
}
export const laneCInMockup = (v: string, text: string) => v.trim().length > 0 && text.includes(v.replace(/\s+/g, " ").trim());

/** HR VIS-5e · C ▸ the lane-C section of qc-hr-vis-5e (ids C-*) — kept here for the 60 KB cap of the oracle · render deps injected (qc-hr-vis-5-lib imports this file) ◂ */
export async function laneCSection(x: { chk: (id: string, ok: boolean, want: string, got: string) => void; BASE: string; renderTree: (n: unknown, lc: "th" | "en") => Promise<{ html: string; err: string }>; h: (t: unknown, p: unknown, ...c: unknown[]) => unknown; textOfHtml: (s: string) => string; imp: (s: string) => Promise<LcAny> }): Promise<void> {
 const { chk, BASE, renderTree, h, textOfHtml, imp } = x, THAI = /[\u0E00-\u0E7F]/;
 const all = (r: Record<string, unknown>) => Object.values(r).every((v) => v === true);
 const fails = (r: Record<string, unknown>) => Object.entries(r).filter(([, v]) => v !== true).map(([k, v]) => (typeof v === "string" ? `${k}:${v}` : k)).join(",") || "all";
 const L = (xs: string[], n = 6) => xs.slice(0, n).join(" | ") || "ok";
 const thaiTokensOf = (t: string) => (t.match(/[^\s]*[\u0E01-\u0E5B]+[^\s]*/g) ?? []).slice(0, 4).join(" ");

 const LCB = pinnedBase(VIS5E_C_TICKET_BASE, BASE, "QC_VIS5E_C_BASE"), LF = laneCFiles(), nm = (f: string) => f.replace(H, "").replace("src/app/app/", ""), at = (f: string) => fileAt(LCB, f) ?? "";
 const nw = (v: string | undefined) => (v === undefined ? "∅" : v.replace(/\s+/g, ""));
 console.log(`lane C: LCB=${LCB.slice(0, 9)} files=${LF.length}`);
 // C-S1 language
 const lits = LF.flatMap((f) => laneCLiterals(rd(f)).filter((x) => THAI.test(x.text.replace(/฿/g, ""))).map((x) => `${nm(f)}:${x.line}:${x.text.slice(0, 16)}`));
 const c1 = laneCLiterals('const a = "ลา"; // ลา\nconst b = <p title="x">{/* ลา */}ok</p>;').length === 1;
 chk("C-S1", !lits.length && c1, "none (฿ only)", `${L(lits)} control=${c1}`);
 // C-S2 th value of new keys = old literal / existing value / ruled
 const BLK = ["attendance", "correction", "roster", "ot", "self", "kiosk", "people", "line"] /* R3: + line */, inBlk = (k: string) => BLK.some((b) => k.startsWith(`hr.${b}.`));
 const msg = (p: string, ref: string | null) => { try { return flat(JSON.parse(ref ? fileAt(ref, p) ?? "{}" : rd(p))) as Record<string, unknown>; } catch { return {} as Record<string, unknown>; } };
 const thB = msg(TH, LCB), thN = msg(TH, null), enB = msg(EN, LCB), enN = msg(EN, null), ph = (v: string) => v.replace(/\{[^{}]*\}/g, "{}").replace(/\s+/g, " ").trim();
 const frag = new Set(LF.flatMap((f) => laneCFragments(at(f)).map(ph))), old = new Set(Object.values(thB).filter((v): v is string => typeof v === "string"));
 const MOCK = laneCMockupText(), c2m = laneCInMockup("แสดงที่สิ้นสุด", MOCK) && !laneCInMockup("ข้อความทดสอบ VIS-5e ไม่มีในแบบ", MOCK) && !laneCInMockup("", MOCK) && !laneCInMockup("<div", MOCK); // R7(b) control: a mockup-02 string found · a made-up string / empty / markup not
 const s2: string[] = [];
 for (const [lc, b, n] of [["th", thB, thN], ["en", enB, enN]] as const) for (const k of new Set([...Object.keys(b), ...Object.keys(n)])) {
  if (!inBlk(k)) continue;
  if (k in b) { if (JSON.stringify(b[k]) !== JSON.stringify(n[k])) s2.push(`${lc}:${k}:${k in n ? "re-valued" : "gone"}`); }
  else if (lc === "th" && !(typeof n[k] === "string" && (frag.has(ph(n[k] as string)) || old.has(n[k] as string) || ph(n[k] as string) in VIS5E_C_NEW_TH || laneCInMockup(n[k] as string, MOCK)))) s2.push(`th:${k}:new wording «${String(n[k]).slice(0, 20)}»`);
 }
 const f2 = laneCFragments("const x = `ทำงาน ${n} วัน`; const y = <b>ลา {d} วัน</b>;").map(ph), c2 = f2.includes(ph("ทำงาน {n} วัน")) && f2.includes(ph("ลา {days} วัน")) && !f2.includes(ph("ทำงาน {n} วันนะ")) && c2m;
 chk("C-S2", !s2.length && c2, "moved = old text", `${L(s2)} control=${c2}`);
 // C-S3 parity
 const s3: string[] = [];
 for (const b of BLK) {
  const tk = Object.keys(thN).filter((k) => k.startsWith(`hr.${b}.`)), ek = Object.keys(enN).filter((k) => k.startsWith(`hr.${b}.`));
  s3.push(...tk.filter((k) => !(k in enN)).map((k) => `enMissing:${k}`), ...ek.filter((k) => !(k in thN)).map((k) => `thMissing:${k}`));
  s3.push(...[...tk.map((k) => thN[k]), ...ek.map((k) => enN[k])].filter((v) => typeof v !== "string" || !v.trim()).map(() => `empty:${b}`), ...ek.filter((k) => THAI.test(String(enN[k]))).map((k) => `enThai:${k}`));
 }
 chk("C-S3", !s3.length, "parity", L(s3));
 // C-S4 th-TH / formatThaiDate
 const thLines = (src: string) => src.split("\n").map((l, i) => [/^\s*\*/.test(l) ? "" : stripComments(l), i + 1] as const).filter(([l]) => /["'`]th-TH["'`]/.test(l) || (/\bformatThaiDate\w*\(/.test(l) && !/\b(locale|lang)\s*===?\s*["']en["']\s*\?/.test(l))).map(([, n]) => n);
 const s4 = LF.flatMap((f) => thLines(rd(f)).map((n) => `${nm(f)}:${n}`));
 const c4 = thLines('const a = d.toLocaleDateString("th-TH");\nconst b = beDate(x) ? formatThaiDateFull(x) : "";\nconst c = locale === "en" ? dayLabel(x, "en") : formatThaiDateFull(x);\n// "th-TH" formatThaiDate(x)\n * formatThaiDateFull(x) in JSDoc').join() === "1,2";
 chk("C-S4", !s4.length && c4, "none", `${L(s4)} control=${c4}`);
 // C-S5 / C-S6 D11
 const s5 = LF.flatMap((f) => laneCNativeInputs(rd(f)).map((e) => `${nm(f)}:${e.line}:${e.kind}`));
 chk("C-S5", !s5.length, "none", `${s5.length}: ${L(s5, 8)}`);
 const d11 = (b0: string, n0: string, tag: string) => {
  const b = laneCNativeInputs(b0), now = laneCElements(n0), used = new Set<number>(), o: string[] = [];
  if (b.length && !importsOf(n0).some((i) => /^(\.\/|@\/lib\/modules\/hr\/)date-fields$/.test(i.spec ?? ""))) o.push(`${tag}:no import`);
  for (const e of b) {
   const comp = LC_KIND_COMP[e.kind]!, key = ["name", "value", "data-testid", "defaultValue"].find((k) => e.attrs[k] !== undefined);
   const i = now.findIndex((x, j) => !used.has(j) && x.tag === comp && (!key || nw(x.attrs[LC_ATTR_MAP[key]!]) === nw(e.attrs[key])));
   if (i < 0) { o.push(`${tag}:${e.line}:${e.kind}${key ? ` ${key}=${e.attrs[key]}` : ""}→no ${comp}`); continue; }
   used.add(i);
   const d = Object.entries(LC_ATTR_MAP).filter(([k, p]) => nw(e.attrs[k]) !== nw(now[i]!.attrs[p])).map(([k]) => k).concat("onChange" in e.attrs && !("onChange" in now[i]!.attrs) ? ["onChange"] : []);
   if (d.length) o.push(`${tag}:${e.line}:${d.join("/")}`);
  }
  return o;
 };
 const s6 = LF.flatMap((f) => d11(at(f), rd(f), nm(f)));
 // in-memory positive/negative control on the real ot-ui (base text): the three swaps → nothing left (S5 · S6) · a renamed field / a dropped step → caught
 const ob = at(`${H}ot-ui.tsx`), sw6 = (n: string, st: string) => ob.replace('<input name="date" type="date" required className="input min-h-[44px]" />', "<HrDateField name=\"date\" required />").replace(/<input name="(start|end)" type="time" required step=\{60\} className="[^"]*" \/>/g, (_x, k: string) => `<HrTimeField name="${k === "end" ? n : k}" required${st} />`).replace(/^import /m, 'import { HrDateField, HrTimeField } from "./date-fields";\nimport ');
 const c6 = !!ob && !laneCNativeInputs(sw6("end", " step={60}")).length && !d11(ob, sw6("end", " step={60}"), "c").length && d11(ob, sw6("finish", " step={60}"), "c").length === 1 && d11(ob, sw6("end", ""), "c").length === 2;
 chk("C-S6", !s6.length && c6, "same names/values/ids", `${s6.length}: ${L(s6, 6)} control=${c6}`);
 // C-S7 / C-N1 line-ui card guard
 const LU = `${H}line-ui.tsx`, rng = laneCFnRange(at(LU), "LineSettingsCard");
 const hunks = (ref: string, f: string) => { const o: { a: number; an: number; added: string[]; removed: string[] }[] = []; for (const l of git(["diff", "-U0", ref, "--", f]).split("\n")) { const m = /^@@ -(\d+)(?:,(\d+))? /.exec(l); if (m) o.push({ a: Number(m[1]), an: m[2] === undefined ? 1 : Number(m[2]), added: [], removed: [] }); else if (o.length && l[0] === "+") o.at(-1)!.added.push(l.slice(1)); else if (o.length && l[0] === "-") o.at(-1)!.removed.push(l.slice(1)); } return o; };
 const inCard = rng ? hunks(LCB, LU).filter((x) => (x.an === 0 ? x.a >= rng[0] && x.a < rng[1] : x.a <= rng[1] && x.a + x.an - 1 >= rng[0])) : [], u7 = new Map(), j7 = inCard.map((x) => vis5eCardHunkOk(LU, "LineSettingsCard", x, u7));
 const sw7 = [...u7.values()].reduce((a, b) => a + b, 0);
 chk("C-S7", !!rng && j7.every((v) => v === true) && sw7 === 1, "every in-card hunk accepted · digestAt swap once", `card=${rng?.join("-")} hunks=${inCard.length} swaps=${sw7} ${j7.map(String).join(" | ").slice(0, 160)}`);
 const RM = [at(LU).split("\n").find((l) => /name="digestAt"/.test(l)) ?? '<input name="digestAt" type="time" step={60} className="input" defaultValue={policy.digestAt} disabled={!canSave} data-testid="hr-line-settings-digest" />'];
 const SW = '            <HrTimeField name="digestAt" step={60} defaultValue={policy.digestAt} disabled={!canSave} testId="hr-line-settings-digest" className="w-36" />{/* HR VIS-5e · C ▸ D11 ◂ */}';
 const J = (added: string[], removed = RM, fn = "LineSettingsCard", file = LU, used?: Map<never, number>) => vis5eCardHunkOk(file, fn, { added, removed }, used);
 const CAP0 = '<input name="monthlyCap" type="number" className="input min-h-[44px]" />', CAP1 = (tag: string) => `<input name="monthlyCap" type="number" className="input min-h-[44px] text-[color:var(--color-ink)]" />{/* HR VIS-5e${tag} ▸ N4 ◂ */}`, LI = `${H}lifecycle-ui.tsx`;
 const acc = { n4: J([CAP1(" · C")], [CAP0]), n4untagged: J([CAP1("")], [CAP0]), laneAinA: J([CAP1(" · A")], [CAP0], "SettingsForm", LI), one: J([SW]), split: J(["<HrTimeField", '  name="digestAt" step={60} defaultValue={policy.digestAt}', '  disabled={!canSave} testId="hr-line-settings-digest"', "/> {/* HR VIS-5e ◂ */}"]) };
 const u = new Map<never, number>(); J([SW], RM, "LineSettingsCard", LU, u);
 const ref = { unmarked: J([SW.replace(/\{\/\*.*\*\/\}/, "")]), laneA: J([SW.replace("· C", "· A")]), extraEl: J([SW, "<span>x</span>"]), extraProp: J([SW.replace("/>", 'title="x" />')]), name: J([SW.replace('"digestAt"', '"digestAt2"')]),
  second: J([SW], RM, "LineSettingsCard", LU, u), removed: J([SW], ['<input name="monthlyCap" type="number" />']), otherCard: J([SW], RM, "SettingsForm", LI),
  n4unmarked: J([CAP1("").replace(/\{\/\*.*\*\/\}/, "")], [CAP0]), n4laneA: J([CAP1(" · A")], [CAP0]), laneCinA: J([CAP1(" · C")], [CAP0], "SettingsForm", LI), nativeRestyle: J([`${RM[0]!.replace("w-36", "w-40")} {/* HR VIS-5e · C ◂ */}`]) };
 chk("C-N1", all(acc) && Object.values(ref).every((v) => v !== true), "N4 + swap accepted · 12 refused", `accept=${fails(acc)} refusedNot=${Object.entries(ref).filter(([, v]) => v === true).map(([k]) => k).join(",") || "-"}`);
 // C-S8 44 px · C-S9 disabled reasons · C-S10 test ids
 const T44 = /(^|[\s"'`])(min-)?h-(1[1-9]|[2-9]\d)(?=[\s"'`]|$)|(min-)?h-\[(4[4-9]|[5-9]\d)px\]/, ID9 = /^hr-(roster-rule-|self-clock-btn$|self-break-btn$|self-submit$|kiosk-submit$|kiosk-break$)/;
 const idsIn = (v: string | undefined) => [...(v ?? "").matchAll(/(hr-[\w-]*)(\$\{)?/g)].map((m) => (m[2] ? `${m[1]}*` : m[1]!));
 const idsOf = (src: string) => new Set(laneCElements(src).flatMap((e) => [...idsIn(e.attrs["data-testid"]), ...idsIn(e.attrs.testId)]));
 const tapDis = (src: string) => {
  const s8: number[] = [], s9: string[] = [], K: Record<string, string> = Object.fromEntries([...src.matchAll(/\bconst (\w+) = ["'`]([^"'`$]*)["'`]/g)].map((m) => [m[1]!, m[2]!]));
  const cls = (v: string | undefined): string | null => (v === undefined ? "" : /^["'].*["']$/.test(v) ? v : /^\{(\w+)\}$/.test(v) ? K[v.slice(1, -1)] ?? null : /^\{`[^`]*`\}$/.test(v) ? v.replace(/\$\{(\w+)\}/g, (_x, k: string) => K[k] ?? "") : null);
  for (const e of laneCElements(src)) {
   const ty = (e.attrs.type ?? "").replace(/[^a-z-]/g, ""), c = cls(e.attrs.className);
   if (c !== null && ((e.tag === "input" && !["hidden", "checkbox", "radio"].includes(ty) && !/opacity-0|sr-only/.test(c)) || e.tag === "select" || e.tag === "button" || /\bbtn\b/.test(c)) && !T44.test(c)) s8.push(e.line);
   if ("disabled" in e.attrs && idsIn(e.attrs["data-testid"]).some((i) => ID9.test(i))) {
    const rest = e.attrs.disabled!.replace(/^\{|\}$/g, "").split("||").map((p) => p.trim()).filter((p) => !/^!?\(?\w*(pending|Pending|busy|waiting)\w*\)?$/.test(p));
    if (rest.length && !["title", "aria-describedby", "data-reason", "data-disabled-until"].some((k) => k in e.attrs)) s9.push(`${e.line}:${idsIn(e.attrs["data-testid"])[0]}=${rest.join("||").slice(0, 30)}`);
   }
  }
  return { s8, s9 };
 };
 const s8 = LF.flatMap((f) => tapDis(rd(f)).s8.map((n) => `${nm(f)}:${n}`)), s9 = LF.flatMap((f) => tapDis(rd(f)).s9.map((n) => `${nm(f)}:${n}`));
 const cx = tapDis('const k = "btn min-h-[44px]";\nconst a = <><input className="input" /><input className="input min-h-11" /><input type="hidden" /><button className={k} /><select className="input" />\n<button className={k} data-testid="hr-kiosk-submit" disabled={pin.length < 4 || pending} /><button className={k} data-testid="hr-kiosk-break" disabled={pending} /><button className={k} data-testid="hr-self-submit" disabled={!ok} data-disabled-until="filled" /></>;');
 const c8 = cx.s8.join() === "2,2" && cx.s9.length === 1 && cx.s9[0]!.startsWith("3:hr-kiosk-submit");
 chk("C-S8", !s8.length && c8, "≥44 px", `${s8.length}: ${L(s8, 6)} control=${c8}`);
 chk("C-S9", !s9.length && c8, "reason or not shown", `${L(s9)} control=${c8}`);
 const invR = ((jsonOf(INV) ?? {}).rows ?? []) as LcAny[], nowI = new Set(LF.flatMap((f) => [...idsOf(rd(f))])), baseI = new Set(LF.flatMap((f) => [...idsOf(at(f))]));
 const rowOk = (id: string) => invR.some((r) => r.wo === "VIS-5e" && (r.testid === id || (String(r.testid).endsWith("*") && id.startsWith(String(r.testid).slice(0, -1)))));
 const newNo = [...nowI].filter((i) => !baseI.has(i) && !rowOk(i)), gone = [...baseI].filter((i) => !nowI.has(i)), c10 = [...idsIn("{`hr-x-${a}`}"), ...idsIn('"hr-y"')].join() === "hr-x-*,hr-y";
 chk("C-S10", !newNo.length && !gone.length && c10, "rows · none gone", `new without VIS-5e row=${L(newNo)} gone=${L(gone)} control=${c10}`);
 // C-R1…C-R4 renders · importing the forms pulls src/lib/env.ts (actions) ⇒ a run-local SESSION_SECRET when the wrapper has none (process only · precedent qc-hr-h4.5:116 · no DB query is made)
 if ((process.env.SESSION_SECRET ?? "").length < 32) process.env.SESSION_SECRET = randomBytes(32).toString("hex");
 const LUm = await imp("@/lib/modules/hr/line-ui"), SU = await imp("@/lib/modules/hr/self-ui"), OT = await imp("@/lib/modules/hr/ot-ui"), EP = await imp("@/lib/modules/hr/EmployeeProfileForm"), PL = await imp("@/lib/modules/hr/period-label");
 const R = async (C: LcAny, p: LcAny, lc: "th" | "en") => (typeof C === "function" ? renderTree(h(C, p), lc) : { html: "", err: "no component" } as LcAny);
 const T = (r: LcAny) => textOfHtml(r.html), bad = (r: LcAny) => (r.err ? `err:${String(r.err).slice(0, 40)}` : "");
 const st = { state: "ACTIVE", linkedAt: "2026-11-14T03:00:00.000Z", displayName: "Mint", shopEnabled: true }, nop = async () => null;
 const r1 = { th: await R(LUm.LineSelfCard, { status: st, canWrite: true, issueAction: nop, unlinkAction: nop }, "th"), en: await R(LUm.LineSelfCard, { status: st, canWrite: true, issueAction: nop, unlinkAction: nop }, "en") };
 const k1 = { th: bad(r1.th) || T(r1.th).includes("14 พ.ย. 2569") || "no «14 พ.ย. 2569»", en: bad(r1.en) || (T(r1.en).includes("14 Nov 2026") && !THAI.test(r1.en.html)) || `«${T(r1.en).slice(-40)}» thai «${thaiTokensOf(T(r1.en))}»` };
 chk("C-R1", all(k1), "B.E. th · Gregorian en", fails(k1));
 const days = Array.from({ length: 7 }, (_x, i) => `2026-11-${16 + i}`), wk = { ok: true, weekStart: days[0], days: days.map((d, i) => ({ date: d, entries: i ? [] : [{ shiftName: "Morning", startMin: 420, endMin: 900, crossesMidnight: false, unitName: "Main" }], leave: null, holiday: null })) };
 const k2: Record<string, true | string> = {};
 for (const lc of ["th", "en"] as const) { const r = await R(SU.SelfWeek, { week: wk, prev: "2026-11-09", next: "2026-11-23", current: "2026-11-16" }, lc), miss = PL.__err ? ["period-label"] : days.filter((d) => !T(r).includes(PL.dayLabel(d, lc))); k2[lc] = bad(r) || (!miss.length && (lc === "th" || !THAI.test(r.html))) || `missing ${miss.slice(0, 2).join(",")} thai=${THAI.test(r.html)}`; }
 chk("C-R2", all(k2), "dayLabel th/en", fails(k2));
 const self = { ok: true, active: true, name: "Mint", position: null, unitName: "Main" }, okClock = { ok: true, state: "CLOSED", next: "IN", canBreak: false, entry: null, site: { gpsRequired: false, radiusM: 0 } as { gpsRequired: boolean; radiusM: number } | null }; // HR VIS-5e · C ◂ mop-up 21 Nov (controller ruling B12): the control fixture now has a USABLE clock site — with `site: null` mobileClock always refuses (clock.ts: `if (!usable(site)) return refuse("OFF", …)`), so the old control asked for a button that can never work
 const today = (clock: LcAny) => ({ ok: true, day: "2026-11-20", shift: null, clock, colleagues: [] }), hasBtn = (r: LcAny, id: string) => r.html.includes(`data-testid="${id}"`);
 const r3 = { refused: await R(SU.SelfToday, { self, today: today({ ok: false, reason: "refused (data)" }), week: null, balances: [], canWrite: true }, "en"), ro: await R(SU.SelfToday, { self, today: today({ ...okClock, state: "OPEN", next: "OUT", canBreak: true }), week: null, balances: [], canWrite: false }, "en"), ok: await R(SU.SelfToday, { self, today: today(okClock), week: null, balances: [], canWrite: true }, "en"),
  noSite: await R(SU.SelfToday, { self, today: today({ ...okClock, site: null }), week: null, balances: [], canWrite: true }, "en"), noSiteOpen: await R(SU.SelfToday, { self, today: today({ ...okClock, state: "OPEN", next: "OUT", canBreak: true, site: null }), week: null, balances: [], canWrite: true }, "en"), okOpen: await R(SU.SelfToday, { self, today: today({ ...okClock, state: "OPEN", next: "OUT", canBreak: true }), week: null, balances: [], canWrite: true }, "en") }; // HR VIS-5e · C ◂ mop-up 21 Nov B12: ok:true + site:null (branch without a usable mobile clock site) in the closed and the open state · control: the open state WITH a site
 const btn3 = /<button\b[^>]*data-testid="hr-self-clock-btn"[^>]*>/.exec(r3.ok.html)?.[0] ?? "";
 const offHint = String(flat(jsonOf(EN) ?? {})["hr.self.gpsOff"] ?? "∅"); // HR VIS-5e · C ◂ mop-up 21 Nov the hint line of a branch without mobile clock («Mobile clock-in is not available»)
 const k3 = { refused: bad(r3.refused) || !hasBtn(r3.refused, "hr-self-clock-btn") || "clock button shown", readOnly: bad(r3.ro) || (!hasBtn(r3.ro, "hr-self-clock-btn") && !hasBtn(r3.ro, "hr-self-break-btn")) || "button shown", control: bad(r3.ok) || (!!btn3 && !/\sdisabled(=|\s|>)/.test(btn3)) || "no enabled button", enNoThai: !THAI.test(r3.ok.html) || `thai «${thaiTokensOf(T(r3.ok))}»`,
  noSite: bad(r3.noSite) || bad(r3.noSiteOpen) || (!hasBtn(r3.noSite, "hr-self-clock-btn") && !hasBtn(r3.noSiteOpen, "hr-self-clock-btn") && !hasBtn(r3.noSiteOpen, "hr-self-break-btn")) || `no usable site: ${[hasBtn(r3.noSite, "hr-self-clock-btn") ? "clock button (closed)" : "", hasBtn(r3.noSiteOpen, "hr-self-clock-btn") ? "clock button (open)" : "", hasBtn(r3.noSiteOpen, "hr-self-break-btn") ? "break button" : ""].filter(Boolean).join(" + ")} shown — the action always refuses`, // HR VIS-5e · C ◂ mop-up 21 Nov
  noSiteHint: bad(r3.noSite) || (T(r3.noSite).includes(offHint) && T(r3.noSiteOpen).includes(offHint)) || `hint «${offHint}» missing`, controlOpen: bad(r3.okOpen) || (hasBtn(r3.okOpen, "hr-self-clock-btn") && hasBtn(r3.okOpen, "hr-self-break-btn") && !T(r3.okOpen).includes(offHint)) || "open state with a site: clock + break buttons expected, no off-hint" }; // HR VIS-5e · C ◂ mop-up 21 Nov
 chk("C-R3", all(k3), "shown only when pressable", fails(k3));
 const ins = (html: string, n: string) => [...html.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]).filter((t) => t.includes(` name="${n}"`));
 const field = (r: LcAny, n: string, kind: string, v: string) => { const x = ins(r.html, n); return x.length === 1 && x[0]!.includes(`type="${kind}"`) && (v ? x[0]!.includes(`value="${v}"`) : !/ value="[^"]/.test(x[0]!)) || `${n}:${x.length}${x[0] ? ` ${x[0].slice(0, 60)}` : ""}`; };
 const pol = { enabled: true, events: { ROSTER: true, LEAVE: true, OT: true, SWAP: true, SLIP: true }, mode: "DIGEST", digestAt: "17:30", monthlyCap: 200, unitId: null };
 const D0 = (s: string) => new Date(`${s}T00:00:00.000Z`);
 const emp = { id: "e1", name: "Mint", nickname: "M", code: "EMP-1", gender: null, birthDate: D0("1998-11-14"), maritalStatus: null, phone: null, email: null, position: "Barista", department: "Bar", employmentType: "FULL_TIME", startDate: D0("2026-11-14"), endDate: null, employmentStatus: "PROBATION", probationEndAt: D0("2027-02-11"), contractEndAt: null, addressLine: null, subdistrict: null, district: null, province: null, postcode: null, emergencyName: null, emergencyPhone: null, emergencyRelation: null, note: null, active: true };
 const CM = await imp("@/lib/modules/hr/date-fields"), ctl = typeof CM.HrDateField === "function" ? await renderTree(h("div", null, h(CM.HrDateField, { name: "x", defaultValue: "1998-11-14" }), h(CM.HrTimeField, { name: "y", defaultValue: "17:30" })), "en") : { html: "", err: "no C0" };
 const r4 = { ot: await R(OT.OtRequestForm, { systemId: "s", employees: [], canSelf: true }, "en"), line: await R(LUm.LineSettingsCard, { systemId: "s", policy: pol, sentThisMonth: 0, units: [], canSave: true, saveAction: nop }, "en"), emp: await R(EP.default, { systemId: "s", emp, canSeeSensitive: false }, "en") };
 const wraps = (r: LcAny, kind: string) => (r.html.match(new RegExp(`data-hr-datefield="${kind}"`, "g")) ?? []).length;
 const k4: Record<string, true | string> = {
  ot: bad(r4.ot) || (field(r4.ot, "date", "date", "") === true && field(r4.ot, "start", "time", "") === true && field(r4.ot, "end", "time", "") === true && wraps(r4.ot, "date") === 1 && wraps(r4.ot, "time") === 2) || `${field(r4.ot, "date", "date", "")} wraps=${wraps(r4.ot, "date")}/${wraps(r4.ot, "time")}`,
  line: bad(r4.line) || (field(r4.line, "digestAt", "time", "17:30") === true && wraps(r4.line, "time") === 1 && r4.line.html.includes('data-testid="hr-line-settings-digest"') && T(r4.line).includes("17:30") && !/\b(AM|PM)\b/.test(T(r4.line))) || `${field(r4.line, "digestAt", "time", "17:30")} wraps=${wraps(r4.line, "time")}`,
  emp: bad(r4.emp) || (["birthDate:1998-11-14", "startDate:2026-11-14", "endDate:", "probationEndAt:2027-02-11", "contractEndAt:"].every((x) => field(r4.emp, x.split(":")[0]!, "date", x.split(":")[1]!) === true) && wraps(r4.emp, "date") === 5 && T(r4.emp).includes("14 Nov 1998")) || `wraps=${wraps(r4.emp, "date")} ${field(r4.emp, "birthDate", "date", "1998-11-14")}`,
  control: bad(ctl) || (field(ctl, "x", "date", "1998-11-14") === true && field(ctl, "y", "time", "17:30") === true && wraps(ctl, "date") === 1 && wraps(ctl, "time") === 1 && T(ctl).includes("14 Nov 1998") && T(ctl).includes("17:30")) || "C0 shape not accepted",
  enNoThai: [r4.ot, r4.line, r4.emp].every((r) => !THAI.test(r.html)) || `thai «${[r4.ot, r4.line, r4.emp].map((r) => thaiTokensOf(T(r))).join("|")}»`,
 };
 chk("C-R4", all(k4), "C0 fields · same names/values", fails(k4));
}
