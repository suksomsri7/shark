// op.ts — ประกาศ op ของ API ระบบงานบุคคล (ใบ H4.8 · brief D1 · HRAPI-0 ▸ ช่องทาง + ผู้กระทำ 3 แบบ · รอบแก้ ▸ ประกาศไม่ครบ = โหลดไม่ขึ้น)
//
// ห่อ `defineOp` ของแกนกลางชั้นเดียวเพื่อเติมของที่ทุก op ของ HR ต้องมีเหมือนกัน:
//   `module: "hr"` · `auditAction: "hr.api.<id>"` · `hr` = ช่องทาง/สิทธิ์ของคน/ข้อความข้อเสนอ (access.ts HrOpMeta)
//   ก่อน handler ทุกตัว: ผู้ช่วยเขียนเองไม่ได้ → ช่องทาง (hrChannelRefusal) → ผู้กระทำ (ผู้ออกคีย์ยังเป็นเจ้าของร้าน · คน = สมาชิกจริง) →
//     เนื้อคำขอเขียน → scope เพิ่ม/สิทธิ์ของคน/ผูกกับพนักงาน
//   หลัง handler: ผลที่ `ok === false` = คำปฏิเสธ (ไม่ใช่สำเร็จ) → ตัดช่องต้องห้าม (output.ts)
// กติกาการประกาศที่ผิด = โยนตอนโหลดทะเบียน (ข้อสอบ/ fitness แดงทันที ไม่ใช่ช่องโหว่เงียบ)
// 🔴 ไฟล์ใน ops/* ห้าม import บริการที่ลาก `@/lib/env` ที่หัวไฟล์ (`payslip` · `self` · `ai` …) — โหลดใน handler (`await import(...)`) · fitness F10
// ⚠️ ห้าม import `./registry` จากที่นี่ (registry → ops/* → op.ts เป็นวงกลม)
import { z, type ZodType } from "zod";
import { jsonSchemaOf } from "@/lib/api/openapi";
import { defineOp, type ApiOpCtx } from "@/lib/api/op";
import { ENVELOPE, nothingWritten, unwrapEnvelope, type ApiEnvelope } from "@/lib/api/respond";
import { HR_SELF_ACTION, hrPersonCanOp, hrScopeNeedsPersonKeys, isHrPayKey, type HrApiOp, type HrOpMeta } from "./access";
import { assertHrActor, assertHrSelf, assertHrWriteBody, bindHrOp, hrActorVia, hrExpectedUnread, hrPersonOf } from "./actor";
import { isPrivateContentKey } from "./card";
import { hrChannelRefusal, hrPersonForbidden, hrResultRefusal, hrScopeMissing, hrValidation } from "./http-errors";
import { neverExposable, stripBlocked } from "./output";

export type { ApiOp, ApiOpCtx, ApiOpKind, ApiMethod, ApiRateKind } from "@/lib/api/op";
export { allBranches, gates, HR_SELF_ACTION, ownerOnly, payView } from "./access";
export type { HrApiOp, HrBasis, HrChannel, HrOpMeta, HrPrivate, HrTarget, HrTargetCtx } from "./access";
export { bahtTh, change, line, personTh, textLine, typed, type HrCardLine } from "./card";

type HrOpDefinition<S extends ZodType | undefined> = Omit<Parameters<typeof defineOp<S>>[0], "module" | "auditAction"> & {
  /** การอ่านไม่ระบุได้: ช่องทาง = `rest+tool` เมื่อมี `tool` · `rest` เมื่อไม่มี — งานเขียนต้องระบุ `channel` + `tier` เอง */
  hr?: Partial<HrOpMeta>;
};

