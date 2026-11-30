// trips-main-merge.mts — ที่เดียวของ "commit ฝั่ง main ที่ RUN TRIPS รวมเข้ามา" สำหรับข้อขอบเขตของข้อสอบ TRIPS (ORACLE-EDIT ผู้คุม 19 พ.ย. 2569: รวม main)
//   เจ้าของสั่ง merge origin/main เข้า session/trips ที่ 6c708ece6 (19 พ.ย.) — พ่อแม่ฝั่ง main = TRIPS_MAIN_MERGE_SHA
//   กติกา: path ที่เนื้อหาตรงกับ commit ฝั่ง main นี้ (และไม่ใช่ไฟล์ untracked) ไม่นับว่า TRIPS แตะ · โฟลเดอร์ migration / ไฟล์ schema ที่มีตรงกันบน main ไม่ใช่ของ TRIPS
//   การแก้ฝั่ง TRIPS ในพื้นที่เดียวกัน (เนื้อหาต่างจาก main หรือไฟล์ใหม่ที่ main ไม่มี) ยังนับ ⇒ ข้อยังแดงตามเจตนาเดิม
//   แทนค่าเดิม 6b991f34d (merge main รอบโรงแรม 12 พ.ย.) — main ฝั่งใหม่มีงานนั้นอยู่แล้ว ไฟล์ที่ตรงกับ main เดิมและไม่ถูกแก้ต่อจึงตรงกับ main ใหม่ด้วย
// 🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ · fitness)
import { execFileSync } from "node:child_process";

// ORACLE-EDIT ผู้คุม 30 พ.ย. 2569: เจ้าของสั่งรวม origin/main รอบ 2 (bdd8b2ac2 · main 58c828d82 · HR HF-TENANT + แก้ล็อกอินมือถือ) ⇒ เก็บเป็นรายการ merge เรียงตามเวลา
//   TRIPS_MAIN_MERGE_SHA = main ล่าสุดที่รวม (ไฟล์ที่ตรงกับ main รอบก่อนและไม่ถูกแก้ต่อ ตรงกับ main รอบนี้ด้วย)
/** รายการ merge ของ main เข้า session/trips: main = พ่อแม่ฝั่ง main (^2) · commit = merge commit · pre = พ่อแม่ฝั่ง TRIPS (^1) */
export const TRIPS_MAIN_MERGES = [
  { main: "73eb1f0ccfc8ff4c773182af341e72b5d28beb2b", commit: "6c708ece6565072fb23da0f0944d2a130cf35601", pre: "9f91b58219b613180bddb83299fa719743b5e59b" },
  { main: "58c828d82aee6c342827bc3d2abc3c602c1a1981", commit: "bdd8b2ac2569231b45509f79c8bf650dc2162c35", pre: "602492d1f1c06d77e7f8e3eb33e46128f2075376" },
] as const;

/** commit ฝั่ง main ของ merge ล่าสุด (bdd8b2ac2 · 30 พ.ย. 2569) */
export const TRIPS_MAIN_MERGE_SHA: string = TRIPS_MAIN_MERGES[TRIPS_MAIN_MERGES.length - 1].main;

const gitOut = (root: string, args: string[]): string | null => {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
};

/** merge commit ล่าสุด และพ่อแม่ฝั่ง TRIPS ก่อนรวมรอบนั้น */
export const TRIPS_MAIN_MERGE_COMMIT: string = TRIPS_MAIN_MERGES[TRIPS_MAIN_MERGES.length - 1].commit;
export const TRIPS_PRE_MERGE_SHA: string = TRIPS_MAIN_MERGES[TRIPS_MAIN_MERGES.length - 1].pre;

/**
 * ความต่างของ path เทียบ `base` มาจาก main เท่านั้น (ไฟล์ที่ทั้ง main และ TRIPS เคยแก้ เช่น core.prisma: TRIPS แก้ก่อน `base` แล้ว main แก้ต่อ):
 * ทุกช่วงฝั่ง TRIPS ตั้งแต่ `base` ต้องว่างสำหรับ path นี้ — base..pre ของ merge แรกที่ตามหลัง base · commit..pre ของ merge ถัด ๆ ไป · merge ล่าสุด..worktree · ไม่มี untracked
 * แก้ฝั่ง TRIPS ในช่วงใดก็ตาม ⇒ false (ยังนับ) · base อยู่หลัง merge ล่าสุด หรือ git อ่านไม่ได้ ⇒ false (ปิดเมื่อพัง)
 */
export function changedOnlyByMainMerge(root: string, base: string, path: string): boolean {
  const isAnc = (a: string, b: string): boolean => {
    try {
      execFileSync("git", ["-C", root, "merge-base", "--is-ancestor", a, b], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  };
  const first = TRIPS_MAIN_MERGES.findIndex((m) => isAnc(base, m.pre));
  if (first < 0) return false;
  let from = base;
  for (let i = first; i < TRIPS_MAIN_MERGES.length; i++) {
    const seg = gitOut(root, ["diff", "--name-only", from, TRIPS_MAIN_MERGES[i].pre, "--", path]);
    if (seg === null || seg.trim() !== "") return false;
    from = TRIPS_MAIN_MERGES[i].commit;
  }
  const post = gitOut(root, ["diff", "--name-only", from, "--", path]);
  const untracked = gitOut(root, ["ls-files", "--others", "--exclude-standard", "--", path]);
  return post !== null && untracked !== null && post.trim() === "" && untracked.trim() === "";
}

/**
 * path (ไฟล์หรือโฟลเดอร์) มาจาก main ที่รวมเข้ามา: มีอยู่ใน TRIPS_MAIN_MERGE_SHA · เนื้อหาใน worktree ตรงกัน · ไม่มีไฟล์ untracked ใต้ path
 * `ignoreWs` = เทียบแบบ -w --ignore-blank-lines (ตามข้อเดิมที่ใช้แบบนั้น) · git อ่านไม่ได้ ⇒ false (นับว่า TRIPS แตะ — ปิดเมื่อพัง)
 */
export function fromMainMerge(root: string, path: string, opts: { ignoreWs?: boolean } = {}): boolean {
  const inMain = gitOut(root, ["ls-tree", "--name-only", TRIPS_MAIN_MERGE_SHA, "--", path.replace(/\/+$/, "")]);
  if (inMain === null || inMain.trim() === "") return false;
  const diff = gitOut(root, ["diff", ...(opts.ignoreWs ? ["-w", "--ignore-blank-lines"] : []), "--name-only", TRIPS_MAIN_MERGE_SHA, "--", path]);
  if (diff === null || diff.trim() !== "") return false;
  const untracked = gitOut(root, ["ls-files", "--others", "--exclude-standard", "--", path]);
  return untracked !== null && untracked.trim() === "";
}
