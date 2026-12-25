// actor.ts — ผู้กระทำของ op งานบุคคล → ผู้ดู/ผู้ใช้ที่บริการของ HR รู้จัก (ใบ H4.8 · HRAPI-0 มติ R2)
//
// ผู้กระทำ 3 แบบ (ทุก op ใช้ฟังก์ชันชุดเดียวกัน):
//   (ก) คีย์ API ทาง REST · (ข) คีย์ API ทาง MCP/ประตูเครื่องมือ (`hrToolKeyActor` โหลดผู้ออกจากแถวคีย์) → ผู้ออกคีย์ต้องยังเป็นเจ้าของร้าน (ยอมรับแล้ว)
//       ไม่ใช่ = 403 forbidden ข้อความคงที่ · scope ของคีย์ตรวจก่อนเสมอ (แกน + `needs`)
//   (ค) คน (`assistant` = ถามผู้ช่วย ทั้งในแอปและทางแอปภายนอกที่เชื่อมด้วย OAuth — ผู้ดู = คนนั้น ไม่ใช่เจ้าของร้าน · `user` = กดยืนยันข้อเสนอ) → แถว Membership ในฐาน ณ คำขอนี้ (`loadHrPerson`) — ไม่เชื่อสิทธิ์ที่ส่งมา
//
// ผู้ดูที่ส่งให้บริการ:
//   `hrOpViewer(actor)`   สมาชิกภาพจริง: คีย์ = เจ้าของร้านผู้ออก · คน = คนนั้น — **งานเขียนทุกตัว + ตัวอ่านใหม่** (ผลต้องผ่าน serializer แบบ allow-list เสมอ)
//   `hrOpUserId(actor)`   User.id จริงของคนนั้น (คอลัมน์ …ById ไม่มี FK ในฐาน แต่ห้ามใส่ "apikey:…" — ประวัติต้องชี้คนจริง)
//   `hrSelfEmployee(actor)` พนักงานที่บัญชีนี้ผูกอยู่ในระบบนี้ (op ของตัวพนักงานเอง) · `hrExpected(actor)` ยอดที่คนเห็นตอนกด (basis แบบ object)
//   `hrReadViewer(actor)` 🔴 เฉพาะ op ของ H4.8 (H48_READ_OPS — op อื่นเรียก = โยน) · ตัวอ่าน 10 ตัวของ H4.8 ที่ตัดสินจาก "ผู้ดูที่ส่งมา": คน = คนนั้น (สาขา/เงินเดือนเท่าหน้าจอ) · คีย์ = ผู้ดูสังเคราะห์เดิม
//      `{ role: "STAFF", unitAccess: ["*"], permissions: scope ของคีย์ (ตัด hr.payroll.read), userId: "apikey:<keyId>" }`
//      (คงไว้เพื่อให้คำตอบ REST เดิมไม่เปลี่ยน และไม่เห็นข้อมูลอ่อนไหวแม้ก่อนถึง serializer) · ห้ามใช้กับงานเขียน
// 🔴 คีย์ที่ไม่ได้ผูกระบบ HR นี้ (คีย์กลาง · คีย์ของระบบอื่น) ได้ actor ที่ `can()` เป็นเท็จทุกตัว ⇒ แกนตอบ 403 scope_missing
//    ไบต์เดียวกับคีย์ผูกระบบที่ไม่มี scope ของ HR (dispatch.ts เป็นผู้บอกว่าผูกหรือไม่)
import { actorAuditId, actorAuditType, membershipFromScopes, type ApiActor } from "@/lib/api/actor";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";
import { employeeOfUser, listRemovedEmployees } from "../service";
import { hrPersonCan, hrPersonCanOp, type HrApiOp, type HrViewer } from "./access";
import { hrNotLinked } from "./http-errors";