const TOOL_NAME = /^hr_[a-z0-9]+(?:_[a-z0-9]+)*$/;
/** ชื่อที่สะพานใช้ใน payload ของข้อเสนอ — input ของ op ห้ามใช้ */
export const HR_RESERVED_INPUT = ["opId", "input", "params", "systemId", "hrSystemId", "basis", "expect", "requestedByUserId", "proposedByKeyId", "viaGrantId", "_edited", "_fence"] as const;
/** ของแกนที่ HR ไม่ใช้ (ขยายสิทธิ์/ข้ามการกันซ้ำ/ข้าม JSON เงียบ ๆ) — ต้องใช้จริงให้เพิ่ม id ของ op ที่นี่พร้อมเหตุผล */
const CORE_OPTION_ALLOW: Readonly<Record<"altActions" | "idempotency" | "csvAlways", readonly string[]>> = { altActions: [], idempotency: [], csvAlways: [] };
const REASON_MIN = 10;
const longEnough = (s: unknown): boolean => typeof s === "string" && s.trim().length >= REASON_MIN;
/** งานที่คนเห็นยอดแล้วกด: อนุมัติ · จ่าย · กลับรายการ — ต้องส่งยอดที่เห็นให้บริการเทียบเอง */
const MUST_EXPECT = /^hr\.payroll\.(approve|pay|reverse)$/;

type Declared = {
  id: string; method: string; path: string; kind: string; action: string; tool?: { name: string; risk?: string };
  altActions?: readonly string[]; idempotency?: string; csvAlways?: boolean; input?: ZodType; hr?: Partial<HrOpMeta>;
};

/** ข้อความที่ยาวได้ขนาดนี้ = ช่องข้อความอิสระ ไม่ว่าชื่ออะไร */
const FREE_TEXT_OVER = 100;
/** ช่องข้อความอิสระใน input ทุกชั้น: ชื่อเข้าข่าย (card.ts) หรือเป็นข้อความไม่มีรูปแบบที่ยาวเกิน 100 ตัว */
function freeTextInputs(input: ZodType | undefined): string[] {
  const out = new Set<string>();
  const walk = (s: unknown, key: string): void => {
    if (!s || typeof s !== "object") return;
    const n = s as Record<string, unknown>;
    const types = [n.type].flat();
    if (/reasonCode$/i.test(key)) out.add(key); // รหัสเหตุผลเลิกจ้างเป็นตัวเลือกตายตัว แต่การ์ดบอกเรื่องส่วนตัวเหมือนกัน
    else if (key && types.includes("string") && !n.enum && n.const === undefined && !n.pattern && !n.format && (isPrivateContentKey(key) || (typeof n.maxLength === "number" && n.maxLength > FREE_TEXT_OVER))) out.add(key);
    for (const [k, x] of Object.entries((n.properties ?? {}) as Record<string, unknown>)) walk(x, k);
    for (const x of [n.items, n.additionalProperties, ...[n.anyOf, n.oneOf, n.allOf, n.prefixItems].flat()]) walk(x, key);
  };
  if (input) walk(jsonSchemaOf(input, "input"), "");
  return [...out];
}
type Node = Record<string, unknown>;
/** สคีมาของ op → JSON schema (คำนวณครั้งเดียวต่อสคีมา) */
const SCHEMA = new WeakMap<object, Node>();
/** รูปแบบที่ยังเป็นข้อความอิสระ (ASCII ที่พิมพ์ได้ทั้งชุด — ช่องของไฟล์ธนาคาร/แบบยื่น) */
const freePattern = (p: unknown): boolean => typeof p === "string" && p.includes("\\x20-\\x7e");
/**
 * ข้อความอิสระทุกตัวใน input ตามสคีมา (ทุกชั้น · ทุกแถวของรายการ) — ไม่ใช่ตัวเลือก รหัส วันที่ หรือรูปแบบตายตัว (พวกนั้นการ์ดแปลเป็นชื่อ/คำไทย)
 *   การ์ดยืนยันต้องแสดงครบทุกตัว (card.ts cardProblems)
 */
