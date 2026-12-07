// qc-hr-tenant-v2-set.mts — the "TENANT-V2 change set" predicate shared by the older file/hunk judges (controller ruling 3 Dec 2026, "Rulings after the builder")
//   ⚠️ ORACLE-EDIT only. No DB, no suite import — node built-ins + git only, so every judge file can import it.
//   The set = (a) the ticket's own oracle files, by name · (b) in the five action files: ADD-ONLY lines that each carry "HR TENANT-V2" and "◂" ·
//   (c) in service.ts: exactly `const CANCEL_NOT_FOUND = "…"` → `export const CANCEL_NOT_FOUND = "…"` with the string unchanged ·
//   (d) the older oracle files edited for this ruling, when every hunk's added lines all carry "ORACLE-EDIT (HR TENANT-V2".
//   Independent of the merge-base: the predicate compares two TEXTS after taking the set out of both ("view"), so it gives the same answer against a
//   moving merge-base, a pinned ticket base, and after the merge (when the base already contains the set).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MM_EDITED, mmIsPort, mmMarked, mmView, mmLost, mmOracleEditHunkOk, mmFileAccepts } from "./qc-hr-main-merge-set.mjs"; // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂

const ROOT = process.cwd();
const H = "src/lib/modules/hr/";
export const TV2_MARK = "HR TENANT-V2", TV2_END = "◂", TV2_OE = "ORACLE-EDIT (HR TENANT-V2";
export const TV2_ORACLES: readonly string[] = ["scripts/qc-hr-tenant-v2.mts", "scripts/qc-hr-tenant-v2-lib.mts", "scripts/qc-hr-tenant-v2-set.mts"];
export const TV2_ACTIONS: readonly string[] = ["actions.ts", "ot-actions.ts", "lifecycle-actions.ts", "line-actions.ts", "swap-actions.ts"].map((x) => `${H}${x}`);
export const TV2_SERVICE = `${H}service.ts`;
export const TV2_SRC: readonly string[] = [...TV2_ACTIONS, TV2_SERVICE];
/** older oracle files that carry an ORACLE-EDIT for this ruling (every hunk marked — tv2OracleEditOk) */
export const TV2_EDITED: readonly string[] = ["vis-5e", "vis-5e-lib", "vis-5e-d-lib", "vis-5a", "vis-5d", "priv-2", "leave-3", "preprod-1", "h3.2", "h3.4-lib", "h3.6", "h3.9", "h4.3-lib", "vis-5-lib", "vis-5e-fix2-lib"].map((x) => `scripts/qc-hr-${x}.mts`);
export const TV2_CANCEL_OLD = 'const CANCEL_NOT_FOUND = "ไม่พบใบลา หรืออยู่นอกร้านนี้";';
export const TV2_CANCEL_NEW = `export ${TV2_CANCEL_OLD}`;

export type TvHunk = { a: number; an: number; b: number; bn: number; added: string[]; removed: string[] };
export const tv2Marked = (line: string) => line.includes(TV2_MARK) && line.includes(TV2_END);
export const tv2IsSrc = (f: string) => TV2_SRC.includes(f) || mmIsPort(f); // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂

