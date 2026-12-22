// ops/me-read.ts — พนักงานอ่านเรื่องของตัวเอง (HRAPI-10 · แถว M1 M6 M7 M25) — ตัวอ่านเดียวกับหน้า /app/me/hr (hr/self.ts)
//   คนเท่านั้น (คีย์ = 403 person_required) · ไม่มี op ใดรับ employeeId · พ้นสภาพแล้วยังอ่านประวัติของตัวเองได้เท่าหน้าจอ
//   เรื่องลา (บอกสุขภาพได้) · บันทึก/ใบเตือน = เฉพาะแชทส่วนตัว · เงิน = เฉพาะแชทส่วนตัว
import { z } from "zod";
import { paged } from "@/lib/api/respond";
import { hrUnprocessable, hrValidation } from "../http-errors";
import { defineHrOp, HR_DAY, HR_SELF_ACTION, type HrApiOp } from "../op";
import { mineOf, selfRead, selfSvc, todayTh } from "../self-actor";
import { serializeMe, serializeMyAdvance, serializeMyBalance, serializeMyCorrection, serializeMyLeave, serializeMyLeavePreview, serializeMyNote, serializeMyOt, serializeMyPunch, serializeMyShiftAhead, serializeMyStockCharge, serializeMySwap, serializeMySwapTarget, serializeMyToday, serializeMyWeek } from "../serialize-me";
import { myReviewNotes } from "../../lifecycle";
import { myLineStatus } from "../../line-link";
import { mondayOf } from "../../roster-board-shared";

export const ME_TEST = "qc-hr-api-10";
const ID = z.string().min(1).max(64);
const NONE = z.object({}).strict();
const DAY_MS = 86_400_000;
const ME = { person: true, channel: "tool" } as const;
/** การอ่านของตัวเอง: คน + แชทส่วนตัว */
const PRIVATE = { ...ME, private: true } as const;

const PAGE = z.coerce.number().int().min(1).max(200).optional().describe("Page number, from 1.");
const sizeOf = (max: number, dflt: number) => z.coerce.number().int().min(1).max(max).optional().describe(`Rows per page, 1 to ${max}. Default ${dflt}.`);
/** หน้าหนึ่งของรายการ — ผลถูกตัดที่ 8 KB เมื่อไร สะพานลบ hasMore และบอก `cut` เอง */
function pageOf<T, U>(all: readonly T[], map: (x: T) => U, page = 1, pageSize = 20, capped = false) {
  const start = (page - 1) * pageSize;
  return paged(all.slice(start, start + pageSize).map(map), { page, pageSize, pageCount: Math.ceil(all.length / pageSize), total: all.length, hasMore: start + pageSize < all.length }, capped ? { truncated: true } : undefined);
}

const me = defineHrOp({
  id: "me.get", method: "GET", path: "/me", kind: "read", action: HR_SELF_ACTION,
  summary: "The signed-in employee's own HR card: name, position, branch, whether still employed, and the LINE notification link (state ACTIVE, PENDING, NONE or NOT_AVAILABLE; linkedAt; shopEnabled). No national id, bank account, phone, address or LINE name.",
  label: "ข้อมูลพนักงานของฉัน",
  tool: { name: "hr_me_get", skill: "hr_self", hint: "Only about the person asking. To link LINE, the person must use the My page in the app." },
  hr: ME, test: ME_TEST, input: NONE,
  async handler({ actor }) {
    const m = await mineOf(actor);
    const [self, line] = await Promise.all([(await selfSvc()).mySelf(m.sa), myLineStatus(m.sa, { readOnly: true })]);
    return serializeMe(await selfRead(self), line.ok ? line : null);
  },
});

const today = defineHrOp({
  id: "me.today", method: "GET", path: "/me/today", kind: "read", action: HR_SELF_ACTION,
  summary: "The employee's own day (Asia/Bangkok): published shift, clock state (OPEN, ON_BREAK, CLOSED) and the next clock action, and colleagues whose shift overlaps at the same branch. Clocking in or out is not possible here. No positions or site details.",
  label: "กะวันนี้ของฉัน",
  tool: { name: "hr_me_today", skill: "hr_self", hint: "Clocking in and out only works on the person's own phone." },
  hr: ME, test: ME_TEST, input: NONE,
  handler: async ({ actor }) => serializeMyToday(await selfRead(await (await selfSvc()).myToday((await mineOf(actor)).sa))),
});

