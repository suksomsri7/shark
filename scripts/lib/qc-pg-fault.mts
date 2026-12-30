// qc-pg-fault.mts — จำลองฐานข้อมูลผิดปกติในข้อสอบ (ครอบ pg Client.query ของโพรเซสนี้เท่านั้น · ไม่แตะ schema จริง)
//   absent: ชื่อตาราง "ไม่มี" — เขียนชื่อใหม่ในคำสั่งแล้วส่งถึงฐานจริง ⇒ ได้ 42P01 จริง ธุรกรรมถูกยกเลิกจริง และ to_regclass ตอบว่างจริง
//   fail:   คำสั่งที่ตรงรูปนี้ = error อื่น (57014) ก่อนถึงฐาน · hang: คำสั่งที่ตรง = ค้างจน release()
// 🔴 ต้องเรียก installPgFault() ก่อน import "@/lib/core/db"
import { createRequire } from "node:module";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
/** before: ก่อนคำสั่งแรกที่ตรง ทำงานนี้ให้เสร็จก่อน (จำลองเหตุที่แทรกกลางทาง) — ใช้ครั้งเดียว */
export const fault: { absent: string[]; fail: RegExp | null; failTimes: number; hang: RegExp | null; before: { re: RegExp; run: () => Promise<unknown> } | null; hits: number } = { absent: [], fail: null, failTimes: Infinity, hang: null, before: null, hits: 0 };
const held: ((e: Error) => void)[] = [];
export const releaseHung = () => { fault.hang = null; for (const f of held.splice(0)) f(new Error("qc: released")); };
export const clearFault = () => { fault.absent = []; fault.fail = null; fault.failTimes = Infinity; fault.before = null; releaseHung(); };
export function installPgFault() {
  const pg: Any = createRequire(createRequire(import.meta.url).resolve("@prisma/adapter-pg"))("pg");
  const real = pg.Client.prototype.query;
  pg.Client.prototype.query = function (...a: Any[]) {
    const q = a[0];
    const text = typeof q === "string" ? q : String(q?.text ?? "");
    const values: unknown[] = (Array.isArray(a[1]) ? a[1] : typeof q === "string" ? [] : q?.values) ?? []; // adapter ส่งค่าเป็นอาร์กิวเมนต์ที่สอง
    const cb = a.find((x) => typeof x === "function");
    const all = `${text} ${values.filter((v) => typeof v === "string").join(" ")}`;
    if (fault.before?.re.test(text)) {
      const { run } = fault.before;
      fault.before = null; fault.hits++;
      const go = run().then(() => real.apply(this, a));
      return cb ? void go.catch(() => {}) : go;
    }
    if (fault.hang?.test(text)) { fault.hits++; if (cb) { held.push((e) => cb(e)); return undefined; } return new Promise((_, no) => held.push(no)); }
    if (fault.failTimes > 0 && fault.fail?.test(text)) {
      fault.hits++; fault.failTimes--;
      const e = Object.assign(new Error("qc: canceling statement"), { code: "57014", severity: "ERROR" });
      if (cb) { cb(e); return undefined; }
      return Promise.reject(e);
    }
    if (fault.absent.some((t) => all.includes(t))) {
      fault.hits++;
      const sub = (s: string) => fault.absent.reduce((x, t) => x.split(`"${t}"`).join(`"${t}_qcabsent"`), s);
      const vals = values.map((v) => (typeof v === "string" && fault.absent.some((t) => v === t || v === `"${t}"`) ? v.replace(/(\w+)/, "$1_qcabsent") : v));
      const second = Array.isArray(a[1]);
      a[0] = typeof q === "string" ? sub(q) : Object.assign(Object.create(Object.getPrototypeOf(q)), q, { text: sub(text) }, second ? {} : { values: vals });
      if (second) a[1] = vals;
    }
    return real.apply(this, a);
  };
}
