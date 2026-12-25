// run.ts — "รัน op หนึ่งตัวในนามของ actor" (ยกเป็นของกลางตอน K1.15)
//
// ทำไมต้องแยกออกมาจาก `dispatch.ts`: ตั้งแต่ WO E1 มีผู้เรียก 2 ทางที่ต้องเดินด่านเดียวกันเป๊ะ
//   1) REST  `/api/v1/<module>/*`      → dispatch.ts (HTTP: header/สถานะ/ซอง/กันซ้ำ)
//   2) สกิล AI `<module>_*`            → src/lib/ai/tools-{account,kanban}.ts (อ่านทันที) + proposals.ts (เขียนหลังคนยืนยัน)
// ถ้าปล่อยให้ฝั่ง AI เรียก `op.handler` เอง วันหนึ่งจะมีทางที่ "ลืมตรวจสิทธิ์" หรือ "ลืมเขียน audit"
// ⇒ ตรวจ input (zod ของ op) · ตรวจสิทธิ์ (actorCan) · เรียก handler · เขียน audit = อยู่ที่นี่ที่เดียว
//
// สิ่งที่ **ไม่** อยู่ที่นี่ (เพราะเป็นเรื่องของ HTTP ล้วน ๆ): เพดานอัตรา · Idempotency-Key · confirm/reason
// ของคำสั่งอันตราย · การแปลงเป็น Response — ฝั่ง AI มีด่านของตัวเอง (proposal + ยืนยัน 2 ชั้น)

import type { ZodType } from "zod";
import { writeAudit } from "@/lib/core/audit";
import { withLegalAck } from "@/lib/core/legal-ambient";
import { AT_ONCE_REF, AT_ONCE_UNDO_REF, actorAuditId, actorAuditType, actorCanOp, actorVia, isAgentActor, type ApiActor } from "./actor";
import type { ApiOp } from "./op";
import { currentImmediateTicket, inputHashOf, outsideImmediate, type ImmediateTicket } from "./immediate-ticket";
import { needsProposal } from "./risk";
import { ApiError, nothingWritten, unwrapEnvelope, type ApiErrorDetail, type PagedInfo } from "./respond";

type ZodIssueLike = { path: readonly PropertyKey[]; message: string };

/** issue ของ zod → รูปแบบ `error.details` ของ API (path เป็นจุด เช่น `lines.0.qty`) */
export function detailsOfIssues(issues: readonly ZodIssueLike[]): ApiErrorDetail[] {
  return issues.map((i) => ({ path: i.path.map(String).join("."), message: i.message }));
}

export type OpInputResult =
  | { ok: true; input: unknown }
  | { ok: false; details: ApiErrorDetail[] };

/** ตรวจ payload กับ schema ของ op (ประตูเดียวกับ REST — op ที่ไม่มี schema = ไม่รับ input) */
export function validateOpInput(op: ApiOp, payload: unknown): OpInputResult {
  return validateWith(op.input, payload);
}

/** ตรวจกับ schema ใด ๆ (ฝั่ง AI ใช้กับสคีมาที่ย่อให้ผู้ช่วยกรอกง่ายก่อนแปลงเป็น input ของ op) */
export function validateWith(schema: ZodType | undefined, payload: unknown): OpInputResult {
  if (!schema) return { ok: true, input: undefined };
  const parsed = schema.safeParse(payload);
  if (parsed.success) return { ok: true, input: parsed.data };
  return { ok: false, details: detailsOfIssues(parsed.error.issues) };
}

/** ข้อความไทยสั้น ๆ ของ details (ผู้ช่วย AI ต้องเอาไปบอกผู้ใช้ ไม่ใช่ซองอังกฤษของ REST) */
export function detailsMessageTh(details: ApiErrorDetail[]): string {
  const head = details.slice(0, 3).map((d) => (d.path ? `${d.path}: ${d.message}` : d.message));
  return `ข้อมูลที่ส่งมาไม่ครบหรือผิดรูปแบบ — ${head.join(" · ")}`;
}