const WEEK_RANGE_TH = "ดูตารางกะของตัวเองได้ย้อนหลัง 4 สัปดาห์ และล่วงหน้า 8 สัปดาห์";
const week = defineHrOp({
  id: "me.week", method: "GET", path: "/me/week", kind: "read", action: HR_SELF_ACTION,
  summary: "One week (Monday to Sunday) of the employee's own published shifts, own leave (pending or approved) and holidays. From 4 weeks back to 8 weeks ahead; other weeks answer 422.",
  label: "ตารางกะรายสัปดาห์ของฉัน",
  tool: { name: "hr_me_week", skill: "hr_self", hint: "In a shared chat room use hr_me_shifts_list (no leave in it)." },
  hr: PRIVATE, test: ME_TEST,
  input: z.object({ week: HR_DAY.optional().describe("Any day of the week wanted, YYYY-MM-DD. Default this week.") }).strict(),
  async handler({ actor, input }) {
    const r = await selfRead(await (await selfSvc()).myWeek((await mineOf(actor)).sa, { week: input.week }));
    // ตัวอ่านของหน้าจอเลื่อนสัปดาห์นอกช่วงมาเป็นสัปดาห์ขอบเงียบ ๆ — ที่นี่ต้องบอก
    if (input.week && r.weekStart !== mondayOf(input.week)) throw hrUnprocessable(WEEK_RANGE_TH);
    return serializeMyWeek(r);
  },
});

const shifts = defineHrOp({
  id: "me.shifts.list", method: "GET", path: "/me/shifts", kind: "read", action: HR_SELF_ACTION, paged: true,
  summary: "The employee's own published shifts from today to 28 days ahead, with the entryId needed to ask for a shift swap.",
  label: "กะข้างหน้าของฉัน",
  tool: { name: "hr_me_shifts_list", skill: "hr_self" },
  hr: ME, test: ME_TEST, input: z.object({ page: PAGE, pageSize: sizeOf(40, 40) }).strict(),
  async handler({ actor, input }) {
    const r = await selfRead(await (await selfSvc()).myShiftsAhead((await mineOf(actor)).sa));
    return pageOf(r.items, serializeMyShiftAhead, input.page, input.pageSize ?? 40);
  },
});

const PUNCH_DAYS = 62;
const punches = defineHrOp({
  id: "me.punches.list", method: "GET", path: "/me/punches", kind: "read", action: HR_SELF_ACTION, paged: true,
  summary: "The employee's own clock events that still count (kind IN, OUT, BREAK_START, BREAK_END; day and time in Asia/Bangkok), oldest first. Default the last 35 days; at most 62 days per call. No position or device.",
  label: "เวลาที่ฉันลงไว้",
  tool: { name: "hr_me_punches_list", skill: "hr_self", hint: "The id is the attendanceId of hr_me_corrections_create." },
  hr: ME, test: ME_TEST,
  input: z.object({ from: HR_DAY.optional().describe("First day, YYYY-MM-DD. Default 35 days ago."), to: HR_DAY.optional().describe("Last day, YYYY-MM-DD. Default today."), page: PAGE, pageSize: sizeOf(40, 40) }).strict(),
  async handler({ actor, input }) {
    const to = input.to ?? todayTh();
    const from = input.from ?? new Date(Date.parse(`${todayTh()}T00:00:00Z`) - 35 * DAY_MS).toISOString().slice(0, 10);
    const span = (Date.parse(to) - Date.parse(from)) / DAY_MS;
    if (span < 0) throw hrValidation("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม", "to must not be before from.", "to");
    if (span > PUNCH_DAYS) throw hrUnprocessable(`ดูเวลาที่ลงไว้ได้ครั้งละไม่เกิน ${PUNCH_DAYS} วัน`);
    const r = await selfRead(await (await selfSvc()).myCorrectablePunches((await mineOf(actor)).sa, { from, to }));
    return pageOf(r.items, serializeMyPunch, input.page, input.pageSize ?? 40);
  },
});

