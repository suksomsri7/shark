// risk-tiers.ts — ชั้นความเสี่ยงของทุกคำสั่งบอร์ดงาน (native B2a · ความหมายของช่อง: `lib/api/risk.ts` · เกณฑ์: CONTRACT ข้อ 3)
//
// ตั้งต้นจาก `kanban-briefs/K3-risk-table.md` ของ session บอร์ดงาน แล้วตัดสินใหม่จากโค้ด — จุดที่ต่างมีคำว่า "ต่างจาก K3"
// 🔴 op ใหม่ต้องเพิ่มแถวที่นี่ใน commit เดียวกัน (fitness F13.42)

import type { RiskByState, RiskRow, RiskTable } from "@/lib/api/risk";

const read = (why = "อ่าน"): RiskRow => ({ tier: 1, why });
const forever = (why: string): RiskRow => ({ tier: 4, why });
/** ส่งค่าเดิมกลับด้วยคำสั่งเดียวกัน */
const self = (id: string, why = "ส่งค่าเดิมกลับได้"): RiskRow => ({ tier: 2, why, undo: id });
const pair = (undo: string | readonly string[], why: string): RiskRow => ({ tier: 2, why, undo });

/**
 * การ์ดแจ้งซ่อมหอ (`sourceKey` ขึ้นต้น `dorm.repair#` · ดูตัวการ์ดเองและต้นฉบับของการ์ดสะท้อน):
 * ย้ายไปคอลัมน์ไหนก็เปลี่ยนสถานะคำแจ้งซ่อมแบบถอยไม่ได้ และเข้าคอลัมน์เสร็จ = ส่งข้อความถึงผู้เช่า (`platform/kanban-bridges.ts` onDormRepairCard*)
 */
const REPAIR: readonly RiskByState[] = [{ check: "dormRepairCard", tier: 4, why: "การ์ดแจ้งซ่อมหอ: เปลี่ยนสถานะคำแจ้งซ่อมแบบถอยไม่ได้ และแจ้งผู้เช่าเมื่อเสร็จ" }];

const WEBHOOK_URL = "คืนที่อยู่เว็บฮุคของกฎ (มักมีรหัสลับในลิงก์) — ลดเป็น 1 ได้เมื่อปิดบังที่อยู่ · ต่างจาก K3 (1)";
const DANGER = "กู้คืนได้ แต่ทะเบียนตั้งเป็น danger (ต้องยืนยันพร้อมเหตุผล) · ต่างจาก K3 (2)";