export type RunOpArgs = {
  input: unknown;
  /** ค่าที่จับได้จาก path template ของ op เช่น `{ id }` */
  params?: Record<string, string>;
  requestId: string;
  idempotencyKey?: string | null;
  /** เหตุผลของคำสั่งอันตราย — เขียนลง audit (REST อ่านจาก body · AI อ่านจาก payload ของข้อเสนอ) */
  reason?: string;
  /** ฟิลด์เสริมใน `AuditLog.after` (REST ใส่ keyName · AI ใส่ proposalId) */
  audit?: Record<string, unknown>;
  /**
   * CRM C5.5 ▸ RV-3: ห่อ "ด่านก่อน handler" (ตรวจ scope) — REST ส่ง `ctl.beforeHandler` ของ `withIdempotency` มา ⇒ error ชั่วคราว
   * ที่เกิดในช่วงนี้พิสูจน์ได้ว่ายังไม่ได้เขียนอะไร (ปล่อยการจอง · ลองคีย์เดิมได้) · ไม่ส่ง = รันตรง (AI/ผู้เรียกอื่นเหมือนเดิม) ◂
   */
  beforeHandler?: <T>(fn: () => T | Promise<T>) => Promise<T>;
};

export type RunOpResult = { data: unknown; page?: PagedInfo; extra?: Record<string, unknown> };

/**
 * รัน op ในนามของ actor — ตรวจสิทธิ์ → handler → audit (เฉพาะ write/danger)
 * โยน `ApiError` เมื่อสิทธิ์ไม่พอ · error ของ service ปล่อยผ่านขึ้นไปให้ผู้เรียกแปลเอง (`mapError`)
 */
export async function runOpAsActor(op: ApiOp, actor: ApiActor, args: RunOpArgs): Promise<RunOpResult> {
  const ticket = currentImmediateTicket();
  return ticket ? outsideImmediate(() => runAtOnce(ticket, op, actor, args)) : runOp(op, actor, args);
}

/** คำสั่งที่ตั๋วแบบย้อน (`undo`) รันได้ — ชื่อตายตัวที่นี่ ผู้ออกตั๋วเพิ่มเองไม่ได้ (B2-R5 R3) */
const UNDO_TICKET_OPS: ReadonlySet<string> = new Set(["kanban:cards.archive", "kanban:cards.move"]);

/**
 * native B2d ▸ AI ทำทันทีด้วยตั๋วจาก `lib/ai/immediate.ts`: ตั๋วใช้ครั้งเดียว ต้องตรงคำสั่ง ร้าน ระบบ คน และข้อเสนอทุกช่อง ·
 *   ลงมือด้วย op ฉบับประตูแอป (ด่านของปุ่มแอปทุกข้อ) · handler ทำงานนอกบริบทตั๋ว · ปฏิเสธโดยยังไม่เขียน = จดที่ตั๋วให้ใบกลับไปรอคน ◂
 */
async function runAtOnce(t: ImmediateTicket, op: ApiOp, actor: ApiActor, args: RunOpArgs): Promise<RunOpResult> {
  const fits = !t.used && t.opId === op.id && t.op.id === op.id && (t.undo === true ? UNDO_TICKET_OPS.has(`${t.module}:${op.id}`) : op.kind === "write") && actor.kind === "user" && !actor.via && t.module === actor.module && t.tenantId === actor.tenantId && t.systemId === actor.systemId && t.userId === actor.userId && args.audit?.proposalId === t.proposalId && t.expiresAt > Date.now() && t.inputHash === inputHashOf(args.params, args.input);
  t.used = true;
  let started = false;
  try {
    if (!fits) throw new ApiError(403, "human_confirmation_required", "รายการนี้ต้องมีคนในร้านกดยืนยันก่อน", "A person in the shop must confirm this operation.");
    const who: ApiActor = { ...actor, via: "mcp-auto", atOnce: { ref: `${t.undo ? AT_ONCE_UNDO_REF : AT_ONCE_REF}${t.proposalId}`, recheckInTx: t.recheckInTx ?? (async () => true) } };
    await t.check({ actor: who, params: args.params ?? {}, input: args.input, requestId: args.requestId, idempotencyKey: args.idempotencyKey ?? null });
    started = true;
    return await runOp(t.op, who, { ...args, audit: { ...args.audit, grantId: t.grantId, clientName: t.clientName, clientHost: t.clientHost, clientKnown: t.clientKnown } }, true);
  } catch (e) {
    // ยังไม่ถึง handler หรือ handler ปฏิเสธด้วย error ที่ประกาศสถานะ 4xx เอง = ยังไม่ได้เขียนอะไร · นอกนั้น (รวม error ไม่มีสถานะ) = ไม่รู้ผล
    const status = (e as { status?: unknown } | null)?.status;
    t.refused = !started || (typeof status === "number" && status >= 400 && status < 500);
    throw e;
  }
}

