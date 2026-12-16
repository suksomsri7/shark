// period-sweep.ts — ปิดงวดบัญชีอัตโนมัติ (WO-0039)
// วนทุก AppSystem type ACCOUNT ทั้งแพลตฟอร์ม (แบ่งหน้า cursor id asc ครบทุกเล่ม — accountBookPages ด้านล่าง) → ปิด "งวดเดือนก่อนหน้า" (เวลาไทย)
// ผ่าน closePeriod เดิม (Gate C: suspense 9999 เคลียร์ + ไม่มี needsReview) — เรียกใช้อย่างเดียว ไม่แก้
// สำเร็จ → AppNotification "ปิดงวดบัญชีอัตโนมัติ" + นับ
// Gate C ไม่ผ่าน → ข้าม (ไม่ throw) + AppNotification "ปิดงวดอัตโนมัติไม่สำเร็จ" ครั้งเดียวต่องวด (กันสแปม)
// CLOSED แล้ว → ข้ามเงียบ · userId ที่ใช้ปิด = "system-auto"
// audit 1214 B2 (R3 กลาง 10): ปิดผ่าน `closePeriodWithChecklist` (เดิม `gl.closePeriod` ตรง) ⇒ ข้อบังคับของเช็กลิสต์ปิดงวดทุกข้อ
//   รวม POSTINGS (รายการจากระบบอื่นที่ค้าง/ล้ม · posting-queue.ts) ต้องผ่านก่อน · ไม่ผ่าน = ข้าม + แจ้งเจ้าของพร้อมเหตุผล
//   (แจ้งซ้ำเมื่อเหตุผลเปลี่ยน — เหตุผลเดิมแจ้งครั้งเดียว) · cron รายวันลองใหม่ทุกวันจนผ่าน (งวดก่อนหน้าเดิมจนสิ้นเดือน)

import { prisma } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";

// ── ตัวแบ่งหน้าสมุดทั้งแพลตฟอร์ม (ACC step-1 · 19 พ.ย.) ──
// 🔴 เดิมตัวกวาดใช้ `take: 100/200` ไม่มี orderBy → สมุดเล่มที่ 101+ ไม่เคยถูกปิดงวด/เตือนเลย (บั๊ก production)
//    ⇒ ตัวกวาดบัญชีทุกตัวที่วนทั้งแพลตฟอร์มต้องผ่านตัวนี้: ลำดับคงที่ · ครบทุกเล่ม · หน่วยความจำต่อหน้าจำกัด
//    (อยู่ไฟล์นี้เพราะเป็นไฟล์ที่ได้สิทธิ์ prisma ดิบอยู่แล้ว — fitness F5.1 ไม่ให้เพิ่มไฟล์ใหม่)
export type AccountBookRef = { id: string; tenantId: string };

/** ขนาดหน้าปริยาย — ชุดทดสอบส่งค่าเล็กเพื่อพิสูจน์การข้ามหน้าโดยไม่ต้องสร้างสมุด 100+ เล่ม */
export const ACCOUNT_BOOK_PAGE_SIZE = 100;

/** คืนสมุดทุกเล่มทีละหน้า (id asc) จนหมด — ไม่มีเพดานรวม */
export async function* accountBookPages(pageSize: number = ACCOUNT_BOOK_PAGE_SIZE): AsyncGenerator<AccountBookRef[]> {
  const size = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : ACCOUNT_BOOK_PAGE_SIZE;
  let cursor: string | null = null;
  for (;;) {
    const page: AccountBookRef[] = await prisma.appSystem.findMany({
      where: { type: "ACCOUNT", ...(cursor ? { id: { gt: cursor } } : {}) },
      orderBy: { id: "asc" },
      take: size,
      select: { id: true, tenantId: true },
    });
    if (page.length === 0) return;
    yield page;
    if (page.length < size) return;
    cursor = page[page.length - 1]!.id;
  }
}

const AUTO_USER = "system-auto";
const OK_TITLE = "ปิดงวดบัญชีอัตโนมัติ";
const FAIL_TITLE = "ปิดงวดอัตโนมัติไม่สำเร็จ";

