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
 C: { files: [...["attendance-ui", "correction-ui", "roster-ui", "ot-ui", "self-ui", "KioskClock", "MobileClock", "EmployeeProfileForm", "people-ui", "line-ui"].map((x) => `${H}${x}.tsx`), `${H}people-rules.ts`], pattern: /^src\/app\/app\/me\/hr\/.+\.tsx$/, fresh: [], blocks: ["attendance", "correction", "roster", "ot", "self", "kiosk", "people"] },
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
 return vis5eJudge({ file: f, isNew, head3: isNew ? rd(f).split("\n").slice(0, 3).join("\n") : undefined, hunks: isNew ? undefined : hunksAt(base, f) });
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
