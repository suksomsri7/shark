// risk-problems.ts — ตัวตรวจตารางชั้นความเสี่ยงเทียบกับทะเบียน (native B2a) · ใช้โดย fitness F13.42/F13.43 และ scripts/qc-risk-tiers.mts
// 🔴 เครื่องมือของด่านเท่านั้น — โค้ดที่ลงมือจริงอ่านชั้นผ่าน `tierOf` (risk.ts)

import type { ZodType } from "zod";
import { inputShapeOf } from "./app-access";
import type { ApiOp } from "./op";
import { immediateSinceOf, type RiskImmediate, type RiskRow, type RiskTable } from "./risk";

export type RiskModule = {
  name: string;
  ops: readonly ApiOp[];
  table: RiskTable;
  /** โมดูลที่ต้องมีแถวครบทุก op (นอกนั้น op ที่ไม่มีแถว = งานค้างที่นับจำนวน) */
  complete: boolean;
  /** op ที่เปิดในประตูแอป */
  open: ReadonlySet<string>;
  /** kind ที่มีตัวย้อนจริง (`UNDOABLE_KINDS` ของ ai/secretary/actions.ts) */
  undoableKinds: ReadonlySet<string>;
  /** ตัวตรวจสภาพ (`byState`) ที่คำสั่งนี้ต้องมี · `never` = คำสั่งนี้ทำทันทีไม่ได้ไม่ว่ากรณีใด */
  guards?: (op: ApiOp) => { checks: readonly string[]; always?: boolean; never?: string };
  evidenceOk: (what: "row" | "test" | "review", ref: string) => boolean;
};

const ROW_KEYS = new Set<string>(["tier", "why", "undo", "byInput", "byState", "toolInput", "many", "immediate"] satisfies (keyof RiskRow)[]);
const IMMEDIATE_KEYS = ["row", "input", "test", "review"] as const satisfies readonly (keyof RiskImmediate)[];
const blank = (v: unknown): boolean => typeof v !== "string" || v.trim() === "";
const undoOf = (row: RiskRow): string[] => (row.undo === undefined ? [] : typeof row.undo === "string" ? [row.undo] : [...row.undo]);

/** โมดูลที่ตัวรันเครื่องมืออ่าน `op.tool.omit` / `op.tool.force` แล้ว (member/api/tools.ts) */
const TOOL_INPUT_ENFORCED = new Set(["member"]);

export function undeclaredOf(ops: readonly ApiOp[], table: RiskTable): string[] {
  return ops.filter((o) => !Object.hasOwn(table.rows, o.id)).map((o) => o.id);
}

