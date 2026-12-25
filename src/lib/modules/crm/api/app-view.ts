// app-view.ts — คำตอบของ op ที่ประตูแอปตัด/ปิดก่อนส่ง (native C2a · ใช้ในช่อง `filter` / `precondition` ของ `app-access.ts`)
//
// 🔴 มีผลเฉพาะประตูแอป — REST ของคีย์ API และข้อเสนอของผู้ช่วยไม่ผ่านไฟล์นี้
// 🔴 ตัวกรองทำงานหลังบันทึกจริงของคำสั่งเขียน ⇒ ห้ามโยน error: ถามสิทธิ์ดูเบอร์ไม่สำเร็จ = ถือว่าดูไม่ได้ (ปิดไว้ก่อน)

import type { ApiActor } from "@/lib/api/actor";
import type { AppGuard, AppOpen } from "@/lib/api/app-access";
import { assignableOwners } from "../deals";
import { hiddenFieldKeys } from "../object-schema";
import { thaiSearchVariants } from "../thai-text";
import { crmActorOf, crmCtxOf } from "./actor";
import { crmApiError } from "./http-errors";
import { maskPiiDeep } from "./serialize";

type Filter = NonNullable<AppOpen["filter"]>;
type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);

const CONTACT_KEYS = ["phone", "email", "lineUserId"];
/** ร้านตั้งช่องติดต่อของลูกค้าเป็นข้อมูลอ่อนไหว และคนนี้ไม่อยู่ในนโยบายที่ดูได้ */
async function contactHidden(actor: ApiActor): Promise<boolean> {
  const hidden = await hiddenFieldKeys(crmCtxOf(actor), "contact", crmActorOf(actor)).catch(() => CONTACT_KEYS);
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

const FOUND_KEYS = [
  "id", "name", "firstName", "lastName", "phone", "email", "jobTitle", "companyId", "companyName", "lifecycleStage", "leadStatus", "scoreBand",
  "ownerUserId", "ownerName", "tags", "marketingOptOut", "lastActivityAt", "createdAt",
];
/** ผลค้นลูกค้า = ช่องที่หน้ารายชื่อแสดง · คนที่ดูเบอร์/อีเมลไม่ได้: เหลือเฉพาะแถวที่ "ชื่อ" ตรงคำค้น (ค้นด้วยเบอร์แล้วเจอ = ยืนยันเบอร์ที่ปิดไว้) */
export const contactsFound: Filter = async (data, ctx) => {
  const items = isRow(data) && Array.isArray(data.items) ? data.items.filter(isRow) : [];
  let rows = items.map((x) => Object.fromEntries(FOUND_KEYS.filter((k) => k in x).map((k) => [k, x[k]]))) as Row[];
  if (await contactHidden(ctx.actor)) {
    const words = thaiSearchVariants(String(ctx.input.q ?? "").trim()).map((w) => w.toLowerCase());
    rows = (maskPiiDeep(rows) as Row[]).filter((x) => [x.name, x.firstName, x.lastName].some((s) => typeof s === "string" && words.some((w) => s.toLowerCase().includes(w))));
  }
  return withoutStaffEmail({ items: rows, nextCursor: null });
};

/** ผู้รับที่เลือกได้ = คนในรายการของ `deals.owners.list` (รับคำเชิญแล้ว + ใช้ CRM ได้) — คนอื่น 422 ข้อความเดียว ไม่บอกว่าเขาเป็นใคร */
const assignable = (key: string): AppGuard => async ({ actor, input }) => {
  const to = input[key];
  if (typeof to !== "string" || !to) return;
  if ((await assignableOwners(crmCtxOf(actor), crmActorOf(actor))).some((p) => p.id === to)) return;
  const th = "ผู้ดูแลที่เลือกยังใช้ระบบ CRM ของร้านนี้ไม่ได้ — เลือกคนอื่นจากรายชื่อ";
  throw crmApiError(422, "validation", th, "The chosen owner is not an active CRM user of this shop.", undefined, [{ path: key, message: th }]);
};
export const ownerCanUseCrm = assignable("ownerUserId");
