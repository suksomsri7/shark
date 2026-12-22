// ops/requests-read.ts — กล่องคำขอรออนุมัติรวมทุกชนิด (HRAPI-1 · แถว I1) — ตัวอ่านเดียวกับหน้า /hr/requests (inbox.ts listInbox)
//   คน = ชนิดที่หน้าจอให้เขาเห็น · คีย์ = เฉพาะชนิดที่ scope ของคีย์ครอบ (รายการ · ตัวนับ · หน้า ตัดก่อนแบ่งหน้า ⇒ ไม่บอกว่ามีคำขอเงินอยู่)
//   คำขอของผู้ดูเอง (คีย์ = ของเจ้าของร้านผู้ออก) ไม่อยู่ในกล่อง เหมือนหน้าจอ
import { z } from "zod";
import { auditPayRead, hrActorVia, hrCan, hrOpViewer } from "../actor";
import { hrNotFound, hrScopeMissing } from "../http-errors";
import { defineHrOp, type HrApiOp } from "../op";
import { askedUnit, ctxOf, seeOf } from "../read-scope";
import { serializeRequest, serializeRequestCounts } from "../serialize-read";
import { INBOX_PAGE_MAX, INBOX_TYPES, type InboxType } from "../../inbox-shared";

const TYPE_SCOPE: Record<InboxType, string> = { LEAVE: "hr.leave.read", OT: "hr.roster.read", SWAP: "hr.roster.read", CORRECTION: "hr.roster.read", ADJUSTMENT: "hr.payroll.read", CERT: "hr.payroll.read" };
/** ผลของเครื่องมือจำกัด 8 KB — หน้าเล็กพอที่ปกติไม่ถูกตัดท้าย (ถูกตัดแล้วใช้ nextCursor = ข้ามรายการ) */
const TOOL_PAGE = 10;

const list = defineHrOp({
  id: "requests.list",
  method: "GET",
  path: "/requests",
  kind: "read",
  action: "hr.employee.read",
  summary: "The approval inbox: every request waiting for a decision, oldest first, with counts per type, its details and its effect. Keys see LEAVE with hr.leave.read, OT, SWAP and CORRECTION with hr.roster.read, ADJUSTMENT (money, audited) and CERT with hr.payroll.read. blocker says why the viewer cannot decide it (CHAIN, FILED_BY_YOU, NO_RIGHT). The viewer's own requests are left out. Reasons and notes are never returned to API keys. Page with cursor = nextCursor; partialTypes lists types with over 500 waiting.",
  label: "คำขอรออนุมัติ",
  tool: { name: "hr_requests_list", skill: "hr_time", hint: "Returns 10 per call by default. When the answer says truncated: true, ask again with a smaller limit instead of using nextCursor." },
  hr: { personKeys: ["hr.leave.read", "hr.leave.decide", "hr.payadjust.approve", "hr.employee.create", "hr.payroll.read"] },
  test: "qc-hr-api-1",
  input: z
    .object({
      type: z.enum(INBOX_TYPES).optional().describe("Only this type. Counts still cover every type."),
      unitId: z.string().min(1).max(64).optional().describe("Only this branch."),
      minAgeDays: z.coerce.number().int().min(0).max(365).optional().describe("Only requests waiting at least this many days."),
      limit: z.coerce.number().int().min(1).max(INBOX_PAGE_MAX).optional().describe(`Requests per page, 1 to ${INBOX_PAGE_MAX}. Default ${INBOX_PAGE_MAX} (${TOOL_PAGE} for tools).`),
      cursor: z.string().min(1).max(200).regex(/^[\w-]+$/).optional().describe("nextCursor of the previous page."),
    })
    .strict(),
  async handler({ actor, input }) {
    const viewer = await hrOpViewer(actor);
    const key = actor.kind === "apikey";
    const types = key ? INBOX_TYPES.filter((t) => hrCan(actor, TYPE_SCOPE[t])) : [...INBOX_TYPES];
    if (!types.length) throw hrScopeMissing(TYPE_SCOPE.LEAVE);
    if (input.type && !types.includes(input.type)) throw hrScopeMissing(TYPE_SCOPE[input.type]);
    const unitId = await askedUnit(actor, viewer, input.unitId);
    // โหลดตอนเรียก: inbox.ts ลาก payslip.ts → `@/lib/env` (fitness F10)
    const { listInbox } = await import("../../inbox");
    const r = await listInbox(ctxOf(actor), viewer, { type: input.type, unitId, minAgeDays: input.minAgeDays, take: input.limit ?? (hrActorVia(actor) === "tool" ? TOOL_PAGE : INBOX_PAGE_MAX), cursor: input.cursor, ...(key ? { types } : {}) });
    if (!r) throw hrNotFound();
    const see = seeOf(actor);
    const items = r.items.map((x) => serializeRequest(x, see));
    const money = r.items.filter((x) => x.type === "ADJUSTMENT").length;
    if (money) await auditPayRead(actor, "hr.api.requests.read", "HrPayAdjustment", "inbox", { count: money, unitId });
    return { items, counts: serializeRequestCounts(r.counts, types), nextCursor: r.nextCursor, partialTypes: [...r.truncated] };
  },
});

export const REQUESTS_READ_OPS: HrApiOp[] = [list];