/** ข้อความไทยเมื่อคีย์ไม่มีสิทธิ์ทำ op ของระบบงานบุคคล */
export const HR_DENY_TH = "คีย์นี้ไม่มีสิทธิ์ทำรายการนี้ในระบบงานบุคคล";
/** ผู้ออกคีย์ไม่ได้เป็นเจ้าของร้านแล้ว (มติ Q2) — ข้อความคงที่ ไม่บอกชื่อ/บทบาท */
export const HR_ISSUER_FORBIDDEN_TH = "คีย์นี้ออกโดยผู้ที่ไม่ได้เป็นเจ้าของร้านแล้ว — ออกคีย์ใหม่";
const HR_ISSUER_FORBIDDEN_EN = "This key was issued by someone who is no longer the shop owner. Issue a new key.";
/** scope ที่ผู้ดูสังเคราะห์ไม่ถือ (ข้อมูลเงินเดือนอ่านผ่านผู้ออกคีย์ + serializer เท่านั้น) */
const NOT_ON_SYNTHETIC = new Set(["hr.payroll.read"]);

/** ผลตรวจเนื้อคำขอเขียนที่ dispatch.ts อ่านไว้ก่อน (ยังไม่ปฏิเสธ — ปฏิเสธใน op หลังด่านระบบ/เพดาน/สิทธิ์ของแกน · รอบแก้ 2 ข้อ 3) */
export type HrWriteVerdict = { badContentType: boolean; poisonKey: string | null } | null;
type ActorInput = { tenantId: string; systemId: string; keyId: string; keyName: string; scopes: string[]; createdById?: string | null; bound: boolean; write?: HrWriteVerdict; via?: "rest" | "tool" };
type IssuerRow = { role: string; unitAccess: unknown; permissions: unknown } | null;
type ActorExtra = { issuerId: string | null; bound: boolean; issuer?: Promise<IssuerRow>; write: HrWriteVerdict; via: "rest" | "tool"; person?: HrViewer; opId?: string; expect?: HrExpect; expectRead?: boolean; self?: Promise<HrSelf | null>; grantId?: string; payWithheld?: boolean };
type HrExpect = Readonly<Record<string, string | number | boolean | null>>;
/** พนักงานของบัญชีนี้ */
export type HrSelf = { employeeId: string; name: string; unitId: string | null };

/** ข้อมูลที่แกนไม่มีช่องให้ (ผู้ออกคีย์ · ผูกระบบไหม) — ผูกกับ object ของ actor ต่อคำขอ */
const EXTRA = new WeakMap<ApiActor, ActorExtra>();

/** `ApiActor` ของแกน REST สำหรับคีย์ของระบบงานบุคคล — `bound` = คีย์ผูกระบบ HR ที่คำขอนี้ทำงานอยู่ */
export function hrApiKeyActor(input: ActorInput): ApiActor {
  const scopes = input.bound ? [...input.scopes] : [];
  const actor: ApiActor = {
    kind: "apikey",
    ...(input.via === "tool" ? { via: "assistant" as const } : {}), // B2-R1 (R1-4) ▸ คีย์ทางเครื่องมือ = ผู้ช่วย (เข็มขัดใน runOpAsActor) · REST ไม่เปลี่ยน ◂
    module: "hr",
    tenantId: input.tenantId,
    systemId: input.systemId,
    keyId: input.keyId,
    keyName: input.keyName,
    userId: null,
    scopes: [...input.scopes],
    membership: { ...membershipFromScopes(scopes), unitAccess: ["*"] },
    // STAFF ตรงตัว — scope ที่ไม่ได้ติ๊ก = ไม่มีสิทธิ์ · คีย์ไม่ผูกระบบนี้ = ไม่มีสิทธิ์ใดเลย
    can: (action) => input.bound && scopes.includes(action),
    denyMessageTh: HR_DENY_TH,
  };
  EXTRA.set(actor, { issuerId: input.createdById ?? null, bound: input.bound, write: input.write ?? null, via: input.via ?? "rest" });
  return actor;
}