export function typedValues(input: ZodType | undefined, value: unknown): { path: string; value: string }[] {
  if (!input) return [];
  let root = SCHEMA.get(input);
  if (!root) SCHEMA.set(input, (root = jsonSchemaOf(input, "input") as Node));
  const defs = (root.$defs ?? {}) as Node;
  const out = new Map<string, string>();
  const walk = (s0: unknown, v: unknown, path: string): void => {
    if (!s0 || typeof s0 !== "object" || v === undefined || v === null) return;
    const ref = (s0 as Node).$ref;
    const s = (typeof ref === "string" ? defs[ref.split("/").pop()!] : s0) as Node;
    if (!s) return;
    if (typeof v === "string" && [s.type].flat().includes("string") && !s.enum && s.const === undefined && !s.format && (freePattern(s.pattern) || (!s.pattern && !/Id$/.test(path)))) out.set(path, v); // …Id = รหัสอ้างอิงของแถวที่มีจริง (การ์ดบอกเป็นชื่อ)
    for (const x of [s.anyOf, s.oneOf, s.allOf].flat()) walk(x, v, path);
    if (Array.isArray(v)) v.forEach((x, i) => walk(s.items, x, `${path}[${i}]`));
    else if (typeof v === "object") for (const [k, x] of Object.entries(v)) walk((s.properties as Node | undefined)?.[k] ?? s.additionalProperties, x, path ? `${path}.${k}` : k);
  };
  walk(root, value, "");
  return [...out].map(([path, value]) => ({ path, value }));
}
/** กติกา `hr.private` (HRAPI-1-FIX · B1): ข้อความอิสระในคำตอบ (`exposes`) หรือใน input ของงานเขียน ⇒ ต้องบอกว่าห้องที่มีคนอื่นทำอย่างไร */
function privateProblem(def: Declared, write: boolean): string | null {
  const p = def.hr?.private;
  const open = (def.hr?.exposes ?? []).filter(isPrivateContentKey);
  const found = def.tool ? [...new Set([...open, ...(write ? freeTextInputs(def.input) : [])])] : [];
  if (p === undefined) return found.length ? `ต้องประกาศ hr.private — มีช่องข้อความอิสระ ${found.join(", ")} (true = เฉพาะแชทส่วนตัว · { strip: [...] } = การอ่านที่ตัดช่องในห้องที่มีคนอื่น · { none: "เหตุผล" } = ไม่ใช่เรื่องของคน)` : null;
  if (p === true || typeof p === "function") return null;
  if (typeof p !== "object" || p === null || ("strip" in p) === ("none" in p)) return "hr.private ต้องเป็น true · ฟังก์ชัน · { strip } · { none }";
  if ("none" in p) return longEnough(p.none) ? null : `hr.private.none ต้องบอกเหตุผล ≥ ${REASON_MIN} ตัวอักษร`;
  if (write) return "hr.private { strip } ใช้กับการอ่านเท่านั้น — งานเขียนใช้ true หรือ { none }";
  if (!p.strip.length) return "hr.private.strip ว่าง";
  const miss = open.filter((k) => !p.strip.includes(k));
  return miss.length ? `hr.private.strip ขาด ${miss.join(", ")} (อยู่ใน hr.exposes)` : null;
}

