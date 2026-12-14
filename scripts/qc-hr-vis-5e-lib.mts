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
import { tv2LostAt, tv2IsSrc, tv2ParseU0, tv2DiffView, tv2RestHunks, tv2View, tv2NowView } from "./qc-hr-tenant-v2-set.mjs"; // ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ shared predicate "TENANT-V2 change set" ◂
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
// ═════════════ ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ lane D (B2/B11 action results · opening-balance per-person buttons) — file table read by vis5eJudge/vis5eOk (judges registered after the lane-A hooks) ◂ ═════════════
export const D_ACT = `${H}actions.ts`, D_PAY = `${H}payroll-actions.ts`, D_OPEN = `${H}payroll-opening-actions.ts`, D_OPEN_UI = `${H}payroll-opening-ui.tsx`, D_APPR = "src/app/app/approvals/page.tsx"; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
/** lane D may change ONLY these top-level functions of its action files (+ add these NEW exports · new non-exported helpers / types · import lines) — every other top-level statement byte-identical to the base ◂ */
export const D_NAMED: Record<string, { fns: string[]; add: string[] }> = { [D_ACT]: { fns: ["cancelLeaveAction", "requestLeaveAction" /* ORACLE-EDIT (HR VIS-5e · controller) 3 Dec F2-3 ▸ the byte freeze of actions.ts opens for this one more function (refusal = result) ◂ */], add: [] }, [D_PAY]: { fns: ["reverseRunAction"], add: [] }, [D_OPEN]: { fns: ["one"], add: ["saveOpeningYtdOneAction", "zeroOpeningYtdOneAction"] } }; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
/** files two lanes share: approvals page (A = OQ10 link · D = the cancel-leave binding + its flash) · opening card (B = O16 fold · D = the two per-person button lines) ◂ */
export const VIS5E_SHARED: Record<string, Lane[]> = { [D_APPR]: ["A", "D"], [D_OPEN_UI]: ["B", "D"] }; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
export const D_MARK = /HR VIS-5e\s*·\s*D\b[^\n]*◂/; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂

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
 const cross = VIS5E_OWN_ORACLES.includes(j.file) ? undefined : claim.find((c) => c !== lane && !(VIS5E_SHARED[j.file] ?? []).includes(c as Lane)); // the ticket's own oracle files carry every lane's sections (COMMON §G one file) — no cross-lane rule for them · ORACLE-EDIT (HR VIS-5e · controller) 27 Nov lane D ▸ a file shared by two lanes (VIS5E_SHARED) takes hunks of either lane — the narrow judges police the second lane's hunks ◂
 return !cross || `cross-lane: file of lane ${lane}, hunk claims lane ${cross}`;
}

