// ─────────────────────────────────────────────────────────────
// ticket/shop-contact.ts — ช่องทางติดต่อร้านบนหน้าซื้อตั๋วของลูกค้า (อ่านอย่างเดียว) · RUN TRIPS K1.3 b2c
//
// ไม่มีช่องค่าตั้งใหม่ (ทะเบียนค่าตั้งตั๋วไม่มีช่องนี้) — ใช้ของที่ร้านตั้งไว้แล้วและลูกค้าเห็นอยู่แล้วที่อื่น:
//   เบอร์ = ลำดับเดียวกับหัวใบเสร็จ: เบอร์ของสาขานี้ → เบอร์หัวใบเสร็จของ POS ที่ผูกหน่วย → เบอร์ของสมุดบัญชี (สมุดที่ POS ผูก · ไม่ผูก ⇒ สมุดหลัก = "ตั้งค่ากิจการ")
//   LINE  = OA ที่ตั้งให้สาขา (messaging.lineConnectionId) → OA ที่ติดป้ายหน่วยนี้ → OA เดียวของร้านที่ไม่ได้ติดป้ายหน่วยอื่น · ก้ำกึ่ง (หลาย OA) ⇒ ไม่แสดง
// 🔴 ทุกแถวผูก tenantId · ไม่คืน id/ชื่อบัญชี/กุญแจของการเชื่อมต่อ · อ่านไม่ได้ ⇒ ว่าง ไม่ throw (หน้าออเดอร์ต้องเปิดได้)
// ─────────────────────────────────────────────────────────────
import { tenantDb } from "@/lib/core/db";
import { resolveSettings } from "@/lib/core/settings";
import { gateOf } from "./public-buy";
import type { Tx } from "./quota";

export type PublicShopContact = { phone: string | null; line: string | null };
const LINE_KEY = "messaging.lineConnectionId";
const LINE_ID_RE = /^@[A-Za-z0-9._-]{1,40}$/;

/** ตัดเอาเฉพาะเลขหมายชุดแรก ("โทร. 02-111-2222 ต่อ 9" ⇒ "02-111-2222") · ไม่ถึง 3 หลัก/เกิน 15 หลัก ⇒ null */
export function phoneOf(v: unknown): string | null {
  const m = typeof v === "string" ? /\+?\d[\d\s().-]{1,28}\d/.exec(v.trim()) : null;
  const n = m ? m[0].replace(/\D/g, "").length : 0;
  return m && n >= 3 && n <= 15 ? m[0] : null;
}

type LineRow = { id: string; basicId: unknown; unitId: string | null; on: boolean };
function lineOf(rows: readonly LineRow[], chosen: unknown, unitId: string): string | null {
  const live = rows.filter((r) => r.on);
  const mine = live.filter((r) => r.unitId === unitId);
  const pick = typeof chosen === "string" && chosen ? rows.find((r) => r.id === chosen) : mine.length === 1 ? mine[0] : mine.length === 0 && live.length === 1 && !live[0].unitId ? live[0] : undefined;
  return typeof pick?.basicId === "string" && LINE_ID_RE.test(pick.basicId) ? pick.basicId : null;
}

/** g = {tenantId, unitId} จากผู้เรียกฝั่งเซิร์ฟเวอร์ (platform ได้จาก resolvePublicUnit) · คำสั่ง SQL คงที่: ค่าตั้ง + 1 */
export async function publicShopContactOf(gIn: unknown): Promise<PublicShopContact> {
  try {
    const g = gateOf(gIn);
    if (!g) return { phone: null, line: null };
    const [set, rows] = await Promise.all([
      resolveSettings({ tenantId: g.tenantId }, [LINE_KEY], { unitId: g.unitId }),
      (tenantDb(g) as unknown as Tx).$queryRaw<{ unitPhone: string | null; posPhone: string | null; bookPhone: string | null; lines: LineRow[] | null }[]>`
        WITH pos AS (
          SELECT s."id", s."settings" #> '{pos,receipt}' AS "rc" FROM "AppSystemUnit" u JOIN "AppSystem" s ON s."id" = u."systemId" AND s."tenantId" = u."tenantId"
           WHERE u."tenantId" = ${g.tenantId} AND u."unitId" = ${g.unitId} AND u."type"::text = 'POS' LIMIT 1),
        book AS (
          SELECT COALESCE(
            (SELECT l."systemId" FROM "AccountSystemLink" l JOIN pos ON pos."id" = l."linkedId" WHERE l."tenantId" = ${g.tenantId} AND l."linkedKind"::text = 'POS' AND l."archivedAt" IS NULL AND l."enabled" LIMIT 1),
            (SELECT s."id" FROM "AppSystem" s WHERE s."tenantId" = ${g.tenantId} AND s."type"::text = 'ACCOUNT' AND s."active" ORDER BY s."createdAt", s."id" LIMIT 1)) AS "id")
        SELECT (SELECT "rc" #>> ARRAY['byUnit', ${g.unitId}::text, 'phone'] FROM pos) AS "unitPhone",
               (SELECT "rc" #>> '{header,phone}' FROM pos) AS "posPhone",
               (SELECT a."phone" FROM "AccountSettings" a JOIN book ON book."id" = a."systemId" WHERE a."tenantId" = ${g.tenantId}) AS "bookPhone",
               (SELECT jsonb_agg(jsonb_build_object('id', c."id", 'basicId', c."meta" -> 'basicId', 'unitId', c."defaultUnitId", 'on', c."status"::text = 'CONNECTED'))
                  FROM "ChatChannelConnection" c WHERE c."tenantId" = ${g.tenantId} AND c."type"::text = 'LINE') AS "lines"`,
    ]);
    const r = rows[0];
    return { phone: phoneOf(r?.unitPhone) ?? phoneOf(r?.posPhone) ?? phoneOf(r?.bookPhone), line: lineOf(r?.lines ?? [], set[LINE_KEY]?.value, g.unitId) };
  } catch (e) {
    console.error("[ticket.shop-contact]", e instanceof Error ? e.name : "error");
    return { phone: null, line: null };
  }
}