/** the text with the TENANT-V2 change set taken out (files outside the set: unchanged text) */
export function tv2View(f: string, text: string | null | undefined): string {
  const t = mmView(f, text); // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂
  if (TV2_ACTIONS.includes(f)) return t.split("\n").filter((l) => !tv2Marked(l)).join("\n");
  if (f === TV2_SERVICE) {
    const ls = t.split("\n");
    // only the one ruled line, and only when the old spelling is not there as well (a second declaration is not the ruled hunk)
    return ls.filter((l) => l === TV2_CANCEL_NEW).length === 1 && !ls.includes(TV2_CANCEL_OLD) ? ls.map((l) => (l === TV2_CANCEL_NEW ? TV2_CANCEL_OLD : l)).join("\n") : t;
  }
  return t;
}
/** set lines of the base text that the new text no longer has (the set is add-only: once in the base, a marked line / the export may not go away unseen) */
export function tv2Lost(f: string, baseText: string | null | undefined, nowText: string): string[] {
  const b = (baseText ?? "").split("\n"), n = nowText.split("\n");
  if (TV2_ACTIONS.includes(f)) { const left = n.filter(tv2Marked), out: string[] = mmLost(f, baseText, nowText); /* ORACLE-EDIT (HR MAIN-MERGE · controller R5) ◂ */ let i = 0; for (const l of b.filter(tv2Marked)) { const j = left.indexOf(l, i); if (j < 0) out.push(l.trim().slice(0, 80)); else i = j + 1; } return out; }
  if (f === TV2_SERVICE) return b.includes(TV2_CANCEL_NEW) && !n.includes(TV2_CANCEL_NEW) ? [TV2_CANCEL_NEW] : [];
  return mmLost(f, baseText, nowText); // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂
}
/** true = the two texts of a set file are equal once the set is taken out of both, they do differ, and no set line of the base is gone */
export const tv2OnlyTexts = (f: string, baseText: string | null, nowText: string) => tv2IsSrc(f) && baseText !== null && baseText !== nowText && tv2View(f, baseText) === tv2View(f, nowText) && tv2Lost(f, baseText, nowText).length === 0;
/** one -U0 hunk of a set file is part of the set: action files add-only + every added line marked · service.ts the one ruled line */
export function tv2HunkOk(f: string, h: { added: string[]; removed: string[] }): boolean {
  if (TV2_ACTIONS.includes(f) || mmIsPort(f)) return h.removed.length === 0 && h.added.length > 0 && h.added.every((l) => (TV2_ACTIONS.includes(f) && tv2Marked(l)) || (mmIsPort(f) && mmMarked(l))); // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂
  if (f === TV2_SERVICE) return h.removed.length === 1 && h.added.length === 1 && h.removed[0] === TV2_CANCEL_OLD && h.added[0] === TV2_CANCEL_NEW;
  return false;
}
/** a hunk of an older oracle file is an ORACLE-EDIT of this ruling: it adds lines and every added line carries the mark */
export const tv2OracleEditHunkOk = (h: { added: string[]; removed: string[] }) => h.added.length > 0 && (h.added.every((l) => l.includes(TV2_OE)) || mmOracleEditHunkOk(h)); // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂

