// ops/requests-read.ts — กล่องคำขอรออนุมัติรวมทุกชนิด (HRAPI-1 · แถว I1) — ตัวอ่านเดียวกับหน้า /hr/requests (inbox.ts listInbox)
//   คน = ชนิดที่หน้าจอให้เขาเห็น · คีย์ = เฉพาะชนิดที่ scope ของคีย์ครอบ (รายการ · ตัวนับ · หน้า ตัดก่อนแบ่งหน้า ⇒ ไม่บอกว่ามีคำขอเงินอยู่)
//   คำขอของผู้ดูเอง (คีย์ = ของเจ้าของร้านผู้ออก) ไม่อยู่ในกล่อง เหมือนหน้าจอ
import { z } from "zod";
import { auditPayRead, hrActorVia, hrCan, hrOpViewer, hrPayWithheld } from "../actor";
import { hrNotFound, hrPersonForbidden, hrScopeMissing } from "../http-errors";
import { defineHrOp, HR_ID, type HrApiOp } from "../op";
import { askedUnit, ctxOf, seeOf } from "../read-scope";
import { serializeRequest, serializeRequestCounts } from "../serialize-read";
import { INBOX_PAGE_MAX, INBOX_TYPES, type InboxType } from "../../inbox-shared";

const TYPE_SCOPE: Record<InboxType, string> = { LEAVE: "hr.leave.read", OT: "hr.requests.read", SWAP: "hr.requests.read", CORRECTION: "hr.requests.read", ADJUSTMENT: "hr.payrun.read", CERT: "hr.payrun.read" };
/** ชนิดฝั่งเงินเดือน: รายการปรับเงิน + หนังสือรับรองเงินเดือน (บอกว่าใครขอ เพื่ออะไร) */
const PAY_TYPES: readonly InboxType[] = ["ADJUSTMENT", "CERT"];
const isPayType = (t: unknown): boolean => PAY_TYPES.includes(t as InboxType);
/** ผลของเครื่องมือจำกัด 8 KB — หน้าเล็กพอที่ปกติไม่ถูกตัดท้าย (ถูกตัดแล้วสะพานไม่ส่ง nextCursor) */
const TOOL_PAGE = 10;

const list = defineHrOp({
  id: "requests.list",
  method: "GET",
  path: "/requests",
  kind: "read",
  rate: "report",
  action: "hr.requests.read",
  summary: "The approval inbox: every request waiting for a decision, oldest first, with counts per type, its details and its effect. Keys see OT, SWAP and CORRECTION, LEAVE with hr.leave.read, and ADJUSTMENT (money) and CERT with hr.payrun.read (such answers are audited). blocker says why the viewer cannot decide it (CHAIN, FILED_BY_YOU, NO_RIGHT); only = APPROVED or REJECTED when the viewer may give just that answer, null = both (or none when blocker is set). The viewer's own requests are left out. Reasons and notes are never returned to API keys. Page with cursor = nextCursor; partialTypes lists types with over 500 waiting.",
  label: "คำขอรออนุมัติ",
  tool: { name: "hr_requests_list", skill: "hr_time", hint: "Returns 10 per call by default. counts covers only the types listed in it: a type that is missing was not looked at, never say it has none. When the answer has cut, ask again with a smaller limit. In a shared chat room send type (not ADJUSTMENT or CERT)." },
  hr: { personKeys: ["hr.leave.read", "hr.leave.decide", "hr.payadjust.approve", "hr.employee.create", "hr.payroll.read"], money: ({ actor, input }) => hrCan(actor, "hr.payrun.read") && (input.type === undefined || isPayType(input.type)), exposes: ["reason", "note"], private: { strip: ["reason", "note", "category", "policyName", "needsAttachment"] } /* N1: ประเภทการลา = เรื่องส่วนตัว */ },
  test: "qc-hr-api-1",
  input: z
    .object({
      type: z.enum(INBOX_TYPES).optional().describe("Only this type. For an API key counts still cover every type of its scopes; for a person asking for a type without money the money types are left out of counts."),
      unitId: HR_ID.optional().describe("Only this branch."),
      minAgeDays: z.coerce.number().int().min(0).max(365).optional().describe("Only requests waiting at least this many days."),
      limit: z.coerce.number().int().min(1).max(INBOX_PAGE_MAX).optional().describe(`Requests per page, 1 to ${INBOX_PAGE_MAX}. Default ${INBOX_PAGE_MAX} (${TOOL_PAGE} for tools).`),
      cursor: z.string().min(1).max(200).regex(/^[\w-]+$/).optional().describe("nextCursor of the previous page."),
    })
    .strict(),
  async handler({ actor, input }) {
    const viewer = await hrOpViewer(actor);
    const key = actor.kind === "apikey";
    // โหลดตอนเรียก: inbox.ts ลาก payslip.ts → `@/lib/env` (fitness F10)
    const { listInbox, visibleTypes } = await import("../../inbox");
    const mine = visibleTypes(viewer);
    const allowed = INBOX_TYPES.filter((t) => mine.has(t) && (!key || hrCan(actor, TYPE_SCOPE[t])) && !(isPayType(t) && hrPayWithheld(actor))); // แอปที่ไม่ได้ติ๊กเงินเดือน = ไม่มีชนิดฝั่งเงิน (ตัวนับก็ไม่บอก) ◂
    if (input.type && !allowed.includes(input.type)) throw key ? hrScopeMissing(TYPE_SCOPE[input.type]) : hrPersonForbidden(); // ไม่ใช่รายการว่าง: "ไม่มีสิทธิ์ดู" ต่างจาก "ไม่มีคำขอ"
    // คนที่ถามชนิดที่ไม่ใช่เงิน (ถามได้ในห้องที่มีคนอื่น): ตัวนับ/ยอดรวม/partialTypes ต้องไม่บอกว่ามีรายการเงินรออยู่
    const noPay = !key && input.type !== undefined && !isPayType(input.type);
    const types = noPay ? allowed.filter((t) => !isPayType(t)) : allowed;
    const unitId = await askedUnit(actor, viewer, input.unitId);
    const r = await listInbox(ctxOf(actor), viewer, { type: input.type, unitId, minAgeDays: input.minAgeDays, take: input.limit ?? (hrActorVia(actor) === "tool" ? TOOL_PAGE : INBOX_PAGE_MAX), cursor: input.cursor, types });
    if (!r) throw hrNotFound();
    const see = { ...seeOf(actor), pay: !noPay && hrCan(actor, "hr.payrun.read") };
    const items = r.items.map((x) => serializeRequest(x, see));
    const [adjustments, certs] = PAY_TYPES.map((t) => r.items.filter((x) => x.type === t).length);
    if (adjustments || certs) await auditPayRead(actor, "hr.api.requests.read", "HrPayAdjustment", "inbox", { count: adjustments!, certCount: certs!, unitId });
    return { items, counts: serializeRequestCounts(r.counts, types), nextCursor: r.nextCursor, partialTypes: [...r.truncated] };
  },
});

export const REQUESTS_READ_OPS: HrApiOp[] = [list];
