// minute-jobs.ts — ตัวกระจายงานตามเวลา (CRM v2 WO C0.5 · มติ C16 ฉบับแก้ใน RESOLUTIONS R-C.6)
//
// งานทุกชิ้นของเฟส C2 ที่ต้องเกิด "ตามเวลา" โดยไม่มีใครกดอะไร (ขั้น sequence · อีเมลตั้งเวลา · เตือนนัด ·
// ดีลนิ่ง) ขี่ตัวนี้ · ทางเข้า production จริงคือ `scripts/crm-cron.mts minute` บน crontab ของ VPS (ติดตั้งใน C6.1)
// · hook ใน `/api/cron/outbox` เป็นของแถมที่ไม่เสียหาย (route นั้นไม่มีตัวตั้งเวลาใดชี้มา)
//
// API
//   registerMinuteJob({ name, everyMinutes, run(now, budgetMs, {signal, deadline}), cadence?, vpsOnly? })
//                                      — ชื่อซ้ำ = แทนที่ตัวเดิม (นอก dev: ห้ามเปลี่ยน everyMinutes/cadence/vpsOnly)
//   runMinuteJobs(now, { cadence?, entry? }) — หนึ่งรอบ (ค่าเริ่มต้น cadence "minute") · ไม่ throw
//   settleOutstandingMinuteJobs(maxMs) — ตัวรันรองานที่ถูกตัดงบก่อน exit
//   getMinuteJobStatus(names)          — { name, everyMinutes, lastRunAt, lastOkAt, lastError }[] (หน้า integrations C3.6 · ส่งชื่อเสมอ)
//
// สถานะเก็บใน `OpsAlertState` แถวละเรื่อง (ไม่มีตารางใหม่ · ไม่มี JSON map รวม = ไม่มี lost update):
//   minute-job:lease:<name>  lastAlertAt = เวลาที่ lease หมด (ปล่อยแล้ว = epoch)
//   minute-job:run:<name>    lastAlertAt = `now` ของรอบที่ "จบ" ล่าสุด (สำเร็จ/ล้ม/ถูกตัดงบ)
//   minute-job:ok:<name>     lastAlertAt = `now` ของรอบที่สำเร็จล่าสุด
// ข้อความ error → `OpsEvent` source "minute-job" ระดับ WARN (ERROR ส่งเมลหาเจ้าของ — งานที่ล้มรัว ๆ จะถล่มเมล)
// ทุก key ขึ้นต้น `minute-job:` จึงชนกับแถว throttle ของ logOps (key = ชื่อ source ตรง ๆ) ไม่ได้
//
// 🔴 ทุกงานต้อง idempotent และเริ่มใหม่ได้ ณ ทุกคำสั่ง (every job MUST be idempotent and restartable at any
//    statement): งานอาจถูกตัดงบ ถูกยกเลิกผ่าน `signal` หรือโพรเซสตายกลางคัน แล้วรอบหลังรันซ้ำตั้งแต่ต้น
//    งานที่ดีอ่าน `signal`/`deadline` (อาร์กิวเมนต์ที่ 3) แล้วหยุดเองก่อนหมดงบ
//
// ถึงรอบแบบ "หน้าต่างตรงเวลา" (aligned windows): ถึงรอบเมื่อ `now` อยู่คนละหน้าต่างขนาด everyMinutes กับรอบที่จบล่าสุด
//   (หน้าต่างนับจากเที่ยงคืนเวลาไทย · ไม่ใช่ `now − รอบล่าสุด ≥ everyMinutes` ซึ่ง cron ที่เริ่มช้า/เร็วต่างกันไม่กี่ร้อย ms
//   จะข้ามรอบเงียบ ๆ เกือบครึ่งหนึ่ง)
//
// ⚠️ ทำไมใช้ "แถว lease" ไม่ใช่ advisory lock (C0.3 ใช้ `pg_advisory_xact_lock`): lock ระดับ transaction อยู่ได้แค่
//    ในหนึ่ง transaction ส่วน lock ระดับ session ผ่าน pooler โหมด transaction ไม่ได้ · งานรายนาทีต้องถือสิทธิ์ข้าม
//    transaction ตลอดเวลาที่งานรัน ⇒ แถว lease ที่นี่ · xact lock ที่โน่น — ห้าม "รวมให้เหมือนกัน"

import { prisma } from "@/lib/core/db";
import { logOps } from "@/lib/core/ops";

export type MinuteJobCadence = "minute" | "hourly" | "daily";

export type MinuteJob = {
  /** ชื่อไม่ซ้ำ เช่น `crm.sequences` */
  name: string;
  /** ถึงรอบเมื่อ `now` อยู่คนละหน้าต่าง everyMinutes (นับจากเที่ยงคืนไทย) กับรอบที่จบล่าสุด — ดู minuteJobDue */
  everyMinutes: number;
  /**
   * `now` = นาฬิกาเดียวของรอบนี้ · budgetMs = งบที่ "เหลือ" ของรอบ (งานควรเคารพ แต่ตัวกระจายไม่ไว้ใจ)
   * ctrl.signal ถูก abort เมื่อหมดงบ · ctrl.deadline = เวลาจริง (ms) ที่งบหมด — งานที่ดีหยุดเองก่อนถึง
   */
  run: (now: Date, budgetMs: number, ctrl: MinuteJobControl) => unknown;
  /** ตัวรัน `crm-cron.mts` โหมดไหนเป็นคนรัน (ค่าเริ่มต้น "minute") */
  cadence?: MinuteJobCadence;
  /** true = รันเฉพาะเมื่อเรียกจากตัวรันบน VPS (`entry: "vps"`) — ใช้กับงานสัญญาณชีพ (ดูท้ายส่วนทะเบียน) เพื่อพิสูจน์ว่า crontab ยังเดิน */
  vpsOnly?: boolean;
  /**
   * SEC S3a.1-S1 ▸ R-Z8: งบของตัวเอง (ms) บนราง "minute" — ไม่กินงบรวม 20 วิ ของรอบ (เวลาที่ใช้ไปถูกคืนให้งานถัดไป)
   *   ใช้กับงานที่ต้องได้รันทุกนาทีแม้งานอื่นในรอบจะช้า (คิวห้องเลขา) · ไม่ตั้ง = งบที่เหลือของรอบเหมือนเดิม ◂
   */
  ownBudgetMs?: number;
  /**
   * SEC S3a.1-S1 รอบ 2 ▸ §Z.4 Q5: การถูกตัดงบเป็นเรื่องปกติของงานนี้ (เช่นรอโมเดล) ⇒ บันทึก INFO ไม่เกิน 1 แถว/15 นาที
   *   พร้อมจำนวนครั้งที่ถูกตัด (ตัวนับต่อโพรเซส) แทน WARN ทุกครั้ง · ไม่ตั้ง = WARN ทุกครั้งเหมือนเดิม ◂
   */
  quietCutOff?: boolean;
};

export type MinuteJobControl = { signal: AbortSignal; deadline: number };
export type MinuteJobEntry = "vps" | "route";

export type MinuteJobStatus = {
  name: string;
  everyMinutes: number | null;
  lastRunAt: Date | null;
  lastOkAt: Date | null;
  lastError: string | null;
};

export type MinuteJobOutcome = "ok" | "failed" | "cut-off" | "not-due" | "busy" | "no-budget";
export type MinuteJobsSummary = {
  cadence: MinuteJobCadence;
  results: { name: string; outcome: MinuteJobOutcome }[];
  /** อ่านสถานะงานจากฐานไม่ได้ (ฐานล่ม) — ทั้งรอบไม่ได้ทำอะไร · ตัวรันต้องจบด้วย exit ≠ 0 */
  stateReadFailed: boolean;
  /** จำนวนงานที่พลาดฝั่งตัวกระจาย/ฐาน (ไม่ใช่ตัวงานล้ม) */
  dispatcherErrors: number;
  /** ปฏิเสธทั้งรอบเพราะ `now` อยู่ในอนาคต */
  refusedFutureNow: boolean;
};

export const MINUTE_JOB_BUDGET_MS = 20_000;
/**
 * CRM C5.4-D ▸ L3-M4: เพดานนาฬิกาของ "หนึ่งการเรียก" รอบรายชั่วโมง/รายวัน — ในรอบเหล่านี้แต่ละงานได้งบของตัวเอง
 * (MINUTE_JOB_BUDGET_MS) แทนงบรวมก้อนเดียว เพราะ crontab ยิงรายชั่วโมง/รายวันเพียงครั้งเดียวต่อหน้าต่าง ⇒ งานท้ายคิว
 * (ล้างข้อมูลตาม PDPA · อายุเก็บ lead) ที่ถูกข้ามเพราะงบหมดจะไม่มีรอบอื่นในหน้าต่างนั้นอีกเลย
 * 80 วิ + เวลารองานที่ถูกตัด (crm-cron รอไม่เกิน 110 วิ นับจากเริ่ม) + เริ่มโพรเซส < ตัวตัดตัวเอง 120 วิ ของ `scripts/crm-cron.mts` ◂
 */
export const WINDOW_CADENCE_WALL_MS = 80_000;
// AUDIT-CLASS X5: lease ≤ 15 นาที (MASTER-PLAN §4 X5) — โพรเซสที่ตายขณะถือ lease ⇒ รอบที่ now ≥ หมด lease หยิบใหม่ได้
export const MINUTE_JOB_LEASE_MS = 15 * 60_000;
/** งบที่เหลือน้อยกว่านี้ = ไม่เริ่มงานใหม่ (ปล่อยให้รอบหน้า · ยังไม่จอง จึงยังถึงรอบอยู่) */
const MIN_START_BUDGET_MS = 500;
const OPS_SOURCE = "minute-job";
/** `now` ล้ำนาฬิกาจริงเกินนี้ = ปฏิเสธทั้งรอบ (ไม่งั้นแถว run = อนาคต ทำให้งานไม่ถึงรอบจนถึงเวลานั้น) */
const FUTURE_TOLERANCE_MS = 60_000;
/** หน้าต่างนับจากเที่ยงคืนเวลาไทย (UTC+7) — หน้าต่างที่หาร 60 นาทีลงตัวไม่เปลี่ยนแนว · หน้าต่างรายวันตัดที่ 00:00 ไทย */
const WINDOW_OFFSET_MS = 7 * 60 * 60_000;
const ERROR_MAX = 4000;

const leaseKey = (name: string) => `minute-job:lease:${name}`;
const cutOffLogKey = (name: string) => `minute-job:cutoff-log:${name}`; // SEC S3a.1-S1 รอบ 2 §Z.4 Q5
const CUT_OFF_LOG_EVERY_MS = 15 * 60_000;
// ตัวนับครั้งที่ถูกตัดงบต่อโพรเซส (งาน quietCutOff) — รายงานพ่วงแถว INFO ที่ throttle แล้ว
const CUTOFF_COUNT_KEY = Symbol.for("shark.platform.minute-jobs.cutoff-count");
const cutHolder = globalThis as unknown as Record<symbol, Map<string, number> | undefined>;
const cutOffCount: Map<string, number> = cutHolder[CUTOFF_COUNT_KEY] ?? new Map<string, number>();
cutHolder[CUTOFF_COUNT_KEY] = cutOffCount;
const runKey = (name: string) => `minute-job:run:${name}`;
const okKey = (name: string) => `minute-job:ok:${name}`;
const opsMessage = (name: string, what: string) => `${name} · ${what}`;

// ทะเบียนเก็บบน globalThis — โมดูลนี้ถูกโหลดซ้ำได้ (bundle ของ Next / ตัวรันสคริปต์) แต่ทะเบียนต้องมีชุดเดียวต่อโพรเซส
const REGISTRY_KEY = Symbol.for("shark.platform.minute-jobs.registry");
type Registry = Map<string, MinuteJob>;
const holder = globalThis as unknown as Record<symbol, Registry | undefined>;
const registry: Registry = holder[REGISTRY_KEY] ?? new Map<string, MinuteJob>();
holder[REGISTRY_KEY] = registry;