// ── git-backed ──
const git = (a: string[]): string | null => { try { return execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
const now = (f: string) => (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), "utf8") : "");
const at = (base: string, f: string) => git(["show", `${base}:${f}`]);
export function tv2ParseU0(diff: string): TvHunk[] {
  const out: TvHunk[] = [];
  for (const line of diff.split("\n")) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (m) out.push({ a: Number(m[1]), an: m[2] === undefined ? 1 : Number(m[2]), b: Number(m[3]), bn: m[4] === undefined ? 1 : Number(m[4]), added: [], removed: [] });
    else if (out.length && line.startsWith("+") && !line.startsWith("+++")) out[out.length - 1]!.added.push(line.slice(1));
    else if (out.length && line.startsWith("-") && !line.startsWith("---")) out[out.length - 1]!.removed.push(line.slice(1));
  }
  return out;
}
/** raw `git diff -U0` between two texts (temp files under the OS temp dir, removed right away) */
export function tv2DiffTexts(a: string, b: string): string {
  if (a === b) return "";
  const d = mkdtempSync(join(tmpdir(), "qc-tv2-set-"));
  try {
    writeFileSync(join(d, "a.ts"), a);
    writeFileSync(join(d, "b.ts"), b);
    try { return execFileSync("git", ["diff", "--no-index", "-U0", join(d, "a.ts"), join(d, "b.ts")], { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }); }
    catch (e) { return String((e as { stdout?: string }).stdout ?? ""); }
  } finally { rmSync(d, { recursive: true, force: true }); }
}
/** raw -U0 diff of a set file base → working tree with the set taken out of both sides (what a judge of OTHER tickets should look at) */
export const tv2DiffView = (base: string, f: string) => tv2DiffTexts(tv2View(f, at(base, f)), tv2View(f, now(f)));
/** working-tree text of f with the set taken out */
export const tv2NowView = (f: string) => tv2View(f, now(f));
/** base text of f with the set taken out (null = not in base) */
export const tv2BaseView = (base: string, f: string) => { const b = at(base, f); return b === null ? null : tv2View(f, b); };
/** set lines of `base` missing in the working tree (must be empty wherever a judge looks at the VIEW of a set file) */
export const tv2LostAt = (base: string, f: string) => (tv2IsSrc(f) ? tv2Lost(f, at(base, f), now(f)) : []);
/** a set src file whose whole difference from `base` is the set */
export const tv2Only = (base: string, f: string) => tv2OnlyTexts(f, at(base, f), now(f)) || mmFileAccepts(f); /* ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ a file that is main's own / resolved at the merge / item-4 migration counts as accepted wherever a set file does ◂ */
/** an older oracle file whose whole difference from `base` is marked ORACLE-EDITs of this ruling */
export function tv2OracleEdited(base: string, f: string): boolean {
  if (!(TV2_EDITED.includes(f) || MM_EDITED.includes(f)) || at(base, f) === null) return false; // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂
  const hs = tv2ParseU0(git(["diff", "-U0", base, "--", f]) ?? "");
  return hs.length > 0 && hs.every(tv2OracleEditHunkOk);
}
/** THE predicate for "changed files" judges: own oracle file by name · set src file changed by the set alone · older oracle edited by marked hunks alone */
export const tv2Accepts = (base: string, f: string) => TV2_ORACLES.includes(f) || tv2Only(base, f) || tv2OracleEdited(base, f) || mmFileAccepts(f); // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂
/** hunks of a file vs base that are NOT part of the set (set src files: judged on the view · older oracles: marked ORACLE-EDIT hunks dropped) */
export function tv2RestHunks<T extends { added: string[]; removed: string[] }>(f: string, hunks: T[]): T[] {
  if (tv2IsSrc(f)) return hunks.filter((h) => !tv2HunkOk(f, h));
  return TV2_EDITED.includes(f) || MM_EDITED.includes(f) ? hunks.filter((h) => !tv2OracleEditHunkOk(h)) : hunks; // ORACLE-EDIT (HR MAIN-MERGE · controller R5) 4 Dec ▸ the main-merge port set is composed into this seam (qc-hr-main-merge-set) ◂
}