/**
 * (ข) คีย์ API ทางเครื่องมือ (MCP · /api/v1/ai/tools) — actor ของ AI ไม่มีผู้ออกคีย์ ⇒ อ่านจากแถวคีย์ (ร้านนี้ · ยังไม่ถูกเพิกถอน/หมดอายุ)
 * scope/ระบบ = ค่าในแถว · คีย์ที่ไม่ได้ผูกระบบ HR ของร้านนี้ = null (กติกาเดียวกับ REST)
 */
export async function hrToolKeyActor(tenantId: string, keyId: string): Promise<ApiActor | null> {
  const db = tenantDb({ tenantId });
  const k = await db.apiKey.findFirst({ where: { id: keyId, revokedAt: null }, select: { id: true, name: true, systemId: true, scopesJson: true, expiresAt: true, createdById: true } });
  if (!k?.systemId || (k.expiresAt && k.expiresAt.getTime() <= Date.now())) return null;
  if (!(await db.appSystem.findFirst({ where: { id: k.systemId, type: "HR" }, select: { id: true } }))) return null;
  const scopes = Array.isArray(k.scopesJson) && (k.scopesJson as unknown[]).every((s) => typeof s === "string") ? (k.scopesJson as string[]) : [];
  return hrApiKeyActor({ tenantId, systemId: k.systemId, keyId: k.id, keyName: k.name, scopes, createdById: k.createdById, bound: true, via: "tool" });
}