export const KANBAN_RISK: RiskTable = {
  immediateReady: null,
  rows: {
    "ping": read(),

    // ── บอร์ด ──
    "boards.list": read(),
    "boards.get": read(),
    "boards.summary": read(),
    "boards.create": pair("boards.archive", "บอร์ดใหม่ เก็บเข้าคลังได้"),
    "boards.update": {
      ...self("boards.update", "ชื่อ/รายละเอียด/สี ส่งค่าเดิมกลับได้"),
      byInput: [
        { field: "visibility", sent: true, tier: 4, why: "เปลี่ยนว่าใครเห็นบอร์ด (สิทธิ์)" },
        { field: "unitId", sent: true, tier: 4, why: "ย้ายสาขา = เปลี่ยนว่าใครเห็นบอร์ด (สิทธิ์)" },
      ],
    },
    "boards.archive": forever("ทั้งทีมเสียบอร์ดพร้อมกัน และยังไม่มีปุ่มกู้ให้คน"),
    "boards.restore": pair("boards.archive", "กลับมาเห็นเท่าเดิม"),
    "boards.star": self("boards.star", "ดาวส่วนตัว"),
    "boards.members.list": read("อ่าน · มีอีเมลพนักงาน"),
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
      ...self("columns.update", "ชื่อ/เพดานงาน ส่งค่าเดิมกลับได้"),
      byInput: [{ field: "isDoneColumn", sent: true, tier: 4, why: "เขียนเวลาเสร็จของการ์ดทุกใบในคอลัมน์ทับ เวลาเดิมหาย" }],
    },
    "columns.move": self("columns.move", "ย้ายกลับได้"),
    "columns.archive": { tier: 3, why: DANGER, undo: "columns.restore" },
    "columns.restore": pair("columns.archive", "เก็บกลับเข้าคลังได้"),
    "columns.move-all": { ...forever("การ์ดสองกองปนกัน เวลาเสร็จถูกเขียนใหม่ และคืนแค่จำนวน ⇒ ย้อนไม่ได้จริง"), many: true },
    "columns.watch": pair("columns.unwatch", "ติดตามส่วนตัว"),
    "columns.unwatch": pair("columns.watch", "ติดตามส่วนตัว"),

    // ── การ์ด ──
    "cards.list": read(),
    "cards.get": read(),
    "cards.detail": read(),
    "cards.activity": read(),
    "cards.create": pair("cards.archive", "การ์ดใหม่ เก็บเข้าคลังได้"),
    "cards.createFromTemplate": pair("cards.archive", "การ์ดใหม่ เก็บเข้าคลังได้"),
    "cards.duplicate": pair("cards.archive", "การ์ดใหม่ เก็บเข้าคลังได้"),
    "cards.update": self("cards.update"),
    "cards.setDue": self("cards.setDue"),
    "cards.move": { ...self("cards.move", "ย้ายกลับได้"), byState: REPAIR, toolInput: { omit: ["force"] } },
    "cards.complete": { ...pair(["undo", "cards.move"], "เลิกทำได้ใน 5 นาที หรือย้ายกลับ"), byState: REPAIR },
    "cards.archive": { tier: 3, why: DANGER, undo: ["undo", "cards.restore"] },
    "cards.restore": pair("cards.archive", "เก็บกลับเข้าคลังได้"),
    "undo": pair(["cards.complete", "cards.archive"], "เป็นคำสั่งย้อนกลับเอง"),
    "cards.mirror": {
      ...pair("cards.archive", "เก็บตัวสะท้อนเข้าคลังได้"),
      byState: [{ check: "sourceBoardPrivate", tier: 4, why: "ต้นฉบับอยู่บอร์ดที่ไม่ได้เปิดทั้งร้าน: คนของบอร์ดปลายทางเห็นเนื้อหา ความเห็น และไฟล์" }],
    },
    "cards.assignees.set": self("cards.assignees.set", "ส่งชุดเดิมกลับได้ · แจ้งเฉพาะพนักงาน"),
    "cards.labels.set": self("cards.labels.set", "ส่งชุดเดิมกลับได้"),
    "cards.fields.set": self("cards.fields.set"),
    "cards.recurrence.set": self("cards.recurrence.set", "ล้างหรือส่งกฎเดิมกลับได้"),
    "cards.cover": self("cards.cover"),
    "cards.bulk": { tier: 3, why: "สูงสุด 200 ใบที่ค่าเดิมต่างกัน ไม่มีคำสั่งเดียวที่คืนได้ · ต่างจาก K3 (2)", byState: REPAIR, many: true },
    "cards.bulkArchive": { ...forever("กู้ได้ทีละใบเท่านั้น"), many: true },
    "cards.watch": pair("cards.unwatch", "ติดตามส่วนตัว"),
    "cards.unwatch": pair("cards.watch", "ติดตามส่วนตัว"),
    "cards.links.list": read(),
    "cards.links.add": pair("cards.links.remove", "ถอดได้"),
    "cards.links.remove": pair("cards.links.add", "เชื่อมซ้ำได้แถวเดิม"),

    // ── ป้าย · ขั้นตอน · ความเห็น · ไฟล์ ──
    "labels.list": read(),
    "labels.create": pair("labels.delete", "ป้ายใหม่ยังไม่มีการ์ดใช้"),
    "labels.update": self("labels.update"),
    "labels.delete": forever("ลบถาวร และหลุดจากการ์ดทุกใบ"),
    "checklists.create": pair("checklists.delete", "ชุดใหม่ ลบได้"),
    "checklists.update": self("checklists.update"),
    "checklists.delete": forever("ลบถาวรพร้อมทุกข้อ"),
    "checklist-items.create": pair("checklist-items.delete", "ข้อใหม่ ลบได้"),
    "checklist-items.update": self("checklist-items.update"),
    "checklist-items.delete": forever("ลบถาวร"),
    "checklist-items.move": self("checklist-items.move", "ย้ายกลับได้"),
    "comments.list": read(),
    "comments.create": pair("comments.delete", "ลบได้ · แจ้งเฉพาะพนักงานที่ถูกเรียกชื่อ"),
    "comments.update": self("comments.update", "ส่งข้อความเดิมกลับได้ (ผู้เรียกต้องอ่านไว้ก่อน — ระบบไม่เก็บของเก่า)"),
    "comments.delete": forever("ไม่มีคำสั่งกู้"),
    "attachments.list": read("อ่าน · ลิงก์ไฟล์เปิดได้โดยไม่ต้องล็อกอิน"),
    "attachments.create": { tier: 3, why: "ไฟล์ได้ลิงก์สาธารณะ และลบแล้วไฟล์จริงยังอยู่ ⇒ ย้อนไม่หมด · ต่างจาก K3 (2)", undo: "attachments.delete" },
    "attachments.delete": forever("ไม่มีคำสั่งกู้"),

    // ── ฟิลด์ · แม่แบบ · มุมมอง ──
    "fields.list": read(),
    "fields.create": pair("fields.delete", "ช่องใหม่ยังไม่มีค่า ลบได้"),
    "fields.update": self("fields.update", "ส่งค่าเดิมกลับได้ · ค่าบนการ์ดไม่ถูกลบ"),
    "fields.delete": forever("ลบถาวรพร้อมค่าของการ์ดทุกใบ"),
    "fields.reorder": self("fields.reorder", "ส่งลำดับเดิมกลับได้"),
    "templates.list": read(),
    "templates.cards.list": read(),
    "templates.cards.create": pair("templates.cards.delete", "แม่แบบใหม่ในบอร์ดเดิม ลบได้"),
    "templates.cards.update": self("templates.cards.update"),
    "templates.cards.delete": forever("ลบถาวร"),
    "templates.cards.reorder": self("templates.cards.reorder", "ส่งลำดับเดิมกลับได้"),
    "views.list": read(),
    "views.create": pair("views.delete", "มุมมองใหม่ ลบได้"),
    "views.update": self("views.update"),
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
    "inbox.move": { tier: 3, why: "รายการในกล่องถูกปิดและไม่มีคำสั่งเปิดคืน (เก็บการ์ดได้ แต่ของในกล่องไม่กลับมา) · ต่างจาก K3 (2)" },
    "inbox.dismiss": forever("ไม่มีคำสั่งเปิดคืน"),
    "reports.overdue": read(),
    "reports.workload": read(),
    "reports.throughput": read(),
    "reports.aging": read(),
    "reports.export.csv": forever("ส่งออก มีชื่อพนักงาน"),

    // ── กฎอัตโนมัติ · ตั้งค่า ──
    "automation.rules.list": forever(WEBHOOK_URL),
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