/** ประกาศขัดกติกา (มติ R1 R4 + รอบแก้ B1 B2 B3 B5 B6 F4 F5 F7) → ข้อความแรกที่ผิด · null = ผ่าน */
export function hrDeclarationProblem(def: Declared): string | null {
  const hr = def.hr ?? {};
  const write = def.kind !== "read";
  const person = hr.person === true;
  const channel = hr.channel ?? (def.tool ? "rest+tool" : "rest");
  const scopes = [def.action, ...(hr.needs ?? []), ...(hr.personKeys ?? [])];
  const pay = scopes.some(isHrPayKey);
  // ── ชนิด ↔ method ──
  if (write && (def.method === "GET" || hr.preview)) return "GET / preview ต้องเป็น kind read";
  if (!write && def.method !== "GET" && hr.preview !== true) return `kind read ใช้กับ GET เท่านั้น (${def.method} ที่ไม่เขียนอะไรเลย ต้องประกาศ hr.preview: true)`;
  if (!write && hr.escalate) return "hr.escalate ใช้กับงานเขียนเท่านั้น";
  if (hr.preview && def.method === "GET") return "hr.preview ใช้กับ POST เท่านั้น";
  // ── ของแกนที่ห้ามใช้ ──
  if (def.altActions?.length && !CORE_OPTION_ALLOW.altActions.includes(def.id)) return "ห้ามใช้ altActions — ใช้ hr.needs / hr.personKeys";
  if (def.idempotency === "optional" && !CORE_OPTION_ALLOW.idempotency.includes(def.id)) return 'ห้ามใช้ idempotency "optional"';
  if (def.csvAlways && !CORE_OPTION_ALLOW.csvAlways.includes(def.id)) return "ห้ามใช้ csvAlways";
  // ── ช่องทาง ──
  if (write && !hr.channel) return "งานเขียนต้องประกาศ hr.channel เอง";
  if (channel === "rest" && def.tool) return "channel rest ต้องไม่ประกาศ tool";
  if (channel !== "rest" && !def.tool) return `channel ${channel} ต้องประกาศ tool`;
  if (def.tool && !TOOL_NAME.test(def.tool.name)) return `ชื่อเครื่องมือ ${def.tool.name} ต้องเป็น hr_<area>_<verb>`;
  if (channel === "tool" && !person && !write) return "channel tool ใช้กับงานเขียนที่ต้องมีคนยืนยัน (หรือ person) เท่านั้น";
  // ── ของตัวพนักงานเอง ──
  if (person && channel !== "tool") return "op ของตัวพนักงานเอง (person) ต้องเป็น channel tool — คีย์ API เรียก REST ไม่ได้อยู่แล้ว";
  if (person !== (def.action === HR_SELF_ACTION)) return `op ของตัวพนักงานเอง (person) ใช้ action ${HR_SELF_ACTION} เท่านั้น และ op อื่นใช้ไม่ได้`;
  if (person && hr.personKeys) return "op ของตัวพนักงานเองไม่มี personKeys — ด่านคือบัญชีที่ผูกกับพนักงาน";
  // ── สิทธิ์ของคน ──
  if (!person && !hr.personKeys?.length && (write || (def.tool && hrScopeNeedsPersonKeys(def.action)))) return "ต้องประกาศ hr.personKeys (คีย์ RBAC ของปุ่มจริง)";
  if (hr.noPayGate !== undefined) {
    if (!longEnough(hr.noPayGate)) return `hr.noPayGate ต้องบอกเหตุผล ≥ ${REASON_MIN} ตัวอักษร`;
    if (hr.personGate || !hr.personKeys?.length || !hr.personKeys.every((k) => k === "hr.payadjust.request")) return "hr.noPayGate ใช้กับการขอปรับเงิน (personKeys = hr.payadjust.request) ที่ไม่มี personGate เท่านั้น";
  }
  if (write && pay && !person && !hr.personGate && !hr.noPayGate) return "งานเขียนเงินเดือน/ปรับเงิน/ไฟล์ ต้องประกาศ hr.personGate (payView · allBranches · ownerOnly · gates(...))";
  // ── คำตอบ/ช่องของ input ──
  const never = neverExposable(hr.exposes ?? []);
  if (never.length) return `hr.exposes เปิด ${never.join(", ")} ไม่ได้`;
  if (hr.exposes?.includes("contentBase64") && (def.tool || channel !== "rest" || def.action !== "hr.files.read")) return "เนื้อไฟล์ (contentBase64) ส่งได้เฉพาะ op ดาวน์โหลดของ hr.files.read ที่ไม่มีเครื่องมือ";
  const fields = Object.keys((def.input as { shape?: Record<string, unknown> } | undefined)?.shape ?? {});
  const taken = fields.filter((f) => (HR_RESERVED_INPUT as readonly string[]).includes(f) || def.path.includes(`{${f}}`));
  if (taken.length) return `ชื่อช่อง input ชนกับชื่อที่ระบบใช้: ${taken.join(", ")}`;
  const priv = privateProblem(def, write);
  if (priv) return priv;
  if (!write) return null;
  // ── ระดับ + ข้อเสนอ ──
  if (hr.tier !== 1 && hr.tier !== 2 && hr.tier !== 3) return "งานเขียนต้องประกาศ hr.tier 1 | 2 | 3";
  if (pay && hr.tier !== 3) return "งานเขียนที่แตะ scope/คีย์เงินเดือน ปรับเงิน หรือไฟล์ = tier 3";
  if (channel !== "rest" && !hr.target) return "งานเขียนที่เสนอได้ต้องมี hr.target";
  if (channel !== "rest" && !hr.card) return "งานเขียนที่เสนอได้ต้องมี hr.card (บรรทัดของทุกช่องใน input)";
  if (hr.risk && (hr.risk.level !== "NORMAL" || !longEnough(hr.risk.reason))) return `hr.risk ต้องเป็น { level: "NORMAL", reason ≥ ${REASON_MIN} ตัวอักษร }`;
  if (hr.risk && (def.kind === "danger" || def.tool?.risk === "DESTRUCTIVE")) return "ประกาศ hr.risk NORMAL พร้อม danger/DESTRUCTIVE ไม่ได้";
  if (hr.escalate) {
    if (channel === "rest") return "hr.escalate ใช้กับงานที่เสนอได้เท่านั้น";
    if (!hr.basis) return "hr.escalate ต้องมี hr.basis (สิ่งที่ใช้ตัดสินเปลี่ยนระหว่างรอ = ข้อเสนอเก่าใช้ไม่ได้)";
    if (def.kind === "danger" || def.tool?.risk === "DESTRUCTIVE") return "hr.escalate ซ้ำกับ danger/DESTRUCTIVE ที่ยืนยันสองชั้นทุกใบอยู่แล้ว";
  }
  if (hr.tier === 3) {
    if (channel !== "tool") return 'tier 3 ต้องเป็น channel "tool" (คีย์เรียก REST ตรงไม่ได้)';
    if (!hr.basis) return "tier 3 ต้องมี hr.basis";
    if (def.kind !== "danger" && def.tool?.risk !== "DESTRUCTIVE" && !hr.risk) return 'tier 3 ต้องประกาศความเสี่ยงเอง: kind "danger" · tool.risk "DESTRUCTIVE" · หรือ hr.risk { level: "NORMAL", reason }';
  }
  if (hr.expect && !hr.basis) return "hr.expect ต้องมี hr.basis";
  if (scopes.some((k) => MUST_EXPECT.test(k)) && !hr.expect?.length) return "อนุมัติ/จ่าย/กลับรายการ ต้องประกาศ hr.expect (ยอดที่คนเห็น) แล้วส่ง hrExpected(actor) ให้บริการเทียบเอง";
  return null;
}

