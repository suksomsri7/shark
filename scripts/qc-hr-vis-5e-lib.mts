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
/** older oracles the controller edits for VIS-5e (every hunk "ORACLE-EDIT (HR VIS-5e … ◂") */
export const VIS5E_ORACLE_EDITS = ["priv-2", "h4.3-lib", "vis-5a", "vis-5-lib", "vis-5c", "leave-3", "vis-5d" /* ORACLE-EDIT (HR VIS-5e · controller) 20 Nov integration: + qc-hr-vis-5d (arrived with session/hr) ◂ */].map((x) => `scripts/qc-hr-${x}.mts`);
/** the ticket's own oracle files (lane C0 fresh · later lanes add marked sections) */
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
