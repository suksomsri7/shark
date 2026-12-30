// ค้นหาทั้งระบบ (op search) — จัดกลุ่มผลและเลือกสิ่งที่จอแสดง · ล้วน ไม่แตะ React
//   หน่วง/ยกเลิกคำเก่า/ทิ้งคำตอบช้า = pagedSearch.ts ตัวเดียวกับจอลูกค้า
//   🔴 ผลไม่มีช่องไหนบอกว่าเจอเพราะเบอร์/อีเมล และจอพูดเหมือนกันทุกสิทธิ์
import { listView, type PagedState } from "./pagedSearch";
import type { Hit } from "./wire";

/** เพดานต่อกลุ่มของเซิร์ฟเวอร์ (ops/core.ts search) */
export const SEARCH_TAKE = 10;
export type HitGroup = { kind: Hit["kind"]; /** "10+" = ถึงเพดาน อาจมีอีก */ n: string; rows: Hit[] };
/** ลูกค้า · ดีล · บริษัท ตามแบบ — กลุ่มที่ไม่มีผลยังอยู่ (n = "0") */
export const groupHits = (hits: readonly Hit[]): HitGroup[] =>
  (["contact", "deal", "company"] as const).map((kind) => {
    const rows = hits.filter((x) => x.kind === kind);
    return { kind, n: `${rows.length}${rows.length >= SEARCH_TAKE ? "+" : ""}`, rows };
  });
export const hitsCapped = (g: readonly HitGroup[]): boolean => g.some((x) => x.rows.length >= SEARCH_TAKE);

/** ยังไม่ได้พิมพ์ = คำแนะนำ (ไม่ยิงคำขอ ไม่โชว์ผลของคำก่อน) */
export const searchView = (typed: string, s: PagedState<unknown> | null): "start" | ReturnType<typeof listView> => (typed.trim() ? listView(s) : "start");

/** คำขอหนึ่งครั้ง: คำว่าง = ไม่ยิง */
export const searchFetch = (ask: (q: string, signal: AbortSignal) => Promise<Hit[]>) => async (a: { q: string }, signal: AbortSignal): Promise<{ items: Hit[]; next: null; meta: null }> => ({ items: a.q ? await ask(a.q, signal) : [], next: null, meta: null });