/** ผลดิบของ handler (ก่อนตัดช่องต้องห้าม) — ให้ `doneTh` ใช้เท่านั้น */
const RAW = new WeakMap<object, unknown>();
export const hrRawResult = (data: unknown): unknown => (typeof data === "object" && data !== null && RAW.has(data) ? RAW.get(data) : data);

function finish(result: unknown, exposes: readonly string[]): unknown {
  const { data, extra } = unwrapEnvelope(result);
  if (typeof data === "object" && data !== null && (data as { ok?: unknown }).ok === false) throw hrResultRefusal(data as Record<string, unknown>);
  const clean = stripBlocked(data, exposes);
  if (clean !== data && typeof clean === "object" && clean !== null) RAW.set(clean, data);
  const more = extra ? stripBlocked(extra, exposes) : extra;
  if (clean === data && more === extra) return result;
  const env = typeof result === "object" && result !== null && ENVELOPE in result ? (result as ApiEnvelope) : null;
  return env ? { ...env, data: clean, ...(more ? { extra: more } : {}) } : clean;
}

/** ประกาศ op ของ HR (ชนิดของ `input` มาจาก zod schema เหมือน `defineOp` ของแกนกลาง) */
export function defineHrOp<S extends ZodType | undefined = undefined>(def: HrOpDefinition<S>): HrApiOp {
  const inner = def.handler;
  const bad = hrDeclarationProblem(def);
  if (bad) throw new Error(`HR op ${def.id}: ${bad}`);
  const hr: HrOpMeta = { ...def.hr, person: def.hr?.person === true, needs: def.hr?.needs ?? [], channel: def.hr?.channel ?? (def.tool ? "rest+tool" : "rest") };
  const gate = { action: def.action, hr };
  const op = defineOp<S>({
    ...def,
    module: "hr",
    auditAction: `hr.api.${def.id}`,
    handler: async (ctx) => {
      const { actor } = ctx;
      const no = hrChannelRefusal({ kind: def.kind, tool: def.tool, hr }, { key: actor.kind === "apikey", assistant: actor.kind === "assistant", via: hrActorVia(actor) });
      if (no) throw no;
      await assertHrActor(actor);
      if (def.kind !== "read") assertHrWriteBody(actor);
      if (actor.kind === "apikey") {
        for (const s of hr.needs) if (!actor.can(s)) throw hrScopeMissing(s);
      } else if (!hrPersonCanOp(hrPersonOf(actor), gate)) throw hrPersonForbidden();
      if (hr.person) await assertHrSelf(actor, { ended: def.kind === "read" });
      const badParam = Object.entries(ctx.params ?? {}).find(([, v]) => !HR_ID_RE.test(String(v)));
      if (badParam) throw hrValidation(`${badParam[0]} ใน path ไม่ถูกต้อง`, `The path parameter ${badParam[0]} is not a valid id.`, badParam[0]);
      bindHrOp(actor, def.id);
      const out = finish(await inner(ctx), hr.exposes ?? []);
      // ประกาศยอดที่คนเห็นไว้แต่ handler ไม่ได้ส่งต่อให้บริการ = บั๊กของผู้สร้าง op — ข้อสอบต้องแดง (production: งานเขียนเสร็จไปแล้ว ห้ามตอบว่าล้ม)
      if (hr.expect?.length && process.env.NODE_ENV !== "production" && hrExpectedUnread(actor)) throw new Error(`HR op ${def.id}: handler ไม่ได้ใช้ hrExpected(actor)`);
      return out;
    },
  });
  return { ...op, hr };
}