export function registerMinuteJob(job: MinuteJob): void {
  if (!job.name || !Number.isFinite(job.everyMinutes) || job.everyMinutes <= 0) {
    throw new Error(`registerMinuteJob: invalid job ${JSON.stringify(job.name)} (everyMinutes must be > 0)`);
  }
  const next: MinuteJob = { ...job, cadence: job.cadence ?? "minute", vpsOnly: job.vpsOnly ?? false };
  const prev = registry.get(job.name);
  // ชื่อซ้ำที่เปลี่ยนจังหวะ = บั๊กที่ไม่มีใครเห็น (import ตัวหลังชนะเงียบ ๆ) — นอก dev ให้ล้มดัง ๆ
  if (
    prev &&
    process.env.NODE_ENV !== "development" &&
    (prev.everyMinutes !== next.everyMinutes || prev.cadence !== next.cadence || prev.vpsOnly !== next.vpsOnly)
  ) {
    throw new Error(
      `registerMinuteJob: "${job.name}" is already registered with everyMinutes=${prev.everyMinutes} cadence=${prev.cadence} vpsOnly=${prev.vpsOnly} — refusing to change it to ${next.everyMinutes}/${next.cadence}/${next.vpsOnly}`,
    );
  }
  registry.set(job.name, next);
}

// ── no-op job ให้ข้อสอบ/หน้า integrations มีสัญญาณชีพ (ลงทะเบียนตอน import — ทั้ง route และ crm-cron.mts ผ่านทางนี้) ──
// vpsOnly: สัญญาณชีพต้องพิสูจน์ว่า "ตัวรันบน VPS" ยังเดิน — ถ้า route (uptime pinger / curl มือ) ต่ออายุได้ด้วย
//   หน้า integrations จะขึ้นว่าปกติทั้งที่ crontab หายไปแล้ว
// SEC S3a.1-S1 ▸ R-Z8: คิวห้องเลขา = งานแรกของราง minute พร้อมงบของตัวเอง 8 วิ (ไม่กินงบรวม — `chat.sla` ท้ายรางไม่ตก no-budget)
//   ตัวงานจริงอยู่ที่ `ai/secretary/worker.ts#runRoomJobsTick` (โหลดตอนรันเท่านั้น — ไฟล์นี้ห้ามลากชั้น AI ตอนโหลด) ·
//   `room-jobs-job.ts` ลงทะเบียนชื่อเดิมซ้ำด้วยค่าเดียวกัน (แทนที่ในตำแหน่งเดิมของทะเบียน = ยังเป็นงานแรก) ◂
export const SECRETARY_ROOM_JOBS_BUDGET_MS = 8_000;
registerMinuteJob({
  name: "secretary.roomJobs",
  everyMinutes: 1,
  ownBudgetMs: SECRETARY_ROOM_JOBS_BUDGET_MS,
  quietCutOff: true, // §Z.4 Q5: งานรอโมเดลเกิน 8 วิ = ปกติ (worker ทำต่อเบื้องหลัง · lease/heartbeat ของงานคุมอยู่)
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/ai/secretary/worker")).runRoomJobsTick(now, ctrl),
});
// ◂ SEC S3a.1-S1
registerMinuteJob({ name: "crm.heartbeat", everyMinutes: 5, vpsOnly: true, run: async () => {} });

