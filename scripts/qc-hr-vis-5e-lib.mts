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
/** older oracles the controller edits for VIS-5e (every hunk "ORACLE-EDIT (HR VIS-5e … ◂") */
export const VIS5E_ORACLE_EDITS = ["priv-2", "h4.3-lib", "vis-5a", "vis-5-lib", "vis-5c", "leave-3", "vis-5d" /* ORACLE-EDIT (HR VIS-5e · controller) 20 Nov integration: + qc-hr-vis-5d (arrived with session/hr) ◂ */].map((x) => `scripts/qc-hr-${x}.mts`);
/** the ticket's own oracle files (lane C0 fresh · later lanes add marked sections) */
export const VIS5E_OWN_ORACLES = ["scripts/qc-hr-vis-5e.mts", "scripts/qc-hr-vis-5e-lib.mts"];
export const LANES = Object.keys(VIS5E_ALLOW) as Lane[];
export const laneOf = (f: string): Lane | null => LANES.find((l) => VIS5E_ALLOW[l].files.includes(f) || VIS5E_ALLOW[l].fresh.includes(f) || (VIS5E_ALLOW[l].data ?? []).includes(f) || !!VIS5E_ALLOW[l].pattern?.test(f)) ?? null;
const LANE_TAG = /HR VIS-5e(?:\s*·\s*|\s+)(?:lane\s+)?(C0|A|B|C|D|T)\b/;
const isMsg = (f: string) => f === TH || f === EN;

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
