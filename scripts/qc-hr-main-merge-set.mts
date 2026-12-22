// qc-hr-main-merge-set.mts — the "main-merge port set" predicate (ticket MAIN-MERGE Step B · controller ruling R5, 4 Dec 2026) · ⚠️ ORACLE-EDIT only
//   No DB, no suite import — node built-ins + git only. Composed into the seam the older file/hunk judges already call (qc-hr-tenant-v2-set: tv2View / tv2Only / tv2Accepts …).
//   The set, all of it independent of a moving merge-base:
//   (a) PORT lines — in hr/actions.ts and hr/payroll-actions.ts: ADD-ONLY lines that each carry "HR HF-TENANT ▸ merge port" and "◂" (taken out of both texts = "view");
//   (b) MAIN'S FILES — a file whose working text is byte-equal to its blob at the pinned merge parent origin/main 58c828d82 (or absent on both = main's deletion);
//   (c) RESOLVED files — the 16 files the merge commit e0de81e77 left different from BOTH parents (3 conflict files resolved as both sides + 13 auto-merges),
//       accepted only byte-equal to their blob at that pinned merge commit;
//   (d) the two already-applied migration files edited by item 4, by sha256[:16] of the working text;
//   (e) this ticket's oracle files by name · older oracle files edited for it when every added line of every hunk carries "ORACLE-EDIT (HR MAIN-MERGE".
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const H = "src/lib/modules/hr/";
export const MM_MARK = "HR HF-TENANT ▸ merge port", MM_END = "◂", MM_OE = "ORACLE-EDIT (HR MAIN-MERGE";
/** pinned commits: origin/main as merged · the merge commit · its first parent (session/hr before the merge) · the builder's head */
export const MM_MAIN = "58c828d82aee6c342827bc3d2abc3c602c1a1981", MM_MERGE = "e0de81e7715c", MM_OURS = "222b68013793", MM_BUILD_HEAD = "e78c795e8";
export const MM_MAIN2 = "cdaa9b39f2a2dbafb029cd67cb14f4d6f2d34062", MM_MERGE2 = "9abc83a9768917f5d48c72a44c355c19a7d35192", MM_MAINS: readonly string[] = [MM_MAIN, MM_MAIN2, "e07c29af63856468c65c6643e171490fab6a3187", "490e96ab1c165b3b3b89c850d3491944fc72412a" /* ORACLE-EDIT (TAXOPT-REVIEW 16 · controller) ▸ fourth pin = TAXOPT's final source (wip/acc-tax-options) — an approved change pinned the POST3 way instead of retiring h3.6 S1.6 / vis-5a S3 (§H.1): a file byte-equal to its blob there is accepted, any later edit is judged again ◂ */, "f564c83161805ae9ce598d3c66e041903f4764f1" /* ORACLE-EDIT (TAXOPT2 · controller) ▸ fifth pin = origin/main f564c8316 "mcp: extract shared MCP protocol layer" (another lane) — scoped to the files it changed (MM_PIN_SCOPE) so h3.6 S1.6 keeps judging account/** ◂ */, "2011690d55a2c016fa5b57c66c8e4b5a1c6b4c55" /* ORACLE-EDIT (TAXOPT2) ▸ origin/main 2011690d5 "mcp: add platform Leka MCP endpoint" (another lane) changed src/lib/core/scope.ts (h3.9 S1.10 unmarked hunk) — scoped to its own files ◂ */, "d610dc8aadb75366ac694d879266456f7b747d94" /* ORACLE-EDIT (INTEGRATION 2) ▸ sixth pin moved from b7e26313c to d610dc8aa = wip/acc-tax-options-2 after merging origin/main fd130d54c (AI-COVERAGE release + Leka MCP OAuth c29c13fdf): h3.6 S1.6 was red on src/lib/modules/account/mcp-pending.ts and h3.9 S1.10 on src/lib/core/scope.ts — both main's files, byte-equal to origin/main fd130d54c · still one pin, same scope base 93133f7fb · ORACLE-EDIT (INTEGRATION · TAXOPT2 × AI-COVERAGE) ▸ history: 0c05b2383 (TAXOPT2 final source) → b7e26313c = the merge of wip/ai-coverage 143c6dac5 (which contains origin/main cbe1712ab) into wip/acc-tax-options-2 — one pin for both rounds instead of two side by side (h3.6 S1.6 was red on the AI-COVERAGE account files: assistant-coverage.ts, ops/ai-coverage.ts, registry.ts, etax-pdf.ts, print-log.ts) · ORACLE-EDIT (TAXOPT2 REVIEW-FIX) ▸ history: 6adbbb349 (TAXOPT2 before the review-fix round) → 0c05b2383 → this — same scope base 93133f7fb (files changed since then by TAXOPT2, AI-COVERAGE and origin/main up to cbe1712ab) · the superseded pin is RETIRED here, not kept beside the new one, so a revert of e.g. account/index.ts to the pre-fix blob is judged again · any later edit is judged again ◂ */]; // NOTE (TAXOPT2 review N9): every pin kept in MM_MAINS makes one more historical byte-state of its files acceptable (a file reverted to an older pinned blob passes) ⇒ when origin/main is next re-pinned after these branches merge, retire the superseded pins (490e96ab1 · f564c8316 · 2011690d5 · this one) in favour of the single new origin/main pin // ORACLE-EDIT (audit 1214 POST3 · owner order 19 Dec) ▸ + the audited accounting release as live on origin/main (e07c29af6 = d5d44ae11 + POST/POST2) — an approved outside change, re-pinned the MAIN-MERGE-2 way: a file byte-equal to its blob there is main's own (h3.6 S1.6 account/** · VIS-5e companions); any later edit of such a file is judged again ◂ // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ▸ second merge of origin/main (home-page hotfix + HOME-SALES): both merged origin/main commits are pinned by full sha — no merge-base is read ◂
export const MM_PORT: readonly string[] = [`${H}actions.ts`, `${H}payroll-actions.ts`];
/** differs from both parents at the merge commit (git: diff ^1 ∩ diff ^2), minus the two port files */
export const MM_RESOLVED: readonly string[] = [
  "docs/api/ACCOUNT-API.md", "scripts/crm-cron.mts", "scripts/fitness.mts", "scripts/gen-account-api-docs.mts", "src/app/app/layout.tsx", "src/app/developers/page.tsx",
  "src/components/account-v2/ConnectionsPanel.tsx", "src/lib/ai/plans.ts", "src/lib/ai/proposals.ts", "src/lib/ai/skills.ts", "src/lib/ai/tool-access.ts", "src/lib/ai/tools.ts",
  "src/lib/core/scope.ts", "src/lib/env.ts", "src/lib/modules/account/connections.ts", "src/lib/staff/service.ts",
];
/** item 4: the two edited applied migration files → sha256[:16] after the edit (before: b93df1f99b39d1d8 · 95fb5ad171abc2e3) */
export const MM_MIG: Readonly<Record<string, string>> = {
  "prisma/migrations/20261202000000_hr_payroll_run_live_unique/migration.sql": "afa054a84bc60e17",
  "prisma/migrations/20270112000000_hr_tenant_scoped_unique_keys/migration.sql": "d93dd4f6a52e73d9",
};
export const MM_ORACLES: readonly string[] = ["scripts/qc-hr-main-merge.mts", "scripts/qc-hr-main-merge-lib.mts", "scripts/qc-hr-main-merge-set.mts", "scripts/qc-hr-retired.mts"];
/** older oracle files that carry an ORACLE-EDIT of this ticket (every added line marked) — filled as they are edited */
export const MM_EDITED: readonly string[] = ["tenant-v2-set", "priv-3", "h3.9", "h4.2-lib", "h4.3-lib", "set-1", "vis-5a", "vis-5d", "vis-5-lib", "vis-5e-b-lib"].map((x) => `scripts/qc-hr-${x}.mts`);

