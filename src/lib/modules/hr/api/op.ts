// op.ts — ประกาศ op ของ API ระบบงานบุคคล (ใบ H4.8 · brief D1 · HRAPI-0 ▸ ช่องทาง + ผู้กระทำ 3 แบบ)
//
// ห่อ `defineOp` ของแกนกลางชั้นเดียวเพื่อเติมของที่ทุก op ของ HR ต้องมีเหมือนกัน:
//   `module: "hr"` · `auditAction: "hr.api.<id>"` · `hr` = ช่องทาง/สิทธิ์ของคน/ข้อความข้อเสนอ (access.ts HrOpMeta)
//   ก่อน handler ทุกตัว: ช่องทาง (hrChannelRefusal) → ผู้กระทำ (ผู้ออกคีย์ยังเป็นเจ้าของร้าน · คน = สมาชิกจริง) → เนื้อคำขอเขียน → scope เพิ่ม/สิทธิ์ของคน
// กติกาการประกาศที่ผิด = โยนตอนโหลดทะเบียน (ข้อสอบ/ fitness แดงทันที ไม่ใช่ช่องโหว่เงียบ)
// 🔴 ไฟล์ใน ops/* ห้าม import บริการที่ลาก `@/lib/env` ที่หัวไฟล์ (`payslip` · `self` · `ai` …) — โหลดใน handler (`await import(...)`) · fitness F10
// ⚠️ ห้าม import `./registry` จากที่นี่ (registry → ops/* → op.ts เป็นวงกลม)
import { z, type ZodType } from "zod";
import { defineOp, type ApiOpCtx } from "@/lib/api/op";
import { hrPersonCanOp, hrScopeNeedsPersonKeys, type HrApiOp, type HrOpMeta } from "./access";
import { assertHrActor, assertHrWriteBody, hrActorVia, hrPersonOf } from "./actor";
import { hrChannelRefusal, hrPersonForbidden, hrScopeMissing } from "./http-errors";

export type { ApiOp, ApiOpCtx, ApiOpKind, ApiMethod, ApiRateKind } from "@/lib/api/op";
export type { HrApiOp, HrChannel, HrOpMeta, HrTarget, HrTargetCtx } from "./access";

type HrOpDefinition<S extends ZodType | undefined> = Omit<Parameters<typeof defineOp<S>>[0], "module" | "auditAction"> & {
  /** ไม่ระบุ: ช่องทาง = `rest+tool` เมื่อมี `tool` · `rest` เมื่อไม่มี */
  hr?: Partial<HrOpMeta>;
};

const TOOL_NAME = /^hr_[a-z0-9]+(?:_[a-z0-9]+)*$/;
/** งานเงินเดือนที่ไม่ใช่การอ่าน = Tier 3 เสมอ */
const isPayWrite = (action: string): boolean => /^hr\.(payroll|payadjust)\./.test(action) && action !== "hr.payroll.read";

/** ประกาศขัดกติกา (มติ R1) → ข้อความ · null = ผ่าน */
export function hrDeclarationProblem(def: { id: string; kind: string; action: string; tool?: { name: string }; hr: HrOpMeta }): string | null {
  const { channel, person } = def.hr;
  if (channel === "rest" && def.tool) return "channel rest ต้องไม่ประกาศ tool";
  if (channel !== "rest" && !def.tool) return `channel ${channel} ต้องประกาศ tool`;
  if (def.tool && !TOOL_NAME.test(def.tool.name)) return `ชื่อเครื่องมือ ${def.tool.name} ต้องเป็น hr_<area>_<verb>`;
  if (person && channel !== "tool") return "op ของตัวพนักงานเอง (person) ต้องเป็น channel tool — คีย์ API เรียก REST ไม่ได้อยู่แล้ว";
  if (channel === "tool" && !person && def.kind === "read") return "channel tool ใช้กับงานเขียนที่ต้องมีคนยืนยัน (หรือ person) เท่านั้น";
  if (def.kind !== "read" && isPayWrite(def.action) && channel !== "tool") return "งานเขียนเงินเดือนต้องเป็น channel tool";
  if (def.tool && !def.hr.personKeys?.length && hrScopeNeedsPersonKeys(def.action)) return `scope ${def.action} ต้องประกาศ hr.personKeys (คีย์ของปุ่มจริง)`;
  return null;
}