const balances = defineHrOp({
  id: "me.leaveBalances.list", method: "GET", path: "/me/leave-balances", kind: "read", action: HR_SELF_ACTION,
  summary: "The employee's own leave balances per leave type for a leave year (days with one decimal): granted, carried, used, adjusted, expired, balance, pending requests and available, plus policyId and whether the type allows half days or hours. available is null when unlimited.",
  label: "วันลาคงเหลือของฉัน",
  tool: { name: "hr_me_leave_balances_list", skill: "hr_self", hint: "Use this before hr_me_leaves_create to get the policyId." },
  hr: PRIVATE, test: ME_TEST,
  input: z.object({ year: z.coerce.number().int().min(2000).max(2600).optional().describe("Leave year (Gregorian). Default the current leave year.") }).strict(),
  async handler({ actor, input }) {
    const { sa } = await mineOf(actor);
    const s = await selfSvc();
    const [bal, form] = await Promise.all([s.myBalances(sa, { year: input.year }), s.myLeaveForm(sa)]);
    const [b, f] = [await selfRead(bal), await selfRead(form)];
    return b.items.map((x) => serializeMyBalance(x, f.policies.find((p) => p.id === x.policyId)));
  },
});

const preview = defineHrOp({
  id: "me.leaves.preview", method: "POST", path: "/me/leaves/preview", kind: "read", action: HR_SELF_ACTION,
  summary: "Before the employee files leave: number of days it would count, own published shifts it touches, and the balance left afterwards. Nothing is written; the final count is made when the request is filed.",
  label: "ดูผลก่อนยื่นลา",
  tool: { name: "hr_me_leaves_preview", skill: "hr_self" },
  hr: { ...PRIVATE, preview: true }, test: ME_TEST,
  input: z.object({ policyId: ID.describe("Leave type id from hr_me_leave_balances_list."), fromDate: HR_DAY, toDate: HR_DAY, halfDay: z.enum(["AM", "PM"]).optional(), hours: z.number().int().min(1).max(7).optional() }).strict(),
  handler: async ({ actor, input }) => {
    const r = await (await selfSvc()).myLeavePreview((await mineOf(actor)).sa, { policyId: input.policyId, fromDate: input.fromDate, toDate: input.toDate, halfDay: input.halfDay, hours: input.hours });
    if (!r.ok) throw hrUnprocessable(r.reason);
    return serializeMyLeavePreview(r);
  },
});

// ── คำขอของฉัน ──
const TYPES = ["leaves", "ot", "swaps", "corrections", "advances"] as const;
/** เพดานของตัวอ่านแต่ละชนิด (self.ts LIST_MAX · ot.ts 100 · swap.ts 200 · correction.ts 200) — ชนเพดาน = ยังมีเก่ากว่านี้ที่ไม่ได้อ่าน */
const CAPS: Record<(typeof TYPES)[number], number> = { leaves: 50, ot: 100, swaps: 200, corrections: 200, advances: 50 };
const WAITING = new Set(["PENDING", "AWAITING_PEER"]);
const requests = defineHrOp({
  id: "me.requests.list", method: "GET", path: "/me/requests", kind: "read", action: HR_SELF_ACTION, paged: true,
  summary: "The employee's own requests with their status, newest first: leaves, overtime (ot), shift swaps they asked for or were asked to take (role REQUESTER or TARGET, canRespond), time corrections and salary advances (amounts in satang). counts says how many of each were found; each list carries one page. Reasons typed in a request are not returned.",
  label: "คำขอของฉัน",
  tool: { name: "hr_me_requests_list", skill: "hr_self", hint: "Send type to page through one kind. status WAITING = still waiting for a decision or an answer. canCancel / canRespond say what the person may still do." },
  hr: PRIVATE, test: ME_TEST,
  input: z.object({
    type: z.enum(TYPES).optional().describe("Only this kind."),
    status: z.enum(["WAITING", "CLOSED"]).optional().describe("WAITING = not decided yet, CLOSED = decided or cancelled. Default all."),
    page: PAGE,
    pageSize: sizeOf(20, 5),
  }).strict(),
  async handler({ actor, input }) {
    const r = await selfRead(await (await selfSvc()).myRequests((await mineOf(actor)).sa));
    const [page, pageSize] = [input.page ?? 1, input.pageSize ?? (input.type ? 15 : 5)];
    const start = (page - 1) * pageSize;
    const asked: readonly (typeof TYPES)[number][] = input.type ? [input.type] : TYPES;
    const found = <T extends { status: string }>(xs: readonly T[]): T[] => xs.filter((x) => !input.status || WAITING.has(x.status) === (input.status === "WAITING"));
    const lists = { leaves: found(r.leaves), ot: found(r.ot), swaps: found(r.swaps), corrections: found(r.corrections), advances: found(r.advances) };
    const cut = <T, U>(k: (typeof TYPES)[number], xs: readonly T[], f: (x: T) => U) => (asked.includes(k) ? { [k]: xs.slice(start, start + pageSize).map(f) } : {});
    const most = Math.max(0, ...asked.map((k) => lists[k].length));
    return paged(
      {
        ...cut("leaves", lists.leaves, serializeMyLeave),
        ...cut("ot", lists.ot, serializeMyOt),
        ...cut("swaps", lists.swaps, serializeMySwap),
        ...cut("corrections", lists.corrections, serializeMyCorrection),
        ...cut("advances", lists.advances, serializeMyAdvance),
        counts: Object.fromEntries(asked.map((k) => [k, lists[k].length])),
      },
      { page, pageSize, pageCount: Math.ceil(most / pageSize), total: asked.reduce((n, k) => n + lists[k].length, 0), hasMore: start + pageSize < most },
      asked.some((k) => r[k].length >= CAPS[k]) ? { truncated: true } : undefined,
    );
  },
});