/** op ที่ตารางประกาศตัด/บังคับช่องของเครื่องมือ แต่ตัวรันเครื่องมือยังไม่ทำตาม (งานของ B2g) */
export function toolInputNotEnforced(m: Pick<RiskModule, "name" | "ops" | "table">): string[] {
  return m.ops.filter((o) => m.table.rows[o.id]?.toolInput && !(TOOL_INPUT_ENFORCED.has(m.name) && o.tool)).map((o) => o.id);
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
const sameForce = (a: Record<string, unknown>, b: Record<string, unknown>) => sameSet(Object.keys(a), Object.keys(b)) && Object.keys(a).every((k) => a[k] === b[k]);

/** ปัญหาของตาราง ([] = ผ่าน) */
export function riskProblems(m: RiskModule): string[] {
  const out: string[] = [];
  const { rows } = m.table;
  const byId = new Map(m.ops.map((o) => [o.id, o]));
  if (m.complete) for (const id of undeclaredOf(m.ops, m.table)) out.push(`${id}: ยังไม่ประกาศชั้น (ตอนรันถือเป็นชั้น 4)`);
  if (m.table.immediateReady !== null && blank(m.table.immediateReady)) out.push("immediateReady: ต้องเป็นหลักฐาน หรือ null");

  for (const [id, row] of Object.entries(rows)) {
    const say = (msg: string) => out.push(`${id}: ${msg}`);
    const op = byId.get(id);
    if (!op) {
      // โมดูลที่ทะเบียนยังไม่อยู่ในทรีนี้ (คูปอง) ก็ห้ามมีแถว — ตรวจอะไรไม่ได้เลย
      say("ไม่มีคำสั่งนี้ในทะเบียน");
      continue;
    }
    const kind = op.kind;
    const shape = inputShapeOf(op.input).split(" ").filter(Boolean);
    const fields = (op.input as (ZodType & { shape?: Record<string, ZodType> }) | undefined)?.shape ?? {};
    for (const k of Object.keys(row)) if (!ROW_KEYS.has(k)) say(`ไม่รู้จักช่อง ${k}`);
    if (![1, 2, 3, 4].includes(row.tier)) say(`ชั้นต้องเป็น 1–4 (ได้ ${JSON.stringify(row.tier)})`);
    if (blank(row.why)) say("ไม่มีเหตุผล");
    if (kind === "danger" && row.tier < 3) say("คำสั่ง danger ต้องเป็นชั้น 3 ขึ้นไป");
    if (kind !== "read" && row.tier === 1) say("ชั้น 1 ใช้ได้กับคำสั่งอ่านเท่านั้น");

    const undo = undoOf(row);
    if (row.undo !== undefined && undo.length === 0) say("undo ว่าง");
    if (row.tier === 2 && kind !== "read" && undo.length === 0) say("ชั้น 2 ต้องมีคำสั่งย้อนกลับคู่กัน (ไม่มี ⇒ ยกเป็นชั้น 3)");
    for (const u of undo) {
      const back = byId.get(u);
      if (!back) say(`คำสั่งย้อนกลับ ${u} ไม่มีในทะเบียน`);
      else if (back.kind === "read") say(`คำสั่งย้อนกลับ ${u} เป็นคำสั่งอ่าน`);
    }

    const raised = (what: string, r: { tier: unknown; why: unknown }) => {
      if (r.tier !== 3 && r.tier !== 4) say(`${what}: ชั้นที่ยกต้องเป็น 3 หรือ 4`);
      else if (r.tier <= row.tier) say(`${what}: ต้องสูงกว่าชั้นหลัก`);
      if (blank(r.why)) say(`${what}: ไม่มีเหตุผล`);
    };
    if (row.byInput?.length === 0 || row.byState?.length === 0) say("byInput/byState ว่าง — เอาออก");
    for (const r of row.byInput ?? []) {
      const what = `byInput ${r.field}`;
      raised(what, r);
      if (!shape.includes(r.field)) say(`${what}: ไม่มีช่องนี้ใน input`);
      const forms = [r.sent === true, r.in !== undefined, r.notIn !== undefined].filter(Boolean).length;
      if (forms !== 1) say(`${what}: ต้องมีเงื่อนไขเดียว (sent / in / notIn)`);
      if (r.in?.length === 0 || r.notIn?.length === 0) say(`${what}: รายการค่าว่าง`);
    }
    for (const r of row.byState ?? []) {
      raised(`byState ${r.check}`, r);
      if (!/^[a-z][A-Za-z0-9]+$/.test(r.check)) say("byState: ชื่อตัวตรวจต้องเป็นคำเดียวแบบ camelCase");
    }

    const guard = m.guards?.(op);
    if (guard && (guard.always || row.immediate !== undefined)) {
      for (const c of guard.checks) if (!row.byState?.some((r) => r.check === c)) say(`ต้องมี byState ${c}`);
    }
    if (guard?.never && row.immediate !== undefined) say(`ทำทันทีไม่ได้ — ${guard.never}`);

    const omit = row.toolInput?.omit ?? [];
    const force = row.toolInput?.force ?? {};
    if (row.toolInput && omit.length === 0 && Object.keys(force).length === 0) say("toolInput ว่าง — เอาออก");
    for (const k of [...omit, ...Object.keys(force)]) if (!shape.includes(k)) say(`toolInput ${k}: ไม่มีช่องนี้ใน input`);
    for (const k of omit) {
      if (Object.hasOwn(force, k)) say(`toolInput ${k}: ทั้งตัดและบังคับ`);
      if (fields[k] && !fields[k].safeParse(undefined).success) say(`toolInput ${k}: เป็นช่องบังคับกรอก ตัดออกแล้วเครื่องมือใช้ไม่ได้`);
    }
    for (const [k, v] of Object.entries(force)) if (fields[k] && !fields[k].safeParse(v).success) say(`toolInput ${k}: ค่าที่บังคับไม่ผ่านสคีมาของคำสั่ง`);
    if (op.tool && (op.tool.omit || op.tool.force) && (!sameSet(op.tool.omit ?? [], omit) || !sameForce({ ...op.tool.force }, { ...force }))) {
      say("toolInput ไม่ตรงกับ tool.omit / tool.force ของคำสั่ง");
    }

    if (row.immediate !== undefined) immediateProblems(m, op, row, row.immediate, shape.join(" "), undo).forEach(say);
  }
  return out;
}

function immediateProblems(m: RiskModule, op: ApiOp, row: RiskRow, imm: RiskImmediate, shape: string, undo: string[]): string[] {
  const no = (msg: string) => `ทำทันทีไม่ได้ — ${msg}`;
  const out: string[] = [];
  if (row.tier !== 2) out.push(no(`ต้องเป็นชั้น 2 (นี่ชั้น ${row.tier})`));
  if (op.kind !== "write") out.push(no("ต้องเป็นคำสั่งเขียนธรรมดา (ไม่ใช่ read/danger)"));
  if (undo.length === 0) out.push(no("ไม่มีคำสั่งย้อนกลับ"));
  else if (undo.every((u) => (m.table.rows[u]?.tier ?? 4) === 4)) out.push(no("คำสั่งย้อนกลับเป็นชั้น 4 — ผู้ช่วยย้อนงานของตัวเองไม่ได้"));
  if (!m.undoableKinds.has(`${m.name}.${op.id}`)) out.push(no("ยังไม่มีตัวย้อนใน UNDOABLE_KINDS"));
  if (row.many) out.push(no("แตะหลายรายการต่อคำสั่ง"));
  if (m.table.immediateReady === null) out.push(no("โมดูลยังไม่ผ่านการตรวจระดับแถว (immediateReady)"));
  if (!m.open.has(op.id)) out.push(no("ไม่ได้เปิดในประตูแอป"));
  if (imm.input !== shape) out.push(no("ช่อง input ไม่ตรงกับตอนตรวจ"));
  if (immediateSinceOf({ risk: row }) === null) out.push(no("ไม่มีเวลาเริ่ม (since) แบบ 2027-01-15T00:00:00Z — ใช้ผูกความยินยอมกับคำสั่ง"));
  for (const k of IMMEDIATE_KEYS) {
    if (k === "input") continue;
    if (blank(imm[k])) out.push(no(`ไม่มีหลักฐาน ${k}`));
    else if (!m.evidenceOk(k, imm[k])) out.push(no(`หลักฐาน ${k} ไม่มีอยู่จริง: ${imm[k]}`));
  }
  return out;
}