export const mmMarked = (line: string) => line.includes(MM_MARK) && line.includes(MM_END);
export const mmIsPort = (f: string) => MM_PORT.includes(f);
/** text with the port lines taken out (other files: unchanged) */
export const mmView = (f: string, text: string | null | undefined): string => (mmIsPort(f) ? (text ?? "").split("\n").filter((l) => !mmMarked(l)).join("\n") : text ?? "");
/** port lines of the base text that the new text no longer has (add-only: a port line may not disappear unseen) */
export function mmLost(f: string, baseText: string | null | undefined, nowText: string): string[] {
  if (!mmIsPort(f)) return [];
  const left = nowText.split("\n").filter(mmMarked), out: string[] = [];
  let i = 0;
  for (const l of (baseText ?? "").split("\n").filter(mmMarked)) { const j = left.indexOf(l, i); if (j < 0) out.push(l.trim().slice(0, 80)); else i = j + 1; }
  return out;
}
export const mmOracleEditHunkOk = (h: { added: string[]; removed: string[] }) => h.added.length > 0 && h.added.every((l) => l.includes(MM_OE));

// ── git-backed ──
const git = (a: string[]): string | null => { try { return execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
const nowText = (f: string): string | null => (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), "utf8") : null);
const at = (rev: string, f: string) => git(["show", `${rev}:${f}`]);
export const mmSha16 = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
/** the one path origin/main deleted since the merge-base 4d6ef6ee7 (git diff --diff-filter=D) — a path absent on both sides is main's deletion only when it is listed here */
export const MM_MAIN_DELETED: readonly string[] = ["apps/mobile/app/(app)/secretary/staff/invite.tsx"];
/** (b) text-level: main's file = byte-equal to main's blob · both absent = main's deletion, only for a listed path (a V2 file deleted later is NOT main's) */
export const mmMainTexts = (mainText: string | null, now: string | null, f = "") => (mainText === null ? now === null && MM_MAIN_DELETED.includes(f) : mainText === now);
/** ORACLE-EDIT (TAXOPT-REVIEW 16 · controller) ▸ a pin that is not an origin/main release is SCOPED: it accepts only the files that pinned work changed vs its own base (git diff --name-only base..pin) — never the rest of the tree ◂ */
export const MM_PIN_SCOPE: Readonly<Record<string, string>> = { "490e96ab1c165b3b3b89c850d3491944fc72412a": "df2d639057cb3b18406dd93b050db30c18d1ccc7", "f564c83161805ae9ce598d3c66e041903f4764f1": "2b44a29167f64f30c7d256a7f8cb2fafe8a23d23", "2011690d55a2c016fa5b57c66c8e4b5a1c6b4c55": "f564c83161805ae9ce598d3c66e041903f4764f1", "d610dc8aadb75366ac694d879266456f7b747d94": "93133f7fbd9a10980ec8aafeab9d834b6a2de180" /* ORACLE-EDIT (TAXOPT2 REVIEW-FIX) ▸ re-pinned from 6adbbb349 ◂ */ }; // ORACLE-EDIT (TAXOPT2 · controller) ▸ + the two scoped pins ◂
const mmScopeCache = new Map<string, Set<string>>();
const mmPinCovers = (rev: string, f: string): boolean => {
  const base = MM_PIN_SCOPE[rev];
  if (!base) return true;
  let set = mmScopeCache.get(rev);
  if (!set) {
    try { set = new Set(execFileSync("git", ["diff", "--name-only", base, rev], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\n").filter(Boolean)); } catch { set = new Set(); }
    mmScopeCache.set(rev, set);
  }
  return set.has(f);
};
export const mmMainEither = (f: string, now: string | null) => MM_MAINS.some((rev) => mmPinCovers(rev, f) && mmMainTexts(at(rev, f), now, f)); // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ▸ (b) main's file = byte-equal to its blob at EITHER merged origin/main commit (58c828d82 · cdaa9b39f) ◂
export const mmIsMainFile = (f: string) => !mmIsPort(f) && !(f in MM_MIG) && mmMainEither(f, nowText(f)); // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ▸ was: MM_MAIN only ◂
/** (c) */
export const mmIsResolved = (f: string) => MM_RESOLVED.includes(f) && nowText(f) !== null && nowText(f) === at(MM_MERGE, f);
/** (d) */
export const mmIsMigration = (f: string) => f in MM_MIG && nowText(f) !== null && mmSha16(nowText(f)!) === MM_MIG[f];
/** (e) */
export const mmIsOracle = (f: string) => MM_ORACLES.includes(f);
/** file-level acceptance for "changed files" judges — (b) ∨ (c) ∨ (d) ∨ (e by name); port files and edited oracles are judged on views / hunks by the caller */
export const mmFileAccepts = (f: string) => mmIsOracle(f) || mmIsMigration(f) || mmIsResolved(f) || mmIsMainFile(f);
/** a `changedVsBase` answer ("unchanged" | "changed: a,b" | other) with the accepted files taken out */
export const mmRest = (list: string): string => { if (!list.startsWith("changed: ")) return list; const left = list.slice(9).split(",").filter((f) => !mmFileAccepts(f)); return left.length ? `changed: ${left.join(",")}` : "unchanged"; };
/** why a file is accepted (for notes / detail strings) */
export const mmWhy = (f: string) => (mmIsOracle(f) ? "oracle" : mmIsMigration(f) ? "item-4 migration" : mmIsResolved(f) ? "resolved at the merge" : mmIsMainFile(f) ? "main's file" : "");

// ── negative controls (pure / on pinned git objects — run by qc-hr-main-merge check P1) ──
export function mmControls(): { accepted: string[]; refused: string[]; problems: string[] } {
  const accepted: string[] = [], refused: string[] = [], problems: string[] = [];
  const say = (ok: boolean, good: boolean, what: string) => (ok === good ? (good ? accepted : refused) : problems).push(`${what}${ok === good ? "" : good ? " REFUSED" : " ACCEPTED"}`);
  const M = ` // ${MM_MARK} — control ${MM_END}`;
  for (const f of MM_PORT) {
    const b = at(MM_OURS, f), n = at(MM_BUILD_HEAD, f), nm = f.split("/").pop()!;
    if (b === null || n === null) { problems.push(`${nm}: missing at a pin`); continue; }
    const only = (x: string) => mmView(f, x) === mmView(f, b) && mmLost(f, b, x).length === 0 && x !== b;
    say(only(n), true, `${nm}: builder's text = first parent + ${n.split("\n").filter(mmMarked).length} port line(s)`);
    const ls = n.split("\n"), mid = Math.floor(ls.length / 2), k = ls.findIndex(mmMarked);
    say(only([...ls.slice(0, mid), "const mmControl = 1;", ...ls.slice(mid)].join("\n")), false, `${nm}: unmarked added line`);
    say(only([...ls.slice(0, mid), `${ls[mid]}${M}`, ...ls.slice(mid + 1)].join("\n")), false, `${nm}: marked line replacing a line (changed line)`);
    say(only([...ls.slice(0, mid), ...ls.slice(mid + 1)].join("\n")), false, `${nm}: deleted line`);
    const gone = [...ls.slice(0, k), ...ls.slice(k + 1)].join("\n");
    say(mmLost(f, n, gone).length === 0, false, `${nm}: port line of the base removed again`);
  }
  // (b) main's files — on texts
  const sample = "src/lib/modules/calendar/agenda.ts", mainT = at(MM_MAIN, sample);
  say(mainT !== null && mmMainTexts(mainT, mainT), true, "main file: byte-equal to origin/main");
  say(mmMainTexts(mainT, `${mainT ?? ""}\n// touched after the merge\n`), false, "main file altered after the merge");
  say(mmMainTexts(at(MM_MAIN, "src/lib/modules/hr/zz-sneak.ts"), "export const x = 1;\n"), false, "non-main new file sneaking in");
  say(mmMainTexts(at(MM_MAIN, `${H}lifecycle.ts`), `${at(MM_BUILD_HEAD, `${H}lifecycle.ts`) ?? ""}`), false, "V2-only file passed off as main's");
  say(mmMainTexts(null, null, MM_MAIN_DELETED[0]), true, "main's deletion: the listed path, absent on both sides");
  say(mmMainTexts(at(MM_MAIN, `${H}lifecycle.ts`), null, `${H}lifecycle.ts`), false, "V2-only file deleted later passed off as main's deletion");
  say(at(MM_MAIN, MM_MAIN_DELETED[0]!) === null && at(MM_OURS, MM_MAIN_DELETED[0]!) !== null, true, "the listed deletion: on the first parent, not on origin/main");
  { const f2 = "src/app/app/page.tsx", g2 = "scripts/qc-home-sales.mts", b2 = "src/lib/modules/approval/service.ts", t1 = at(MM_MAIN, f2), t2 = at(MM_MAIN2, f2), n2 = at(MM_MAIN2, g2); // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ◂
    say(MM_MAINS.length >= 2 && MM_MAINS[0] === MM_MAIN && MM_MAINS[1] === MM_MAIN2 && MM_MAINS.every((r) => /^[0-9a-f]{40}$/.test(r)) && t1 !== null && t2 !== null && t1 !== t2, true, "main-2: two full-sha pins · the sample is a file origin/main changed between them"); /* ORACLE-EDIT (audit 1214 POST3): was MM_MAINS.length === 2 — a third pin (the audited release) follows the first two ◂ */ // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ◂
    say(t2 !== null && mmMainEither(f2, t2), true, "main-2 file: byte-equal to origin/main cdaa9b39f"); // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ◂
    say(t1 !== null && mmMainEither(f2, t1), true, "main-2 file: byte-equal to origin/main 58c828d82 (either commit)"); // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ◂
    say(mmMainEither(f2, `${t2 ?? ""}\n// touched after the merge\n`), false, "main-2 file altered after the second merge"); // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ◂
    say(at(MM_MAIN, g2) === null && n2 !== null && mmMainEither(g2, n2), true, "main-2 new file: byte-equal to origin/main cdaa9b39f"); // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ◂
    say(mmMainEither(g2, `${n2 ?? ""}\n// touched after the merge\n`), false, "main-2 new file altered after the second merge"); // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ◂
    say(mmMainEither(b2, at(MM_MERGE2, b2)), false, "file with V2 hunks + main-2 hunks at the second merge commit passed off as main's"); }
  // ORACLE-EDIT (audit 1214 POST3) ▸ third pin = the audited accounting release on origin/main (e07c29af6): a file it changed (src/lib/ui/date.ts, c1ad8526a) is main's own only byte-equal to that blob ◂
  { const f3 = "src/lib/ui/date.ts", r3 = MM_MAINS[2] ?? "", t3 = r3 ? at(r3, f3) : null;
    say(/^[0-9a-f]{40}$/.test(r3) && t3 !== null && t3 !== at(MM_MAIN2, f3) && mmMainEither(f3, t3), true, "main-3 (audit 1214 release): changed file byte-equal to the pinned release");
    say(mmMainEither(f3, `${t3 ?? ""}\n// touched after the release\n`), false, "main-3 file altered after the release"); }
  { const f4 = "src/lib/modules/hr/payroll-pay-year-actions.ts", r4 = MM_MAINS[3] ?? "", t4 = r4 ? at(r4, f4) : null; // ORACLE-EDIT (TAXOPT-REVIEW 16 · controller) ◂
    say(/^[0-9a-f]{40}$/.test(r4) && t4 !== null && at(MM_MAINS[2]!, f4) === null && mmMainEither(f4, t4), true, "main-4 (TAXOPT): a file new in the pinned source, byte-equal to it"); // ORACLE-EDIT (TAXOPT-REVIEW 16 · controller) ◂
    say(mmMainEither(f4, `${t4 ?? ""}\n// touched after the pin\n`), false, "main-4 file altered after the pin"); }
  { const u4 = "scripts/qc-hr-h4.8.mts", r4 = MM_MAINS[3] ?? "", tu = r4 ? at(r4, u4) : null; // ORACLE-EDIT (TAXOPT-REVIEW 16 · controller) ▸ scoped pin control ◂
    say(tu !== null && !MM_MAINS.slice(0, 3).some((r) => at(r, u4) === tu) && mmMainEither(u4, tu), false, "main-4 is scoped: a file TAXOPT did not change, byte-equal at the pin, is not accepted through it"); } // ORACLE-EDIT (TAXOPT-REVIEW 16 · controller) ◂ // ORACLE-EDIT (HR MAIN-MERGE-2 · controller) 8 Dec ◂
  // (c) resolved
  for (const f of MM_RESOLVED) { const m = at(MM_MERGE, f), a = at(MM_OURS, f), b = at(MM_MAIN, f); if (m === null || m === a || m === b) problems.push(`${f}: not a both-sided file at the merge commit`); }
  say(MM_RESOLVED.length === 16, true, "resolved list = the 16 files differing from both parents");
  say(MM_RESOLVED.includes("src/lib/modules/hr/service.ts"), false, "a file outside the resolved list");
  { const f = "src/app/app/layout.tsx", m = at(MM_MERGE, f) ?? ""; say(`${m}\n// later edit\n` === m, false, "resolved file altered after the merge"); }
  // (d) migrations
  for (const [f, want] of Object.entries(MM_MIG)) { const n = at(MM_BUILD_HEAD, f) ?? ""; say(mmSha16(n) === want, true, `${f.split("/")[2]!.slice(0, 14)}: item-4 text`); say(mmSha16(`${n}\n-- x\n`) === want, false, `${f.split("/")[2]!.slice(0, 14)}: edited again`); say(mmSha16(at(MM_OURS, f) ?? "") === want, false, `${f.split("/")[2]!.slice(0, 14)}: text before item 4`); }
  // (e) oracles
  say(MM_ORACLES.includes("scripts/qc-hr-main-merge-x.mts"), false, "unlisted oracle file");
  say(mmOracleEditHunkOk({ added: ["const x = 1;"], removed: [] }), false, "older oracle: unmarked hunk");
  say(mmOracleEditHunkOk({ added: [`a // ${MM_OE} · controller) ◂`, "b"], removed: [] }), false, "older oracle: hunk with one unmarked added line");
  say(mmOracleEditHunkOk({ added: [], removed: ["x"] }), false, "older oracle: pure deletion");
  return { accepted, refused, problems };
}
