// app-view.ts — คำตอบของ op ที่ประตูแอปตัด/ปิดก่อนส่ง (native C2a · ใช้ในช่อง `filter` / `precondition` ของ `app-access.ts`)
//
// 🔴 มีผลเฉพาะประตูแอป — REST ของคีย์ API และข้อเสนอของผู้ช่วยไม่ผ่านไฟล์นี้
// 🔴 ตัวกรองทำงานหลังบันทึกจริงของคำสั่งเขียน ⇒ ห้ามโยน error: ถามสิทธิ์ดูเบอร์ไม่สำเร็จ = ถือว่าดูไม่ได้ (ปิดไว้ก่อน)

import type { ApiActor } from "@/lib/api/actor";
import type { AppGuard, AppOpen } from "@/lib/api/app-access";
import { assignableOwners } from "../deals";
import { hiddenFieldKeys } from "../object-schema";
import { crmActorOf, crmCtxOf, searchNamesOnly } from "./actor";
import { crmApiError } from "./http-errors";
import { maskPiiDeep } from "./serialize";

type Filter = NonNullable<AppOpen["filter"]>;
type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

const CONTACT_KEYS = ["phone", "email", "lineUserId"];
/** ร้านตั้งช่องติดต่อของลูกค้า/บริษัทเป็นข้อมูลอ่อนไหว และคนนี้ไม่อยู่ในนโยบายที่ดูได้ */
async function contactHidden(actor: ApiActor): Promise<boolean> {
  const [c, a] = [crmCtxOf(actor), crmActorOf(actor)];
  const hidden = await Promise.all([hiddenFieldKeys(c, "contact", a), hiddenFieldKeys(c, "company", a)]).then((x) => x.flat(), () => CONTACT_KEYS);
  return hidden.some((k) => CONTACT_KEYS.includes(k));
}

const EMAIL = /^\S+@\S+$/;
const STAFF_NAME = new Set(["ownerName", "byName", "detail"]);
const NAMELESS = "ผู้ใช้";
/** บริการดีล/ผู้ติดต่อใช้อีเมลแทนชื่อเมื่อพนักงานไม่ได้ตั้งชื่อ — แอปไม่ส่งอีเมลพนักงาน (`detail` ของไทม์ไลน์ดีล = ชื่อคนที่ย้ายขั้น) */
function withoutStaffEmail(v: unknown, person = false): unknown {
  if (Array.isArray(v)) return v.map((x) => withoutStaffEmail(x, person));
  if (!isRow(v)) return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => {
      if (typeof x === "string") return [k, (STAFF_NAME.has(k) || (person && k === "name")) && EMAIL.test(x) ? NAMELESS : x];
      return [k, withoutStaffEmail(x, k === "owner" || k === "collaborators")];
    }),
  );
}

/** ใช้กับทุก op ที่เปิด: ไม่มีอีเมลพนักงาน · เบอร์/อีเมล/LINE ของลูกค้าที่คนนี้ดูไม่ได้ถูกปิดทุกที่ในคำตอบ รวมที่พิมพ์ไว้ในชื่อดีล/โน้ต */
export const asAllowed: Filter = async (data, { actor }) => {
  const out = withoutStaffEmail(data);
  return (await contactHidden(actor)) ? maskPiiDeep(out) : out;
};

/** ดีลรายตัว: หน้าเว็บบอกแค่ว่า "มีรายการรออนุมัติ" (`deal.hasPendingLines`) และไม่แสดงโน้ตในประวัติขั้น */
export const dealAsOnWeb: Filter = async (data, ctx) => {
  if (!isRow(data)) return asAllowed(data, ctx);
  const { pendingLines: _pending, history, ...rest } = data;
  const rows = Array.isArray(history) ? history.map((h) => { if (!isRow(h)) return h; const { note: _note, ...r } = h; return r; }) : [];
  return asAllowed({ ...rest, history: rows }, ctx);
};

/**
 * คนที่ดูเบอร์/อีเมลไม่ได้ ค้นลูกค้าได้จากชื่อที่ตาเห็นเท่านั้น — ตัดตั้งแต่ในคำค้นของฐานข้อมูล
 * 🔴 ห้ามย้ายไปตัดใน `filter`: ตัดหลังแบ่งหน้า ⇒ จำนวนแถวและ `nextCursor` ยังบอกได้ว่าเบอร์ตรง
 */