// ── negative controls (pure — run by qc-hr-tenant-v2 check P1 on the real texts of the tree) ──
/** pinned commits of the ticket: its base and the builder's head (both stay ancestors after any merge ⇒ the controls do not move with the merge-base) */
export const TV2_TICKET_BASE = "360810153", TV2_BUILD_HEAD = "e03592077";
/** every control must be REFUSED (`tv2OnlyTexts` false and the violation still visible in the view); the builder's real text must be ACCEPTED */
export function tv2Controls(base: string = TV2_TICKET_BASE, head: string = TV2_BUILD_HEAD): { accepted: string[]; refused: string[]; problems: string[] } {
  const accepted: string[] = [], refused: string[] = [], problems: string[] = [];
  const M = ` // ${TV2_MARK} ▸ control ${TV2_END}`;
  for (const f of TV2_SRC) {
    const b = at(base, f), n = at(head, f), nm = f.split("/").pop()!;
    if (b === null || n === null) { problems.push(`${nm}: not in ${b === null ? base : head}`); continue; }
    if (b === n) problems.push(`${nm}: unchanged between the pins`);
    else if (tv2OnlyTexts(f, b, n) && tv2ParseU0(tv2DiffTexts(b, n)).every((h) => tv2HunkOk(f, h))) accepted.push(`${nm}: set only`);
    else problems.push(`${nm}: real text refused`);
    const ls = n.split("\n"), mid = Math.floor(ls.length / 2);
    const ctl: [string, string][] = [
      ["unmarked added line", [...ls.slice(0, mid), "const tv2Control = 1;", ...ls.slice(mid)].join("\n")],
      ["marked line replacing a line", [...ls.slice(0, mid), `${ls[mid]}${M}`, ...ls.slice(mid + 1)].join("\n")],
      ["deleted line", [...ls.slice(0, mid), ...ls.slice(mid + 1)].join("\n")],
    ];
    if (f === TV2_SERVICE) {
      ctl.push(["changed string in CANCEL_NOT_FOUND", n.replace("ไม่พบใบลา หรืออยู่นอกร้านนี้", "ไม่พบใบลา")]);
      ctl.push(["marked added line (service.ts has no marker rule)", [...ls.slice(0, mid), `const tv2Control = 1;${M}`, ...ls.slice(mid)].join("\n")]);
      ctl.push(["second export beside the old line", n.replace(TV2_CANCEL_NEW, `${TV2_CANCEL_OLD}\n${TV2_CANCEL_NEW}`)]);
    }
    { // the set already in the base (after the merge): removing one of its lines again must be seen
      const gone = f === TV2_SERVICE ? n.replace(TV2_CANCEL_NEW, TV2_CANCEL_OLD) : (() => { const k = ls.findIndex(tv2Marked); return [...ls.slice(0, k), ...ls.slice(k + 1)].join("\n"); })();
      const ok = tv2OnlyTexts(f, n, gone) || tv2Lost(f, n, gone).length === 0;
      (ok ? problems : refused).push(`${nm}: set line of the base removed${ok ? " ACCEPTED" : ""}`);
    }
    for (const [what, text] of ctl) {
      const ok = tv2OnlyTexts(f, b, text) || tv2View(f, text) === tv2View(f, b) || tv2ParseU0(tv2DiffTexts(b, text)).every((h) => tv2HunkOk(f, h));
      (ok ? problems : refused).push(`${nm}: ${what}${ok ? " ACCEPTED" : ""}`);
    }
  }
  // a marked hunk in a file outside the set
  const outside = `${H}roster-actions.ts`, ob = at(base, outside) ?? "", on = `${ob}\nconst tv2Control = 1;${M}\n`;
  const outOk = tv2OnlyTexts(outside, ob, on) || tv2View(outside, on) !== on || tv2HunkOk(outside, { added: [`const tv2Control = 1;${M}`], removed: [] }) || TV2_ORACLES.includes(outside);
  (outOk ? problems : refused).push(`roster-actions.ts: marked hunk outside the set${outOk ? " ACCEPTED" : ""}`);
  // oracle files: an unlisted new oracle · an unmarked hunk / a marked hunk beside an unmarked line in an edited oracle
  if (TV2_ORACLES.includes("scripts/qc-hr-tenant-v3.mts")) problems.push("unlisted oracle file ACCEPTED"); else refused.push("unlisted oracle file qc-hr-tenant-v3.mts");
  if (tv2OracleEditHunkOk({ added: ["const x = 1;"], removed: [] })) problems.push("unmarked oracle hunk ACCEPTED"); else refused.push("older oracle: unmarked hunk");
  if (tv2OracleEditHunkOk({ added: [`a // ${TV2_OE} · controller) ◂`, "b"], removed: [] })) problems.push("half-marked oracle hunk ACCEPTED"); else refused.push("older oracle: hunk with one unmarked added line");
  if (tv2OracleEditHunkOk({ added: [], removed: ["x"] })) problems.push("oracle deletion ACCEPTED"); else refused.push("older oracle: pure deletion");
  return { accepted, refused, problems };
}