/** ประกาศ op ของ HR (ชนิดของ `input` มาจาก zod schema เหมือน `defineOp` ของแกนกลาง) */
export function defineHrOp<S extends ZodType | undefined = undefined>(def: HrOpDefinition<S>): HrApiOp {
  const inner = def.handler;
  const hr: HrOpMeta = { person: false, needs: [], ...def.hr, channel: def.hr?.channel ?? (def.tool ? "rest+tool" : "rest") };
  const bad = hrDeclarationProblem({ id: def.id, kind: def.kind, action: def.action, tool: def.tool, hr });
  if (bad) throw new Error(`HR op ${def.id}: ${bad}`);
  const gate = { action: def.action, hr };
  const op = defineOp<S>({
    ...def,
    module: "hr",
    auditAction: `hr.api.${def.id}`,
    handler: async (ctx) => {
      const { actor } = ctx;
      const no = hrChannelRefusal({ kind: def.kind, tool: def.tool, hr }, { key: actor.kind === "apikey", via: hrActorVia(actor) });
      if (no) throw no;
      await assertHrActor(actor);
      if (def.kind !== "read") assertHrWriteBody(actor);
      if (actor.kind === "apikey") {
        for (const s of hr.needs) if (!actor.can(s)) throw hrScopeMissing(s);
      } else if (!hrPersonCanOp(hrPersonOf(actor), gate)) throw hrPersonForbidden();
      return inner(ctx);
    },
  });
  return { ...op, hr };
}

/** ctx ของ handler ที่รู้ชนิด input แล้ว */
export type HrOpCtx<T> = ApiOpCtx<T>;

// ── ช่องวันที่ของทุก op (มติรอบแก้ ข้อ 3): ต้องเป็นวันที่มีจริงในปฏิทิน ปี 2000–2600 — ไม่มีทางไปถึง "ค่าปริยาย = วันนี้" ของตัวอ่าน ──
const YEAR_MIN = 2000;
const YEAR_MAX = 2600;
/** "YYYY-MM-DD" ที่มีจริง (2026-02-31 · 2026-06-31 · 0000-00-00 = ไม่ใช่) */
export function isRealDay(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < YEAR_MIN || y > YEAR_MAX || mo < 1 || mo > 12 || d < 1) return false;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}
/** "YYYY-MM" ที่มีจริง */
export const isRealMonth = (v: string): boolean => isRealDay(`${v}-01`) && /^\d{4}-\d{2}$/.test(v);
/** "YYYY" · "YYYY-MM" · "YYYY-MM-DD" ที่มีจริง (ช่วงของรายงาน — ชนิดที่ตรงกับรายงานตรวจต่อที่ตัวอ่าน) */
export const isRealPeriod = (v: string): boolean => (/^\d{4}$/.test(v) ? isRealDay(`${v}-01-01`) : /^\d{4}-\d{2}$/.test(v) ? isRealMonth(v) : isRealDay(v));
export const HR_DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDay, { message: "วันที่ไม่มีอยู่จริงในปฏิทิน (YYYY-MM-DD)" });
export const HR_MONTH = z.string().regex(/^\d{4}-\d{2}$/).refine(isRealMonth, { message: "เดือนไม่ถูกต้อง (YYYY-MM)" });
export const HR_PERIOD = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).refine(isRealPeriod, { message: "ช่วงเวลาไม่ถูกต้อง (YYYY หรือ YYYY-MM)" });
