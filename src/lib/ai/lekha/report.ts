// report.ts — แจ้งปัญหาจาก Lekha AI (ใบ W09 ส่วนเซิร์ฟเวอร์) บนระบบแจ้งปัญหาเดิม (`openCaseFromApp`) — ไม่มีตารางใหม่
//
//   • ข้อมูลประกอบ = ข้อความต่อท้ายข้อความแรกของเรื่อง (ไม่เก็บใน attachmentsJson: การลบตาม PDPA `maskSupportTextInTx` ปิดคำเฉพาะ subject/body)
//   • 🔴 แนบเองได้แค่ จอ · ระบบ · ชิ้น (ชนิด+รหัส) · รุ่นแอป · เวลา — ไม่มีเนื้อคำสั่ง/บทสนทนา เพราะเจ้าของร้านเห็นเรื่องแจ้งปัญหาของพนักงานทุกคน
//     คำสั่ง/รหัสงานเข้าได้เฉพาะ `shared` ที่ผู้แจ้งเลือกเอง (`chosenByUser: true`) และดูตัวอย่างได้ก่อนส่ง (`reportLines`)
//   • จอ/ระบบ/ชิ้นถูกอ่านใหม่ด้วยสิทธิ์ของผู้แจ้ง (`resolvePageContext`) — ไม่เห็น/ร้านอื่น = ตัดทิ้งเงียบ · ไม่ใส่ป้ายหรือชื่อจากฐานหรือจากแอป
//   • กันแจ้งซ้ำ: รหัสเรื่องกำหนดได้ `lkr_<ลายนิ้วมือ>_<ครั้งที่>` (ร้าน+คน+หัวเรื่อง+หมวด+จอ+คำสั่งที่แนบ) ⇒ พร้อมกันก็ได้เรื่องเดียว (PK) ·
//     เรื่องที่ยังเปิด = ต่อเข้าเรื่องเดิม · ปิดแล้ว = เรื่องใหม่
import { createHash } from "node:crypto";
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { maskShort } from "@/lib/mcp/mask";
import { isHrSecretTool } from "@/lib/modules/hr/api/tools";
import { addShopMessage, openCaseFromApp, type Attachment, type CaseCategory, type CaseFile } from "@/lib/support/service";
import type { AiMemberActor } from "../actor";
import { resolvePageContext } from "../secretary/page-context";
import { screenPattern, systemCode } from "./screen";

const Id = z.string().trim().min(1).max(80);
export const ReportScreenSchema = z
  .object({
    route: z.string().trim().max(80).optional(),
    system: z.string().trim().max(40).optional(),
    systemId: Id.optional(),
    entity: z.object({ type: z.string().trim().min(1).max(30), id: Id }).strict().optional(),
  })
  .strict();
/** ข้อมูลประกอบที่แอปส่ง — คีย์อื่น (command · title · messages …) = 400 */
export const ReportContextSchema = z
  .object({
    screen: ReportScreenSchema.optional(),
    app: z
      .object({
        version: z.string().regex(/^[\w.+-]{1,20}$/),
        build: z.string().regex(/^[\w.-]{1,20}$/).optional(),
        platform: z.enum(["ios", "android", "web"]),
        locale: z.string().regex(/^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})?$/).optional(),
      })
      .strict()
      .optional(),
    /** สิ่งที่ผู้แจ้งเลือกส่งเอง — แอปต้องแสดงให้เห็นและให้กดเลือกก่อน */
    shared: z.object({ chosenByUser: z.literal(true), command: z.string().trim().max(500).optional(), taskId: Id.optional() }).strict().optional(),
  })
  .strict();
export type ReportContext = z.infer<typeof ReportContextSchema>;
export type ReportScreen = z.infer<typeof ReportScreenSchema>;

/** ชิ้นที่ตัวอ่านบริบทจอยังตรวจสิทธิ์หลวมกว่าตัวเครื่องมือ (นัดของสาขาคิวแถวเดียว · RISKS S8) — ไม่แนบจนใบ W05 ปิดช่อง */
const ENTITY_NOT_YET = new Set(["BOOKING_APPT"]);

type Resolved = { screen: string | null; system: string | null; entity: string | null; command: string | null; hr: boolean; taskId: string | null; lines: string[] };

/** รหัสงานของผู้แจ้งเอง: แถวงาน Lekha AI หรืองานในห้องเดิม — ของคนอื่น/ไม่มี = null */
async function ownTask(actor: AiMemberActor, id: string | undefined): Promise<string | null> {
  if (!id) return null;
  const db = tenantDb({ tenantId: actor.tenantId });
  const [task, job] = await Promise.all([
    // รหัสงานเป็นของแถม: อ่านไม่ได้ (รวมตารางยังไม่มี) = ไม่แนบ การแจ้งปัญหาต้องไม่ล้ม
    db.lekhaAiTask.findFirst({ where: { id, userId: actor.userId }, select: { id: true } }).catch(() => null),
    db.aiRoomJob.findFirst({ where: { id, authorUserId: actor.userId }, select: { id: true } }).catch(() => null),
  ]);
  return task?.id ?? job?.id ?? null;
}

