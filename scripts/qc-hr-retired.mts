// qc-hr-retired.mts — register of scope judges retired at merge (hr-brief-COMMON §H.1, owner-approved 7 Dec 2026) · ⚠️ ORACLE-EDIT only
//   A file / hunk freeze check ("only these files · every hunk marked for ticket X") is valid while ticket X is open. Once X is merged into session/hr the check is
//   retired HERE (suite · check · the retired parts · ticket · merge sha), not deleted and not re-edited for every later ticket. Behaviour, money, privacy and
//   permission checks never go on this list. A registration only takes effect in a tree where the ticket's merge commit is an ancestor of HEAD — a lane on which
//   the ticket is still open keeps its judge. No DB, no suite import — node built-ins + git only.
import { execFileSync } from "node:child_process";

export type Retired = { suite: string; check: string; parts: string; ticket: string; mergeSha: string; by: string; why: string };
export const RETIRED: readonly Retired[] = [
  { suite: "qc-hr-priv-3", check: "S4", parts: "files · hunks · prisma (allowed files only · hunks in their ranges / marked HR PRIV-3 · prisma only = R10 schema + migration)", ticket: "HR-PRIV-3", mergeSha: "b6dca189922641da1bf354592d7325276a7a1cc2", by: "MAIN-MERGE Step B · 7 Dec 2026", why: "PRIV-3 scope freeze; red on every later ticket's files (main's files, the merge notes) — the payroll-rules sha and the base stay judged in S4, the migration content in S6" },
];
const isAncestor = (sha: string): boolean => { try { execFileSync("git", ["merge-base", "--is-ancestor", sha, "HEAD"], { cwd: process.cwd(), stdio: "ignore" }); return true; } catch { return false; } };
/** pure: the entry of (suite, check) when it is registered with a full 40-hex merge sha and that commit is merged here — else null */
export const retiredIn = (list: readonly Retired[], suite: string, check: string, merged: (sha: string) => boolean): Retired | null => list.find((r) => r.suite === suite && r.check === check && /^[0-9a-f]{40}$/.test(r.mergeSha) && merged(r.mergeSha)) ?? null;
export const retiredAt = (suite: string, check: string): Retired | null => retiredIn(RETIRED, suite, check, isAncestor);
export const retiredLine = (r: Retired) => `  ⚪ [${r.check}] RETIRED parts (COMMON §H.1 · scope judge of ${r.ticket}, merged ${r.mergeSha.slice(0, 9)} · ${r.by}): ${r.parts}`;
/** negative controls (run by qc-hr-main-merge P1) */
export function retiredControls(): { accepted: string[]; refused: string[]; problems: string[] } {
  const accepted: string[] = [], refused: string[] = [], problems: string[] = [];
  const say = (ok: boolean, good: boolean, what: string) => (ok === good ? (good ? accepted : refused) : problems).push(`${what}${ok === good ? "" : good ? " REFUSED" : " ACCEPTED"}`);
  const e = RETIRED[0]!, yes = () => true, no = () => false;
  say(retiredAt(e.suite, e.check) !== null, true, `retired here: ${e.suite} ${e.check} (merge ${e.mergeSha.slice(0, 9)} is an ancestor)`);
  say(retiredIn(RETIRED, e.suite, e.check, no) !== null, false, "retired while the ticket's merge is not an ancestor");
  say(retiredIn(RETIRED, e.suite, "S6", yes) !== null, false, "an unregistered check of the same suite");
  say(retiredIn(RETIRED, "qc-hr-tenant-v2", e.check, yes) !== null, false, "the same check id of another suite");
  say(retiredIn([{ ...e, mergeSha: e.mergeSha.slice(0, 9) }], e.suite, e.check, yes) !== null, false, "a short / unpinned merge sha");
  say(isAncestor("0".repeat(40)), false, "an unknown commit counts as merged");
  return { accepted, refused, problems };
}