// CRM C2.1 ▸ กฎอัตโนมัติ CRM (ใบ C2.1 · §7.3) — ขั้น "รอ n วัน" ที่ถึงเวลา (รายชั่วโมง) · trigger ตามรอบเวลา (รายวัน 00:00 ไทย)
//   ทั้งสองงาน idempotent: ขั้นที่รอจองแบบ lease ที่ตัวรันกลาง (action-runner) · trigger ตามรอบเวลามีกุญแจกันซ้ำต่อ (กฎ, รายการ, วัน/ช่วง)
//   โหลด CRM ผ่าน facade ตอนรันเท่านั้น (ไฟล์นี้ถูก import จาก route/crm-cron.mts — ห้ามลากกราฟ CRM ตอนโหลด)
//   ประตู uiVersion (กติกาถาวร R-E.14) อยู่ในตัวงานเอง: ทั้งสองกรองเฉพาะระบบ settings.crm.uiVersion = 2 ใน SQL — ระบบ uiVersion 1 = ไม่ทำอะไร
//   (ขั้นที่รอคงสถานะ WAITING · trigger ตามรอบเวลาถูกข้ามทั้งระบบ) จนกว่าจะเปิด 2 อีกครั้ง
registerMinuteJob({
  name: "crm.automation.waits",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => {
    const { automation } = await import("@/lib/modules/crm");
    await automation.runDueWaits({ now, signal: ctrl.signal, deadline: ctrl.deadline });
  },
});
registerMinuteJob({
  name: "crm.automation.cron",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { automation } = await import("@/lib/modules/crm");
    // ถูกตัดงบกลางทาง = คืน cutOff (ไม่ throw) — กุญแจของ close_due/field_due ผูกกับวันที่ของรายการ และรอบถัดไปย้อนเก็บได้ 7 วัน
    //   ⇒ ของที่รอบนี้ยังไม่ได้ทำไม่หาย (SF-2)
    await automation.runCronTriggers({ now, signal: ctrl.signal, deadline: ctrl.deadline });
  },
});
// ◂ CRM C2.1
// CRM C2.2 ▸ ลำดับการติดตาม (ใบ C2.2 · §5.7) — ทำขั้นที่ถึงเวลา ทุก 5 นาที (≤ 200 แถว/ชุด · วนจนเงียบภายในงบของตัวรัน)
//   🔴 ลงทะเบียน "ตรงนี้" เหมือนงานของ C2.1 โดยตั้งใจ (มติผู้คุมงานรีวิว C2.2 ข้อ 6): เดิมลงทะเบียนเป็นผลข้างเคียงของการ
//      import `crm/sequences` ⇒ `/api/cron/outbox` ที่เรียก runMinuteJobs โดยไม่ได้ import โมดูล CRM จะ "มี" งานนี้เฉพาะใน
//      โพรเซสที่อุ่นอยู่แล้วเท่านั้น (เย็น = ไม่มี) — จังหวะการทำงานจริงขึ้นกับลำดับการโหลด และป้าย "ตัวจับเวลายังไม่เดิน" เชื่อไม่ได้
//   โหลด CRM ผ่าน facade ตอนรันเท่านั้น (ห้ามลากกราฟ CRM ตอนโหลดไฟล์นี้) · ประตู uiVersion อยู่ในตัวงาน (runDue กรองเฉพาะระบบที่ = 2)
//   idempotent: ทุกแถวถูกจองด้วย lease ในฐาน ⇒ route + crontab ยิงพร้อมกันก็ทำขั้นละครั้งเดียว (AUDIT-CLASS X5)
registerMinuteJob({
  name: "crm.sequences",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => {
    const { sequences } = await import("@/lib/modules/crm");
    await sequences.runDue(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C2.2
// CRM C2.4 ▸ เตือนงาน/นัดที่ถึงเวลา (ใบ C2.4 · พิมพ์เขียว §5.5 "remind cron 5 นาที") — ทุก 5 นาที
//   🔴 ลงทะเบียน "ตรงนี้" เหมือน C2.1/C2.2 (มติผู้คุมงานรีวิว C2.2 ข้อ 6): ทั้ง `/api/cron/outbox` และ `scripts/crm-cron.mts`
//      ต้องเห็นงานนี้เสมอ ไม่ว่าโพรเซสจะอุ่นหรือเย็น · `crm/reminders.ts` import ไฟล์นี้ด้วย ⇒ "import โมดูล = ทะเบียนพร้อม"
//   ประตู uiVersion อยู่ในตัวงาน (`remindDue` กรองเฉพาะระบบที่ settings.crm.uiVersion = 2 — R-E.14 แถวคงอยู่ เตือนต่อเมื่อเปิด 2)
//   idempotent: ธงคือแถว OutboxEvent คีย์ `crm.activity.reminder#<activityId>#<remindAtMs>` ใต้ advisory lock ⇒ ยิงซ้อนกี่ทางก็ใบเดียว
//   ไม่ vpsOnly: route ยิงมาช่วยได้ (ธงกันซ้ำให้อยู่แล้ว) — งานพิสูจน์สัญญาณชีพคือ `crm.heartbeat` ตัวเดียว
registerMinuteJob({
  name: "crm.activity.remind",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => {
    const { reminders } = await import("@/lib/modules/crm");
    await reminders.remindDue(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C2.4
// CRM C2.5 ▸ อีเมลตั้งเวลา (ใบ C2.5 · §5.6) — ส่งจดหมายที่ถึงเวลา **ทุก 1 นาที** (พนักงานตั้ง "ส่ง 09:00" ไว้
//   ต้องออกที่ 09:00 ไม่ใช่ 09:05) · ไม่ใช่ vpsOnly (route เรียกซ้ำได้โดยไม่เสียหาย)
//   🔴 ลงทะเบียน "ตรงนี้" เหมือน C2.1/C2.2 (มติผู้คุมงานรีวิว C2.2 ข้อ 6) · `crm/emails-job.ts` เป็นแค่ทางเข้าแบบ import
//   idempotent + AUDIT-CLASS X5: ทุกแถวถูกจองด้วย **lease** (สถานะคง QUEUED) ⇒ crontab + route ยิงพร้อมกัน
//   ก็ส่งฉบับละครั้งเดียว · ประตู uiVersion อยู่ในตัวงาน (runScheduled กรองเฉพาะระบบที่ = 2 — R-E.14)
registerMinuteJob({
  name: "crm.email.scheduled",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => {
    const { emails } = await import("@/lib/modules/crm");
    await emails.runScheduled(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C2.5
// CRM C2.8 ▸ คะแนนผู้ติดต่อ (ใบ C2.8 · พิมพ์เขียว §7.5 "score-decay รายวัน") — แต้มที่หมดอายุ + หักแต้มคนที่เงียบหาย
//   🔴 ลงทะเบียน "ตรงนี้" เหมือน C2.1/C2.2/C2.4/C2.5 (มติผู้คุมงานรีวิว C2.2 ข้อ 6): ทั้ง `/api/cron/outbox` และ
//      `scripts/crm-cron.mts` ต้องเห็นงานนี้เสมอ ไม่ว่าโพรเซสจะอุ่นหรือเย็น (`crm/scoring-job.ts` เป็นแค่ทางเข้าแบบ import)
//   🔴 **หนี้ที่รู้ตัว**: พิมพ์เขียวเขียนว่า "03:00 ไทย" แต่ตัวกระจายงานของ C0.5 รู้จักแต่หน้าต่างที่นับจากเที่ยงคืนไทย
//      ⇒ ระบุชั่วโมงไม่ได้ในวันนี้ · ใบ C6.1 ตั้งบรรทัด crontab รายวันเวลา 03:00 ได้ถ้าเจ้าของร้านต้องการ (มติผู้คุมงาน 24 ก.ย.)
//   ไม่ vpsOnly: route ยิงมาช่วยได้ (งานนี้ idempotent — การจองเป็นชุดด้วย `FOR UPDATE SKIP LOCKED` + กุญแจกันซ้ำของแถวแต้ม)
//   ประตู uiVersion อยู่ในตัวงาน (`decay`/`applyInactivity` กรองเฉพาะระบบที่ `settings.crm.uiVersion = 2` ใน SQL — R-E.14
//   แถวคงอยู่ทั้งหมด แล้วเดินต่อเมื่อเปิด 2 อีกครั้ง) · โหลด CRM ผ่าน facade ตอนรันเท่านั้น (ห้ามลากกราฟ CRM ตอนโหลดไฟล์นี้)
registerMinuteJob({
  name: "crm.scoring.decay",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { scoring } = await import("@/lib/modules/crm");
    await scoring.runDailyScoring({ now, deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C2.8
// CRM C2.7-fix ▸ ไล่ปิดยอดเงินของดีลรายชั่วโมง (มติผู้คุมงานรอบ 4 ข้อ 5) — ตัวรับ event บัญชีของ CRM เป็น "ของแถม" ที่ไม่มีใคร
//   ลองใหม่ให้ (ล้ม = WARN แล้ว event เป็น DONE) ⇒ งานนี้เรียก `payments.runMoneyReconcile` ไล่เอกสารที่มีการรับชำระ/ยกเลิก/ชำระครบ
//   ใน 24 ชม. แล้วทำแถวปิดยอดให้ตรงกับสมุดบัญชี (ใต้ล็อกเดียวกับตัวรับ · idempotent · ชุดละ 200 ด้วยเคอร์เซอร์ · หยุดก่อนหมดงบ)
//   ประตู uiVersion/สะพาน (R-E.14 · B2) อยู่ในตัวงาน: ระบบที่ `canCount` = ใส่/ปลุกได้ · ระบบอื่นถอนได้อย่างเดียว · ร้าน v1 ที่ไม่มีแถวปิดยอด = ข้ามทั้งร้าน
//   โหลด CRM ผ่าน facade ตอนรันเท่านั้น · ไม่ vpsOnly (route ยิงซ้ำได้ — ผลเดียวกัน)
registerMinuteJob({
  name: "crm.money.reconcile",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => {
    const { payments } = await import("@/lib/modules/crm");
    await payments.runMoneyReconcile({ now, deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C2.7-fix
// CRM C2.10 ▸ งานที่เหลือทั้งชุดของ CRM v2 (ใบ C2.10 · พิมพ์เขียว §7.5) — ลงทะเบียน "ตรงนี้" เหมือนทุกใบก่อนหน้า
//   (มติผู้คุมงานรีวิว C2.2 ข้อ 6): ทั้ง `/api/cron/outbox` และ `scripts/crm-cron.mts` ต้องเห็นงานครบ ไม่ว่าโพรเซสจะอุ่นหรือเย็น
//
//   ตารางของพิมพ์เขียว §7.5 → ทะเบียนนี้
//     `stale` 06:00 ไทย        → `crm.deals.stale`        (daily)
//     — (ใหม่ในใบนี้)          → `crm.notify.fanout`      (hourly · เก็บส่งของที่เลื่อนเพราะ quiet hours)
//     `activities` รายชั่วโมง   → `crm.activities.overdue` (hourly · ประกาศ `crm.activity.overdue` ครั้งเดียวต่องาน)
//     `activities` 5 นาที       → `crm.activities.reminders` (minute · เตือนงาน/นัดที่ถึงเวลา)
//     `company-cache` 04:00     → `crm.companies.cache`    (daily)
//     `web-purge` 02:00         → `crm.purge.web`          (daily)
//     `email-purge` 02:00       → `crm.purge.email`        (daily · + เสียงบันทึกสายตามอายุเก็บของ C2.4)
//     `reports-scheduled`       → `crm.reports.scheduled`  (daily · ตัวเกาะ — ตัวส่งจริงมากับใบ C3.1)
//     `close-due` · `record-field-due` 07:00 → **ไม่มีงานของตัวเอง**: `crm.automation.cron` ของ C2.1 ครอบทั้งสอง
//       trigger อยู่แล้ว (พิมพ์เขียวแยกบรรทัดไว้ แต่ทำซ้ำ = กฎเดียวกันทำงานสองรอบ)
//
//   🔴 **หนี้ที่รู้ตัว (เหมือน C2.8)**: พิมพ์เขียวระบุ "06:00 / 04:00 / 02:00 ไทย" แต่ตัวกระจายงานของ C0.5 รู้จักแต่
//      หน้าต่างที่นับจากเที่ยงคืนไทย ⇒ ระบุชั่วโมงไม่ได้ในวันนี้ · cadence = "daily" (everyMinutes 1440) และใบ C6.1
//      ตั้งบรรทัด crontab ตามชั่วโมงที่ต้องการได้ (มติผู้คุมงาน 24 ก.ย. 2569)
//   🔴 ทุกงาน best-effort + idempotent + เริ่มใหม่ได้ทุกคำสั่ง: ธงของแต่ละงานอยู่ในตัวงานเอง (คีย์ outbox ·
//      `emailedAt` · การคำนวณใหม่จากของจริง) ⇒ route + crontab ยิงพร้อมกันก็ได้ผลเดียว · ไม่มีตัวไหน vpsOnly
//      (งานพิสูจน์สัญญาณชีพคือ `crm.heartbeat` ตัวเดียว)
//   🔴 ประตู uiVersion (R-E.14) อยู่ในตัวงานทุกตัว: กรองเฉพาะระบบ `settings.crm.uiVersion = 2` ใน SQL
//   🔴 โหลด CRM ผ่าน facade **ตอนรันเท่านั้น** (ไฟล์นี้ถูก import จาก route — ห้ามลากกราฟ CRM ตอนโหลด)
registerMinuteJob({
  name: "crm.deals.stale",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { deals } = await import("@/lib/modules/crm");
    await deals.markStale({ now, deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
registerMinuteJob({
  name: "crm.notify.fanout",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => {
    const { notifications } = await import("@/lib/modules/crm");
    await notifications.runFanout({ now, deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
registerMinuteJob({
  name: "crm.activities.overdue",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => {
    const { activities, notifySenders } = await import("@/lib/modules/crm");
    await activities.overdueSweep(now, { deadline: ctrl.deadline, signal: ctrl.signal });
    // CRM C5.4-E ▸ L6-M4: สรุป "งานวันนี้" (tasks.today) 1 ใบ/คน/วัน หลังชั่วโมงสรุปของร้าน — งานรายชั่วโมงตัวเดิม (ไม่เพิ่มชื่องานใหม่ในทะเบียน) ◂
    await notifySenders.tasksTodayDigest(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// 🔴 ชื่อคู่ของ C2.4: งานเตือนงาน/นัดถูกลงทะเบียนไว้แล้วในชื่อ `crm.activity.remind` (บล็อก C2.4 ข้างบน) —
//    ใบนี้ **ไม่ลงทะเบียนซ้ำ** ด้วยชื่อ `crm.activities.reminders` เพราะสองทะเบียนที่เรียกฟังก์ชันเดียวกัน
//    = กวาดตารางเดิมสองเท่าทุก 5 นาที (เอนจินที่สอง — ผิดกติกา COMMON) ดูรายงานของใบนี้ข้อ ORACLE-EDIT
registerMinuteJob({
  name: "crm.companies.cache",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { companies } = await import("@/lib/modules/crm");
    await companies.recomputeCachesSweep(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
registerMinuteJob({
  name: "crm.purge.web",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { tracking } = await import("@/lib/modules/crm");
    // 🔴 มติผู้คุมงาน 25 ก.ย. (กลับมติ B4 ตาม C2.6 ข้อ 7): งานล้างข้อมูล = หน้าที่ตามกฎหมาย ครอบทุกระบบ CRM รวมรุ่น 1 (`C2.6-U.5`) —
    //    ไม่ส่ง `v2Only` (ธงยังมีให้ผู้เรียกอื่นใช้) · งานที่ "สร้างของ" (stale/overdue/cache/notify) ต่างหากที่ต้องหยุดที่ประตู R-E.14
    await tracking.purgeWeb(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
registerMinuteJob({
  name: "crm.purge.email",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { emails, calls } = await import("@/lib/modules/crm");
    // อายุเก็บของ "เนื้อจดหมาย" (C2.5) และ "ไฟล์เสียงบันทึกสาย" (C2.4) เป็นหนี้ retention ก้อนเดียวกันในสายตาเจ้าของร้าน
    await emails.purgeBodies(now, { deadline: ctrl.deadline, signal: ctrl.signal });
    await calls.purgeRecordings(now, {});
  },
});
registerMinuteJob({
  name: "crm.reports.scheduled",
  everyMinutes: 1440,
  cadence: "daily",
  // CRM C3.1 ▸ ตัวงานจริงของ "ส่งรายงานตามกำหนด" (ชื่อ/รอบเดิมของ C2.10 — เปลี่ยนแค่ตัวงาน · มติผู้คุมงาน C3.1 (ข))
  //   AUDIT-CLASS X5: lease 15 นาทีต่อ (ตาราง, ช่องเวลาไทย) อยู่ใน `reports.runScheduled` ⇒ route + crontab ยิงซ้อนก็ได้ฉบับเดียว
  //   ประตู uiVersion อยู่ในตัวงาน (กรองเฉพาะระบบ settings.crm.uiVersion = 2 ใน SQL — R-E.14) ◂
  run: async (now, _budgetMs, ctrl) => {
    const { reports } = await import("@/lib/modules/crm");
    await reports.runScheduled({ now, deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C2.10
// CRM C3.3 ▸ คอมมิชชัน → เงินเดือน (ใบ C3.3 · addendum ข้อ 8) — ทุก 5 นาที: ส่งแถวที่อนุมัติแล้วเข้าเงินเดือนเมื่อพนักงานเพิ่งถูกผูก ·
//   เก็บงานที่ค้างเพราะโพรเซสตายหลัง commit (เงินที่นับแล้ว/ดีลที่ชนะแล้วแต่ยังไม่มีแถว · การถอนคืนที่ยังไม่ถอน · PENDING ที่ยังไม่ยื่นอนุมัติ)
//   🔴 ลงทะเบียน "ตรงนี้" เหมือนทุกใบก่อนหน้า (มติผู้คุมงานรีวิว C2.2 ข้อ 6) · โหลด CRM ผ่าน facade ตอนรันเท่านั้น
//   idempotent ทุกขั้น (unique + guard สถานะ + ล็อกแถว + partial unique ของ HR) ⇒ route + crontab ยิงซ้อนกันได้ · ประตู uiVersion ใน SQL
registerMinuteJob({
  name: "crm.commissions.payroll",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => {
    const { commissions } = await import("@/lib/modules/crm");
    await commissions.runPayrollSync(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C3.3
// CRM C3.1 ▸ งานส่งออก CSV ของรายงาน (addendum ข้อ 7) — ทุก 1 นาที (ผู้ใช้กด "ส่งออก CSV" แล้วรอไฟล์)
//   AUDIT-CLASS X5: จองแถว `CrmImportJob` kind REPORT_EXPORT ทีละแถวด้วย lease (`FOR UPDATE SKIP LOCKED`) ⇒ ยิงซ้อนกี่ทางก็ทำครั้งเดียว ·
//   โพรเซสตายหลังจอง = รอบหลัง lease หมด (15 นาที) หยิบใหม่ · ไม่ vpsOnly (route ยิงมาช่วยได้) · ระบบรุ่น 1 ไม่ถูกหยิบ (R-E.14)
registerMinuteJob({
  name: "crm.reports.exports",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => {
    const { reports, privacy } = await import("@/lib/modules/crm");
    await reports.runExportJobs({ now, deadline: ctrl.deadline, signal: ctrl.signal });
    // CRM C3.9 ▸ ไฟล์ส่งออกทั้งระบบ (kind CRM_EXPORT) ขี่เลนเดียวกัน — lease/SKIP LOCKED ของตัวเอง (X5) · ไม่ตั้งงานใหม่ต่อนาที ◂
    await privacy.runExportJobs({ now, deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// CRM C3.1 ▸ (รีวิว S1) รอบเก็บตกรายชั่วโมงของ "ส่งรายงานตามกำหนด" — ตัวงานเดียวกับ `crm.reports.scheduled` (`reports.runScheduled`)
//   ทำไม: งานรายวันมีงบ 20 วินาที — ร้านท้ายคิวที่ถูกตัดงบ/ส่งล้มชั่วคราว ต้องได้ส่งภายในช่องเดียวกัน (DAILY ไม่หายทั้งวัน)
//   ซ้อนกับงานรายวันได้ปลอดภัย: lease ต่อ (ตาราง, ช่อง) + ธง done/sent ต่อผู้รับ ⇒ ไม่มีฉบับซ้ำ · คิวเรียง "ส่งครบล่าสุดเก่าสุดก่อน"
//   `crm.reports.scheduled` คงชื่อ/รอบเดิม (มติผู้คุมงาน C3.1 (ข)) · ประตู uiVersion อยู่ในตัวงาน (R-E.14)
registerMinuteJob({
  name: "crm.reports.sweep",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => {
    const { reports } = await import("@/lib/modules/crm");
    await reports.runScheduled({ now, deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C3.1
// CRM C3.5 ▸ กวาด session พอร์ทัลลูกค้าองค์กร — ลบแถว PortalSession ที่หมดอายุ/ถูกเพิกถอนเกิน 30 วัน (มติผู้คุมงาน C3.5 ข้อ 3)
//   ช่องเวลาตายตัว 03:00–03:59 ไทย: ตัวกระจายของ C0.5 รู้จักแต่หน้าต่างนับจากเที่ยงคืน (ระบุชั่วโมงของงาน daily ไม่ได้ — หนี้เดียวกับ C2.10)
//   ⇒ ลงทะเบียนแบบ hourly แล้ว **ตัวงานเช็คช่อง** (`portal.portalSweepSlot`) — ชั่วโมงอื่น = จบทันทีไม่แตะฐาน ⇒ ทำงานจริงวันละครั้ง
//   AUDIT-CLASS X5: lease ของตัวกระจาย + ตัวลบเป็น DELETE คำสั่งเดียว ⇒ route + crontab ยิงซ้อนก็ได้ผลเดียว (รอบหลังลบ 0) · เริ่มใหม่ได้ทุกเมื่อ
//   ไม่มีประตู uiVersion: เป็นงานเก็บกวาดข้อมูลตัวตน (ลดของที่เก็บ) ไม่ใช่งานที่สร้างของ — แบบเดียวกับ `crm.purge.web`
//   โหลด CRM ผ่าน facade **ตอนรันเท่านั้น** (ไฟล์นี้ถูก import จาก route — ห้ามลากกราฟ CRM ตอนโหลด)
registerMinuteJob({
  name: "crm.portal.sessions.sweep",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now) => {
    const { portal } = await import("@/lib/modules/crm");
    if (!portal.portalSweepSlot(now)) return;
    await portal.sweepSessions(now);
  },
});
// CRM C3.4 ▸ สรุปดีลนิ่งเข้าห้องแชทของแต่ละทีม (addendum ข้อ 6) — วันละครั้ง · ธงต่อ (ระบบ · ทีม · วันไทย) ใต้ advisory lock ใน tx เดียวกับข้อความ
//   ⇒ route + crontab ยิงซ้อน/สาย = ข้อความเดียวต่อห้องต่อวัน · โพสต์ล้ม (ห้องถูกเก็บ) = ไม่มีธง ⇒ รอบหลังวันเดียวกันโพสต์ได้ครั้งเดียว (X5)
//   ประตู uiVersion 2 อยู่ในตัวงาน (R-E.14) · โหลด CRM ผ่าน facade ตอนรันเท่านั้น
registerMinuteJob({
  name: "crm.teamroom.stale",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    // มติผู้คุมงาน (รีวิว C3.4 รอบ 3): ด่านเดียวกับรอบเก็บตก — ทำงานเฉพาะเมื่อ `crm.deals.stale` จบแล้วในวันไทยนี้ (ไม่งั้นข้ามเงียบ ·
    //   รอบเก็บตกรายชั่วโมงโพสต์ให้หลังงานนิ่งจบ) · ใช้ธงต่อวันร่วมกัน ⇒ ตัวแรกหลังงานนิ่งจบเป็นผู้โพสต์
    const [stale] = await getMinuteJobStatus(["crm.deals.stale"]);
    if (!stale?.lastOkAt || minuteJobDue(1440, stale.lastOkAt, now)) return;
    const { aiBridges } = await import("@/lib/modules/crm");
    await aiBridges.postStaleDigest(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// รีวิว C3.4 S3 ▸ รอบเก็บตกรายชั่วโมงของสรุปดีลนิ่ง — ตัวงานเดียวกัน (`aiBridges.postStaleDigest`) แบบเดียวกับคู่ reports.scheduled/.sweep ของ C3.1
//   ทำไม: ห้อง/ร้านที่ล้มหรือถูกตัดงบในรอบรายวันต้องได้ข้อความภายในวันไทยเดียวกัน · ซ้อนกับรอบรายวันได้ปลอดภัยเพราะธงต่อ (ระบบ·ทีม·วันไทย)
//   ⇒ ห้องที่โพสต์แล้ววันนี้ไม่ถูกโพสต์ซ้ำ · งานรายวันยังคงชื่อ/รอบเดิม 1440 (ข้อสอบ C3.4-X5.1 ตรึงไว้) ◂
//   รีวิว C3.4 รอบ 2 S-R2.1: รอบเก็บตกทำงาน **เฉพาะหลัง `crm.deals.stale` จบในหน้าต่างวันไทยนี้แล้ว** — ไม่งั้นมันปักธงของวันด้วยข้อมูล
//   ดีลนิ่งของเมื่อวาน (00:07 ก่อนงานนิ่ง 03:40) แล้วงานรายวันกลายเป็น no-op ทุกวัน · ยังไม่จบ = ข้ามเงียบ ๆ (งานรายวันยังเป็นผู้โพสต์หลัก)
registerMinuteJob({
  name: "crm.teamroom.stale.sweep",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => {
    const [stale] = await getMinuteJobStatus(["crm.deals.stale"]);
    if (!stale?.lastOkAt || minuteJobDue(1440, stale.lastOkAt, now)) return;
    const { aiBridges } = await import("@/lib/modules/crm");
    await aiBridges.postStaleDigest(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C3.4
// ◂ CRM C3.5
// CRM C3.9 ▸ PDPA — งานรายวันอีกสองตัว (addendum ข้อ 3 · ทะเบียน C0.5 · everyMinutes 1440)
//   `crm.purge.exports`   ลบไฟล์ส่งออกทั้งระบบที่เกิน `retention.exportDays` (ค่าเริ่มต้น 7 วัน) + ล้าง CSV ในแถวงานส่งออกรายงานของ C3.1
//   `crm.retention.leads` lead ที่ไม่แปลงและไม่เคลื่อนไหวเกิน `retention.leadMonths` (มติ C21 · 24 เดือน · 0 = ปิด) ⇒ ลบ · อีก ≤ 30 วัน ⇒ เตือนครั้งเดียว
//                         (+ ตรวจเพดานชนิด "เตือนอย่างเดียว" ของ limits.ts — web event/เดือน · วัตถุ · รอบกฎอัตโนมัติ)
//   🔴 ช่องเวลา: ตัวกระจายของ C0.5 รู้จักแต่หน้าต่างนับจากเที่ยงคืนไทย (หนี้เดียวกับ C2.10) ⇒ daily = วันละครั้งในหน้าต่างวันไทย ·
//      ใบ C6.1 ตั้งบรรทัด crontab รายวันตามชั่วโมงที่ต้องการได้
//   AUDIT-CLASS X5: ทุกตัวจองแถวแบบมีเงื่อนไข (UPDATE … FROM SELECT … FOR UPDATE SKIP LOCKED · ธง ON CONFLICT DO NOTHING · ล็อกแถวผู้ติดต่อ)
//      ⇒ route + crontab ยิงซ้อน/เหลื่อมเวลาได้ผลเดียว · เริ่มใหม่ได้ทุกคำสั่ง · ไม่ vpsOnly
//   ไฟล์ส่งออก = หน้าที่ตามกฎหมาย (ครอบทุกระบบ) · lead = การลบที่ย้อนไม่ได้ (เฉพาะระบบ uiVersion 2 — ประตูอยู่ในตัวงาน · R-E.14)
//   โหลด CRM ผ่าน facade **ตอนรันเท่านั้น** (ไฟล์นี้ถูก import จาก route — ห้ามลากกราฟ CRM ตอนโหลด)
registerMinuteJob({
  name: "crm.purge.exports",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { privacy } = await import("@/lib/modules/crm");
    await privacy.purgeExports(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
registerMinuteJob({
  name: "crm.retention.leads",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { privacy, limits } = await import("@/lib/modules/crm");
    await privacy.retentionLeads(now, { deadline: ctrl.deadline, signal: ctrl.signal });
    await limits.sweepWarnings(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ CRM C3.9
// POS P3.5 ▸ R9 มติ 8: ค่าคอมฯ พนักงานขายหน้าร้าน → งวดเงินเดือน HR — รายชั่วโมง (แบบ crm.commissions.payroll) · ส่งเฉพาะเดือนไทยที่จบแล้ว
//   AUDIT-CLASS X5: ล็อกต่อ (ร้าน · ผู้ใช้) + แถว FOR UPDATE + สถานะ OPEN ⇒ route + crontab ยิงซ้อนได้ผลเดียว · เคารพ ctrl.deadline (รอบหลังทำต่อ)
//   โหลด POS ตอนรันเท่านั้น (ไฟล์นี้ถูก import จาก route — ห้ามลากกราฟ POS/HR ตอนโหลด) · ไม่มีงาน = จบทันที (คิวรีเดียว)
registerMinuteJob({
  name: "pos.staffCommission.payroll",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => {
    const { syncStaffCommissionToPayroll } = await import("@/lib/modules/pos/staff-commission");
    await syncStaffCommissionToPayroll({ now, deadline: ctrl.deadline });
  },
});
// ◂ POS P3.5
// POS P3-SKEL ▸ R10 มติ §10-2 (W19): ลบไฟล์สลิปโอนที่ถึงอายุเก็บ (purgeAfter) — รายชั่วโมง · ไฟล์ก่อน แล้ว fileId = null (แถวคงไว้) · รันซ้ำ = 0 ·
//   R13: งานพิมพ์ LAN ที่ค้างเกิน 10 นาที → EXPIRED (ล้างไบต์) · โหลด POS ตอนรันเท่านั้น (ไฟล์นี้ถูก import จาก route — ห้ามลากกราฟ POS ตอนโหลด)
registerMinuteJob({
  name: "pos.slip.purge",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => {
    // fix1 F6: งานพิมพ์หมดอายุก่อน (updateMany เดียว · ถูก) แล้วค่อยลบไฟล์สลิป (ทีละไฟล์ · หยุดที่ ctrl.deadline · รอบหน้าทำต่อ)
    const { expirePrintJobs } = await import("@/lib/modules/pos/print-relay");
    await expirePrintJobs({ now });
    const { purgeExpiredSlips } = await import("@/lib/modules/pos/payment-slip");
    await purgeExpiredSlips({ now, deadline: ctrl.deadline });
  },
});
// ◂ POS P3-SKEL
// SVC R0.5 ▸ ลบ call log ของศูนย์เชื่อมต่อที่เกิน 30 วัน (CC §2.2 · ใบสั่ง R0.5 §5) — รายวัน · ทุกร้าน · เป็นก้อน · รันซ้ำ = 0 ·
//   idempotent (deleteMany ตามเวลา) ⇒ route + crontab ยิงซ้อนได้ · เคารพ ctrl.signal/deadline · โหลดศูนย์ฯ ตอนรันเท่านั้น (ไฟล์นี้ถูก import จาก route)
//   หนี้: IntegrationCallLog ยังไม่มี index เดี่ยวที่ `at` (มีแค่ tenantId,integrationId,at) — เพิ่มในใบ schema ถัดไป
registerMinuteJob({
  name: "integrations.calllog.purge",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => {
    const { purgeIntegrationCallLogs } = await import("@/lib/core/integrations");
    await purgeIntegrationCallLogs(now, { signal: ctrl.signal, deadline: ctrl.deadline });
  },
});
// ◂ SVC R0.5

// SVC C.3 ▸ สุขภาพตัวต่อ: อ่านโควตาแถว CONNECTED (ชนิดที่มี quota()) ทุก 60 นาที/แถว · เรียงตรวจนานสุดก่อน · ตั้ง checkedAt แม้ล้ม (กันอดอยาก) ·
//   โควตาเหลือ ≤ ค่าตั้ง #83 ⇒ แจ้งเจ้าของครั้งเดียวต่อเหตุ (ล็อกแถว) · route + crontab ซ้อนกันได้ · โหลด facade ตอนรันเท่านั้น
registerMinuteJob({
  name: "integrations.health",
  everyMinutes: 60,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => {
    const { runIntegrationHealthJob } = await import("@/lib/core/integrations");
    await runIntegrationHealthJob(now, { deadline: ctrl.deadline, signal: ctrl.signal });
  },
});
// ◂ SVC C.3

// SVC R0.8 ▸ แกนห้อง: ปิด HOLD/CHANNEL_HOLD ที่หมดเวลา (ทุกนาที · ข้ามร้าน) — โหลด facade rooms ตอนรันเท่านั้น (แบบงาน CRM ·
//   ไฟล์นี้ถูก import จาก route/crm-cron.mts — ห้ามลากกราฟโมดูลตอนโหลด) · idempotent: UPDATE มีเงื่อนไข active + FOR UPDATE SKIP LOCKED ⇒
//   route + crontab ยิงซ้อนกัน แต่ละแถวปิดครั้งเดียว event ครั้งเดียว (X5) · claimRoom ปิด hold หมดเวลาที่ขวางเองอยู่แล้ว (ไม่ต้องรองานนี้)
registerMinuteJob({
  name: "rooms.expireHolds",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now) => (await import("@/lib/modules/rooms")).expireHolds(now),
});
// ◂ SVC R0.8
// SVC H.3 ▸ โรงแรม: HOLD ที่หมดเวลา ⇒ CANCELLED HOLD_EXPIRED (nights ไม่นับ · ปล่อยห้อง · folio VOID · event hold_expired) — ทุกนาที · ข้ามร้าน ·
//   ต่อจาก rooms.expireHolds (ห้องจริง) · โหลด facade โรงแรมตอนรันเท่านั้น · idempotent: CAS สถานะต่อใบ ⇒ route + crontab ซ้อนกัน แต่ละใบครั้งเดียว (X5)
registerMinuteJob({
  name: "hotel.sweepExpiredHolds",
  everyMinutes: 1,
  cadence: "minute",
  run: async () => (await import("@/lib/modules/hotel")).sweepExpiredHolds({}),
});
// ◂ SVC H.3
// SVC H.8 ▸ โรงแรม: อีเมลเตือนผู้เข้าพักก่อนเข้า 1 วัน (ใบสั่ง h.8 §2.6 · §10.5) — รายชั่วโมง (ส่งเมื่อถึง rooms.hotel.storefront.reminderHour ของสาขา · ค่าเริ่ม 10:00 ไทย)
//   ข้ามร้าน · โหลด platform/hotel-mail ตอนรันเท่านั้น · idempotent: จองสิทธิ์ส่งต่อการจองด้วยคำสั่ง SQL เดียว ⇒ route + crontab ซ้อนกัน ส่งครั้งเดียว (X5)
registerMinuteJob({
  name: "hotel-guest-reminder",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now) => (await import("@/lib/platform/hotel-mail")).runGuestReminders(now),
});
// ◂ SVC H.8
// SVC H.7 ▸ โรงแรม: ปิดวัน (night audit) อัตโนมัติ — ทุก 15 นาที · ข้ามร้าน · หน่วยที่ autoClose เปิดและถึง rooms.hotel.nightAuditTime ตามเวลาร้าน (timezone ต่อหน่วย)
//   ปิดวันที่ค้างทีละวัน (≤ 7 วัน/หน่วย/รอบ) · โหลด facade โรงแรมตอนรันเท่านั้น · idempotent: advisory lock ต่อหน่วย + unique(unitId, businessDate) ⇒ route + crontab ซ้อนกัน = ปิดครั้งเดียว (X5)
//   เคารพงบ/สัญญาณยกเลิก (หยุดก่อนเริ่มหน่วยถัดไป) · ไม่เพิ่ม vercel.json (crontab VPS เรียก crm-cron.mts minute อยู่แล้ว)
registerMinuteJob({
  name: "hotel-night-audit",
  everyMinutes: 15,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/modules/hotel")).runDueAudits(now, Math.max(1_000, budgetMs - 2_000), { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// ◂ SVC H.7
// SVC H.4 ▸ โรงแรม · ตม.30: PENDING เลยกำหนด 24 ชม. ⇒ LATE + เตือนก่อนครบ (outbox hotel.tm30.due · ระบบไม่ส่ง ตม. เอง) — ทุก 15 นาที · ข้ามร้าน ·
//   idempotent: UPDATE มีเงื่อนไขสถานะ ⇒ route + crontab ซ้อนกัน แต่ละแถว LATE ครั้งเดียว · เตือน 1 ครั้งต่อผู้พัก (กุญแจ outbox) (X5) · โหลด facade ตอนรันเท่านั้น
registerMinuteJob({
  name: "hotel.tm30Sweep",
  everyMinutes: 15,
  cadence: "minute",
  run: async () => (await import("@/lib/modules/hotel")).tm30Sweep({}),
});
// SVC H.4 ▸ โรงแรม · PDPA: ล้างข้อมูลอ่อนไหวของทะเบียนผู้พักที่พ้น retainUntil (กล่องลับ/รูปเอกสาร/ลายเซ็น · คงชื่อ+4 ตัวท้าย) — รายวัน (หน้าต่างนับจากเที่ยงคืนไทย ·
//   ตัวรันรายวันของ crm-cron รันช่วงเช้ามืด ≈ 04:00 ไทย) · ≤ 200 แถว/รอบ · idempotent: UPDATE มีเงื่อนไขค่าเดิม ⇒ ซ้อนกันแต่ละแถวครั้งเดียว (X5)
registerMinuteJob({
  name: "hotel.purgeExpiredGuestRecords",
  everyMinutes: 1440,
  cadence: "daily",
  run: async () => (await import("@/lib/modules/hotel")).purgeExpiredGuestRecords({ limit: 200 }),
});
// ◂ SVC H.4
// SVC B.3 ▸ ระบบจอง: ปล่อยช่องที่ลูกค้าจองเองแล้วไม่จ่ายมัดจำในเวลา (ทุกนาที · ข้ามร้าน · ใบสั่ง svc-brief-b.3 §3.3) — โหลดตอนรันเท่านั้น ·
//   idempotent: UPDATE มีเงื่อนไขสถานะ + FOR UPDATE SKIP LOCKED ⇒ route + crontab ยิงซ้อนกัน แต่ละแถวปล่อยครั้งเดียว (X5)
registerMinuteJob({
  name: "booking.depositHolds.expire",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now) => (await import("@/lib/modules/booking/service")).expireDepositHolds(now),
});
// ◂ SVC B.3
// SVC B.4 ▸ จองคิวโหมดแถวเดียว: สาย → ไม่มา → สิ้นวันของ walk-in → วางคิวใหม่ (ทุกนาที · ข้ามร้าน · ใบสั่ง svc-brief-b.4 §3.3 §3.6) —
//   โหลดตอนรันเท่านั้น · idempotent: UPDATE มีเงื่อนไขสถานะ + FOR UPDATE SKIP LOCKED + event ใน tx เดียวกับแถว ⇒ route + crontab ยิงซ้อน
//   แต่ละนัดเปลี่ยนครั้งเดียว event ครั้งเดียว (X5) · เฉพาะหน่วย BOOKING ที่ booking.queue.singleLine = true (ร้านเดิมไม่ถูกแตะ)
registerMinuteJob({
  name: "booking.line.tick",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now) => (await import("@/lib/modules/booking/planner-run")).runLineTick(now),
});
// ◂ SVC B.4
// SVC B.9 ▸ แจ้งเตือนลูกค้าตามเวลา (เตือนก่อนนัด · ใกล้ถึงคิว · คิวล่าช้า · ชวนกลับ) — ข้ามร้าน · ทุก 1 นาที ·
//   idempotent ด้วย dedupeKey ของ notifyCustomer (ยิงซ้อน/หลายโพรเซส = ข้อความเดียว) · โหลดตอนรัน ◂
// SVC B.17 ▸ waitlist: หมดอายุทีละหน้า (keyset) + จับคู่ช่องว่างของทุก (หน่วย, วัน) ที่มีคนรอ (ครอบยกเลิกทางเดิมที่ไม่ยิง event · ส่งหลังเวลาเงียบ) ·
//   ทุก 1 นาที · ข้ามร้าน · ส่งครั้งเดียวด้วย dedupeKey ของ notifyCustomer · โหลดตอนรัน ◂
registerMinuteJob({
  name: "booking.waitlist.tick",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/platform/booking-waitlist")).runWaitlistTick(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
registerMinuteJob({
  name: "booking.notify.tick",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/platform/booking-notify")).runBookingNotifyTick(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// SVC B.4 ▸ บัตรคิว: สิ้นวัน (resetDaily) + ข้ามเกินเวลา → ไม่มา (expireSkipped) ทุกหน่วยที่มีบัตรค้าง · ข้ามบัตรของจองคิว (refType APPOINTMENT) ·
//   ทุก 5 นาที · ข้ามร้าน · updateMany มีเงื่อนไขสถานะ ⇒ ยิงซ้อนกันได้
registerMinuteJob({
  name: "queue.housekeeping",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now) => (await import("@/lib/modules/queue/service")).runQueueHousekeeping(now),
});
// ◂ SVC B.4

// SVC B.11 ▸ ระบบจอง: ลบข้อมูลส่วนตัวลูกค้า walk-in ตามอายุที่ร้านตั้ง (booking.privacy.walkInRetentionDays · ชั่วโมงละครั้ง · ข้ามร้าน) —
//   โหลดตอนรันเท่านั้น (facade) · idempotent + ล็อก advisory ต่อร้าน ⇒ ยิงซ้อนกันได้ผลรวมเท่ารอบเดียว (X5)
registerMinuteJob({
  name: "booking.privacy.purge",
  everyMinutes: 60,
  cadence: "minute",
  run: async (now) => (await import("@/lib/modules/booking")).purgeBookingPersonalData(now),
});
// ◂ SVC B.11

// SVC R0.9 ▸ แกนห้อง: ปล่อย occupancy ของการจองโรงแรมที่ไม่ใช่ BOOKED/CHECKED_IN แล้ว (เช็คเอาท์/ยกเลิก/คืนเงิน แต่ปล่อยห้องล้ม)
//   ทุก 5 นาที · ข้ามร้าน · lazy import facade แบบ rooms.expireHolds · idempotent (SKIP LOCKED + active ใน UPDATE)
registerMinuteJob({
  name: "rooms.sweepStaleOccupancy",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now) => (await import("@/lib/modules/rooms")).sweepStaleOccupancy(now),
});
// ◂ SVC R0.9
// SVC D.8 ▸ หอพัก: รอบบิลรายเดือน — (ก) ส่งรอบที่ตั้งเวลาไว้ถึงเวลา (ข) เตรียมรอบเดือนถัดไปเมื่อถึงวันออกบิล/จดมิเตอร์ครบ (+ ส่งต่อเมื่อเปิดส่งอัตโนมัติ)
//   ทุก 5 นาที · ข้ามร้าน · โหลด facade หอตอนรันเท่านั้น · ซ้อนกันได้ (เตรียมใต้ล็อกหน่วย×งวด · ส่งมีผู้ส่งทีละคน + CAS ต่อบิล ⇒ ใบ 1 ต่อสัญญา×งวด · X5)
registerMinuteJob({
  name: "dorm.billing",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, budgetMs) => (await import("@/lib/modules/dorm")).runDormBillingJobs(now, { budgetMs: Math.max(5_000, budgetMs - 5_000) }),
});
// ◂ SVC D.8
// SVC D.11 ▸ หอพัก: เตือนก่อนครบ · ทวงหลังเลยกำหนด · event dorm.bill.overdue · ใช้ผลอนุมัติยกเว้นค่าปรับที่ค้าง (ทางสำรองเมื่อ outbox ล้ม)
//   ทุก 5 นาที · ข้ามร้าน · โหลด facade หอตอนรันเท่านั้น · ซ้อนกันได้ (ข้อความ 1 แถวต่อ dedupeKey · event 1 ต่อบิล · ใบลดหนี้ 1 ต่อบิลปลายทาง · X5)
registerMinuteJob({
  name: "dorm.dunning",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/modules/dorm")).runDormDunningJobs(now, { budgetMs: Math.max(5_000, budgetMs - 3_000), signal: ctrl.signal }),
});
// ◂ SVC D.11
// SVC D.9 ▸ หอพัก: ส่งข้อความบิลซ้ำ (เวลาเงียบ/ล้ม ใน 3 วัน · อ่านสดอีกรอบ · ซ้อนกันได้ = ข้อความ 1 ต่อบิล ผ่าน dedupe ของ notifyCustomer · X5)
registerMinuteJob({
  name: "dorm.line",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/platform/dorm-line")).runDormLineJobs(now, { budgetMs: Math.max(5_000, budgetMs - 3_000), signal: ctrl.signal }),
});
// ◂ SVC D.9
// SVC D.18 ▸ หอพัก: พัสดุ — ส่งแจ้งมาถึงซ้ำ (เวลาเงียบ/ล้ม ใน 3 วัน) + เตือนพัสดุค้างวันละครั้ง (วันไทย · ตาม rooms.parcel.holdDays) ·
//   ซ้อนกันได้ = ข้อความ 1 ต่อ dedupeKey (X5) · โหลด facade หอตอนรันเท่านั้น
registerMinuteJob({
  name: "dorm.parcel",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/modules/dorm")).runDormParcelJobs(now, { budgetMs: Math.max(5_000, budgetMs - 3_000), signal: ctrl.signal }),
});
// ◂ SVC D.18
// SVC D.17 ▸ หอพัก: ส่งประกาศซ้ำ (เวลาเงียบ/ล้ม/ยังไม่เคยส่ง · ประกาศที่เผยแพร่ใน 3 วัน · ผู้รับคิดสด · ซ้อนกันได้ = ข้อความ 1 ต่อคน ผ่าน dedupe ของ notifyCustomer · X5)
registerMinuteJob({
  name: "dorm.announce",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/platform/dorm-announce")).runDormAnnounceJobs(now, { budgetMs: Math.max(5_000, budgetMs - 3_000), signal: ctrl.signal }),
});
// ◂ SVC D.17
// SVC D.10 Z6 ▸ หอพัก: ลบรูปสลิปจากแชทที่ยังไม่แนบบิลเมื่อเกิน rooms.payment.chatSlipKeepDays (PDPA · R8)
//   ทุก 60 นาที · ข้ามร้าน · ซ้อนกันได้ (ปิดรายการด้วย id กำหนดได้ — ชน = มีคนปิดแล้ว · ลบไฟล์ซ้ำไม่เป็นไร · X5) ◂
registerMinuteJob({
  name: "dorm.chatSlipSweep",
  everyMinutes: 60,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/platform/dorm-pay")).sweepExpiredChatSlips(now, { budgetMs: Math.max(5_000, budgetMs - 3_000), signal: ctrl.signal }),
});
// ◂ SVC D.10
// SVC D.16 ▸ หอพัก: แจ้งซ่อม — ส่ง LINE "ซ่อมเสร็จ" ซ้ำ (เวลาเงียบ/ล้ม ใน 3 วัน · keyset · ปิดแถวที่ส่งไม่ได้แล้ว) ·
//   ซ้อนกันได้ = ข้อความ 1 ต่อคำแจ้ง (dedupe ของ notifyCustomer · X5) · โหลด facade หอตอนรันเท่านั้น
registerMinuteJob({
  name: "dorm.repair",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/modules/dorm")).runDormRepairJobs(now, { budgetMs: Math.max(5_000, budgetMs - 3_000), signal: ctrl.signal }),
});
// SVC D.16 ▸ หอพัก: การ์ดบอร์ดงานของคำแจ้งซ่อม — เปิดการ์ดที่ยังไม่มี (มีบอร์ดตามหมวดแล้ว) + ตามการ์ดที่เสร็จเงียบ ⇒ DONE ·
//   keyset วนจนหมดงบ · ซ้อนกันได้ (unique sourceKey + CAS) · โหลดสะพานตอนรันเท่านั้น
registerMinuteJob({
  name: "dorm.repair.cards",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/platform/kanban-bridges")).sweepDormRepairCards(now, { budgetMs: Math.max(5_000, budgetMs - 3_000), signal: ctrl.signal }),
});
// ◂ SVC D.16
// SVC D.12 ▸ หอพัก: สัญญาจบเมื่อวันย้ายออกผ่าน · เตือนคืนประกันวันละครั้ง (เที่ยงคืนไทย) · เลยกำหนด audit ครั้งเดียว · เติมห้องทำความสะอาด
//   ทุก 15 นาที · ข้ามร้าน · โหลด facade หอตอนรันเท่านั้น · ซ้อนกันได้ (event 1 ต่อใบต่อวัน · CAS · X5) · เคารพงบ/สัญญาณยกเลิก
registerMinuteJob({
  name: "dorm.moveout",
  everyMinutes: 15,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => (await import("@/lib/modules/dorm")).runDormMoveOutJobs(now, { budgetMs: Math.max(5_000, budgetMs - 3_000), signal: ctrl.signal }),
});
// ◂ SVC D.12

// SVC H.10 ▸ ช่องทาง OTA (ใบสั่ง h.10 §1 · §9): ส่ง ARI ที่ค้าง (ทุก 1 นาที · CAS ต่องาน = ซ้อนแล้วส่งครั้งเดียว) · ดึงการจองจากตัวต่อ (ทุก 5 นาที · inbox idempotent)
//   ทั้งคู่ไม่ throw · เคารพงบเวลา · ตัวต่อถอด (DISABLED) ⇒ ข้าม
registerMinuteJob({
  name: "channel-ari-push",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now, budgetMs) => (await import("@/lib/modules/hotel")).pushAriJobs(now, Math.max(5_000, budgetMs - 3_000)),
});
//   full resync ARI (รอบ 3 ผู้ตรวจ B): ทุก 15 นาทีตรวจ · แต่ละ (ตัวต่อ, หน่วย) ได้งานทั้งช่วงเพดาน ariHorizonDays ทุก 6 ชม. (ARI_RESYNC_EVERY_MS ค่าคงที่ใน ari.ts)
//   lease = แถว lease ของงานนี้ + ตรวจ "งานครอบสร้างในรอบแล้ว" ใต้ advisory lock ต่อคู่ · ข้ามตัวต่อที่ไม่พร้อม · ปิดเส้นที่ไม่มี event + งาน FAILED
registerMinuteJob({
  name: "channel-ari-resync",
  everyMinutes: 15,
  cadence: "minute",
  run: async (now, budgetMs) => (await import("@/lib/modules/hotel")).resyncAriAll(now, Math.max(5_000, budgetMs - 3_000)),
});
registerMinuteJob({
  name: "channel-pull",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, budgetMs) => (await import("@/lib/modules/hotel")).pullAll(now, Math.max(5_000, budgetMs - 3_000)),
});
// ◂ SVC H.10
// TRIPS T0.3 ▸ รอบทัวร์ (ใบสั่ง T0.3 §5) — ข้ามร้าน (ทางเข้า `trips/jobs.ts`) · โหลด facade trips ตอนรันเท่านั้น · เคารพ signal
//   generateDepartures: ทุกกฎที่ไม่พัก ⇒ materialize ตรรกะเดียวกับ action · idempotent: advisory lock ต่อกฎ + unique (scheduleId, localDate) ⇒ ซ้อนกัน = แถวชุดเดียว (X5)
//   minPaxCheck: รอบ OPEN ที่ถึงเวลาตัดสิน (T7) ⇒ ถึงขั้นต่ำ = GUARANTEED (CAS) · ไม่ถึง = event below_min ครั้งเดียว (คีย์ outbox) (X5)
registerMinuteJob({
  name: "trips.generateDepartures",
  everyMinutes: 1440,
  cadence: "daily",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runGenerateDepartures(now, { signal: ctrl.signal }),
});
registerMinuteJob({
  name: "trips.minPaxCheck",
  everyMinutes: 15,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runMinPaxCheck(now, { signal: ctrl.signal }),
});
// ◂ TRIPS T0.3
// ── T0.4 capacity ── TRIPS T0.4 ▸ ที่นั่งทัวร์ (ใบสั่ง T0.4 §6) — ข้ามร้าน (ทางเข้า `trips/jobs.ts`) · โหลด facade trips ตอนรัน · เคารพ signal + deadline
//   expireHolds: hold ครบกำหนด ⇒ EXPIRED (CAS) + คืนตัวนับ + การจอง HOLD/PENDING ⇒ EXPIRED + เสนอรายการรอ · ซ้อนกัน = ผลเดียว (X5)
//   waitlistOffers: รอบที่มีคนรอ ⇒ เสนอที่ (ตัวสำรองของการเสนอทันที) · ปิดรับเว็บแล้ว ⇒ WAITING → EXPIRED
registerMinuteJob({
  name: "trips.expireHolds",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runExpireHolds(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
registerMinuteJob({
  name: "trips.waitlistOffers",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runWaitlistOffers(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// ── /T0.4 capacity ──
// TRIPS K1.1 ▸ ตั๋ว V2: ที่ถือหมดเวลา ⇒ EXPIRED (CAS) + คืนตัวนับรอบ/โควตา + ออเดอร์ PENDING ที่ผูก ⇒ CANCELLED + ตั๋ว VOID ·
//   รับเงินแล้วก่อนตัวกวาด ⇒ CONVERTED (ไม่คืนที่) · ข้ามร้าน · ส่ง client (ticket/jobs.ts ไม่ import prisma ดิบ) · ซ้อนกัน = ผลเดียว (CAS) ◂
registerMinuteJob({
  name: "ticket.expireHolds",
  everyMinutes: 1,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/ticket")).expireHolds(prisma, now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// ── T0.7 money ── TRIPS T0.7 ▸ งวดจ่ายทัวร์ (ใบสั่ง T0.7 §13): เตือนงวด · เลยกำหนด ⇒ OVERDUE · AUTO_RELEASE ⇒ ยื่นคำขอคืนเงิน SYSTEM · ข้ามร้าน (ทางเข้า `trips/jobs.ts`) ◂
registerMinuteJob({
  name: "trips.paymentDue",
  everyMinutes: 15,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runPaymentDue(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// ── /T0.7 money ──
// TRIPS T1.6b1 ▸ งานเลยเส้นตายของรอบที่ร้านยกเลิก (ใบ T1.6b §1.7): มีเงิน ⇒ ยื่นคำขอคืนเต็ม (SYSTEM) · ไม่มีเงิน ⇒ ปิดการจอง · ข้ามร้าน (ทางเข้า `trips/jobs.ts`) ◂
registerMinuteJob({
  name: "trips.departureCancelDefault",
  everyMinutes: 15,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runDepartureCancelDefault(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// ── T0.8 pdpa ── TRIPS T0.8 ▸ ลบข้อมูลส่วนบุคคลของผู้เดินทางตามอายุเก็บ (ใบสั่ง T0.8 §7) — ข้ามร้าน (ทางเข้า `trips/jobs.ts`) · ต่อหน่วยเป็นชุดจำกัด · ซ้อนกัน = ลบครั้งเดียวต่อชิ้น ◂
//   r3 X4: รายชั่วโมง (ตัวจัดตารางขอรอบเร็วขึ้นไม่ได้) — งบต่อรอบเท่าเดิม (20 วิ) · งานค้าง (more) ทำต่อในรอบถัดไป
registerMinuteJob({
  name: "trips.pdpaPurge",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runPdpaPurge(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// ── /T0.8 pdpa ──
// TRIPS T1.5a2 ▸ ปิดทริปอัตโนมัติ + สรุปไม่มา + คอมฯ ของรอบที่ร้านยกเลิก (ใบ T1.5 §3 · มติ M2 M8) — ข้ามร้าน (ทางเข้า `trips/jobs.ts`) · ธุรกรรมละรอบ/การจอง · ซ้อนกัน = ผลเดียว ◂
registerMinuteJob({
  name: "trips.autoClose",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runTripAutoClose(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// TRIPS T1.8a ▸ ข้อความถึงลูกค้าทริป (ใบ T1.8 §4.6): เตือนวันก่อนเดินทาง (≥ 17:00 เวลาหน่วย) + ลองซ้ำจาก OutboxEvent (≥ 60 นาที) · ข้ามร้าน (ทางเข้า `trips/jobs.ts`) ◂
registerMinuteJob({
  name: "trips.customerMessages",
  everyMinutes: 15,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runCustomerMessages(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// TRIPS A1.2a ▸ งานกวาดล็อกอินเอเจนซี่ (ใบสั่ง §5.7 · มติ R1 ข้อ 12) — ตาราง global เท่านั้น (AgentLoginCode · AgentSession) · ต่อชนิด ≤ sweepBatch ต่อรอบ ·
//   idempotent · โหลด platform/agent-auth ตอนรัน · เคารพ signal ◂
registerMinuteJob({
  name: "agency.authSweep",
  everyMinutes: 60,
  cadence: "hourly",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/platform/agent-auth")).sweepAgentAuth({ now, signal: ctrl.signal }),
});
// TRIPS A1.4a1 ▸ โควตาเอเจนซี่ (ใบสั่ง A1.4 §1.3): คืนตามวันก่อน (trips/jobs.ts · รวมรอบ CANCELLED/บัญชี CLOSED) แล้วสร้างจากแม่แบบ (agency/entry.ts · ขอบ T8) ·
//   งบแยก: คืน ≤ 60% ของงบ · คืนไม่เสร็จ (more) ⇒ ไม่เริ่มสร้าง · ทั้งสองขั้น idempotent (CAS releasedAt · unique + ตรวจใต้ล็อกรอบ) ◂
registerMinuteJob({
  name: "agency.releaseAllotments",
  everyMinutes: 15,
  cadence: "minute",
  run: async (now, budgetMs, ctrl) => {
    const release = await (await import("@/lib/modules/trips")).runReleaseAllotments(now, { signal: ctrl.signal, deadline: Math.min(ctrl.deadline, Date.now() + Math.floor(budgetMs * 0.6)) });
    if (release.more || ctrl.signal.aborted) return { release, materialize: null };
    return { release, materialize: await (await import("@/lib/modules/agency")).runMaterializeAllotments(now, { signal: ctrl.signal, deadline: ctrl.deadline }) };
  },
});
// TRIPS A1.4a2 ▸ ตัวสำรองปิดคำขอ "ต้องขอก่อน" ที่ hold ไม่ ACTIVE แล้ว (ใบ A1.4 §1.4 · ทีละแถว · ปกติพบ 0) — ตัวกวาด/ปล่อยปิดคำขอในธุรกรรมเดียวอยู่แล้ว (Q-3) ◂
registerMinuteJob({
  name: "agency.requestsExpire",
  everyMinutes: 5,
  cadence: "minute",
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runRequestsReconcile(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// TRIPS A1.5a1 ▸ กระทบยอดสมุดเอเจนซี่ (ใบ A1.5 §5.2): อ่านอย่างเดียว ไม่ซ่อม · OpsEvent ERROR ครั้งเดียวต่อกฎ×บัญชี×วัน · วันละครั้งจากตัวรันบน VPS ◂
registerMinuteJob({
  name: "agency.ledgerReconcile",
  everyMinutes: 1440,
  cadence: "daily",
  vpsOnly: true,
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runAgentLedgerReconcile(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// TRIPS A1.6a2 ▸ ใบแจ้งยอดรายงวดเอเจนซี่ (ใบ A1.6 §3.1 · OB-10): ร่างใบงวดที่ปิดแล้ว (ไม่ออกเอง) + refresh แคชสถานะ · ต่อเอเจนซี่หนึ่ง tx ·
//   ทุกชั่วโมงจากตัวรันบน VPS (ชี้ขาดหลังมติรอบ 7: ราง daily ได้งบ 20 วิ ⇒ ~110 ราย/วัน · hourly ได้ 20 วิ × 24 · จุดเริ่มหมุนตามชั่วโมง) ◂
registerMinuteJob({
  name: "agency.statements",
  everyMinutes: 60,
  cadence: "hourly",
  vpsOnly: true,
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runAgentStatements(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});
// TRIPS A2.4c ▸ ส่ง webhook ขาออกของเอเจนซี่ (ใบ A2.4 §4.4): งบของตัวเอง 12 วิ (ปลายทางช้าไม่กินงบรวมของรอบ) · หยุดเริ่มแถวใหม่เองก่อนเส้นตาย ·
//   vpsOnly: route /api/cron/outbox มี maxDuration 60 วิ และไม่มีตัวตั้งเวลา — ตัวส่งจริงคือ crontab ของ VPS (รันซ้อนได้ จองแถวแบบ CAS) ◂
registerMinuteJob({
  name: "agency.webhookDeliver",
  everyMinutes: 1,
  cadence: "minute",
  vpsOnly: true,
  ownBudgetMs: 12_000,
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/agency")).runAgentWebhookDeliveries({ now, signal: ctrl.signal, deadline: ctrl.deadline }),
});
// TRIPS W3.2a ▸ ตรวจโดเมนฝัง (ใบ W3.2 §4 · มติ S2 · OC-4): งานตัวสุดท้ายของราง minute · งบของตัวเอง 12 วิ (ไม่กินงบรวม 20 วิ ของงานอื่น) ·
//   ทีละแถว ≤ 3 แถว/รอบ · vpsOnly (เรื่องปฏิบัติการ — ตัวกัน SSRF คือ transport "pinned" ใน trips/embed-domains.ts) · ข้ามร้าน (ทางเข้า `trips/jobs.ts`) ◂
registerMinuteJob({
  name: "trips.embedDomainVerify",
  everyMinutes: 1,
  cadence: "minute",
  vpsOnly: true,
  ownBudgetMs: 12_000,
  run: async (now, _budgetMs, ctrl) => (await import("@/lib/modules/trips")).runEmbedDomainChecks(now, { signal: ctrl.signal, deadline: ctrl.deadline }),
});

function errorText(e: unknown): string {
  let s: string;
  if (e instanceof Error) s = e.stack && e.stack.includes(e.message) ? e.stack : `${e.name}: ${e.message}`;
  else if (e === undefined) s = "rejected without a reason (undefined)";
  else if (typeof e === "string") s = e;
  else {
    try {
      s = JSON.stringify(e) ?? String(e);
    } catch {
      s = String(e);
    }
  }
  return s.length > ERROR_MAX ? `${s.slice(0, ERROR_MAX - 1)}…` : s;
}

async function readTimes(keys: string[]): Promise<Map<string, Date>> {
  if (keys.length === 0) return new Map();
  const rows = await prisma.opsAlertState.findMany({ where: { source: { in: keys } }, select: { source: true, lastAlertAt: true } });
  return new Map(rows.map((r) => [r.source, r.lastAlertAt]));
}

/**
 * ถึงรอบ = `now` อยู่คนละหน้าต่างกับรอบที่จบล่าสุด (หน้าต่างขนาด everyMinutes นับจากเที่ยงคืนไทย)
 * ⚠️ ห้ามกลับไปใช้ `now − lastRun ≥ P`: cron เริ่มช้าต่างกันไม่กี่ร้อย ms (10:07:01.40 → 11:07:01.10) = ข้ามรอบเงียบ ๆ
 */
export function minuteJobDue(everyMinutes: number, lastRun: Date | null | undefined, now: Date): boolean {
  if (!lastRun) return true;
  const p = everyMinutes * 60_000;
  return Math.floor((now.getTime() + WINDOW_OFFSET_MS) / p) > Math.floor((lastRun.getTime() + WINDOW_OFFSET_MS) / p);
}
const isDue = (job: MinuteJob, lastRun: Date | undefined, now: Date) => minuteJobDue(job.everyMinutes, lastRun, now);

/** เวลา → timestamp(3) แบบ UTC โดยไม่พึ่ง TimeZone ของ session (คอลัมน์เป็น timestamp ไม่มีโซน เก็บเวลา UTC) */
const utc = (d: Date) => d.toISOString();

/**
 * AUDIT-CLASS X5: การจองคือคำสั่ง SQL คำสั่งเดียว — ได้แถวคืน = ได้ lease · ไม่ได้ = คนอื่นถืออยู่และยังไม่หมด
 * นาฬิกาคือ `now` ที่ส่งเข้ามาเท่านั้น (ไม่ใช้ NOW() ของฐาน) · ห้ามจองด้วยการเขียน "รอบล่าสุด"/"เสร็จ" ล่วงหน้า
 * (บทเรียน M7/H6 — โพรเซสตายหลังจอง = งานไม่ถูกทำอีกเลย) · "รอบล่าสุด" เขียนเมื่องานจบจริงเท่านั้น
 */
async function claimLease(name: string, now: Date): Promise<Date | null> {
  const until = new Date(now.getTime() + MINUTE_JOB_LEASE_MS);
  const rows = await prisma.$queryRaw<{ lastAlertAt: Date }[]>`
    INSERT INTO "OpsAlertState" ("id", "source", "lastAlertAt")
    VALUES (gen_random_uuid()::text, ${leaseKey(name)}, (${utc(until)}::timestamptz AT TIME ZONE 'UTC'))
    ON CONFLICT ("source") DO UPDATE SET "lastAlertAt" = EXCLUDED."lastAlertAt"
    WHERE "OpsAlertState"."lastAlertAt" <= (${utc(now)}::timestamptz AT TIME ZONE 'UTC')
    RETURNING "lastAlertAt"`;
  return rows.length > 0 ? until : null;
}

/** ปล่อย lease เฉพาะเมื่อยังเป็นของเรา (compare-and-set ด้วยเวลาหมดอายุที่เราเขียน) */
async function releaseLease(name: string, until: Date): Promise<void> {
  // raw SQL + cast แบบเดียวกับตอนจอง — ความเท่ากันเป๊ะต้องไม่ขึ้นกับ TimeZone ของ session
  await prisma.$executeRaw`
    UPDATE "OpsAlertState" SET "lastAlertAt" = TIMESTAMP 'epoch'
    WHERE "source" = ${leaseKey(name)} AND "lastAlertAt" = (${utc(until)}::timestamptz AT TIME ZONE 'UTC')`;
}

/** บันทึก "จบรอบ" (+ "สำเร็จ") ในคำสั่งเดียว — แถวละงาน ไม่มี map รวมให้ทับกัน */
async function recordFinish(name: string, now: Date, ok: boolean): Promise<void> {
  if (ok) {
    await prisma.$executeRaw`
      INSERT INTO "OpsAlertState" ("id", "source", "lastAlertAt")
      VALUES (gen_random_uuid()::text, ${runKey(name)}, (${utc(now)}::timestamptz AT TIME ZONE 'UTC')),
             (gen_random_uuid()::text, ${okKey(name)}, (${utc(now)}::timestamptz AT TIME ZONE 'UTC'))
      ON CONFLICT ("source") DO UPDATE SET "lastAlertAt" = EXCLUDED."lastAlertAt"`;
  } else {
    await prisma.$executeRaw`
      INSERT INTO "OpsAlertState" ("id", "source", "lastAlertAt")
      VALUES (gen_random_uuid()::text, ${runKey(name)}, (${utc(now)}::timestamptz AT TIME ZONE 'UTC'))
      ON CONFLICT ("source") DO UPDATE SET "lastAlertAt" = EXCLUDED."lastAlertAt"`;
  }
}

type Settled = { kind: "ok" } | { kind: "error"; error: unknown } | { kind: "timeout" };

// งานที่ถูกตัดงบแต่ยังวิ่งอยู่เบื้องหลัง (ต่อโพรเซส) — ตัวรันบน VPS รอให้จบก่อน exit (ดู settleOutstandingMinuteJobs)
const OUTSTANDING_KEY = Symbol.for("shark.platform.minute-jobs.outstanding");
const outHolder = globalThis as unknown as Record<symbol, Set<Promise<void>> | undefined>;
const outstanding: Set<Promise<void>> = outHolder[OUTSTANDING_KEY] ?? new Set<Promise<void>>();
outHolder[OUTSTANDING_KEY] = outstanding;

/**
 * AUDIT-CLASS X5: งบเวลาเป็นของตัวกระจาย ไม่ไว้ใจงาน — แข่งงานกับตัวจับเวลาที่เหลือของรอบ
 * งานที่ไม่คืนตัวภายในงบ ⇒ abort signal + ตัวกระจายเดินต่อ (งานค้างอยู่เบื้องหลังได้ แต่ไม่ขวางรอบ)
 * throw แบบ synchronous / reject(undefined) / throw "string" ถูกจับหมดใน Promise.resolve().then(...)
 */
function runWithin(job: MinuteJob, now: Date, budgetMs: number): { settled: Promise<Settled>; late: Promise<void> } {
  const ac = new AbortController();
  const ctrl: MinuteJobControl = { signal: ac.signal, deadline: Date.now() + budgetMs };
  const work = Promise.resolve().then(() => job.run(now, budgetMs, ctrl));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Settled>((res) => {
    timer = setTimeout(() => {
      ac.abort(new Error(`minute job ${job.name}: budget of ${budgetMs} ms exhausted`));
      res({ kind: "timeout" });
    }, Math.max(0, budgetMs));
  });
  const outcome = work.then(
    (): Settled => ({ kind: "ok" }),
    (error: unknown): Settled => ({ kind: "error", error }),
  );
  const settled = Promise.race([outcome, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
  return { settled, late: outcome.then(() => undefined) };
}

/**
 * หนึ่งรอบของตัวกระจาย — งานรันทีละตัวตามลำดับที่ลงทะเบียน ภายในงบรวม ≤ 20 วินาทีต่อการเรียก
 * งานที่เริ่มทีหลังได้ "งบที่เหลือ" ไม่ใช่ 20 วินาทีใหม่ · งานที่งบไม่พอ = ไม่รัน ไม่บันทึก ⇒ ยังถึงรอบในรอบหน้า
 * CRM C5.4-D ▸ L3-M4: ข้างบนคือรอบ "minute" · รอบ "hourly"/"daily" ให้งานละ 20 วินาทีใต้เพดานรวม WINDOW_CADENCE_WALL_MS
 *   เรียงงานที่จบรอบล่าสุดเก่าที่สุดก่อน (ดูคอมเมนต์ในตัวฟังก์ชัน) ◂
 * `entry`: "vps" = ตัวรัน crm-cron.mts (งาน vpsOnly รันเฉพาะทางนี้) · "route" = /api/cron/outbox
 * ไม่ throw เด็ดขาด (ความล้มของงานถูกบันทึก ไม่ถูกโยนออกไป · ความล้มฝั่งฐานบอกผ่าน stateReadFailed/dispatcherErrors)
 */
export async function runMinuteJobs(
  now: Date,
  opts?: { cadence?: MinuteJobCadence; entry?: MinuteJobEntry },
): Promise<MinuteJobsSummary> {
  const cadence = opts?.cadence ?? "minute";
  const summary: MinuteJobsSummary = { cadence, results: [], stateReadFailed: false, dispatcherErrors: 0, refusedFutureNow: false };
  // AUDIT-CLASS X5: `now` ในอนาคตจะเขียน run = อนาคต แล้วงานไม่ถึงรอบจนถึงเวลานั้น (กู้ได้แค่ลบแถวมือ) — ปฏิเสธทั้งรอบ
  //   (`now` ในอดีตไม่มีพิษ: แย่ง lease ที่ยังไม่หมดไม่ได้ และถอย run ไม่ได้เพราะไม่ถึงรอบ)
  if (!(now instanceof Date) || !Number.isFinite(now.getTime()) || now.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
    summary.refusedFutureNow = true;
    await logOps("WARN", OPS_SOURCE, "tick refused — `now` is invalid or in the future", {
      detail: `now=${now instanceof Date && Number.isFinite(now.getTime()) ? now.toISOString() : String(now)} wall=${new Date().toISOString()}`,
    });
    return summary;
  }
  // งบวัดด้วยนาฬิกาจริง (เวลาที่ผ่านไปจริง) · ถึงรอบ/lease วัดด้วย `now` เท่านั้น
  // CRM C5.4-D ▸ L3-M4: รอบ "minute" = งบรวม 20 วิ ต่อการเรียกเหมือนเดิมทุกประการ (C0.5-S3 ตรึงไว้ · งานที่ถูกข้ามยังถึงรอบในนาทีถัดไป)
  //   รอบ "hourly" / "daily" ไม่มีนาทีถัดไปในหน้าต่างเดียวกัน ⇒ แต่ละงานได้งบ 20 วิ ของตัวเอง ภายใต้เพดานรวม WINDOW_CADENCE_WALL_MS
  //   และเรียง "งานที่จบรอบล่าสุดเก่าที่สุดก่อน" (เสมอกัน = ลำดับที่ลงทะเบียน — วันปกติทุกงานจบด้วย `now` เดียวกัน ลำดับจึงเท่าเดิม)
  //   ⇒ งานที่ถูกข้ามเพราะเพดานรวม (ไม่บันทึก = ยังเป็นรอบเก่า) ได้ขึ้นหัวคิวในการเรียกครั้งถัดไป — ไม่มีงานไหนอดตลอดไป ◂
  const perJob = cadence !== "minute";
  let deadline = Date.now() + (perJob ? WINDOW_CADENCE_WALL_MS : MINUTE_JOB_BUDGET_MS); // SEC S3a.1-S1 R-Z8: let — งานที่มีงบของตัวเองคืนเวลาให้รอบ
  const registered = [...registry.values()].filter(
    (j) => (j.cadence ?? "minute") === cadence && (!j.vpsOnly || opts?.entry === "vps"),
  );
  if (registered.length === 0) return summary;

  let lastRuns: Map<string, Date>;
  try {
    lastRuns = await readTimes(registered.map((j) => runKey(j.name)));
  } catch (e) {
    summary.stateReadFailed = true;
    await logOps("WARN", OPS_SOURCE, "dispatcher could not read job state — tick skipped", { detail: errorText(e) });
    return summary;
  }
  const lastRunMs = (j: MinuteJob) => lastRuns.get(runKey(j.name))?.getTime() ?? 0;
  const jobs = perJob
    ? registered.map((j, i) => ({ j, i })).sort((a, b) => lastRunMs(a.j) - lastRunMs(b.j) || a.i - b.i).map((x) => x.j)
    : registered;

  for (const job of jobs) {
    // ตรวจเบื้องต้นจากที่อ่านไว้ (ประหยัดการจองงานที่ยังไม่ถึงรอบ) — ตัวตัดสินจริงคือการตรวจซ้ำหลังจอง
    if (!isDue(job, lastRuns.get(runKey(job.name)), now)) {
      summary.results.push({ name: job.name, outcome: "not-due" });
      continue;
    }
    // CRM C5.4-D ▸ L3-M4: งบของงานนี้ = งบของตัวเอง (hourly/daily · ไม่เกินเพดานรวม) หรือ "งบที่เหลือ" ของรอบ (minute) ◂
    // SEC S3a.1-S1 ▸ R-Z8: ราง minute + `ownBudgetMs` ⇒ งบของตัวเอง แล้วคืนเวลาที่ใช้ให้งบรวม (ไม่กินงบของงานถัดไป) ◂
    const own = !perJob && typeof job.ownBudgetMs === "number" && job.ownBudgetMs > 0 ? job.ownBudgetMs : 0;
    const startedAt = Date.now();
    const jobDeadline = perJob ? Math.min(Date.now() + MINUTE_JOB_BUDGET_MS, deadline) : own > 0 ? Date.now() + own : deadline;
    if (jobDeadline - Date.now() < MIN_START_BUDGET_MS) {
      summary.results.push({ name: job.name, outcome: "no-budget" });
      continue;
    }
    try {
      summary.results.push({ name: job.name, outcome: await dispatchOne(job, now, jobDeadline) });
    } catch (e) {
      // พลาดที่ฝั่งบันทึก/ฐาน (ไม่ใช่ตัวงาน) — ห้ามลามไปงานอื่น
      summary.dispatcherErrors += 1;
      summary.results.push({ name: job.name, outcome: "failed" });
      await logOps("WARN", OPS_SOURCE, opsMessage(job.name, "dispatcher error"), { detail: errorText(e) });
    }
    if (own > 0) deadline += Date.now() - startedAt; // SEC S3a.1-S1 R-Z8: เวลาของงานงบตัวเองไม่หักจากงบรวม
  }
  return summary;
}

async function dispatchOne(job: MinuteJob, now: Date, deadline: number): Promise<MinuteJobOutcome> {
  // AUDIT-CLASS X5: 1) จอง (คำสั่งเดียว) → 2) ตรวจซ้ำว่ายังถึงรอบ (อีกตัวอาจทำจบและปล่อย lease ไปแล้ว) → 3) รัน
  //   → 4) บันทึกจบรอบ → 5) ปล่อย lease · ตายระหว่าง 1–4 ⇒ ไม่มีแถว "จบรอบ" ⇒ ยังถึงรอบ ⇒ หยิบใหม่เมื่อ lease หมด
  const until = await claimLease(job.name, now);
  if (!until) return "busy";
  const fresh = await readTimes([runKey(job.name)]);
  if (!isDue(job, fresh.get(runKey(job.name)), now)) {
    await releaseLease(job.name, until);
    return "not-due";
  }
  // AUDIT-CLASS X5: งบหมดระหว่างจอง+อ่านซ้ำ — ปล่อย lease คืน (ไม่เริ่มงานที่รู้อยู่แล้วว่าจะถูกตัด แล้วถือ lease 15 นาที)
  if (deadline - Date.now() < MIN_START_BUDGET_MS) {
    await releaseLease(job.name, until);
    return "no-budget";
  }

  const budgetMs = Math.max(0, deadline - Date.now());
  const startedAt = Date.now();
  const { settled, late } = runWithin(job, now, budgetMs);
  const r = await settled;

  if (r.kind === "ok") {
    await recordFinish(job.name, now, true);
    await releaseLease(job.name, until);
    return "ok";
  }
  if (r.kind === "error") {
    await logOps("WARN", OPS_SOURCE, opsMessage(job.name, "failed"), { detail: errorText(r.error) });
    await recordFinish(job.name, now, false);
    await releaseLease(job.name, until);
    return "failed";
  }
  // AUDIT-CLASS X5: ถูกตัดงบ — ไม่นับเป็นสำเร็จ (ไม่มีแถว ok) · บันทึกการตัด · lease ยังถือไว้เพราะงานอาจยังวิ่ง
  //   อยู่เบื้องหลัง (กันสำเนาที่สองระหว่างนั้น) — ปล่อยเมื่องานคืนตัว หรือหมดเองตามเวลา lease
  //   ตัวรันบน VPS รอ settleOutstandingMinuteJobs() ก่อน exit เพื่อไม่ฆ่างานกลางคำสั่งแล้วทิ้ง lease ค้าง 15 นาที
  const cutDetail = `cut off by the dispatcher after ${Date.now() - startedAt} ms (budget ${budgetMs} ms of ${MINUTE_JOB_BUDGET_MS} ms per tick) — not recorded as a success; lease kept until the job settles or ${until.toISOString()}`;
  if (job.quietCutOff) {
    // SEC S3a.1-S1 รอบ 2 ▸ §Z.4 Q5: นับเป็นตัวเลข + INFO ไม่เกิน 1 แถว/15 นาที (จองหน้าต่างด้วยคำสั่งเดียวแบบ claimLease) ◂
    const n = (cutOffCount.get(job.name) ?? 0) + 1;
    cutOffCount.set(job.name, n);
    const nextAt = new Date(now.getTime() + CUT_OFF_LOG_EVERY_MS);
    const won = await prisma.$queryRaw<{ lastAlertAt: Date }[]>`
      INSERT INTO "OpsAlertState" ("id", "source", "lastAlertAt")
      VALUES (gen_random_uuid()::text, ${cutOffLogKey(job.name)}, (${utc(nextAt)}::timestamptz AT TIME ZONE 'UTC'))
      ON CONFLICT ("source") DO UPDATE SET "lastAlertAt" = EXCLUDED."lastAlertAt"
      WHERE "OpsAlertState"."lastAlertAt" <= (${utc(now)}::timestamptz AT TIME ZONE 'UTC')
      RETURNING "lastAlertAt"`.catch(() => []);
    if (won.length > 0) {
      cutOffCount.set(job.name, 0);
      await logOps("INFO", OPS_SOURCE, opsMessage(job.name, "cut off"), { detail: `${n} cut-off(s) in this process since the last note · latest: ${cutDetail}` });
    }
  } else {
    await logOps("WARN", OPS_SOURCE, opsMessage(job.name, "cut off"), { detail: cutDetail });
  }
  await recordFinish(job.name, now, false);
  const tail: Promise<void> = late
    .then(() => releaseLease(job.name, until))
    .catch(() => {})
    .finally(() => {
      outstanding.delete(tail);
    });
  outstanding.add(tail);
  return "cut-off";
}

/**
 * รอให้งานที่ถูกตัดงบ (ยังวิ่งเบื้องหลัง) จบและปล่อย lease — เรียกโดยตัวรันก่อน process.exit
 * คืน true = จบครบ · false = ยังค้างเมื่อครบ maxWaitMs (lease จะหมดเองตามเวลา)
 */
export async function settleOutstandingMinuteJobs(maxWaitMs: number): Promise<boolean> {
  if (outstanding.size === 0) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done = await Promise.race([
    Promise.allSettled([...outstanding]).then(() => true),
    new Promise<boolean>((res) => {
      timer = setTimeout(() => res(false), Math.max(0, maxWaitMs));
    }),
  ]);
  if (timer) clearTimeout(timer);
  return done && outstanding.size === 0;
}

/**
 * สถานะต่องาน (หน้า integrations C3.6)
 * 🔴 ผู้เรียกต้องส่งชื่องานมาเองเสมอ — ไม่ส่ง = คืนเฉพาะงานที่ "โพรเซสนี้" ลงทะเบียนไว้ ซึ่งใน bundle ของหน้าเว็บ
 *    แทบไม่มีอะไร (งานลงทะเบียนตอน import โมดูลของมัน) · ชื่อที่ไม่ได้ลงทะเบียนในโพรเซสนี้ได้ everyMinutes = null
 * lastRunAt = รอบที่ "จบ" ล่าสุด (สำเร็จ ล้ม หรือถูกตัดงบ — ไม่ใช่ตอนจอง) · lastError มีค่าเมื่อรอบล่าสุดไม่สำเร็จ
 */
export async function getMinuteJobStatus(names?: string[]): Promise<MinuteJobStatus[]> {
  const list = names && names.length > 0 ? [...new Set(names)] : [...registry.keys()];
  if (list.length === 0) return [];
  const times = await readTimes(list.flatMap((n) => [runKey(n), okKey(n)]));
  const out: MinuteJobStatus[] = [];
  for (const name of list) {
    const lastRunAt = times.get(runKey(name)) ?? null;
    const lastOkAt = times.get(okKey(name)) ?? null;
    let lastError: string | null = null;
    if (lastRunAt && (!lastOkAt || lastOkAt.getTime() !== lastRunAt.getTime())) {
      const ev = await prisma.opsEvent.findFirst({
        where: { source: OPS_SOURCE, message: { startsWith: `${name} · ` } },
        orderBy: { createdAt: "desc" },
        select: { detail: true, message: true },
      });
      const text = ev ? (ev.detail ?? ev.message) : "the last run did not succeed";
      lastError = text.length > ERROR_MAX ? `${text.slice(0, ERROR_MAX - 1)}…` : text;
    }
    out.push({ name, everyMinutes: registry.get(name)?.everyMinutes ?? null, lastRunAt, lastOkAt, lastError });
  }
  return out;
}
