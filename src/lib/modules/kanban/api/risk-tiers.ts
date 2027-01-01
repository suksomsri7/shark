// risk-tiers.ts — ชั้นความเสี่ยงของทุกคำสั่งบอร์ดงาน (native B2a · ความหมายของช่อง: `lib/api/risk.ts` · เกณฑ์: CONTRACT ข้อ 3)
//
// ตั้งต้นจาก `kanban-briefs/K3-risk-table.md` ของ session บอร์ดงาน แล้วตัดสินใหม่จากโค้ด — จุดที่ต่างมีคำว่า "ต่างจาก K3"
// 🔴 op ใหม่ต้องเพิ่มแถวที่นี่ใน commit เดียวกัน (fitness F13.42)

import type { RiskByInput, RiskByState, RiskRow, RiskTable } from "@/lib/api/risk";

const read = (why = "อ่าน"): RiskRow => ({ tier: 1, why });
const forever = (why: string): RiskRow => ({ tier: 4, why });
/** ส่งค่าเดิมกลับด้วยคำสั่งเดียวกัน */
const self = (id: string, why = "ส่งค่าเดิมกลับได้"): RiskRow => ({ tier: 2, why, undo: id });
const pair = (undo: string | readonly string[], why: string): RiskRow => ({ tier: 2, why, undo });

/** B2-R2 (F8) ▸ แก้ชื่อหรือข้อความที่ทีมเขียน = คนยืนยัน: ข้อความเดิมหาย หรือเหลือแค่ในบันทึกที่ไม่มีคำสั่งไหนเอากลับมาให้ ◂ */
const text = (...fields: string[]): RiskByInput[] => fields.map((field) => ({ field, sent: true, tier: 3, why: "ระบบไม่เก็บข้อความเดิมไว้ให้ย้อน" }));

/**
 * การ์ดแจ้งซ่อมหอ (`sourceKey` ขึ้นต้น `dorm.repair#` · ดูตัวการ์ดเองและต้นฉบับของการ์ดสะท้อน):
 * ย้ายไปคอลัมน์ไหนก็เปลี่ยนสถานะคำแจ้งซ่อมแบบถอยไม่ได้ และเข้าคอลัมน์เสร็จ = ส่งข้อความถึงผู้เช่า (`platform/kanban-bridges.ts` onDormRepairCard*)
 */
const REPAIR_CARD: RiskByState = { check: "dormRepairCard", tier: 4, why: "การ์ดแจ้งซ่อมหอ: เปลี่ยนสถานะคำแจ้งซ่อมแบบถอยไม่ได้ และแจ้งผู้เช่าเมื่อเสร็จ" };
const LINKED_CARD: RiskByState = { check: "linkedCard", tier: 3, why: "การ์ดผูกกับลูกค้า CRM แชท หรือเอกสารของระบบอื่น" };
/** H1 (B2-R3) ▸ ตัวตรวจ: `lib/ai/kanban-risk-state.ts` outbound ◂ */
const OUTBOUND: RiskByState = { check: "outboundEffect", tier: 3, why: "มีผลออกนอกบอร์ดที่ย้อนไม่ตาม: เว็บฮุค กฎที่เปิดคำขออนุมัติ/สร้างการ์ด/เก็บ/ปิดงาน หรือแจ้งเตือนถึงคนอื่น" };
/** F6 ▸ คำสั่งที่ยิง event ของการ์ด: กฎอัตโนมัติของร้านต่อจาก event นั้นจนการ์ดเสร็จได้ ⇒ การ์ดที่ผูกระบบอื่น/แจ้งซ่อม ต้องให้คนยืนยัน (F13.43 บังคับ) ◂ */
const EVENT_STATE: readonly RiskByState[] = [REPAIR_CARD, LINKED_CARD];
/**
 * B2-R1 (R1-1) ▸ การ์ดเข้าคอลัมน์เสร็จ = event `kanban.card.completed` ซึ่งย้ายกลับแล้วไม่ถอยตาม: ปิดกิจกรรม CRM (แล้วกฎ CRM อาจส่งอีเมล/LINE) ·
 * เขียนประวัติลูกค้า · โน้ตในห้องแชท · รอยในเอกสารบัญชี ◂ ตัวตรวจ: `lib/ai/kanban-risk-state.ts`
 */