async function runOp(op: ApiOp, actor: ApiActor, args: RunOpArgs, ticketed = false): Promise<RunOpResult> {
  const assertScope = (): void => {
    if (!actorCanOp(actor, op)) {
      throw new ApiError(
        403,
        "scope_missing",
        actor.denyMessageTh ?? "ไม่มีสิทธิ์ทำรายการนี้",
        "The actor does not have the permission required for this operation.",
        `ต้องการสิทธิ์ ${op.action}`,
      );
    }
  };
  // CRM C5.5 ▸ RV-3: ด่าน scope อยู่ในเขต beforeHandler เมื่อผู้เรียกส่งมา (REST) — ไม่ส่ง = ตรวจตรงเหมือนเดิมทุกตัวอักษรของผล ◂
  if (args.beforeHandler) await args.beforeHandler(assertScope);
  else assertScope();
  // native B2b ▸ เข็มขัดเส้นที่สอง: ผู้ช่วยรันคำสั่งที่ต้องมีคนยืนยันเองไม่ได้ แม้ทางเรียกลืมตรวจ (คีย์ REST · คนในแอป · คนยืนยันข้อเสนอ ไม่เข้าเงื่อนไข) ◂
  if (!ticketed && isAgentActor(actor) && needsProposal(actor.module ?? op.module ?? "", op)) {
    throw nothingWritten(new ApiError(403, "human_confirmation_required", "รายการนี้ต้องมีคนในร้านกดยืนยันก่อน", "A person in the shop must confirm this operation."));
  }
  const callHandler = async () =>
    unwrapEnvelope(
      await op.handler({
        actor,
        params: args.params ?? {},
        input: args.input,
        requestId: args.requestId,
        idempotencyKey: args.idempotencyKey ?? null,
      }),
    );
  // ACC T1.7 ▸ op เขียน: เปิดบริบทการยืนยันคำเตือนกฎหมายจาก `input.acknowledge` — ด่านลึก (เดือนที่ยื่นแล้วในชั้นลงบัญชี)
  //   อ่านรหัสจากบริบท · ค้างยืนยัน ⇒ LegalAckRequiredError → 409 legal_ack_required (respond.ts) แม้ service จะกลืน error ◂
  const ackRaw = (args.input as { acknowledge?: unknown } | null | undefined)?.acknowledge;
  const env =
    op.kind === "read"
      ? await callHandler()
      : await withLegalAck(
          {
            codes: Array.isArray(ackRaw) ? ackRaw.filter((c): c is string => typeof c === "string") : [],
            actorId: actorAuditId(actor),
            actorType: actorAuditType(actor),
            via: actorVia(actor),
          },
          callHandler,
        );
  // audit เขียนหลังงานสำเร็จเท่านั้น · อ่านอย่างเดียวไม่เขียน (อ่านไม่เปลี่ยนอะไร)
  if (op.kind !== "read") {
    // เป้าหมายของแถว audit — op ที่ประกาศ `auditTarget` ชี้ไปที่ "ของชิ้นนั้น" (สมาชิก/เอกสาร)
    // เพื่อให้เปิดประวัติของชิ้นนั้นแล้วเห็นการแก้ที่มาทาง REST ด้วย · ไม่ประกาศ = ApiOp เหมือนเดิม
    const target = op.auditTarget?.({ params: args.params ?? {}, input: args.input, data: env.data, systemId: actor.systemId }) ?? null;
    await writeAudit({
      tenantId: actor.tenantId,
      actorType: actorAuditType(actor),
      actorId: actorAuditId(actor),
      // `auditAction` มีไว้ให้โมดูลที่คีย์สิทธิ์ 1 ตัวครอบหลาย op บันทึกได้ว่า "op ไหน" (บอร์ดงาน)
      action: op.auditAction ?? op.action,
      targetType: target?.targetType ?? "ApiOp",
      targetId: target?.targetId ?? op.id,
      after: {
        ...(op.auditExtra?.({ params: args.params ?? {}, input: args.input, data: env.data }) ?? {}),
        ...(args.audit ?? {}),
        ...(actor.via ? { via: actor.via } : {}), // native B1 ▸ ช่องทาง (เฉพาะคนในแอป — แถวของคีย์/ผู้ช่วยเหมือนเดิม) ◂
        opId: op.id,
        requestId: args.requestId,
        ...(args.reason ? { reason: args.reason } : {}),
      },
    });
  }
  return env;
}