/** ctx ของ handler ที่รู้ชนิด input แล้ว */
export type HrOpCtx<T> = ApiOpCtx<T>;

/** รหัสของทุก op ทั้งใน input และใน path (สะพานเครื่องมือใช้รูปเดียวกัน) — ช่องว่างหรือรหัสที่ตัดแล้วว่าง ต้องไม่กลายเป็น "ทั้งร้าน" (HRAPI-5-FIX · F2) */
const HR_ID_RE = /^[\w.-]{1,64}$/;
export const HR_ID = z.string().regex(HR_ID_RE, { message: "รหัสไม่ถูกต้อง" });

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
/**
 * งวดเงินเดือนที่ข้อเสนอเขียนต้องอยู่ไม่เกิน 12 เดือนจากเดือนนี้ (เวลาไทย) — จับปี พ.ศ. (2569-12) และงวดที่ไม่มีวันมีรอบจ่าย (HRAPI-78 · F5)
 * เรียกในการ์ดเท่านั้น (ตอนเสนอ) ⇒ ข้อเสนอที่ถูกแล้วไม่ล้มเพราะเดือนเปลี่ยนระหว่างรอกด
 */
export const PERIOD_REACH_MONTHS = 12;
export function assertNearPeriod(period: string, now = new Date()): void {
  const [y, m] = period.split("-").map(Number) as [number, number];
  const today = new Date(now.getTime() + 7 * 3_600_000);
  const far = Math.abs(y * 12 + m - (today.getUTCFullYear() * 12 + today.getUTCMonth() + 1));
  if (far <= PERIOD_REACH_MONTHS) return;
  const ce = `${y - 543}-${String(m).padStart(2, "0")}`;
  const buddhist = Math.abs(y - 543 - today.getUTCFullYear()) <= 5;
  throw nothingWritten(hrResultRefusal({
    ok: false, code: "PERIOD_TOO_FAR",
    reason: buddhist ? `งวด ${period} เป็นปี พ.ศ. — ส่งงวดเป็นปี ค.ศ. เช่น ${ce}` : `งวด ${period} ห่างจากเดือนนี้เกิน ${PERIOD_REACH_MONTHS} เดือน — ตรวจปีและเดือนอีกครั้ง (ใช้ปี ค.ศ.)`,
  }));
}
export const HR_PERIOD = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).refine(isRealPeriod, { message: "ช่วงเวลาไม่ถูกต้อง (YYYY หรือ YYYY-MM)" });