async function resolveContext(actor: AiMemberActor, c: ReportContext, now: Date): Promise<Resolved> {
  const raw = c.screen;
  // ชื่อจอตรวจรูปที่นี่ · ระบบ/ชิ้นตรวจสิทธิ์ที่ตัวอ่านกลาง
  const pc = raw ? await resolvePageContext(actor.tenantId, actor, { route: raw.route, system: raw.systemId ? undefined : raw.system, systemId: raw.systemId, entity: raw.entity }) : null;
  const screen = screenPattern(pc?.route ?? null);
  const system = systemCode(pc?.system);
  const ent = pc?.entity && !ENTITY_NOT_YET.has(pc.entity.type) ? pc.entity : null;
  const entity = ent ? `${ent.type} ${ent.id}` : null;
  // หน้างานบุคคล = คำสั่งมักมีเงินเดือน/เรื่องส่วนตัวของคนอื่น — กติกาเดียวกับทางแจ้งของ AI ภายนอก (mcp/feedback.ts)
  //   ดูค่าที่แอปส่งมาด้วย: ตรวจกับฐานไม่ได้ (ไม่มีรหัสระบบ/ชิ้นอ่านไม่ได้) ไม่ได้แปลว่าไม่ใช่งานบุคคล
  const hr = [system, raw?.system].some((v) => /^(HR|PAYROLL|STAFF)$/i.test(v ?? "")) || [screen, raw?.route?.split(/[?#]/)[0]].some((v) => /(^|\/)(hr|payroll|staff)(\/|$)/i.test(v ?? "")) || [ent?.type, raw?.entity?.type].some((v) => /^STAFF$/i.test(v ?? ""));
  const asked = c.shared?.command ? maskShort(c.shared.command, 500) : null;
  const command = hr ? null : asked;
  const taskId = await ownTask(actor, c.shared?.taskId);
  const t = new Date(now.getTime() + 7 * 3_600_000).toISOString();
  const app = c.app ? [`${c.app.version}${c.app.build ? ` (${c.app.build})` : ""}`, c.app.platform, c.app.locale].filter(Boolean).join(" · ") : null;
  const lines = [
    screen ? `จอ: ${screen}` : null,
    system ? `ระบบ: ${system}` : null,
    entity ? `รายการที่ดูอยู่: ${entity}` : null,
    app ? `แอป: ${app}` : null,
    `เวลา: ${t.slice(0, 10)} ${t.slice(11, 16)} (เวลาไทย)`,
    command ? `คำสั่ง (ผู้แจ้งเลือกแนบ): ${command}` : null,
    hr && asked ? "(ไม่แนบคำสั่ง เพราะหน้านี้เป็นงานบุคคล)" : null,
    taskId ? `รหัสงาน (ผู้แจ้งเลือกแนบ): ${taskId}` : null,
  ].filter((x): x is string => !!x);
  return { screen, system, entity, command, hr, taskId, lines };
}

/** บรรทัดที่จะต่อท้ายเรื่อง — แอปแสดงให้ผู้แจ้งเห็นก่อนส่ง (ไม่เขียนฐาน) */
export async function reportLines(actor: AiMemberActor, context: ReportContext, now = new Date()): Promise<string[]> {
  return (await resolveContext(actor, context, now)).lines;
}

const SEP = "\n\n— ข้อมูลประกอบ —\n";
/** ภาษาไทยเว้นวรรคไม่แน่นอน ⇒ เทียบโดยไม่นับช่องว่าง */
const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();

export type ReportInput = { subject: string; body: string; category?: string; context: ReportContext; attachments?: Attachment[]; files?: CaseFile[] };
export type ReportResult = { id: string; caseNo: number; /** true = ใช้เรื่องเดิมที่ยังเปิดของผู้แจ้งคนนี้ */ duplicate: boolean };

/** เปิดเรื่องพร้อมข้อมูลประกอบ หรือต่อเข้าเรื่องเดิมที่ยังเปิดของคนเดียวกัน */
export async function openReport(actor: AiMemberActor, input: ReportInput, now = new Date()): Promise<ReportResult> {
  const ctx = { tenantId: actor.tenantId };
  const db = tenantDb(ctx);
  const r = await resolveContext(actor, input.context, now);
  const appendix = SEP + r.lines.join("\n");
  const print = createHash("sha256")
    .update([actor.tenantId, actor.userId, norm(input.subject), input.category ?? "other", r.screen ?? "", r.entity ?? "", norm(r.command ?? "")].join("\u0000"))
    .digest("hex")
    .slice(0, 24);
  const prefix = `lkr_${print}_`;
  const mine = () => db.supportCase.findMany({ where: { id: { startsWith: prefix }, openedByUserId: actor.userId }, orderBy: { createdAt: "desc" }, select: { id: true, caseNo: true, stage: true } });

  let had = await mine();
  const id = `${prefix}${had.length + 1}`;
  if (!had.some((c) => c.stage !== "CLOSED")) {
    try {
      const c = await openCaseFromApp(ctx, { userId: actor.userId, subject: input.subject, body: input.body, appendix, category: input.category, attachments: input.attachments, files: input.files, id });
      return { ...c, duplicate: false };
    } catch (e) {
      // แพ้คำขอเดียวกันที่มาพร้อมกัน (รหัสชน) = เรื่องของตัวที่ชนะ · เหตุอื่น = โยนต่อ
      had = await mine();
      if (!had.some((c) => c.id === id)) throw e;
    }
  }
  const open = had.find((c) => c.stage !== "CLOSED") ?? had[0]!;
  // ส่งซ้ำด้วยเนื้อเดิม = ไม่เพิ่มข้อความ · ยกเว้นเรื่องที่รอยืนยันว่าหาย (แจ้งซ้ำ = ยังไม่หาย)
  if (open.stage !== "AWAITING_CONFIRM" && (await alreadySaid(open.id))) return { id: open.id, caseNo: open.caseNo, duplicate: true };
  await addShopMessage(ctx, open.id, actor.userId, input.body + appendix, input.attachments, input.files);
  return { id: open.id, caseNo: open.caseNo, duplicate: true };

  async function alreadySaid(caseId: string): Promise<boolean> {
    const msgs = await db.supportMessage.findMany({ where: { caseId, authorId: actor.userId, authorSide: "SHOP" }, select: { body: true, attachmentsJson: true } });
    const refs = [...(input.files ?? []).map((f) => f.fileId), ...(input.attachments ?? []).map((a) => a.url)];
    return msgs.some((m) => {
      if (norm(m.body.split(SEP)[0]!) !== norm(input.body)) return false;
      const sent = new Set((Array.isArray(m.attachmentsJson) ? m.attachmentsJson : []).map((a) => String((a as { fileId?: unknown; url?: unknown })?.fileId ?? (a as { url?: unknown })?.url ?? "")));
      return refs.every((x) => sent.has(x));
    });
  }
}

/** เหตุที่ Lekha AI ทำไม่ได้ (DESIGN 3.2) — มีร่างแจ้งปัญหาเฉพาะสองตัวท้าย */
export type CannotDoCause = "not_allowed" | "system_not_enabled" | "unsupported" | "tool_failed";
export type ReportDraft = {
  category: CaseCategory;
  subject: string;
  body: string;
  context: { screen?: ReportScreen };
  /** สิ่งที่แอปเสนอให้ผู้ใช้ "เลือกแนบเอง" (ต้องไม่ติ๊กไว้ก่อน) · null = ไม่เสนอ */
  optional: { command: string | null };
};

/**
 * ร่างเรื่องจาก "ทำไม่ได้" — ไม่เขียนฐาน ไม่ส่งเอง · ไม่มีสิทธิ์/ร้านไม่ได้เปิดระบบ = ไม่ใช่ปัญหาของระบบ ⇒ null
 *   ผู้เรียก (เครื่องยนต์คำสั่ง W07) ตัดสินเหตุจากทะเบียนเครื่องมือและรหัสของด่าน ไม่ใช่จากคำของโมเดล
 */
export function draftFromCannotDo(input: { cause: CannotDoCause; command?: string; screen?: ReportScreen; failedTool?: string }): ReportDraft | null {
  if (input.cause !== "unsupported" && input.cause !== "tool_failed") return null;
  const failed = input.cause === "tool_failed";
  const tool = failed && input.failedTool && /^[\w.-]{1,64}$/.test(input.failedTool) ? input.failedTool : null;
  const secret = tool !== null && isHrSecretTool(tool);
  return {
    category: failed ? "bug" : "feature",
    subject: failed ? `Lekha AI ทำงานไม่สำเร็จ${tool ? ` (${tool})` : ""}` : "อยากให้ Lekha AI ช่วยเรื่องนี้ได้",
    body: failed ? `Lekha AI ลองทำแล้วไม่สำเร็จ${tool ? `\nเครื่องมือ: ${tool}` : ""}` : "Lekha AI บอกว่ายังทำสิ่งที่ขอไม่ได้",
    context: input.screen ? { screen: input.screen } : {},
    optional: { command: secret ? null : maskShort(input.command, 500) },
  };
}
