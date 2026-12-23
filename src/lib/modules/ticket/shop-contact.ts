// ─────────────────────────────────────────────────────────────
// ticket/shop-contact.ts — ช่องทางติดต่อร้านบนหน้าซื้อตั๋วของลูกค้า (อ่านอย่างเดียว) · RUN TRIPS K1.3 b2c
//
// ไม่มีช่องค่าตั้งใหม่ (ทะเบียนค่าตั้งตั๋วไม่มีช่องนี้) — ใช้ของที่ร้านตั้งไว้แล้วและลูกค้าเห็นอยู่แล้วที่อื่น:
//   เบอร์ = เบอร์ใบเสร็จของสาขานี้ → เบอร์หัวใบเสร็จของ POS ที่ผูกหน่วย · ไม่มี ⇒ ไม่แสดง
//   🔴 ห้ามถอยไปเบอร์ในสมุดบัญชี (AccountSettings.phone) — อาจเป็นเบอร์ส่วนตัวของเจ้าของที่ไม่ได้ตั้งใจให้ลูกค้าเห็น (มติผู้คุม 23 ธ.ค.)
//   LINE  = OA ที่ตั้งให้สาขา (messaging.lineConnectionId) → OA ที่ติดป้ายหน่วยนี้ → OA เดียวของร้านที่ไม่ได้ติดป้ายหน่วยอื่น · ก้ำกึ่ง (หลาย OA) หรือร้านปิด/หมดอายุ ⇒ ไม่แสดง
//   ⚠️ OQ293: วันนี้โมดูลแชทไม่เก็บ basicId ลง ChatChannelConnection.meta ตอนเชื่อม ⇒ LINE ยังไม่ขึ้นหน้าลูกค้าของร้านใดเลย จนกว่าโมดูลแชทจะเก็บ + เติมย้อนหลัง
// 🔴 ทุกแถวผูก tenantId · ไม่คืน id/ชื่อบัญชี/กุญแจของการเชื่อมต่อ · อ่านไม่ได้ ⇒ ว่าง ไม่ throw (หน้าออเดอร์ต้องเปิดได้)
// ─────────────────────────────────────────────────────────────
import { tenantDb } from "@/lib/core/db";
import { resolveSettings } from "@/lib/core/settings";
import { gateOf } from "./public-buy";
import type { Tx } from "./quota";

export type PublicShopContact = { phone: string | null; line: string | null };
const LINE_KEY = "messaging.lineConnectionId";
const LINE_ID_RE = /^@[A-Za-z0-9._-]{1,40}$/;

/** จำนวนหลักเต็มของเบอร์ไทย: 02 = 9 · 0x อื่น = 10 · +66 2 = 10 · +66 อื่น = 11 · อื่น (สายด่วน/ต่างประเทศ) ไม่รู้ ⇒ null */
const fullLen = (d: string, plus: boolean): number | null => (d.startsWith("02") ? 9 : d.startsWith("0") ? 10 : plus && d.startsWith("66") ? (d[2] === "2" ? 10 : 11) : null);
/**
 * เลขหมายชุดแรกที่โทรได้จริง: "โทร. 02-111-2222 ต่อ 9" ⇒ "02-111-2222" · แบบช่วง/หลายเบอร์ "02-123-4567-9" ⇒ "02-123-4567" (เกินหลักเต็ม = ส่วนท้ายของช่วง ตัดทิ้ง) ·
 *   ขึ้นต้น 0 ไม่ถึง 9 หลัก · ไม่ถึง 3 หลัก · เกิน 15 หลัก ⇒ null
 */
export function phoneOf(v: unknown): string | null {
  const m = typeof v === "string" ? /\+?\d[\d\s().-]{1,28}\d/.exec(v.trim()) : null;
  if (!m) return null;
  let text = m[0];
  const full = fullLen(text.replace(/\D/g, ""), text.startsWith("+"));
  if (full !== null) {
    let n = 0;
    const end = [...text].findIndex((c) => /\d/.test(c) && ++n === full);
    if (end >= 0) text = text.slice(0, end + 1);
  }
  const d = text.replace(/\D/g, "");
  return d.length >= (d.startsWith("0") ? 9 : 3) && d.length <= 15 ? text : null;
}

type LineRow = { id: string; basicId: unknown; unitId: string | null; status: string };
function lineOf(rows: readonly LineRow[], chosen: unknown, unitId: string): string | null {
  const live = rows.filter((r) => r.status === "CONNECTED");
  const mine = live.filter((r) => r.unitId === unitId);
  const pick = typeof chosen === "string" && chosen ? rows.find((r) => r.id === chosen && r.status !== "DISABLED" && r.status !== "EXPIRED") : mine.length === 1 ? mine[0] : mine.length === 0 && live.length === 1 && !live[0].unitId ? live[0] : undefined;
  return typeof pick?.basicId === "string" && LINE_ID_RE.test(pick.basicId) ? pick.basicId : null;
}

/** g = {tenantId, unitId} จากผู้เรียกฝั่งเซิร์ฟเวอร์ (platform ได้จาก resolvePublicUnit) · คำสั่ง SQL คงที่: ค่าตั้ง + 1 */
export async function publicShopContactOf(gIn: unknown): Promise<PublicShopContact> {
  try {
    const g = gateOf(gIn);
    if (!g) return { phone: null, line: null };
    const [set, rows] = await Promise.all([
      resolveSettings({ tenantId: g.tenantId }, [LINE_KEY], { unitId: g.unitId }),
      (tenantDb(g) as unknown as Tx).$queryRaw<{ unitPhone: string | null; posPhone: string | null; lines: LineRow[] | null }[]>`
        WITH pos AS (
          SELECT s."id", s."settings" #> '{pos,receipt}' AS "rc" FROM "AppSystemUnit" u JOIN "AppSystem" s ON s."id" = u."systemId" AND s."tenantId" = u."tenantId"
           WHERE u."tenantId" = ${g.tenantId} AND u."unitId" = ${g.unitId} AND u."type"::text = 'POS' LIMIT 1)
        SELECT (SELECT "rc" #>> ARRAY['byUnit', ${g.unitId}::text, 'phone'] FROM pos) AS "unitPhone",
               (SELECT "rc" #>> '{header,phone}' FROM pos) AS "posPhone",
               (SELECT jsonb_agg(jsonb_build_object('id', c."id", 'basicId', c."meta" -> 'basicId', 'unitId', c."defaultUnitId", 'status', c."status"::text))
                  FROM "ChatChannelConnection" c WHERE c."tenantId" = ${g.tenantId} AND c."type"::text = 'LINE') AS "lines"`,
    ]);
    const r = rows[0];
    return { phone: phoneOf(r?.unitPhone) ?? phoneOf(r?.posPhone), line: lineOf(r?.lines ?? [], set[LINE_KEY]?.value, g.unitId) };
  } catch (e) {
    console.error("[ticket.shop-contact]", e instanceof Error ? e.name : "error");
    return { phone: null, line: null };
  }
}