/** (ค) คนในร้านจากฐาน — ยอมรับแล้ว · `role` (ของ session) ต้องตรงกับฐาน · ไม่ผ่าน = null */
export async function loadHrPerson(tenantId: string, userId: string | null | undefined, role?: string): Promise<HrViewer | null> {
  if (!userId) return null;
  const m = await tenantDb({ tenantId }).membership.findFirst({ where: { tenantId, userId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!m || (role !== undefined && String(m.role) !== role)) return null;
  return {
    role: m.role,
    unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as unknown[]).filter((u): u is string => typeof u === "string") : [],
    permissions: m.permissions && typeof m.permissions === "object" && !Array.isArray(m.permissions) ? (m.permissions as Record<string, unknown>) : {},
    userId,
  };
}

/** actor ของคน (ผลของ `loadHrPerson` เท่านั้น) — `can` = ด่านของหน้าจอ (access.ts) · `op` = งานที่กำลังทำ */
export function hrPersonActor(kind: "assistant" | "user", ctx: { tenantId: string; systemId: string }, person: HrViewer, op?: HrApiOp): ApiActor {
  const actor: ApiActor = {
    kind,
    module: "hr",
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    userId: person.userId,
    keyName: kind === "user" ? "ผู้ช่วย AI (ผู้ใช้ยืนยัน)" : "ผู้ช่วย AI",
    scopes: [],
    membership: { role: person.role, unitAccess: [...person.unitAccess], permissions: { ...person.permissions } },
    can: (action) => (op && action === op.action ? hrPersonCanOp(person, op) : !(hrPayWithheld(actor) && PAY_READ.has(action)) && hrPersonCan(person, action)),
    denyMessageTh: "บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้ในระบบงานบุคคล — ขอสิทธิ์จากเจ้าของร้าน",
  };
  EXTRA.set(actor, { issuerId: null, bound: true, write: null, via: "tool", person });
  return actor;
}

export const hrActorVia = (actor: ApiActor): "rest" | "tool" => EXTRA.get(actor)?.via ?? "rest";
/** คนใน actor (null = คีย์ / actor ที่ไม่ได้สร้างจากไฟล์นี้) */
export const hrPersonOf = (actor: ApiActor): HrViewer | null => EXTRA.get(actor)?.person ?? null;

/** คนนี้เรียกมาทางแอปภายนอกที่เชื่อมด้วย OAuth (tools.ts เท่านั้น) — ลงประวัติการอ่านเงินเดือนว่าข้อมูลออกไปทางการเชื่อมไหน */
export function bindHrGrant(actor: ApiActor, grantId: string, o: { payWithheld?: boolean } = {}): void {
  const x = EXTRA.get(actor);
  if (!x) return;
  x.grantId = grantId;
  x.payWithheld = o.payWithheld === true;
}
const PAY_READ: ReadonlySet<string> = new Set(["hr.payroll.read", "hr.payrun.read"]);
/** มาทางแอปที่คนเชื่อมโดยไม่ได้ติ๊กหัวข้อเงินเดือน (HRAPI-FINAL-FIX F2) — เครื่องมือของหัวข้ออื่นตอบโดยไม่มียอดเงิน แม้คนนั้นเองเห็นเงินเดือน */
export const hrPayWithheld = (actor: ApiActor): boolean => EXTRA.get(actor)?.payWithheld === true;

/** ผู้กระทำมีสิทธิ์นี้ไหม (คีย์ = scope ตรงตัวของคีย์ที่ผูกระบบนี้ · คน = ด่านหน้าจอ) — ใช้ตรวจซ้ำใน handler */
export const hrCan = (actor: ApiActor, scope: string): boolean => actor.can(scope);

/** op ที่กำลังทำ + ยอดที่คนเห็น (จาก payload ของข้อเสนอ) — เรียกจาก op.ts / tools.ts เท่านั้น */
export function bindHrOp(actor: ApiActor, opId: string, expect?: HrExpect): void {
  const x = EXTRA.get(actor);
  if (!x) return;
  x.opId = opId;
  if (expect) x.expect = expect;
}
/**
 * ค่าที่คนเห็นบนการ์ดตอนเสนอ (object ที่ `hr.basis` คืน) — ส่งให้บริการเทียบ **ในธุรกรรมเดียวกับการเขียน** (เช่น `expect` ของ approvePayrollRunAs)
 *   ไม่มี (ไม่ได้มาจากข้อเสนอ) = โยน: งานที่ต้องเทียบยอด ห้ามเดินต่อโดยไม่มียอด
 */
export function hrExpected<T extends HrExpect = HrExpect>(actor: ApiActor): T {
  const x = EXTRA.get(actor);
  if (!x?.expect) throw new Error("hrExpected: ไม่มียอดจากข้อเสนอ");
  x.expectRead = true;
  return x.expect as T;
}
export const hrExpectedUnread = (actor: ApiActor): boolean => EXTRA.get(actor)?.expectRead !== true;

/** พนักงานที่ยังทำงานอยู่ในระบบนี้ซึ่งผูกกับบัญชีของคนใน actor (อ่านครั้งเดียวต่อคำขอ) — คีย์/ไม่ผูก = 403 */
export async function hrSelfEmployee(actor: ApiActor): Promise<HrSelf> {
  const x = EXTRA.get(actor);
  const uid = x?.person?.userId;
  if (!x || !uid) throw hrNotLinked();
  x.self ??= tenantDb({ tenantId: actor.tenantId, systemId: actor.systemId })
    .hrEmployee.findMany({ where: { linkedUserId: uid, active: true }, orderBy: { createdAt: "asc" }, take: 5, select: { id: true, name: true, unitId: true, active: true, employmentStatus: true } })
    .then((rows) => {
      const e = rows.find((r) => !isEndedEmployee(r));
      return e ? { employeeId: e.id, name: e.name, unitId: e.unitId } : null;
    });
  const self = await x.self;
  if (!self) throw hrNotLinked();
  return self;
}
/**
 * ด่าน "บัญชีผูกกับพนักงาน" ของ op person (op.ts · tools.ts)
 *   `ended` (การอ่านเท่านั้น · HRAPI-10) = พ้นสภาพแล้วยังอ่านประวัติของตัวเองได้ เท่าหน้า "ของฉัน" (self.ts resolveSelf) · งานเขียน = ต้องยังทำงานอยู่
 */
export async function assertHrSelf(actor: ApiActor, o: { ended?: boolean } = {}): Promise<void> {
  if (!o.ended) return void (await hrSelfEmployee(actor));
  const uid = hrPersonOf(actor)?.userId;
  if (!uid || (await employeeOfUser(actor.tenantId, uid))?.systemId !== actor.systemId) throw hrNotLinked();
}

/** op ที่ใช้ `hrReadViewer` ได้ (ของเดิม H4.8 — ห้ามเพิ่ม: ผู้ดูสังเคราะห์เห็นทุกสาขา) */
export const H48_READ_OPS: ReadonlySet<string> = new Set(["units.list", "employees.list", "employees.get", "shifts.list", "roster.list", "attendance.day", "attendance.month", "leavePolicies.list", "leaves.list", "leaveBalances.list", "leaves.create"]);

/** ผู้ดูของตัวอ่าน H4.8 แบบ "ตัดสินจากผู้ดูที่ส่งมา" (ดูหัวไฟล์) — คน = ตัวเขาเอง · คีย์ = ผู้ดูสังเคราะห์ */
export function hrReadViewer(actor: ApiActor): HrViewer {
  const opId = EXTRA.get(actor)?.opId;
  if (!opId || !H48_READ_OPS.has(opId)) throw new Error(`hrReadViewer ใช้ได้เฉพาะ op เดิมของ H4.8 (${opId ?? "ไม่รู้ op"}) — ใช้ hrOpViewer`);
  const person = hrPersonOf(actor);
  if (person) return person;
  const bound = EXTRA.get(actor)?.bound === true;
  const perms: Record<string, boolean> = {};
  if (bound) for (const s of actor.scopes) if (s.startsWith("hr.") && !NOT_ON_SYNTHETIC.has(s)) perms[s] = true;
  return { role: "STAFF", unitAccess: ["*"], permissions: perms, userId: `apikey:${actor.keyId ?? ""}` };
}

/** สมาชิกภาพปัจจุบันของผู้ออกคีย์ (อ่านครั้งเดียวต่อคำขอ) — ยอมรับแล้วเท่านั้น */
function issuerRow(actor: ApiActor): Promise<IssuerRow> {
  const x = EXTRA.get(actor);
  if (!x || !x.issuerId) return Promise.resolve(null);
  if (!x.issuer) {
    const issuerId = x.issuerId;
    x.issuer = tenantDb({ tenantId: actor.tenantId })
      .membership.findFirst({ where: { tenantId: actor.tenantId, userId: issuerId, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } })
      .then((m) => (m ? { role: String(m.role), unitAccess: m.unitAccess, permissions: m.permissions } : null));
  }
  return x.issuer;
}

/**
 * สมาชิกภาพจริงที่บริการของ HR ใช้ตัดสิน (มติ R2) — คน = ตัวเขา · คีย์ = เจ้าของร้านผู้ออกคีย์ (ไม่ใช่แล้ว = 403 forbidden ข้อความคงที่) ·
 * actor ที่ไม่ได้สร้างจากไฟล์นี้ = ปฏิเสธ (ปิดไว้ก่อน)
 */
export async function hrOpViewer(actor: ApiActor): Promise<HrViewer> {
  const person = hrPersonOf(actor);
  if (person) return person;
  const m = actor.kind === "apikey" ? await issuerRow(actor) : null;
  const uid = EXTRA.get(actor)?.issuerId;
  if (!m || m.role !== "OWNER" || !uid) throw nothingWritten(new ApiError(403, "forbidden", HR_ISSUER_FORBIDDEN_TH, HR_ISSUER_FORBIDDEN_EN));
  return { role: "OWNER", unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [], permissions: (m.permissions ?? {}) as Record<string, unknown>, userId: uid };
}
/** ด่านของทุก op (op.ts) — ผู้กระทำต้องมีสมาชิกภาพจริงอยู่เบื้องหลัง */
export async function assertHrActor(actor: ApiActor): Promise<void> {
  await hrOpViewer(actor);
}
/** User.id ของคนจริงที่รับผิดชอบงานนี้ (ผู้ออกคีย์ · คนกดยืนยัน) */
export const hrOpUserId = async (actor: ApiActor): Promise<string> => (await hrOpViewer(actor)).userId;

/** user id ของคนที่ผูกกับพนักงาน เป็นเจ้าของร้าน (ยอมรับแล้ว) ไหม — ใบลาของเจ้าของร้านอนุมัติทันที (F6) จึงห้ามยื่นผ่าน API */
export async function isShopOwner(tenantId: string, userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const m = await tenantDb({ tenantId }).membership.findFirst({ where: { tenantId, userId, role: "OWNER", acceptedAt: { not: null } }, select: { id: true } });
  return !!m;
}

/** ประวัติการอ่านข้อมูลเงินเดือนผ่านคีย์/ผู้ช่วย (R8 — id/ชนิด/งวดเท่านั้น ไม่มีชื่อ/ยอดเงิน) · เขียนไม่ได้ = โยน ⇒ ไม่ส่งข้อมูลออก (ปิดไว้ก่อน) */
export async function auditPayRead(actor: ApiActor, action: string, targetType: string, targetId: string, after: Record<string, string | number | null>): Promise<void> {
  await tenantDb({ tenantId: actor.tenantId }).auditLog.create({ data: { tenantId: actor.tenantId, actorType: actorAuditType(actor), actorId: actorAuditId(actor), action, targetType, targetId, after: { ...after, ...(EXTRA.get(actor)?.grantId ? { viaGrantId: EXTRA.get(actor)!.grantId! } : {}) } } });
}

/** พนักงานที่พ้นสภาพแล้ว (active=false) ของระบบนี้ — API รอบแรกซ่อนทุกที่ (มติรอบแก้ ข้อ 5): รายคน · การมาทำงาน · ใบลา · สลิป · ยื่นใบลา = 404 เหมือน id ที่ไม่มี */
const ENDED_CAP = 10_000;
export async function endedEmployeeIds(ctx: { tenantId: string; systemId: string }): Promise<Set<string>> {
  return new Set((await listRemovedEmployees(ctx, ENDED_CAP)).map((e) => e.id));
}
/** ในชุดนี้ใครพ้นสภาพแล้วบ้าง (อ่านเฉพาะ id ที่ถาม — ไม่โหลดทั้งทะเบียน) */
export async function endedAmong(ctx: { tenantId: string; systemId: string }, ids: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>();
  const uniq = [...new Set(ids)];
  for (let i = 0; i < uniq.length; i += 1_000) for (const e of await tenantDb(ctx).hrEmployee.findMany({ where: { id: { in: uniq.slice(i, i + 1_000) }, OR: [{ active: false }, { employmentStatus: "ENDED" }] }, select: { id: true } })) out.add(e.id);
  return out;
}
/** แถวพนักงาน (รูปใดก็ได้) พ้นสภาพแล้วไหม */
export const isEndedEmployee = (e: { active?: unknown; employmentStatus?: unknown } | null | undefined): boolean => !e || e.active === false || e.employmentStatus === "ENDED";

/**
 * ด่านเนื้อคำขอเขียน (มติรอบแก้ ข้อ 6 · ลำดับตามรอบแก้ 2 ข้อ 3): เรียกจาก op.ts หลังด่านคีย์/ระบบ/เพดาน/สิทธิ์ของแกนผ่านแล้ว ⇒
 * คีย์ของระบบอื่น/ไม่มีสิทธิ์เขียนได้ 403 แบบเดียวกับการอ่านเสมอ (ไม่เคยได้ 415/422 ก่อน) · ปฏิเสธก่อนเขียนทุกอย่าง (nothingWritten)
 */
export function assertHrWriteBody(actor: ApiActor): void {
  const w = EXTRA.get(actor)?.write;
  if (!w) return;
  if (w.badContentType) throw nothingWritten(new ApiError(415, "invalid_json", "ต้องส่งเนื้อคำขอเป็น JSON พร้อมส่วนหัว Content-Type: application/json", "Send the body as JSON with Content-Type: application/json."));
  if (w.poisonKey) throw nothingWritten(new ApiError(422, "validation", "ข้อมูลที่ส่งมาไม่ถูกต้องตามรูปแบบที่กำหนด", "Request payload failed validation.", undefined, [{ path: w.poisonKey, message: "ช่องนี้ไม่มีในคำขอนี้" }]));
}