export const searchWhatIsShown: AppGuard = async ({ actor, input }) => {
  if (input.q && (await contactHidden(actor))) searchNamesOnly(actor);
};

const FOUND_KEYS = [
  "id", "name", "firstName", "lastName", "phone", "email", "jobTitle", "companyId", "companyName", "lifecycleStage", "leadStatus", "scoreBand",
  "ownerUserId", "ownerName", "tags", "marketingOptOut", "lastActivityAt", "createdAt",
];
/** ผลค้นลูกค้า = ช่องที่หน้ารายชื่อแสดง */
export const contactsFound: Filter = async (data, ctx) => {
  const items = isRow(data) && Array.isArray(data.items) ? data.items.filter(isRow) : [];
  const rows = items.map((x) => Object.fromEntries(FOUND_KEYS.filter((k) => k in x).map((k) => [k, x[k]])));
  return asAllowed({ items: rows, nextCursor: null }, ctx);
};

/** คำสั่งเขียนที่คืนลูกค้าทั้งแถว: หน้าเว็บบอกแค่ว่า "ผูกจากแชทแล้ว" ⇒ ไม่ส่งรหัส LINE และรหัสตัวตนกลาง */
export const contactAsOnWeb: Filter = async (data, ctx) => {
  if (!isRow(data) || !isRow(data.contact)) return asAllowed(data, ctx);
  const { partyId: _party, lineUserId: _line, ...contact } = data.contact;
  return asAllowed({ ...data, contact }, ctx);
};

/** บริษัท: รหัสตัวตนกลางและรหัสผู้ติดต่อบัญชีเป็นของภายใน — หน้าเว็บไม่แสดง */
const internalIds = (v: unknown): unknown => {
  if (!isRow(v)) return v;
  const { partyId: _party, accountContactId: _acc, ...rest } = v;
  return rest;
};
export const companyAsOnWeb: Filter = async (data, ctx) => {
  if (!isRow(data)) return asAllowed(data, ctx);
  const out = { ...data, ...("company" in data ? { company: internalIds(data.company) } : {}), ...(Array.isArray(data.items) ? { items: data.items.map(internalIds) } : {}) };
  return asAllowed(out, ctx);
};

/** ผู้รับที่เลือกได้ = คนในรายการของ `deals.owners.list` (รับคำเชิญแล้ว + ใช้ CRM ได้) — คนอื่น 422 ข้อความเดียว ไม่บอกว่าเขาเป็นใคร */
const assignable = (key: string, rule?: string): AppGuard => async ({ actor, input }) => {
  const to = input[key];
  if (typeof to !== "string" || !to || to === rule) return;
  if ((await assignableOwners(crmCtxOf(actor), crmActorOf(actor))).some((p) => p.id === to)) return;
  const th = "ผู้ดูแลที่เลือกยังใช้ระบบ CRM ของร้านนี้ไม่ได้ — เลือกคนอื่นจากรายชื่อ";
  throw crmApiError(422, "validation", th, "The chosen owner is not an active CRM user of this shop.", undefined, [{ path: key, message: th }]);
};
export const ownerCanUseCrm = assignable("ownerUserId");
export const userCanUseCrm = assignable("userId");
/** ลูกค้าใหม่ส่ง `auto` ได้ = ให้กฎมอบหมายของร้านเลือก */
export const newContactOwnerCanUseCrm = assignable("ownerUserId", "auto");

/** ที่มาของความยินยอมที่พนักงานบันทึก = STAFF เท่านั้น (เท่าปุ่มเว็บ) — ค่าปริยายของ op คือ "ระบบภายนอก" จึงต้องส่งมาให้ชัด */
export const recordedByStaff: AppGuard = ({ input }) => {
  if (input.source === "STAFF") return;
  const th = "ส่ง source เป็น STAFF — แอปบันทึกความยินยอมในนามพนักงานเท่านั้น";
  throw crmApiError(422, "validation", th, "Send source: STAFF; the app records consent on behalf of staff only.", undefined, [{ path: "source", message: th }]);
};