const MOVE_STATE: readonly RiskByState[] = [
  REPAIR_CARD,
  { check: "doneColumn", tier: 3, why: "เข้าหรือออกจากคอลัมน์เสร็จ: ผลต่อในระบบอื่นไม่ถอยตาม และเวลาเสร็จเดิมหาย" },
  LINKED_CARD,
  OUTBOUND,
];

const DANGER = "กู้คืนได้ แต่ทะเบียนตั้งเป็น danger (ต้องยืนยันพร้อมเหตุผล) · ต่างจาก K3 (2)";

export const KANBAN_RISK: RiskTable = {
  immediateReady: null,
  rows: {
    "ping": read(),

    // ── บอร์ด ──
    "boards.list": read(),
    "boards.get": read(),
    "boards.summary": read(),
    "boards.create": { tier: 3, why: "คำสั่งย้อน (เก็บบอร์ด) เป็นชั้น 4 · ต่างจาก K3 (2)", undo: "boards.archive" },
    "boards.update": {
      ...self("boards.update", "สี ส่งค่าเดิมกลับได้"),
      byInput: [
        ...text("name", "description"),
        { field: "visibility", sent: true, tier: 4, why: "เปลี่ยนว่าใครเห็นบอร์ด (สิทธิ์)" },
        { field: "unitId", sent: true, tier: 4, why: "ย้ายสาขา = เปลี่ยนว่าใครเห็นบอร์ด (สิทธิ์)" },
      ],
    },
    "boards.archive": forever("ทั้งทีมเสียบอร์ดพร้อมกัน — กู้คืนได้ (`boards.restore`) แต่ต้องให้ผู้ดูแลบอร์ดยืนยัน"),
    "boards.restore": { tier: 3, why: "คำสั่งย้อน (เก็บบอร์ด) เป็นชั้น 4 · ต่างจาก K3 (2)", undo: "boards.archive" },
    "boards.archivedList": read("ชื่อบอร์ดในคลังที่ผู้เรียกกู้ได้ (K3k)"),
    "boards.star": self("boards.star", "ดาวส่วนตัว"),
    "boards.members.list": { tier: 3, why: "ชื่อและบทบาทของสมาชิกบอร์ด ไม่มีอีเมลแล้วทุกผู้เรียก (K4b) — คงชั้น 3 จนกว่าจะตัดสินลดเป็น 1 · ต่างจาก K3 (1)" },
    "boards.access.preview": read("จำนวนคนที่จะเสีย/ได้การมองเห็น ไม่มีชื่อ (K3i)"),
    "boards.assignees.list": read("ชื่อกับรหัสพนักงาน ไม่มีข้อมูลติดต่อ (K3a)"),
    "units.list": read("ชื่อสาขา (K3d)"),
    "boards.members.add": forever("สิทธิ์"),
    "boards.members.update": forever("สิทธิ์"),
    "boards.members.remove": forever("สิทธิ์"),
    "boards.activity": read(),
    "boards.archived": read(),
    "boards.table": read(),
    "boards.calendar": { ...read("อ่าน · ห้ามเครื่องมือขอใบลา/นัดหมายของระบบอื่นมาปน"), toolInput: { omit: ["includeExternal"] } },
    "boards.saveAsTemplate": forever("เนื้อหาบอร์ดส่วนตัวออกไปให้ทั้งร้านเห็นทางรายการแม่แบบ และไม่มีคำสั่งลบแม่แบบ"),
    "boards.export.csv": forever("ส่งออกข้อมูลทั้งบอร์ด มีชื่อพนักงาน"),
    "boards.timeline": read(),
    "boards.watch": pair("boards.unwatch", "ติดตามส่วนตัว"),
    "boards.unwatch": pair("boards.watch", "ติดตามส่วนตัว"),
    "boards.email.get": forever("คืนที่อยู่อีเมลลับ (ใครรู้ก็ส่งการ์ดเข้าได้)"),
    "boards.email.enable": forever("เปิดทางเข้าจากภายนอก และคืนที่อยู่ลับ"),
    "boards.email.rotate": forever("ที่อยู่เดิมใช้ไม่ได้ทันที กู้ไม่ได้"),

    // ── คอลัมน์ ──
    "columns.list": read(),
    "columns.create": pair("columns.archive", "คอลัมน์ใหม่ เก็บเข้าคลังได้"),
    "columns.update": {
      ...self("columns.update", "เพดานงาน ส่งค่าเดิมกลับได้"),
      byInput: [...text("name"), { field: "isDoneColumn", sent: true, tier: 4, why: "เขียนเวลาเสร็จของการ์ดทุกใบในคอลัมน์ทับ เวลาเดิมหาย" }],
    },
    "columns.move": self("columns.move", "ย้ายกลับได้"),
    "columns.archive": { tier: 3, why: DANGER, undo: "columns.restore" },
    "columns.restore": pair("columns.archive", "เก็บกลับเข้าคลังได้"),
    "columns.move-all": { ...forever("การ์ดสองกองปนกัน เวลาเสร็จถูกเขียนใหม่ และคืนแค่จำนวน ⇒ ย้อนไม่ได้จริง"), many: true },
    "columns.watch": pair("columns.unwatch", "ติดตามส่วนตัว"),
    "columns.unwatch": pair("columns.watch", "ติดตามส่วนตัว"),

    // ── การ์ด ──
    "cards.list": read(),
    "cards.get": { tier: 3, why: "มีลิงก์สาธารณะของไฟล์แนบ — ใช้ `cards.detail` แทน จนมีทางส่งไฟล์ตามสิทธิ์ · ต่างจาก K3 (1)" },
    "cards.detail": read(),
    "cards.activity": read(),
    "cards.create": {
      ...pair("cards.archive", "การ์ดใหม่ เก็บเข้าคลังได้"),
      byInput: [{ field: "labels", sent: true, tier: 3, why: "ป้ายที่ยังไม่มีถูกสร้างในบอร์ดด้วย — เก็บการ์ดแล้วป้ายไม่หาย" }],
      byState: [OUTBOUND],
    },
    "cards.createFromTemplate": pair("cards.archive", "การ์ดใหม่ เก็บเข้าคลังได้"),
    "cards.duplicate": pair("cards.archive", "การ์ดใหม่ เก็บเข้าคลังได้"),
    "cards.update": {
      ...self("cards.update", "วันและการเตือน ส่งค่าเดิมกลับได้"),
      byInput: text("title", "description"),
    },
    "cards.setDue": self("cards.setDue"),
    "cards.move": { ...self("cards.move", "ย้ายกลับได้"), byState: MOVE_STATE, toolInput: { omit: ["force"] } },
    "cards.complete": { tier: 3, why: "เข้าคอลัมน์เสร็จเสมอ — ผลต่อในระบบอื่นไม่ถอยตามเมื่อเลิกทำ (ดู MOVE_STATE) · ต่างจาก K3 (2)", undo: ["undo", "cards.move"], byState: [REPAIR_CARD] },
    "cards.archive": { tier: 3, why: DANGER, undo: ["undo", "cards.restore"] },
    "cards.restore": pair("cards.archive", "เก็บกลับเข้าคลังได้"),
    "cards.reopen": { tier: 3, why: "ออกจากคอลัมน์เสร็จ — ผลต่อในระบบอื่นไม่ถอยตาม (ดู MOVE_STATE) · ต่างจาก K3 (2)", undo: "cards.complete" },
    "cards.moveToBoard": forever("เปลี่ยนว่าใครเห็นการ์ด: คนของบอร์ดปลายทางเห็นเนื้อหาทั้งหมด คนของบอร์ดเดิมเสียการ์ด (K3d)"),
    // รวม main (25 ธ.ค.): token ของ `undo` มีชนิดเพิ่ม — ย้ายข้ามบอร์ด (K3d) และทั้งชุดถึง 200 ใบ (K3f) = 4 · ชั้นตามชนิดต้องอ่าน `KanbanUndoToken.kind` (คำขอถึงฐาน) จนกว่าจะมี ⇒ 4 ทุกชนิด
    "undo": forever("token อาจเป็นการย้ายข้ามบอร์ดหรือทั้งชุด 200 ใบ — ดูจาก input ไม่ได้"),
    "cards.mirror": {
      ...pair("cards.archive", "เก็บตัวสะท้อนเข้าคลังได้"),
      byState: [...EVENT_STATE, { check: "sourceBoardPrivate", tier: 4, why: "ต้นฉบับอยู่บอร์ดที่ไม่ได้เปิดทั้งร้าน: คนของบอร์ดปลายทางเห็นเนื้อหา ความเห็น และไฟล์" }],
    },
    "cards.assignees.set": { ...self("cards.assignees.set", "ส่งชุดเดิมกลับได้ · แจ้งเฉพาะพนักงาน"), byState: EVENT_STATE },
    "cards.labels.set": self("cards.labels.set", "ส่งชุดเดิมกลับได้"),
    "cards.assignees.change": { ...self("cards.assignees.change", "สลับ add/remove กลับได้ · แจ้งเฉพาะพนักงาน (K3b)"), byState: EVENT_STATE },
    "cards.assignees.add": { ...pair("cards.assignees.remove", "เอาออกได้ (K3b)"), byState: EVENT_STATE },
    "cards.assignees.remove": { ...pair("cards.assignees.add", "ใส่กลับได้ (K3b)"), byState: EVENT_STATE },
    "cards.labels.change": self("cards.labels.change", "สลับ add/remove กลับได้ (K3b)"),
    "cards.labels.add": pair("cards.labels.remove", "เอาออกได้ (K3b)"),
    "cards.labels.remove": pair("cards.labels.add", "ติดกลับได้ (K3b)"),
    "cards.fields.set": self("cards.fields.set"),
    "cards.recurrence.set": { tier: 3, why: "การ์ดลูกที่เกิดแล้วไม่หายตามเมื่อล้าง · ต่างจาก K3 (2)" },
    "cards.cover": self("cards.cover"),
    "cards.bulk": { tier: 3, why: "สูงสุด 200 ใบที่ค่าเดิมต่างกัน ไม่มีคำสั่งเดียวที่คืนได้ · ต่างจาก K3 (2)", byState: [REPAIR_CARD], many: true },
    "cards.bulkArchive": { ...forever("กู้ได้ทีละใบเท่านั้น"), many: true },
    "cards.watch": pair("cards.unwatch", "ติดตามส่วนตัว"),
    "cards.unwatch": pair("cards.watch", "ติดตามส่วนตัว"),
    "cards.links.list": read(),
    "cards.links.add": pair("cards.links.remove", "ถอดได้"),
    "cards.links.remove": pair("cards.links.add", "เชื่อมซ้ำได้แถวเดิม"),

    // ── ป้าย · ขั้นตอน · ความเห็น · ไฟล์ ──
    "labels.list": read(),
    "labels.create": pair(["undo", "labels.delete"], "ป้ายใหม่ยังไม่มีการ์ดใช้ — ผู้แก้ไขย้อนด้วย undoToken · ลบเองต้องเป็นผู้ดูแลบอร์ด"),
    "labels.update": { ...self("labels.update", "สี ส่งค่าเดิมกลับได้"), byInput: text("name") },
    "labels.delete": forever("ลบถาวร และหลุดจากการ์ดทุกใบ"),
    "checklists.create": pair("checklists.delete", "ชุดใหม่ ลบได้"),
    "checklists.update": { ...self("checklists.update"), byInput: text("title") },
    "checklists.delete": forever("ลบถาวรพร้อมทุกข้อ"),
    "checklist-items.create": pair("checklist-items.delete", "ข้อใหม่ ลบได้"),
    "checklist-items.update": { ...self("checklist-items.update", "ติ๊ก/คน/วัน ส่งค่าเดิมกลับได้"), byInput: text("text"), byState: EVENT_STATE },
    "checklist-items.delete": forever("ลบถาวร"),
    "checklist-items.move": self("checklist-items.move", "ย้ายกลับได้"),
    "comments.list": read(),
    "comments.create": { ...pair("comments.delete", "ลบได้ · แจ้งเฉพาะพนักงานที่ถูกเรียกชื่อ"), byState: EVENT_STATE },
    "comments.update": { tier: 3, why: "ระบบไม่เก็บข้อความเดิม · ต่างจาก K3 (2)" },
    "comments.delete": forever("ไม่มีคำสั่งกู้"),
    "attachments.list": { tier: 3, why: "คืนลิงก์ไฟล์ที่เปิดได้โดยไม่ต้องล็อกอิน — ลดเป็น 1 ได้เมื่อมีทางส่งไฟล์ตามสิทธิ์ · ต่างจาก K3 (1)" },
    "attachments.create": { tier: 3, why: "ไฟล์ได้ลิงก์สาธารณะ และลบแล้วไฟล์จริงยังอยู่ ⇒ ย้อนไม่หมด · ต่างจาก K3 (2)", undo: "attachments.delete" },
    "attachments.delete": forever("ไม่มีคำสั่งกู้"),

    // ── ฟิลด์ · แม่แบบ · มุมมอง ──
    "fields.list": read(),
    "fields.create": pair("fields.delete", "ช่องใหม่ยังไม่มีค่า ลบได้"),
    "fields.update": { ...self("fields.update", "ส่งค่าเดิมกลับได้ · ค่าบนการ์ดไม่ถูกลบ"), byInput: text("name") },
    "fields.delete": forever("ลบถาวรพร้อมค่าของการ์ดทุกใบ"),
    "fields.reorder": self("fields.reorder", "ส่งลำดับเดิมกลับได้"),
    "templates.list": read(),
    "templates.cards.list": read(),
    "templates.cards.create": pair("templates.cards.delete", "แม่แบบใหม่ในบอร์ดเดิม ลบได้"),
    "templates.cards.update": { ...self("templates.cards.update"), byInput: text("name", "title", "description") },
    "templates.cards.delete": forever("ลบถาวร"),
    "templates.cards.reorder": self("templates.cards.reorder", "ส่งลำดับเดิมกลับได้"),
    "views.list": read(),
    "views.create": pair("views.delete", "มุมมองใหม่ ลบได้"),
    "views.update": { ...self("views.update"), byInput: text("name") },
    "views.delete": forever("ลบถาวร"),
    "views.reorder": self("views.reorder", "ส่งลำดับเดิมกลับได้"),
    "views.system.list": read(),
    "views.system.create": pair("views.delete", "มุมมองใหม่ ลบได้"),

    // ── งานของฉัน · ภาพรวม · รายงาน ──
    "search": read(),
    "my-tasks": read(),
    "watching.list": read(),
    "overview": read(),
    "calendar": read(),
    "inbox.list": read(),
    "inbox.quickAdd": pair("inbox.dismiss", "ปิดรายการได้"),
    "inbox.move": { tier: 3, why: "รายการในกล่องกลายเป็นการ์ดแล้วเปิดคืนไม่ได้ (`inbox.reopen` รับเฉพาะรายการที่ปิดโดยไม่ทำการ์ด) · เก็บการ์ดได้ แต่ของในกล่องไม่กลับมา · ต่างจาก K3 (2)" },
    "inbox.dismiss": forever("เปิดคืนได้ (`inbox.reopen`) แต่ต้องให้คนยืนยัน — ผู้ช่วยย้อนงานตัวเองไม่ได้"),
    "inbox.reopen": { tier: 3, why: "คู่ย้อน (`inbox.dismiss`) ยังตั้งเป็นชั้น 4 · ต่างจาก K3 (2)", undo: "inbox.dismiss" },
    "reports.overdue": read(),
    "reports.workload": read(),
    "reports.throughput": read(),
    "reports.aging": read(),
    "reports.export.csv": forever("ส่งออก มีชื่อพนักงาน"),

    // ── กฎอัตโนมัติ · ตั้งค่า ──
    "automation.rules.list": read("อ่าน · ผู้ช่วยและคนที่ไม่ใช่ผู้ดูแลเห็นแค่โดเมนของเว็บฮุค (`core/mask-url.ts`)"),
    "automation.rules.dryRun": read("ลองดูว่าจับการ์ดใบไหน ไม่เขียนอะไร"),
    "automation.rules.create": forever("ทำงานต่อเนื่องเองทั้งบอร์ด · ตั้งเว็บฮุคได้"),
    "automation.rules.update": forever("ทำงานต่อเนื่องเองทั้งบอร์ด · ตั้งเว็บฮุคได้"),
    "automation.rules.toggle": forever("เปิด = เริ่มทำแทนคนต่อเนื่องหรือยิงเว็บฮุค"),
    "automation.rules.delete": forever("ลบถาวร"),
    "automation.runs.list": forever("บันทึกที่ล้มอาจมีปลายทางเว็บฮุค · ต่างจาก K3 (1)"),
    "automation.buttons.run": forever("ปุ่มอาจเก็บการ์ด เปิดคำขออนุมัติ หรือยิงเว็บฮุค และไม่มีคำสั่งย้อนทั้งปุ่ม"),
    "settings.notify.get": read("อ่านของตัวเอง"),
    "settings.notify.set": forever("ค่าอยู่ที่ตัวคนและมีผลทุกร้าน เกินร้านที่เชื่อมไว้"),
    "settings.integrations.get": read(),
    "settings.integrations.set": forever("ทำให้ระบบอื่นเขียนการ์ดต่อเนื่อง"),
    "settings.apiKeys.list": forever("ข้อมูลคีย์"),
    "settings.apiKeys.create": forever("คีย์"),
    "settings.apiKeys.revoke": forever("ตัดการเชื่อมต่อจริง กู้ไม่ได้"),
  },
};