/** ปี-เดือน (เวลาไทย) ของวันที่ */
function bkkYearMonth(date: Date): { y: number; m: number } {
  const s = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return { y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)) };
}

/** periodKey ของ "เดือนก่อนหน้า" ตามเวลาไทย ("YYYY-MM") */
function prevPeriodKey(date: Date): string {
  let { y, m } = bkkYearMonth(date);
  m -= 1;
  if (m === 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, "0")}`;
}

/**
 * ปิดงวดเดือนก่อนหน้าอัตโนมัติ ทุกระบบบัญชีทั้งแพลตฟอร์ม
 * @returns จำนวนงวดที่ปิดสำเร็จรอบนี้
 */
/** ACCOUNT-FIX A6 — วันที่ (เวลาไทย) ถึงวันปิดงวดที่ร้านตั้งไว้แล้วหรือยัง · null/นอกช่วง = ถึงแล้ว (พฤติกรรมเดิม) */
export function closeDayReached(now: Date, periodCloseDay: number | null): boolean {
  if (!periodCloseDay || periodCloseDay < 1 || periodCloseDay > 28) return true;
  const bkkDay = new Date(now.getTime() + 7 * 3_600_000).getUTCDate();
  return bkkDay >= periodCloseDay;
}

export async function sweepAutoClosePeriods(now: Date = new Date(), opts: { pageSize?: number } = {}): Promise<number> {
  const periodKey = prevPeriodKey(now);
  let closed = 0;
  // ACC step-1 (19 พ.ย.) ▸ เดิม `take: 100` ไม่มี orderBy → สมุดเล่มที่ 101+ ไม่เคยถูกปิดงวดอัตโนมัติ · ตอนนี้วนครบทุกหน้า
  //   ร้านเดียวพัง → ops WARN แล้วไปต่อ (ไม่ทำให้สมุดเล่มถัดไปตกหล่นเงียบ ๆ) ◂
  for await (const page of accountBookPages(opts.pageSize)) {
    closed += await sweepPage(page, periodKey, now);
  }
  return closed;
}

async function sweepPage(systems: AccountBookRef[], periodKey: string, now: Date): Promise<number> {
  // WO 8.2 (§9.3): อ่านสวิตช์ "ปิดงวดอัตโนมัติ / แจ้งเตือน" ของทั้งหน้าทีเดียว (ไม่ยิงต่อร้าน)
  // 🔴 ร้านที่ยัง**ไม่มีแถวตั้งค่า** ต้องถือว่า "เปิด" (= ค่า default ของคอลัมน์)
  //    ก่อน WO 8.2 ตัวกวาดปิดงวดให้ทุกระบบบัญชีโดยไม่มีสวิตช์ — ถ้าตีความว่า "ไม่มีแถว = ปิด"
  //    ร้านที่สร้างใหม่จะเสียฟีเจอร์เดิมไปเงียบ ๆ (qc-account-deep AD-2.1–2.4 จับได้)
  const settingsRows = await prisma.accountSettings.findMany({
    where: { systemId: { in: systems.map((x) => x.id) } },
    select: { systemId: true, autoClosePeriods: true, autoCloseNotify: true, periodCloseDay: true },
  });
  const policyBySystem = new Map(settingsRows.map((r) => [r.systemId, r]));
  let closed = 0;
  for (const sys of systems) {
    try {
      closed += await sweepOne(sys, policyBySystem.get(sys.id), periodKey, now);
    } catch (e) {
      await logOps("WARN", "account-period-sweep", `ปิดงวดอัตโนมัติล้ม (ระบบ ${sys.id} งวด ${periodKey})`, {
        tenantId: sys.tenantId,
        detail: e instanceof Error ? (e.stack ?? e.message).slice(0, 1500) : String(e),
      }).catch(() => {});
    }
  }
  return closed;
}

/** audit 1214 B2 — ตัวกวาดของสมุดเล่มเดียว (ทางเดียวกับรอบทั้งแพลตฟอร์ม · ข้อสอบใช้เพื่อไม่ไปปิดงวดของร้านอื่นในฐาน QC) · คืนจำนวนงวดที่ปิด */
export async function sweepAutoCloseOne(sys: AccountBookRef, now: Date = new Date()): Promise<number> {
  const pol = await prisma.accountSettings.findFirst({ where: { systemId: sys.id }, select: { autoClosePeriods: true, autoCloseNotify: true, periodCloseDay: true } });
  return sweepOne(sys, pol ?? undefined, prevPeriodKey(now), now);
}

type SweepPolicy = { autoClosePeriods: boolean; autoCloseNotify: boolean; periodCloseDay: number | null } | undefined;

async function sweepOne(sys: AccountBookRef, pol: SweepPolicy, periodKey: string, now: Date): Promise<number> {
  let closed = 0;
  {
    const ctx = { tenantId: sys.tenantId, systemId: sys.id };

    // §9.3: ข้ามเฉพาะร้านที่ "ปิดสวิตช์ไว้เอง" — ไม่มีแถว = ใช้ค่า default (เปิด)
    if (!(pol?.autoClosePeriods ?? true)) return 0;
    const notify = pol?.autoCloseNotify ?? true;
    // ACCOUNT-FIX A6 — "วันปิดงวดของแต่ละเดือน" (นโยบายบัญชี): ตั้งไว้ = ปิดงวดเดือนก่อนอัตโนมัติตั้งแต่วันนั้นของเดือน (เวลาไทย)
    //   ก่อนถึงวัน = ยังไม่ปิด (ทีมบัญชียังลงรายการเดือนก่อนได้) · ไม่ตั้ง = ปิดตั้งแต่วันแรกของเดือนเหมือนเดิม
    if (!closeDayReached(now, pol?.periodCloseDay ?? null)) return 0;

    // CLOSED แล้ว → ข้ามเงียบ
    const existing = await prisma.accountPeriod.findFirst({
      where: { systemId: sys.id, periodKey },
      select: { status: true },
    });
    if (existing?.status === "CLOSED") return 0;

    // import แบบ lazy: period-close ลากสายโหลด service/reconcile — import หัวไฟล์ทำให้วงโหลดของ service (VISIBLE_DOC_TYPES) แตก
    const { closePeriodWithChecklist } = await import("./period-close");
    const res = await closePeriodWithChecklist(ctx, periodKey, AUTO_USER);

    if (res.ok) {
      if (notify) {
        await prisma.appNotification.create({
          data: {
            tenantId: sys.tenantId,
            title: OK_TITLE,
            body: `ปิดงวด ${periodKey} เรียบร้อยแล้ว (อัตโนมัติ)`,
          },
        });
      }
      closed += 1;
    } else if (notify) {
      // กันสแปม: มี noti เตือนของงวดนี้ (ระบบนี้) **ด้วยเหตุผลเดียวกัน** แล้ว → ไม่ส่งซ้ำ (เหตุผลเปลี่ยน = แจ้งใหม่ · audit 1214 B2)
      //   ตัดตัวเลขออกจากกุญแจเทียบ — "ยังค้าง 3 รายการ" กับ "ยังค้าง 2 รายการ" = เหตุผลเดียวกัน (ไม่แจ้งทุกวัน)
      const reason = `${res.reason ?? "ไม่ผ่านเงื่อนไขปิดงวด"} — ระบบจะลองปิดอีกครั้งในรอบถัดไป (ทุกวัน)`;
      const head = `[${sys.id}] ${periodKey} — `;
      const keyOf = (b: string) => b.replace(/[\d,.]+/g, "#");
      const prior = await prisma.appNotification.findMany({
        where: { tenantId: sys.tenantId, title: FAIL_TITLE, body: { startsWith: head } },
        select: { body: true },
        take: 50,
      });
      if (!prior.some((p) => keyOf(p.body) === keyOf(head + reason))) {
        await prisma.appNotification.create({
          data: {
            tenantId: sys.tenantId,
            title: FAIL_TITLE,
            body: head + reason,
          },
        });
      }
    }
  }

  return closed;
}
