// immediate-ticket.ts — ตั๋วใช้ครั้งเดียวของ "AI ทำทันที" (native B2d) · เข็มขัดเส้นที่สองใน `runOpAsActor`
//
// ผู้ออกตั๋วมีรายเดียว = `lib/ai/immediate.ts` · ผู้อ่านมีรายเดียว = `run.ts` (fitness F13.46)
// ตั๋วเดินทางผ่าน AsyncLocalStorage เพื่อไม่ต้องร้อยผ่าน proposals → dispatch ของทุกโมดูล ⇒ 🔴 ออกจากบริบทก่อนเรียก handler เสมอ
//   (บริบทแบบนี้ไหลไปถึงงานเบื้องหลังได้ — งานนั้นต้องไม่ถือตั๋ว)
import { createHash } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import type { ApiActor } from "./actor";
import type { ApiOp, ApiOpCtx } from "./op";

export type ImmediateTicket = {
  module: string;
  opId: string;
  tenantId: string;
  systemId: string;
  userId: string;
  proposalId: string;
  /** B2-R4 (N6) ▸ ตั๋วของการย้อนโดย AI: ให้รันคำสั่งเก็บเข้าคลัง (`danger`) ได้ และเขียนรหัสหลักฐานคนละตัวกับการทำ ◂ */
  undo?: true;
  grantId: string;
  /** ชื่อที่แอปอ้างเอง — ต้องแสดงคู่กับโฮสต์และป้ายรู้จัก/ไม่รู้จักเสมอ */
  clientName: string;
  clientHost: string;
  clientKnown: boolean;
  /** เนื้อคำสั่งที่ตรวจแล้ว (`inputHashOf`) + เวลาหมดอายุ — เนื้อที่ลงมือต่างจากที่ตรวจ หรือช้าเกิน = ไม่ลงมือ */
  inputHash: string;
  expiresAt: number;
  /** op ฉบับประตูแอป (`appOpsOf`) — สิทธิ์เท่าที่คนนั้นกดเองได้ */
  op: ApiOp;
  /** ด่านของปุ่มแอป + ชั้น + สภาพข้อมูล ตรวจซ้ำก่อนลงมือ (ไม่ผ่าน = โยน) */
  check: (ctx: ApiOpCtx<unknown>) => Promise<void>;
  /** ตรวจสวิตช์และสภาพข้อมูลซ้ำในธุรกรรมของการลงมือ */
  recheckInTx?: NonNullable<ApiActor["atOnce"]>["recheckInTx"];
  used?: boolean;
  /** ปฏิเสธโดยยังไม่เขียนอะไร ⇒ ข้อเสนอกลับไปรอคนยืนยัน */
  refused?: boolean;
};

/** JSON ที่ลำดับช่องไม่มีผล */
export const canonical = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canonical).join(",")}]`
    : typeof v === "object" && v !== null
      ? `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(",")}}`
      : (JSON.stringify(v) ?? "null");
export const inputHashOf = (params: unknown, input: unknown): string => createHash("sha256").update(canonical([params ?? {}, input ?? {}])).digest("hex");

const store = new AsyncLocalStorage<ImmediateTicket>();

export const withImmediateTicket = <T>(t: ImmediateTicket, fn: () => Promise<T>): Promise<T> => store.run(t, fn);
export const currentImmediateTicket = (): ImmediateTicket | null => store.getStore() ?? null;
export const outsideImmediate = <T>(fn: () => Promise<T>): Promise<T> => store.exit(fn);