// ═════════════ HR VIS-5e ▸ merge 26 Nov (split) — lane-A HOOKS kept in this core file: lines moved verbatim from the lane-A block (now scripts/qc-hr-vis-5e-a-lib.mts) because VIS5E_ALLOW / VIS5E_FROZEN_SRC / vis5eOk read them at import time — every older suite that imports only this core sees the same lane table + narrow judge as before the split (A_MARK gained `export`) ◂ ═════════════
import { stripComments as aStrip } from "./qc-hr-lib.mjs"; // HR VIS-5e · A ◂ merge 26 Nov (split): aCode below
// ruling C3 + OQ10 (controller · 20 Nov): /app/approvals gets ONE lane-A hunk (HR pending count + link) ⇒ the file is judged under lane A, not lane D (lane D is not part of this round — give it back if D opens) // HR VIS-5e · A ◂
VIS5E_ALLOW.A.files.push("src/app/app/approvals/page.tsx"); VIS5E_ALLOW.D.files = VIS5E_ALLOW.D.files.filter((f) => f !== "src/app/app/approvals/page.tsx"); // HR VIS-5e · A ◂
/** HR VIS-5e · A ◂ mop-up 21 Nov (controller rulings): (1) settings/law/page.tsx — ONE narrow lane-A change (the "As of" date line, aLawPageOk) · (3) TemplateRowsEditor.tsx (VIS-5d r2 M1 / r3 V3) is a lane-A file · (2) labor-ui.tsx (already lane A) is named for the two older checks that freeze it */
export const A_LAW = "src/app/app/sys/[id]/hr/settings/law/page.tsx", A_TRE = `${H}TemplateRowsEditor.tsx`, A_LABOR = `${H}labor-ui.tsx`; // HR VIS-5e · A ◂ mop-up 21 Nov
VIS5E_ALLOW.A.files.push(A_LAW, A_TRE); // HR VIS-5e · A ◂ mop-up 21 Nov
(VIS5E_FROZEN_SRC["preprod-1 PP1-ST2"] ??= []).push(A_LABOR); VIS5E_FROZEN_SRC["h4.3 S1.7"] = [A_LABOR]; // HR VIS-5e · A ◂ mop-up 21 Nov (shared table · lane-A entries added here so the shared block stays byte-identical on every lane)
/** code only: block + JSX + line comments blanked (line numbers kept — JSDoc continuation lines are comments here, whole-file scan) */
export const aCode = (s: string) => aStrip(s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")));
export const A_MARK = /HR VIS-5e\s*·\s*A\b[^\n]*◂/;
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
/** -U0 hunks of a file vs base (same reader as vis5eOk) */
export const aHunks = (base: string, f: string): Hk[] => hunksAt(base, f);
VIS5E_ALLOW.C0.fresh.push("scripts/qc-hr-vis-5e-a-lib.mts", "scripts/qc-hr-vis-5e-b-lib.mts", "scripts/qc-hr-vis-5e-c-lib.mts"); VIS5E_OWN_ORACLES.push("scripts/qc-hr-vis-5e-a-lib.mts", "scripts/qc-hr-vis-5e-b-lib.mts", "scripts/qc-hr-vis-5e-c-lib.mts"); // HR VIS-5e ▸ merge 26 Nov (split): the three per-lane lib files are the ticket's own oracle files (fresh in C0 · no cross-lane rule) ◂
VIS5E_ORACLE_EDITS.push("scripts/qc-hr-priv-3.mts"); // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov ▸ priv-3 S3 HrOtSection date-locale rule (merge round) ◂
VIS5E_ORACLE_EDITS.push("scripts/qc-hr-vis-5b.mts"); // HR VIS-5e · A ◂ merge 26 Nov (split): moved from the lane-A block into the core hooks (older suites import only the core)
// ═════════════ HR VIS-5e ▸ end of the lane-A hooks ◂ ═════════════
// ═════════════ ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ lane D + settings page — narrow judges (pure) and their registration; every older suite that calls vis5eOk gets them ◂ ═════════════
import ts5 from "typescript"; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
const tagsOf = (l: string) => [...l.matchAll(new RegExp(LANE_TAG.source, "g"))].map((m) => m[1]!); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ every lane tag on a line (a line may carry two) ◂
/** -U0 hunks with positions: a/an = base start/length · b/bn = new start/length ◂ */
export type HkP = Hk & { a: number; an: number; b: number; bn: number };
export const hunksPos = (base: string, f: string): HkP[] => hunksTextPos(git(["diff", "-U0", base, "--", f])); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
export function hunksTextPos(diff: string): HkP[] { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 const out: HkP[] = [];
 for (const l of diff.split("\n")) {
  const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
  if (m) out.push({ added: [], removed: [], a: +m[1]!, an: m[2] === undefined ? 1 : +m[2], b: +m[3]!, bn: m[4] === undefined ? 1 : +m[4] });
  else if (out.length && l.startsWith("+") && !l.startsWith("+++")) out.at(-1)!.added.push(l.slice(1));
  else if (out.length && l.startsWith("-") && !l.startsWith("---")) out.at(-1)!.removed.push(l.slice(1));
 }
 return out;
}
/** top-level statements of a TS source: key (fn:<name> · var:<names> · type:<name> · import:<spec> · other:<text>) · code text · lines (1-based, leading comments included) ◂ */
export type DTop = { key: string; name: string; text: string; full: string; exported: boolean; kind: "import" | "fn" | "type" | "other"; from: number; to: number };
export function dTops(src: string): DTop[] { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 const sf = ts5.createSourceFile("x.tsx", src, ts5.ScriptTarget.Latest, true, ts5.ScriptKind.TSX), line = (p: number) => sf.getLineAndCharacterOfPosition(p).line + 1;
 const eof = { key: "eof", name: "", text: sf.endOfFileToken.getFullText(sf).replace(/^\s+/, ""), full: sf.endOfFileToken.getFullText(sf).trim(), exported: false, kind: "other" as const, from: line(sf.endOfFileToken.getFullStart()), to: line(sf.getEnd()) };
 return [...sf.statements.map((st) => {
  const exported = !!(ts5.getCombinedModifierFlags(st as unknown as ts5.Declaration) & ts5.ModifierFlags.Export);
  let kind: DTop["kind"] = "other", name = "";
  if (ts5.isImportDeclaration(st)) { kind = "import"; name = (st.moduleSpecifier as ts5.StringLiteral).text; }
  else if (ts5.isFunctionDeclaration(st) && st.name) { kind = "fn"; name = st.name.text; }
  else if (ts5.isTypeAliasDeclaration(st) || ts5.isInterfaceDeclaration(st)) { kind = "type"; name = st.name.text; }
  else if (ts5.isVariableStatement(st)) name = st.declarationList.declarations.map((d) => d.name.getText(sf)).join(",");
  const text = st.getText(sf);
  return { key: kind === "other" && !name ? `other:${text}` : `${kind === "other" ? "var" : kind}:${name}`, name, text, full: ((tv: string) => (st.getFullStart() > 0 && tv.includes("\n") ? tv.slice(tv.indexOf("\n") + 1) : tv))(src.slice(st.getFullStart(), st.getStart(sf))).concat(text).trim(), /* the part of the leading trivia on the previous statement's last line is that statement's trailing comment — not ours */ exported, kind, from: line(st.getFullStart()) + (src.slice(st.getFullStart(), st.getStart(sf)).startsWith("\n") ? 1 : 0), to: line(st.getEnd()) };
 }), eof];
}
/** lane-D action file: every hunk marked "HR VIS-5e · D … ◂" · every base statement that is not a named function byte-identical (imports may change) · a named function may change but not disappear ·
 *  a NEW statement: import · non-exported helper · type · or an export listed in `add` · "byte-identical" includes the comment lines above a statement and the end of the file ⇒ a hunk outside the named functions / new statements / imports is refused ◂ */
export function dFnsOk(file: string, baseSrc: string, nowSrc: string, hs: HkP[]): true | string { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 const spec = D_NAMED[file];
 if (!spec) return "no lane-D spec for this file";
 if (!hs.length) return "no hunk";
 const um = hs.findIndex((h) => !h.added.some((l) => D_MARK.test(l)));
 if (um >= 0) return `hunk @${hs[um]!.b} without "HR VIS-5e · D … ◂"`;
 const B = dTops(baseSrc), N = dTops(nowSrc), bk = new Map(B.map((t) => [t.key, t])), nk = new Map(N.map((t) => [t.key, t])), named = (t: DTop) => t.kind === "fn" && spec.fns.includes(t.name);
 for (const t of B) {
  if (t.kind === "import") continue;
  const n = nk.get(t.key);
  if (named(t)) { if (!n) return `named function ${t.name} gone`; continue; }
  if (!n) return `${t.key.slice(0, 50)} changed or gone`;
  if (n.full !== t.full) return `${t.key.slice(0, 50)} changed (not a named function${n.text === t.text ? " — its leading comment lines" : ""})`;
 }
 const fresh = N.filter((t) => !bk.has(t.key) && t.kind !== "import");
 const badNew = fresh.find((t) => t.exported && t.kind !== "type" && !(t.kind === "fn" && spec.add.includes(t.name)));
 if (badNew) return `new export ${badNew.key.slice(0, 50)} not listed`;
 // a hunk outside the named functions / new statements / imports necessarily changes the code or the leading comment lines of a base statement (or the end of the file) — refused above; git may slide an inserted block across identical lines, so hunk positions are not used
 return true;
}
/** shared files: a hunk marked "HR VIS-5e · D … ◂" may remove ONLY the listed lines (the old binding / button / import / page signature) and names no other lane · hunks of the owning lane are left to its own rules ◂ */
export const D_SHARED_REMOVE: Record<string, RegExp[]> = { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 [D_APPR]: [/^\s*action=\{cancelLeaveAction\}\s*$/, /^import \{ cancelLeaveAction \} from "@\/lib\/modules\/hr\/actions";/, /^export default async function ApprovalsPage\(\) \{\s*$/],
 [D_OPEN_UI]: [/^\s*<button type="submit" name="one" value=\{r\.employeeId\} formAction=\{saveOpeningYtdAction\} data-testid=\{`hr-ytd-save-\$\{r\.employeeId\}`\} className=\{btn\}>\s*$/, /^\s*<button type="submit" name="zero" value=\{r\.employeeId\} formAction=\{zeroOpeningYtdAction\} data-testid=\{`hr-ytd-zero-\$\{r\.employeeId\}`\} className=\{ghost\}>\s*$/, /^import \{[^}]*\} from "\.\/payroll-opening-actions";/],
};
export function dSharedOk(file: string, hs: Hk[]): true | string { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 const rm = D_SHARED_REMOVE[file] ?? [];
 for (const [i, h] of hs.entries()) {
  if (!h.added.some((l) => D_MARK.test(l))) continue;
  const other = h.added.flatMap(tagsOf).find((c) => c !== "D");
  if (other) return `hunk ${i + 1}: lane D + lane ${other} in one hunk`;
  const bad = h.removed.find((l) => l.trim() && !rm.some((re) => re.test(l)));
  if (bad) return `hunk ${i + 1}: lane D removes «${bad.trim().slice(0, 50)}»`;
 }
 return true;
}
/** settings/page.tsx (VIS-5d page, no VIS-5e lane until 27 Nov) → lane A for EXACTLY: (1) the three native date/time inputs → C0 fields (same name · required · test id) · (2) holiday dates + the B.E. year follow the page locale ◂ */
export const A_SET = "src/app/app/sys/[id]/hr/settings/page.tsx"; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
export const A_SET_SWAPS: { comp: string; removed: RegExp; props: Record<string, string | string[]>; opt?: string[] }[] = [ // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 { comp: "HrTimeField", removed: /^\s*<input name="start" type="time" required className="input min-h-\[44px\]" data-testid="hr-settings-shift-start" \/>\s*$/, props: { name: '"start"', required: "", testId: '"hr-settings-shift-start"' } },
 { comp: "HrTimeField", removed: /^\s*<input name="end" type="time" required className="input min-h-\[44px\]" data-testid="hr-settings-shift-end" \/>\s*$/, props: { name: '"end"', required: "", testId: '"hr-settings-shift-end"' } },
 { comp: "HrDateField", removed: /^\s*<input name="date" type="date" required className="input min-h-\[44px\]" data-testid="hr-settings-holiday-date" \/>\s*$/, props: { name: '"date"', required: "", testId: '"hr-settings-holiday-date"' } },
 { comp: "HrYearField", removed: /^\s*<input name="year" type="number" min=\{2000\} max=\{2999\} defaultValue=\{year\} className="input min-h-\[44px\] w-28" data-testid="hr-settings-holiday-year" \/>\s*$/, props: { name: '"year"', testId: '"hr-settings-holiday-year"', defaultValue: ["{String(year)}", "{`${year}`}", "{year.toString()}"] }, opt: ["className", "label"] }, // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec F2-1 ▸ ruling: the holiday-year field (GET form of the holidays card) → HrYearField · same name + test id · the page's C.E. year as its default · nothing else (no required / min / max / other prop) ◂
];
export const A_SET_YEAR_LINE = 'const year = /^\\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : thisYear;', A_SET_YEAR_IDS = ["const", "year", "y", "yr", "n", "d", "sp", "Number", "test", "thisYear", "parseInt", "isInteger"]; // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G4 ◂
const A_SET_OPT = ["className", "label", "id"], A_SET_IMP = /from\s+["'](@\/lib\/ui\/date|@\/lib\/modules\/hr\/date-fields|@\/lib\/modules\/hr\/period-label|next-intl\/server)["']/;
const aSetN = (l: string) => aCode(l).replace(/\{\s*\}/g, "").replace(/\s+/g, " ").trim();
const aEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** one self-closing JSX element → tag + attributes (value text, "" for a bare attribute) · null when it is not exactly one element */
export function aJsxOne(code: string): { tag: string; attrs: Record<string, string> } | null { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 const m = /^<([A-Za-z]\w*)((?:\s+[\w-]+(?:=(?:"[^"]*"|\{(?:[^{}]|\{[^{}]*\})*\}))?)*)\s*\/>$/.exec(code.trim());
 if (!m) return null;
 const attrs: Record<string, string> = {};
 for (const a of m[2]!.matchAll(/([\w-]+)(?:=("[^"]*"|\{(?:[^{}]|\{[^{}]*\})*\}))?/g)) { if (a[1]! in attrs) return null; attrs[a[1]!] = a[2] ?? ""; }
 return { tag: m[1]!, attrs };
}
function aSetLineOk(was: string, now: string, loc: string): true | string {
 const w = aSetN(was), n = aSetN(now), L = `(?:${loc}|await getLocale\\(\\))`;
 if (!/formatThaiDate\(h\.date\)|year \+ 543/.test(w)) return `changes a line that is not a holiday-date / year line («${w.slice(0, 40)}»)`;
 const re = aEsc(w.replace(/formatThaiDate\(h\.date\)/g, "\u0001").replace(/year \+ 543/g, "\u0002")).replace(/\u0001/g, `(?:formatShortDate|dayLabel)\\(h\\.date, ?${L}\\)`).replace(/\u0002/g, `\\(?(?:${L} === "en" \\? year : year \\+ 543|${L} === "th" \\? year \\+ 543 : year)\\)?`);
 return new RegExp(`^${re}$`).test(n) || `«${n.slice(0, 60)}» is not the locale form of «${w.slice(0, 40)}»`;
}
export function aSettingsPageOk(hs: Hk[]): true | string { // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
 if (!hs.length) return "no hunk";
 const imp = (l: string) => /^\s*import\b/.test(l), locRe = /^const (\w+) = await getLocale\(\);?$/;
 const locs = hs.flatMap((h) => h.added.map(aSetN)).map((l) => locRe.exec(l)?.[1]).filter(Boolean) as string[];
 if (locs.length > 1) return "two locale lines";
 const loc = locs[0] ? aEsc(locs[0]) : "\u0000", used = new Set<number>(); let yearSeen = false; // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G4 ◂
 for (const [i, h] of hs.entries()) {
  if (!h.added.some((l) => A_MARK.test(l))) return `hunk ${i + 1} unmarked`;
  const other = h.added.flatMap(tagsOf).find((c) => c !== "A");
  if (other) return `hunk ${i + 1} claims lane ${other}`;
  const add = h.added.map(aSetN).filter(Boolean), rem = h.removed.map((l) => l.trim()).filter(Boolean);
  if ([...add, ...rem].some((l) => imp(l) && !A_SET_IMP.test(l))) return `hunk ${i + 1}: import of another module`;
  const a2 = add.filter((l) => !imp(l) && !locRe.test(l)), r2 = rem.filter((l) => !imp(l));
  if (!a2.length && !r2.length) continue;
  const k = r2.length === 1 ? A_SET_SWAPS.findIndex((x) => x.removed.test(r2[0]!)) : -1;
  if (k >= 0) {
   if (used.has(k)) return `hunk ${i + 1}: second swap of ${A_SET_SWAPS[k]!.props.testId}`;
   used.add(k);
   const el = aJsxOne(a2.join(" ")), sw = A_SET_SWAPS[k]!;
   if (!el || el.tag !== sw.comp) return `hunk ${i + 1}: added ≠ exactly one <${sw.comp} …/>`;
   const bad = [...Object.entries(sw.props).filter(([p, v]) => !(p in el.attrs) || ![v].flat().includes(el.attrs[p]!.replace(/\s+/g, ""))).map(([p]) => `prop ${p}`), ...Object.keys(el.attrs).filter((p) => !(p in sw.props) && !(sw.opt ?? A_SET_OPT).includes(p)).map((p) => `extra ${p}`)]; // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec F2-1 ▸ a prop may list its accepted spellings · a swap may narrow the optional props ◂
   if (bad.length) return `hunk ${i + 1}: ${bad.join(",")}`;
   continue;
  }
  if (r2.length === 1 && A_SET_YEAR_LINE === r2[0]) { // ORACLE-EDIT (HR VIS-5e · controller) 3 Dec G4 ▸ ruling: the page's own reading of ?year= may get a 2000–2999 bound that falls back to the current year — this one statement, in at most two lines, nothing else ◂
   if (yearSeen) return `hunk ${i + 1}: the year line changed twice`;
   yearSeen = true;
   const c = a2.join(" "), ids = c.match(/[A-Za-z_]\w*/g) ?? [], odd = ids.filter((x) => !A_SET_YEAR_IDS.includes(x));
   if (a2.length > 2 || !/(^|; ?)const year = [^;]+;?$/.test(c) || !/\b2000\b/.test(c) || !/\b2999\b/.test(c) || !/\bthisYear\b/.test(c) || odd.length || /[`{}\[\]]|=>|await/.test(c.replace(/\\d\{4\}/g, ""))) return `hunk ${i + 1}: year line is not «const year = <2000–2999 bound, else thisYear>»${odd.length ? ` (${odd[0]})` : ""}`;
   continue;
  }
  if (r2.some((l) => /type="(date|time|month|datetime-local)"/.test(l))) return `hunk ${i + 1}: native input changed but not a listed swap`;
  if (r2.length !== a2.length) return `hunk ${i + 1}: ${r2.length} removed vs ${a2.length} added code lines`;
  for (let j = 0; j < r2.length; j++) { const v = aSetLineOk(r2[j]!, a2[j]!, loc); if (v !== true) return `hunk ${i + 1}: ${v}`; }
 }
 return true;
}
VIS5E_ALLOW.A.files.push(A_SET); VIS5E_NARROW[A_SET] = aSettingsPageOk; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ settings page → lane A (two ruled kinds of hunk only) ◂
VIS5E_ALLOW.D.files.push(D_OPEN); for (const k of ["vis-5a S1", "h3.6 S1.6", "h3.9 S1.5"]) VIS5E_FROZEN_SRC[k]!.push(D_ACT, D_PAY, D_OPEN); /* lane-D action files are judged through vis5eOk (dFnsOk) by the older "unchanged since base" checks that freeze them */ VIS5E_NARROW[D_APPR] = (hs) => dSharedOk(D_APPR, hs); VIS5E_NARROW[D_OPEN_UI] = (hs) => dSharedOk(D_OPEN_UI, hs); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ lane D files · shared files police lane-D hunks ◂
/** per-file judges that need both sources (vis5eOk, after VIS5E_NARROW) ◂ */
export const VIS5E_NARROW_SRC: Record<string, (b: string, n: string, hs: HkP[]) => true | string> = Object.fromEntries(Object.keys(D_NAMED).map((f) => [f, (b: string, n: string, hs: HkP[]) => dFnsOk(f, b, n, hs)])); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ◂
VIS5E_ALLOW.C0.fresh.push("scripts/qc-hr-vis-5e-d-lib.mts", "scripts/qc-hr-vis-5e-aset-lib.mts"); VIS5E_OWN_ORACLES.push("scripts/qc-hr-vis-5e-d-lib.mts", "scripts/qc-hr-vis-5e-aset-lib.mts"); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ the lane-D lib + the settings-page addendum are the ticket's own oracle files ◂
// ═════════════ ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ end of the lane-D / settings hooks ◂ ═════════════
// ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ row 5: src/components/ui/ConfirmDialog.tsx (shared by every module) → lane C for EXACTLY one optional prop `cancelLabel` whose default is today's «ยกเลิก»: undoing the prop (type line · parameter · the label expression) must give the base file back (comments and white space aside) ⇒ every caller without the prop renders byte-identically ◂
export const C_DIALOG = "src/components/ui/ConfirmDialog.tsx"; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
export function cDialogOk(baseSrc: string, nowSrc: string, hs: Hk[]): true | string { // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
 if (!hs.length) return "no hunk";
 const i = hs.findIndex((h) => !h.added.some((l) => /HR VIS-5e\s*·\s*C\b[^\n]*◂/.test(l)));
 if (i >= 0) return `hunk ${i + 1} without "HR VIS-5e · C … ◂"`;
 const norm = (x: string) => aCode(x).replace(/\{\s*\}/g, " ").replace(/\s+/g, " ").trim(); // an emptied `{/* … */}` = nothing (the base file has no `{}`)
 let n = norm(nowSrc); const b = norm(baseSrc), once = (re: RegExp, to: string, what: string): string => { const c = (n.match(new RegExp(re.source, "g")) ?? []).length; if (c !== 1) return `${what} ×${c}`; n = n.replace(re, to); return ""; };
 const e = once(/ cancelLabel\?: string;/, "", "type line `cancelLabel?: string;`") || (/ cancelLabel = "ยกเลิก",/.test(n) ? once(/ cancelLabel = "ยกเลิก",/, "", "parameter") || once(/\{cancelLabel ?\}/, "ยกเลิก", "label {cancelLabel}") : once(/ cancelLabel,/, "", "parameter cancelLabel") || once(/\{cancelLabel \?\? "ยกเลิก" ?\}/, "ยกเลิก", "label {cancelLabel ?? «ยกเลิก»}"));
 return e || n === b || "something else in the shared dialog changed";
}
VIS5E_ALLOW.C.files.push(C_DIALOG); VIS5E_NARROW_SRC[C_DIALOG] = cDialogOk; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ (laneCFiles() leaves it out: its Thai default belongs to every module) ◂
/** ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ the ticket an inventory row belonged to before a VIS-5e `hiddenFor` correction (its note records «(was wo X)») — older suites that read `wo` see the row as theirs; every other row = its own wo ◂ */
export const vis5eWasWo = (r: { wo?: string; note?: string }): string => (r.wo === "VIS-5e" ? /ORACLE-EDIT \(HR VIS-5e[^()]*\)[^()]*\(was wo ([\w.-]+)\)/.exec(r.note ?? "")?.[1] : undefined) ?? r.wo ?? ""; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
VIS5E_ORACLE_EDITS.push("scripts/qc-hr-h3.1.mts", "scripts/qc-hr-h3.4-lib.mts"); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ S1.7 / S1.9 read vis5eWasWo (rows corrected 27 Nov + 2 Dec) ◂
VIS5E_ALLOW.C0.fresh.push("scripts/qc-hr-vis-5e-fix-lib.mts", "scripts/qc-hr-vis-5e-fix2-lib.mts" /* ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ▸ fix round 2 (F2-*) ◂ */, "scripts/qc-hr-vis-5e-fix3-lib.mts" /* ORACLE-EDIT (HR VIS-5e · controller) 3 Dec ▸ fix round 3 (F3-*) ◂ */); VIS5E_OWN_ORACLES.push("scripts/qc-hr-vis-5e-fix-lib.mts", "scripts/qc-hr-vis-5e-fix2-lib.mts", "scripts/qc-hr-vis-5e-fix3-lib.mts"); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ fix-round checks (F-*) ◂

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
/** ORACLE-EDIT (HR VIS-5e · controller) 26 Nov ▸ lane-B request R2: en «1 people» — for EXACTLY these keys an en-only value change is accepted when it only turns `{n} people` into an ICU plural (`{n, plural, one {# person} other {# people}}`, `=1` for `one` allowed, white space free) · th never (returns false for th) · every other placeholder and every other character kept (the new value with the plural put back to `{n} people` must equal the old value) · used by vis-5e C0-S5 · vis-5d I1 · vis-5-lib msgStatics (vis-5b S5 / vis-5c S5) ◂ */
// ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ fix round: the en-only ICU plural is allowed for EVERY existing key of the three lane blocks (A · B · C; not hr.leave/datefield, not hr.law/slip/settings …) — reversible: each plural put back to `{v} <other text>` must give the old value character for character · the one-form = the other-form with nouns made singular / the verb agreed, nothing else · + ONE re-worded en value (row 10): hr.people.search ◂
export const VIS5E_PLURAL_BLOCKS = (["A", "B", "C"] as Lane[]).flatMap((l) => VIS5E_ALLOW[l].blocks); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
export const VIS5E_EN_SHORT = { key: "hr.people.search", max: 22 }; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec row 10 ▸ at 1024/1280 the field shows ~22 characters ◂
const V5E_IRREG: Record<string, string> = { people: "person", need: "needs", are: "is", have: "has", were: "was", do: "does" }; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
const v5eOneWord = (w: string): string[] => (w in V5E_IRREG ? [V5E_IRREG[w]!] : [/ies$/.test(w) ? w.replace(/ies$/, "y") : "", /(ch|sh|ss|x)es$/.test(w) ? w.replace(/es$/, "") : "", /[^s]s$/.test(w) ? w.replace(/s$/, "") : ""].filter(Boolean)); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
/** `{v, plural, one|=1 {# a} other {# b}}` → `{v} b` when a is the singular of b · null = some plural is not of that shape ◂ */
export function vis5eUnplural(after: string): string | null { // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
 let bad = false, n = 0;
 const out = after.replace(/\{(\w+),\s*plural,\s*(?:one|=1)\s*\{([^{}]*)\}\s*other\s*\{([^{}]*)\}\s*\}/g, (_m, v: string, one: string, other: string) => {
  const a = one.trim().split(/ +/), b = other.trim().split(/ +/), diff = a.filter((w, i) => w !== b[i]).length; n++;
  if (a[0] !== "#" || b[0] !== "#" || a.length !== b.length || b.length < 2 || !diff || !a.every((w, i) => w === b[i] || v5eOneWord(b[i]!).includes(w)) || !/^#( [A-Za-z'-]+)+$/.test(other.trim())) bad = true;
  return `{${v}} ${b.slice(1).join(" ")}`;
 });
 return bad || !n || /,\s*plural\b|#/.test(out) ? null : out;
}
export function vis5eEnPluralOk(lc: string, key: string, before: unknown, after: unknown): boolean { // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ▸ (name kept — every older suite calls it) ◂
 if (lc !== "en" || typeof before !== "string" || typeof after !== "string" || before === after) return false;
 if (key === VIS5E_EN_SHORT.key) return after.trim() === after && after.length > 0 && after.length <= VIS5E_EN_SHORT.max && after.length < before.length && /^[\x20-\x7E·]+$/.test(after) && !/[{}<>]/.test(after);
 return VIS5E_PLURAL_BLOCKS.some((b) => key.startsWith(`hr.${b}.`)) && !/,\s*plural\b/.test(before) && vis5eUnplural(after) === before;
}
/** ORACLE-EDIT (HR VIS-5e · controller) 26 Nov R2 ▸ pure controls (qc-hr-vis-5e X-N11): returns the names of the cases that went the wrong way ◂ */
export function vis5eEnPluralControls(): string[] { // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov R2 ◂
 const P = "{n, plural, one {# person} other {# people}}", b = "Total {n} people", bad: string[] = [];
 const acc: [string, boolean][] = [["exact", vis5eEnPluralOk("en", "hr.run2.totalsRow", b, `Total ${P}`)], ["eq1", vis5eEnPluralOk("en", "hr.run2.totalsRow", b, "Total {n, plural, =1 {# person} other {# people}}")], ["twoPlaceholders", vis5eEnPluralOk("en", "hr.bank.tile", "Transfer {n} people · ฿{amount}", `Transfer ${P} · ฿{amount}`)]];
 const ref: [string, boolean][] = [["th", vis5eEnPluralOk("th", "hr.run2.totalsRow", b, `Total ${P}`)], ["unlistedKey", vis5eEnPluralOk("en", "pos.report.title" /* ORACLE-EDIT (HR VIS-5e · controller) 2 Dec: was hr.run2.title (lane block — allowed now) ◂ */, b, `Total ${P}`)], ["placeholderDropped", vis5eEnPluralOk("en", "hr.bank.tile", "Transfer {n} people · ฿{amount}", `Transfer ${P}`)],
  ["otherWordChanged", vis5eEnPluralOk("en", "hr.run2.totalsRow", b, `Sum ${P}`)], ["noPlural", vis5eEnPluralOk("en", "hr.run2.totalsRow", b, "Total {n} persons")], ["wrongVar", vis5eEnPluralOk("en", "hr.run2.totalsRow", b, "Total {x, plural, one {# person} other {# people}}")], ["newKey", vis5eEnPluralOk("en", "hr.run2.totalsRow", undefined, `Total ${P}`)], ["otherForm", vis5eEnPluralOk("en", "hr.run2.totalsRow", b, "Total {n, plural, one {# guy} other {# people}}")],
  ["blockLeave", vis5eEnPluralOk("en", "hr.leave.days", "{n} days", "{n, plural, one {# day} other {# days}}")], ["blockSlip", vis5eEnPluralOk("en", "hr.slip.qtyDays", "{n} days", "{n, plural, one {# day} other {# days}}")], ["blockPrefix", vis5eEnPluralOk("en", "hr.hubs.x", "{n} days", "{n, plural, one {# day} other {# days}}")], ["sameForms", vis5eEnPluralOk("en", "hr.hub.x", "{n} days", "{n, plural, one {# days} other {# days}}")], ["extraWord", vis5eEnPluralOk("en", "hr.hub.x", "{n} days", "{n, plural, one {# full day} other {# full days}}")],
  ["oneDropsWord", vis5eEnPluralOk("en", "hr.hub.x", "{n} days overdue", "{n, plural, one {# day} other {# days overdue}}")], ["noCount", vis5eEnPluralOk("en", "hr.hub.x", "{n} days", "{n, plural, one {a day} other {# days}}")], ["tailReworded", vis5eEnPluralOk("en", "hr.hub.x", "late {n} times", "was late {n, plural, one {# time} other {# times}}")], ["varSwapped", vis5eEnPluralOk("en", "hr.we.late", "{n} times · {min} min", "{min, plural, one {# time} other {# times}} · {n} min")], ["zeroBranch", vis5eEnPluralOk("en", "hr.hub.x", "{n} days", "{n, plural, =0 {none} one {# day} other {# days}}")],
  ["thPlural", vis5eEnPluralOk("th", "hr.hub.x", "{n} วัน", "{n, plural, one {# วัน} other {# วัน}}")], ["searchTh", vis5eEnPluralOk("th", "hr.people.search", "Search name · code · phone", "Name · code · phone")], ["searchLong", vis5eEnPluralOk("en", "hr.people.search", "Search name · code · phone", "Search name, code, phone")], ["searchThai", vis5eEnPluralOk("en", "hr.people.search", "Search name · code · phone", "ค้นชื่อ")], ["searchEmpty", vis5eEnPluralOk("en", "hr.people.search", "Search name · code · phone", "")], ["otherShort", vis5eEnPluralOk("en", "hr.people.searchGo", "Search", "Go")]]; // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
 const D1 = "{n, plural, one {# day} other {# days}}"; acc.push(["days", vis5eEnPluralOk("en", "hr.attendance.sum.days", "{n} days", D1)], ["twoVars", vis5eEnPluralOk("en", "hr.we.built", "{n} days changed · {review} days need review", "{n, plural, one {# day changed} other {# days changed}} · {review, plural, =1 {# day needs review} other {# days need review}}")], ["mixed", vis5eEnPluralOk("en", "hr.hub.month.talkLine", "late {n} times, {min} min in total", "late {n, plural, one {# time} other {# times}}, {min} min in total")],
  ["ies", vis5eEnPluralOk("en", "hr.bank.x", "{n} branches · {k} entries", "{n, plural, one {# branch} other {# branches}} · {k, plural, one {# entry} other {# entries}}")], ["hyphen", vis5eEnPluralOk("en", "hr.correction.repeat", "{n} time-fix requests this month", "{n, plural, one {# time-fix request this month} other {# time-fix requests this month}}")], ["search", vis5eEnPluralOk("en", "hr.people.search", "Search name · code · phone", "Name · code · phone")]); // ORACLE-EDIT (HR VIS-5e · controller) 2 Dec ◂
 for (const [n, ok] of acc) if (!ok) bad.push(`refused:${n}`);
 for (const [n, ok] of ref) if (ok) bad.push(`accepted:${n}`);
 return bad;
}
/** git-backed: true | reason */
export function vis5eOk(base: string, f: string): true | string {
 const b = atBase(base, f), isNew = b === null; /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
 const tv5 = tv2IsSrc(f), hA5 = (): Hk[] => (tv5 ? tv2ParseU0(tv2DiffView(base, f)) : tv2RestHunks(f, hunksAt(base, f))), hP5 = (): HkP[] => (tv5 ? hunksTextPos(tv2DiffView(base, f)) : tv2RestHunks(f, hunksPos(base, f))); /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
 if (tv5 && tv2LostAt(base, f).length) return "a TENANT-V2 line of the base was removed"; /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ a set line of the base may not disappear behind the view (tv2LostAt) ◂ */
 if (isMsg(f)) { const ks = vis5eKeys(base, f), sj = (x: string | null): Record<string, unknown> => { try { return flatJ(JSON.parse(x || "{}")); } catch { return {}; } }, a5 = sj(b), n5 = sj(rd(f)), rest = ks.filter((k) => !vis5eEnPluralOk(f === EN ? "en" : "th", k.key, a5[k.key], n5[k.key])); return ks.length > 0 && !rest.length ? true : vis5eJudge({ file: f, isNew, keys: rest }); } // ORACLE-EDIT (HR VIS-5e · controller) 26 Nov R2: + the en-only ICU plural of `{n} people` on the 12 ruled keys (vis5eEnPluralOk) ◂ /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
 if (f === INV) {
  const rows = (s: string | null) => { try { return (JSON.parse(s ?? "{}").rows ?? []) as { page: string; testid: string; wo?: string }[]; } catch { return []; } };
  const was = rows(b), now = rows(rd(f)), key = (r: { page: string; testid: string }) => `${r.page}\u0000${r.testid}`, wasM = new Map(was.map((r) => [key(r), JSON.stringify(r)])), nowK = new Set(now.map(key));
  return vis5eJudge({ file: f, isNew, rows: { added: now.filter((r) => wasM.get(key(r)) !== JSON.stringify(r)), gone: was.filter((r) => !nowK.has(key(r))).length } });
 }
 const v5 = vis5eJudge({ file: f, isNew, head3: isNew ? rd(f).split("\n").slice(0, 3).join("\n") : undefined, hunks: isNew ? undefined : hA5() }); // HR VIS-5e · A ◂ mop-up 21 Nov: + per-file narrow judge (next line) /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
 if (v5 !== true || isNew) return v5; // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ same result as before for every file without a narrow rule ◂
 const n1 = VIS5E_NARROW[f] ? VIS5E_NARROW[f]!(hA5()) : true; // HR VIS-5e · A ◂ mop-up 21 Nov: a file with a narrow rule (settings/law/page.tsx) passes only the ruled change /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
 return n1 !== true || !VIS5E_NARROW_SRC[f] ? n1 : VIS5E_NARROW_SRC[f]!(tv5 ? tv2View(f, b ?? "") : b ?? "", tv5 ? tv2NowView(f) : rd(f), hP5()); // ORACLE-EDIT (HR VIS-5e · controller) 27 Nov ▸ lane-D action files: only the named functions may differ (dFnsOk) ◂ /* ORACLE-EDIT (HR TENANT-V2 · controller) 3 Dec ▸ TENANT-V2 change set (qc-hr-tenant-v2-set) ◂ */
}
export const vis5eAccepts = (base: string, f: string) => vis5eOk(base, f) === true;
export { H, PG, TH, EN, INV, git, gitOk, LANE_TAG, isMsg, hunksAt, atBase, flatJ }; // HR VIS-5e ▸ merge 26 Nov (split): file-private helpers of the core, read by the per-lane lib files ◂