const targets = defineHrOp({
  id: "me.swaps.targets", method: "GET", path: "/me/swaps/targets", kind: "read", action: HR_SELF_ACTION,
  summary: "Colleagues who can take one of the employee's own future shifts, and the shift of theirs that day that could be exchanged (entryId null = the shift can only be given away). Colleagues who cannot are left out without a reason.",
  label: "เพื่อนที่รับกะของฉันได้",
  tool: { name: "hr_me_swaps_targets", skill: "hr_self", hint: "fromEntryId comes from hr_me_shifts_list." },
  hr: ME, test: ME_TEST,
  input: z.object({ fromEntryId: ID.describe("entryId of the employee's own shift."), q: z.string().min(1).max(60).optional().describe("Part of the colleague's name.") }).strict(),
  async handler({ actor, input }) {
    const r = await (await selfSvc()).mySwapTargets((await mineOf(actor)).sa, { fromEntryId: input.fromEntryId });
    if (!r.ok && r.reason === (await selfSvc()).SELF_TEXT.inactive) throw hrUnprocessable(r.reason);
    const items = (await selfRead(r)).items;
    return (input.q ? items.filter((x) => x.name.includes(input.q!)) : items).map(serializeMySwapTarget);
  },
});

const stock = defineHrOp({
  id: "me.stockCharges.list", method: "GET", path: "/me/stock-charges", kind: "read", action: HR_SELF_ACTION, paged: true,
  summary: "Stock issued to or damage charged to the employee: item, quantity, amount in satang, the pay month it is taken from and its status, newest first. Private chat only.",
  label: "เบิกของและค่าเสียหายของฉัน",
  tool: { name: "hr_me_stock_charges_list", skill: "hr_self" },
  hr: { ...PRIVATE, money: true }, test: ME_TEST, input: z.object({ page: PAGE, pageSize: sizeOf(25, 20) }).strict(),
  async handler({ actor, input }) {
    const r = await selfRead(await (await selfSvc()).myStockRequests((await mineOf(actor)).sa));
    return pageOf(r.items, serializeMyStockCharge, input.page, input.pageSize ?? 20, r.items.length >= 200);
  },
});

const notes = defineHrOp({
  id: "me.notes.list", method: "GET", path: "/me/notes", kind: "read", action: HR_SELF_ACTION, paged: true,
  summary: "Notes, reviews and warnings the shop has chosen to show to this employee: kind (NOTE, VERBAL_WARNING, WRITTEN_WARNING, REVIEW), title, text, score, and when the employee acknowledged it. bodyCut true = only the first 500 characters are given; the full text is on the My page. Private chat only.",
  label: "บันทึกถึงฉัน",
  tool: { name: "hr_me_notes_list", skill: "hr_self", hint: "acknowledgedAt null = not acknowledged yet." },
  hr: { ...PRIVATE, exposes: ["body"] }, test: ME_TEST, input: z.object({ page: PAGE, pageSize: sizeOf(10, 4) }).strict(),
  async handler({ actor, input }) {
    const m = await mineOf(actor);
    const r = await myReviewNotes({ tenantId: m.ctx.tenantId, userId: m.userId });
    return pageOf(r.items, serializeMyNote, input.page, input.pageSize ?? 4, r.items.length >= 200);
  },
});

export const ME_READ_OPS: HrApiOp[] = [me, today, week, shifts, punches, balances, preview, requests, targets, stock, notes];
