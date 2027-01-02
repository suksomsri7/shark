// ถ่ายภาพจอบอร์ดงาน native (K4 + จอการ์ด K5a + หน้าแรก K5b) บน Expo web — แบบเดียวกับ shoot-cal.mjs · mock คำขอ shark.in.th ทั้งหมดในเบราว์เซอร์
// ใช้ (จากรากรีโป):
//   ISO_MEM=8G bash scripts/iso.sh env QC_PREPARE=1 node apps/mobile/qc/shoot-kanban-k4.mjs            (export --dev + ถ่ายทุกภาพ)
//   bash scripts/iso.sh env QC_PREPARE=1 QC_SKIP_EXPORT=1 SHOTS=board-th-light node apps/mobile/qc/shoot-kanban-k4.mjs
// ตัวแปร: QC_COPY (ปริยาย /root/qc-shark-mobile-k4) · QC_OUT (ปริยาย <repo>/.qc-shots/native-kanban/k4) · QC_PORT (4741) · SHOTS (คั่น ,)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planServer, setDb } from "./kanban-plan-server.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_MOBILE = resolve(HERE, "..");
const OUT = resolve(process.env.QC_OUT ?? join(REPO_MOBILE, "../../.qc-shots/native-kanban/k4"));
const COPY = process.env.QC_COPY ?? "/root/qc-shark-mobile-k4";
const BASE_MODULES = process.env.QC_NODE_MODULES ?? "/root/projects/shark-in-th/apps/mobile/node_modules";
const PORT = Number(process.env.QC_PORT ?? 4741);
const NOW = "2024-12-24T09:00:00+07:00"; // วันในภาพแบบ: พฤ. 26 ธ.ค. / ส. 28 ธ.ค. = ปฏิทิน 2024
mkdirSync(OUT, { recursive: true });

// ───────── ข้อมูล mock (ชุดเดียวกับภาพแบบ) ─────────
const D = (s) => new Date(s).toISOString();
const card = (id, columnId, title, o = {}) => ({ id, columnId, title, description: null, dueAt: o.due ? D(o.due) : null, completedAt: o.done ? D(o.done) : null, labels: o.l ?? [], assigneeUserId: o.u ?? null });
const PEOPLE = [{ userId: "u1", name: "ธนา" }, { userId: "u2", name: "สมชาย" }, { userId: "u3", name: "ปราณี" }];
const LABELS = [{ id: "l1", name: "ด่วน", color: "AMBER" }, { id: "l2", name: "เอกสาร", color: "BLUE" }, { id: "l3", name: "งานขาย", color: "GREEN" }, { id: "l4", name: "ทีมงาน", color: "PURPLE" }, { id: "l5", name: "ลูกค้า", color: "BLUE" }, { id: "l6", name: "ซ่อม", color: "SLATE" }];
const col = (id, name, cards, isDoneColumn = false) => ({ id, name, isDoneColumn, cards });
function filler(prefix, columnId, n, from, titles, done) {
  return Array.from({ length: n }, (_, i) => card(`${prefix}${from + i}`, columnId, titles[i % titles.length] + (i >= titles.length ? ` (${i + 1})` : ""), done ? { done: "2024-12-22T10:00:00+07:00", u: ["u1", "u2", "u3"][i % 3] } : { u: ["u1", "u2", "u3"][i % 3] }));
}
const INBOX = (n) => filler("i", "k1", n, 1, ["ลูกค้าถามคอร์ส Open Water รอบเดือนหน้า", "แจ้งซ่อมไฟใต้น้ำ ห้องล้างอุปกรณ์", "สอบถามราคาเช่าอุปกรณ์รายสัปดาห์", "ลูกค้าขอเลื่อนวันดำน้ำ", "ตอบแชตเพจเรื่องโปรโมชัน"]);
const TODO5 = [
  card("r1", "k2", "เติมถังอากาศ 12 ใบ ก่อนทริปพรุ่งนี้เช้า", { due: "2024-12-24T18:00:00+07:00", l: ["ด่วน"], u: "u1" }),
  card("r2", "k2", "ต่อทะเบียนเรือ Sea Fox", { due: "2024-12-21T20:00:00+07:00", l: ["เอกสาร"], u: "u2" }),
  card("r3", "k2", "เช็กสต็อกตะกั่วและชุดเว็ตสูท ไซซ์ M", { due: "2024-12-28T12:00:00+07:00", u: "u3" }),
  card("r4", "k2", "ทำใบเสนอราคาทริป 3 วัน 2 คืน", { due: "2024-12-26T12:00:00+07:00", l: ["งานขาย"], u: "u1" }),
  card("r5", "k2", "อบรมพนักงานใหม่ 2 คน เรื่องระบบขายหน้าร้าน", { l: ["ทีมงาน"], u: "u3" }),
];
const DOING = [
  card("d1", "k3", "ตอบลูกค้าเรื่องคอร์ส Open Water", { due: "2024-12-24T23:59:00+07:00", u: "u1" }),
  card("d2", "k3", "ถ่ายรูปเรือใหม่ลงเพจ", { due: "2024-12-27T12:00:00+07:00", u: "u3" }),
  card("d3", "k3", "อบรมพนักงานใหม่ 2 คน", { l: ["ทีมงาน"], u: "u3" }),
];
const DONE = (n) => [
  card("x1", "k4", "เช็กวันว่างเรือ Sea Fox", { done: "2024-12-22T10:00:00+07:00", u: "u1" }),
  card("x2", "k4", "ส่งชุดเว็ตสูทไปซ่อม", { done: "2024-12-21T10:00:00+07:00", u: "u2" }),
  ...filler("x", "k4", n - 2, 3, ["สั่งซื้อสายยางใหม่", "ล้างอุปกรณ์หลังทริป", "ปิดบิลลูกค้ากลุ่มเช้า"], true),
];
const BOARDS = {
  b1: (role = "ADMIN") => ({ id: "b1", name: "งานร้าน ป่าตอง", unitId: null, cardCount: 26, starred: true, role, columns: [col("k1", "งานเข้า", INBOX(5)), col("k2", "รอทำ", [...TODO5, card("r6", "k2", "จองรถรับส่งลูกค้ากลุ่มวันเสาร์", { u: "u2" })]), col("k3", "กำลังทำ", DOING), col("k4", "เสร็จแล้ว", DONE(12), true)] }),
  // ชุดของแท็บเล็ต: จำนวนตามหัวคอลัมน์ในแบบ TabBoard (2/4/3/12)
  b2: () => ({ id: "b2", name: "งานร้าน ป่าตอง", unitId: null, cardCount: 21, starred: true, role: "ADMIN", columns: [
    col("k1", "งานเข้า", [card("i1", "k1", "ลูกค้าถามคอร์ส Open Water รอบเดือนหน้า", { l: ["ลูกค้า"], u: "u3" }), card("i2", "k1", "แจ้งซ่อมไฟใต้น้ำ ห้องล้างอุปกรณ์", { l: ["ซ่อม"], u: "u2" })]),
    col("k2", "รอทำ", [TODO5[0], TODO5[1], card("r3", "k2", "เช็กสต็อกตะกั่วและชุดเว็ตสูท", { due: "2024-12-28T12:00:00+07:00", u: "u3" }), card("r4", "k2", "ทำใบเสนอราคาทริป 3 วัน 2 คืน", { due: "2024-12-26T12:00:00+07:00", u: "u1" })]),
    col("k3", "กำลังทำ", [card("d1", "k3", "ตอบลูกค้าเรื่องคอร์ส Open Water", { due: "2024-12-24T23:59:00+07:00", u: "u1" }), card("d2", "k3", "ถ่ายรูปเรือใหม่ลงเพจ", { due: "2024-12-27T12:00:00+07:00", u: "u3" }), DOING[2]]),
    col("k4", "เสร็จแล้ว", DONE(12), true)] }),
  b3: () => ({ id: "b3", name: "งานร้าน ป่าตอง", unitId: null, cardCount: 14, starred: true, role: "ADMIN", columns: [col("k1", "งานเข้า", INBOX(5)), col("k2", "รอทำ", []), col("k3", "กำลังทำ", DOING), col("k4", "เสร็จแล้ว", DONE(12), true)] }),
  b5: () => BOARDS.b1("VIEWER"),
  b6: () => ({ id: "b6", name: "งานขาย", unitId: null, cardCount: 9, starred: true, role: "EDITOR", columns: [col("s1", "ลูกค้าใหม่", []), col("s2", "กำลังคุย", [card("sx1", "s2", "ใบเสนอราคากรุ๊ปญี่ปุ่น", { u: "u1" })]), col("s3", "ปิดการขาย", [], true)] }),
};
// ───────── จอการ์ด (K5a) ─────────
const TEAM = [{ userId: "u1", name: "ธนา", tenantRole: "OWNER" }, { userId: "u2", name: "สมชาย", tenantRole: "MANAGER" }, { userId: "u3", name: "ปุ๊ก", tenantRole: "STAFF" }, { userId: "u4", name: "นิด", tenantRole: "STAFF" }];
/** ของในการ์ด r1 ตามแบบ Card/Comments/Files · ใบอื่นว่าง */
const RICH = () => ({
  description: "<p>ใช้ถัง 12 ลิตร เช็กวาล์วทุกใบ<br>ก่อนขนขึ้นรถ <strong>ห้ามลืมใบตรวจ</strong></p>",
  people: ["u1", "u2"],
  checklists: [{ id: "cl1", title: "ขั้นตอนงาน", items: [{ id: "s1", text: "นับถังเปล่าในห้องอุปกรณ์", done: true }, { id: "s2", text: "เติมและวัดแรงดันทุกใบ", done: false }, { id: "s3", text: "ขนขึ้นรถไปท่าเรือ", done: false }] }],
  comments: [
    { id: "m1", body: "ถังเปล่ามี 14 ใบ พอสำหรับทริปนี้ @[สมชาย](u2) ช่วยเช็กวาล์วให้ด้วยนะ", author: { userId: "u1", name: "ธนา" }, createdAt: D("2024-12-23T15:20:00+07:00"), automationRuleId: null, aiGenerated: false },
    { id: "m2", body: "ได้ครับ เย็นนี้เช็กให้", author: { userId: "u2", name: "สมชาย" }, createdAt: D("2024-12-23T15:32:00+07:00"), automationRuleId: null, aiGenerated: false },
    { id: "m3", body: "เช็กกับกัปตันแล้ว เรือออก 7 โมงตรง ต้องขนถังขึ้นรถก่อน 6 โมง", author: { userId: "u3", name: "ปุ๊ก" }, createdAt: D("2024-12-24T08:40:00+07:00"), automationRuleId: null, aiGenerated: false },
  ],
  attachments: [
    { id: "f1", name: "ถังที่ต้องเติม.jpg", contentType: "image/jpeg", url: "https://cdn.example.com/a.jpg", isCover: true, uploadedBy: { name: "ธนา" }, createdAt: D("2024-12-24T08:00:00+07:00") },
    { id: "f2", name: "ใบตรวจแรงดัน.pdf", contentType: "application/pdf", url: "https://cdn.example.com/b.pdf", isCover: false, uploadedBy: { name: "สมชาย" }, createdAt: D("2024-12-23T10:00:00+07:00") },
  ],
});
const BOARD_LIST = [
  { id: "b1", name: "งานร้าน ป่าตอง", unitId: null, cardCount: 26, starred: true },
  { id: "b6", name: "งานขาย", unitId: null, cardCount: 9, starred: true },
  { id: "b7", name: "ซ่อมบำรุงเรือ", unitId: null, cardCount: 6, starred: false },
  { id: "b8", name: "อบรมพนักงานใหม่", unitId: null, cardCount: 3, starred: false },
  { id: "b9", name: "งานร้าน กะตะ", unitId: null, cardCount: 8, starred: false },
  { id: "b10", name: "การตลาดและคอนเทนต์", unitId: null, cardCount: 11, starred: false },
];
const SYSTEMS = { items: [{ key: "s-kb1", kind: "system", code: "KANBAN", href: "/app/sys/kb1", label: "บอร์ดงาน", badge: 0 }] };
const ME = { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: "OWNER", logoUrl: null, businessType: null, branding: null }] };

// ───────── จอที่ถ่าย ─────────
// mock: {move|create: "403" | "hang" | "end"} = ให้คำสั่งนั้นถูกปฏิเสธ / เงียบไม่ตอบ / วางไว้ท้ายคอลัมน์ · expect: ข้อความที่ต้องมีบนจอ · posts: จำนวน POST ที่ต้องยิง
// steps: {type:[testID,text]} {drag:[testID,dx,dy]} = ลากจริงด้วยเมาส์ {drag:[...],resize:{w,h}} = เปลี่ยนขนาดจอระหว่างยก {gone:testID}
// steps: {wait} {tap} {hold:[testID,ms]} {sleep} {end:testID = เลื่อนรายการลงสุดด้วยล้อเมาส์}
const P = { w: 390, h: 844 }, T = { w: 1180, h: 820 };
const B1 = "/kanban/b/b1?sys=kb1&col=1";
// writes: ลำดับคำขอเขียนที่ต้องยิง ("METHOD ทาง") · mock.card: {"METHOD ทางย่อย": "403"|"hang"|"500"}
const C1 = "/kanban/c/r1?sys=kb1";
const onCard = () => [{ wait: "kanban.card.title" }, { sleep: 500 }];
const sheet = (id, name) => [...onCard(), { tap: id }, { wait: name }, { sleep: 500 }];
const TB = "/kanban/b/b2?sys=kb1";
const K5 = [
  { name: "card-th-light", route: C1, writes: [], steps: onCard() },
  { name: "card-th-dark", route: C1, dark: true, steps: onCard() },
  { name: "card-en-light", route: C1, lang: "en", steps: onCard() },
  { name: "card-open-th-light", route: B1, writes: [], steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard()] },
  { name: "card-back-th-light", route: B1, writes: ["PATCH /cards/r1"], expect: "เติมถังออกซิเจน", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard(), { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังออกซิเจน"] }, { tap: "kanban.card.back" }, { gone: "kanban.card.title" }, { sleep: 1500 }] },
  { name: "card-move-th-light", route: C1, steps: sheet("kanban.card.column", "kanban.move.sheet") },
  { name: "card-moved-th-light", route: C1, writes: ["POST /cards/r1/move"], expect: "ย้ายไป “กำลังทำ” แล้ว", steps: [...onCard(), { tap: "kanban.card.column" }, { tap: "kanban.move.column.2" }, { wait: "kanban.card.undo" }, { sleep: 400 }] },
  { name: "card-done-th-light", route: C1, writes: ["POST /cards/r1/complete"], expect: "ทำเสร็จแล้ว", steps: [...onCard(), { tap: "kanban.card.done" }, { wait: "kanban.card.undo" }, { sleep: 400 }] },
  { name: "card-undone-th-light", route: C1, writes: ["POST /cards/r1/complete", "POST /cards/r1/move"], expect: "ย้ายกลับที่เดิมแล้ว", steps: [...onCard(), { tap: "kanban.card.done" }, { tap: "kanban.card.undo" }, { sleep: 500 }] },
  { name: "card-menu-th-light", route: C1, steps: sheet("kanban.card.menu", "kanban.menu.sheet") },
  { name: "card-archived-th-light", route: C1, writes: ["DELETE /cards/r1"], expect: "การ์ดนี้อยู่ในคลัง", steps: [...onCard(), { tap: "kanban.card.menu" }, { tap: "kanban.menu.archive" }, { gone: "kanban.card.comment" }, { sleep: 500 }] },
  { name: "card-restored-th-light", route: C1, writes: ["DELETE /cards/r1", "POST /cards/r1/restore"], expect: "เอากลับมาไว้บนบอร์ดแล้ว", steps: [...onCard(), { tap: "kanban.card.menu" }, { tap: "kanban.menu.archive" }, { tap: "kanban.card.undo" }, { wait: "kanban.card.comment" }, { sleep: 500 }] },
  { name: "card-due-th-light", route: C1, steps: sheet("kanban.card.due", "kanban.due.sheet") },
  { name: "card-due-day-th-light", route: C1, steps: [...sheet("kanban.card.due", "kanban.due.sheet"), { tap: "kanban.due.pick" }, { tap: "kanban.due.day-2024-12-28" }, { sleep: 300 }] },
  { name: "card-due-day-th-dark", dark: true, route: C1, steps: [...sheet("kanban.card.due", "kanban.due.sheet"), { tap: "kanban.due.pick" }, { tap: "kanban.due.day-2024-12-28" }, { sleep: 300 }] },
  { name: "card-due-day-en-light", lang: "en", route: C1, steps: [...sheet("kanban.card.due", "kanban.due.sheet"), { tap: "kanban.due.pick" }, { tap: "kanban.due.day-2024-12-28" }, { sleep: 300 }] },
  { name: "card-due-day-360", size: { w: 360, h: 780 }, route: C1, steps: [...sheet("kanban.card.due", "kanban.due.sheet"), { tap: "kanban.due.pick" }, { tap: "kanban.due.day-2024-12-28" }, { sleep: 300 }] },
  { name: "tab-card-due-day", tab: true, route: C1, steps: [...sheet("kanban.card.due", "kanban.due.sheet"), { tap: "kanban.due.pick" }, { tap: "kanban.due.day-2024-12-28" }, { sleep: 300 }] },
  { name: "card-due-time-th-light", route: C1, steps: [...sheet("kanban.card.due", "kanban.due.sheet"), { tap: "kanban.due.time" }, { sleep: 300 }] },
  { name: "card-due-saved-th-light", route: C1, writes: ["POST /cards/r1/due"], expect: "พรุ่งนี้ 09:30", steps: [...sheet("kanban.card.due", "kanban.due.sheet"), { tap: "kanban.due.tomorrow" }, { tap: "kanban.due.time" }, { tap: "kanban.due.hour.9" }, { tap: "kanban.due.minute.30" }, { tap: "kanban.due.save" }, { sleep: 500 }] },
  { name: "card-people-th-light", route: C1, steps: sheet("kanban.card.people", "kanban.people.pick.u4") },
  { name: "card-people-saved-th-light", route: C1, writes: ["PATCH /cards/r1/assignees", "PUT /cards/r1/assignees"], steps: [...sheet("kanban.card.people", "kanban.people.pick.u4"), { tap: "kanban.people.pick.u3" }, { tap: "kanban.people.save" }, { sleep: 500 }] },
  { name: "card-labels-th-light", route: C1, steps: sheet("kanban.card.labels", "kanban.labels.sheet") },
  { name: "card-labels-saved-th-light", route: C1, writes: ["PATCH /cards/r1/labels", "PUT /cards/r1/labels"], steps: [...sheet("kanban.card.labels", "kanban.labels.sheet"), { tap: "kanban.labels.pick.l2" }, { tap: "kanban.labels.save" }, { sleep: 500 }] },
  { name: "card-detail-th-light", route: C1, steps: sheet("kanban.card.detail", "kanban.detail.sheet") },
  { name: "card-title-th-light", route: C1, steps: [...onCard(), { tap: "kanban.card.title" }, { wait: "kanban.card.title-input" }, { sleep: 300 }] },
  { name: "card-steps-th-light", route: C1, writes: ["POST /checklists/cl1/items", "POST /checklists/cl1/items", "PATCH /checklist-items/s2"], expect: "2 จาก 5", steps: [...onCard(), { tap: "kanban.card.step-add.0" }, { fill: ["kanban.card.step-input", "เช็กวาล์ว"] }, { key: "Enter" }, { fill: ["kanban.card.step-input", "ติดป้ายถัง"] }, { key: "Enter" }, { tap: "kanban.card.step.s2" }, { sleep: 500 }] },
  { name: "card-step-gone-th-light", route: C1, writes: ["DELETE /checklist-items/s3"], expect: "1 จาก 2", steps: [...onCard(), { hold: ["kanban.card.step.s3", 700] }, { wait: "kanban.card.undo" }, { sleep: 300 }, { shot: true }, { sleep: 5500 }] },
  { name: "card-step-undo-th-light", route: C1, writes: [], expect: "1 จาก 3", steps: [...onCard(), { hold: ["kanban.card.step.s3", 700] }, { tap: "kanban.card.undo" }, { sleep: 5500 }] },
  { name: "card-comments-th-light", route: C1, steps: [...onCard(), { tap: "kanban.card.comments" }, { wait: "kanban.comments.list" }, { sleep: 500 }] },
  { name: "card-comments-sent-th-light", route: C1, writes: ["POST /cards/r1/comments"], expect: "เรียบร้อยแล้วครับ", steps: [...onCard(), { tap: "kanban.card.comments" }, { fill: ["kanban.card.comment", "เรียบร้อยแล้วครับ"] }, { tap: "kanban.card.send" }, { sleep: 600 }] },
  { name: "card-comment-failed-th-light", value: ["kanban.card.comment", "พรุ่งนี้มารับของ"], route: C1, mock: { card: { "POST /comments": "500" } }, expect: "ทดสอบ: ระบบขัดข้อง", steps: [...onCard(), { fill: ["kanban.card.comment", "พรุ่งนี้มารับของ"] }, { tap: "kanban.card.send" }, { wait: "kanban.card.error" }, { sleep: 500 }] },
  { name: "card-files-th-light", route: C1, steps: [...onCard(), { tap: "kanban.card.files" }, { wait: "kanban.files.list" }, { sleep: 500 }] },
  { name: "card-viewer-th-light", route: "/kanban/c/v1?sys=kb1", absent: ["kanban.card.done", "kanban.card.column", "kanban.card.step-add.0", "kanban.card.comment"], steps: onCard() },
  { name: "card-empty-th-light", route: "/kanban/c/r5?sys=kb1", steps: onCard() },
  { name: "card-late-th-light", route: "/kanban/c/r2?sys=kb1", expect: "เลย 2 วัน", steps: onCard() },
  { name: "card-error-th-light", route: "/kanban/c/boom?sys=kb1", steps: [{ wait: "kanban.card.load-error" }] },
  { name: "card-missing-th-light", route: "/kanban/c/none?sys=kb1", expect: "ไม่พบการ์ดนี้", steps: [{ wait: "kanban.card.load-error" }] },
  { name: "card-denied-th-light", route: C1, mock: { card: { "PATCH ": "403" } }, writes: ["PATCH /cards/r1"], expect: "คุณยังไม่มีสิทธิ์แก้การ์ดนี้", steps: [...onCard(), { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "ชื่อใหม่"] }, { key: "Enter" }, { wait: "kanban.card.error" }, { sleep: 500 }] },
  { name: "card-offline-th-light", route: C1, mock: { card: { "POST /due": "hang" } }, expect: "เชื่อมต่อไม่ได้", steps: [...sheet("kanban.card.due", "kanban.due.sheet"), { tap: "kanban.due.tomorrow" }, { tap: "kanban.due.save" }, { sleep: 28000 }, { wait: "kanban.card.error" }, { sleep: 400 }] },
  // ── รอบแก้หลังผู้ตรวจ ──
  { name: "card-labels-failed-th-light", route: C1, mock: { lists: true }, writes: [], absent: ["kanban.labels.save"], expect: "เปิดไม่สำเร็จ", steps: sheet("kanban.card.labels", "kanban.labels.load-error") },
  { name: "card-people-failed-th-light", route: C1, mock: { lists: true }, writes: [], absent: ["kanban.people.save"], expect: "เปิดไม่สำเร็จ", steps: sheet("kanban.card.people", "kanban.people.load-error") },
  { name: "card-sheets-untouched-th-light", route: C1, writes: [], steps: [...sheet("kanban.card.labels", "kanban.labels.save"), { tap: "kanban.labels.save" }, { tap: "kanban.card.people" }, { wait: "kanban.people.pick.u4" }, { tap: "kanban.people.save" }, { tap: "kanban.card.due" }, { tap: "kanban.due.save" }, { tap: "kanban.card.detail" }, { tap: "kanban.detail.save" }, { sleep: 500 }] },
  { name: "card-unsaved-th-light", route: C1, mock: { card: { "PATCH ": "500", "POST /checklists/cl1/items": "500" } }, expect: "ยังไม่ได้บันทึก แตะเพื่อแก้ต่อ", steps: [...onCard(), { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังอากาศ 14 ใบ"] }, { key: "Enter" }, { wait: "kanban.card.title-unsaved" }, { tap: "kanban.card.detail" }, { fill: ["kanban.detail.input", "ใช้ถัง 15 ลิตร"] }, { tap: "kanban.detail.save" }, { wait: "kanban.card.detail-unsaved" }, { tap: "kanban.card.step-add.0" }, { type: ["kanban.card.step-input", "ติดป้ายถัง"] }, { key: "Enter" }, { wait: "kanban.card.step-unsaved" }, { tap: "kanban.card.toast-close" }, { sleep: 5500 }] },
  { name: "card-unsaved-title-th-light", route: C1, mock: { card: { "PATCH ": "500" } }, writes: ["PATCH /cards/r1", "PATCH /cards/r1"], steps: [...onCard(), { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังอากาศ 14 ใบ"] }, { key: "Enter" }, { wait: "kanban.card.title-unsaved" }, { tap: "kanban.card.title-unsaved" }, { wait: "kanban.card.title-input" }, { sleep: 300 }, { shot: true }, { key: "Enter" }, { sleep: 600 }] },
  { name: "card-unsaved-detail-th-light", value: ["kanban.detail.input", "ใช้ถัง 15 ลิตร"], route: C1, mock: { card: { "PATCH ": "500" } }, expect: "ไม่ใช้ที่พิมพ์ไว้", steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { fill: ["kanban.detail.input", "ใช้ถัง 15 ลิตร"] }, { tap: "kanban.detail.save" }, { wait: "kanban.card.detail-unsaved" }, { sleep: 5500 }, { tap: "kanban.card.detail" }, { wait: "kanban.detail.input" }, { sleep: 400 }] },
  { name: "card-detail-outside-th-light", route: C1, writes: ["PATCH /cards/r1"], absent: ["kanban.detail.sheet"], expect: "ใช้ถัง 15 ลิตร", steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { fill: ["kanban.detail.input", "ใช้ถัง 15 ลิตร"] }, { outside: true }, { wait: "kanban.card.undo" }, { sleep: 500 }] },
  { name: "card-detail-cancel-th-light", route: C1, writes: [], absent: ["kanban.detail.sheet"], expect: "ใช้ถัง 12 ลิตร", steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { fill: ["kanban.detail.input", "ใช้ถัง 15 ลิตร"] }, { shot: true }, { tap: "kanban.detail.cancel" }, { sleep: 500 }] },
  { name: "card-detail-blank-th-light", route: C1, writes: [], expect: "ลบรายละเอียดทั้งหมดใช่ไหม", steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { fill: ["kanban.detail.input", " "] }, { outside: true }, { wait: "kanban.detail.empty" }, { sleep: 400 }] },
  { name: "card-detail-undo-th-light", route: C1, writes: ["PATCH /cards/r1", "PATCH /cards/r1"], expect: "ใช้ถัง 12 ลิตร", steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { fill: ["kanban.detail.input", " "] }, { tap: "kanban.detail.save" }, { tap: "kanban.card.undo" }, { sleep: 600 }] },
  { name: "card-detail-plain-th-light", route: C1, rich: { description: "คุณนัทถามโปรดำน้ำ 4 คน\n- ขอรถรับส่ง\n- ดูที่ https://a.co" }, writes: ["PATCH /cards/r1"], steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { type: ["kanban.detail.input", " ด่วน"] }, { sleep: 300 }, { shot: true }, { tap: "kanban.detail.save" }, { sleep: 500 }] },
  { name: "card-detail-clash-th-light", route: C1, rich: {}, writes: [], expect: "มีคนแก้รายละเอียดนี้", steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { type: ["kanban.detail.input", " และป้ายชื่อ"] }, { other: { description: "<p>เปลี่ยนเป็นถัง 15 ลิตร</p>" } }, { vis: "visible" }, { sleep: 600 }, { tap: "kanban.detail.save" }, { wait: "kanban.detail.clash" }, { sleep: 400 }] },
  { name: "card-detail-locked-th-light", route: C1, rich: { description: "<h2>ก่อนออกเรือ</h2><ol><li>นับถังเปล่า</li><li>เติมและวัดแรงดัน<ul><li>200 บาร์ทุกใบ</li></ul></li><li>ขนขึ้นรถ</li></ol>" }, writes: [], absent: ["kanban.detail.input", "kanban.detail.save"], expect: "อ่านได้อย่างเดียว", steps: sheet("kanban.card.detail", "kanban.detail.read") },
  { name: "card-mirror-th-light", route: C1, rich: { mirror: true }, writes: [], absent: ["kanban.card.people", "kanban.card.labels", "kanban.card.step-add.0"], expect: "ติ๊กขั้นตอนได้ที่การ์ดต้นทาง", steps: [...onCard(), { tap: "kanban.card.step.s2" }, { sleep: 400 }] },
  { name: "card-step-background-th-light", route: C1, writes: ["DELETE /checklist-items/s3"], absent: ["kanban.card.undo"], expect: "1 จาก 2", steps: [...onCard(), { hold: ["kanban.card.step.s3", 700] }, { wait: "kanban.card.undo" }, { vis: "hidden" }, { sleep: 500 }] },
  { name: "card-comment-twice-th-light", route: C1, writes: ["POST /cards/r1/comments"], expect: "4 ข้อความ", steps: [...onCard(), { fill: ["kanban.card.comment", "รับทราบ"] }, { twice: "kanban.card.send" }, { sleep: 500 }] },
  { name: "card-gone-th-light", route: C1, rich: {}, expect: "ไม่พบการ์ดนี้", absent: ["kanban.card.title", "kanban.detail.sheet"], steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { other: { lost: true } }, { vis: "visible" }, { wait: "kanban.card.load-error" }, { sleep: 400 }] },
  { name: "card-late-fail-th-light", route: B1, mock: { card: { "PATCH ": "late" } }, writes: ["PATCH /cards/r1"], expect: "มีบางอย่างยังไม่ได้บันทึก", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard(), { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังอากาศ 14 ใบ"] }, { tap: "kanban.card.back" }, { gone: "kanban.card.title" }, { wait: "kanban.board.error" }, { sleep: 400 }] },
  { name: "card-late-kept-th-light", route: B1, mock: { card: { "PATCH ": "late" } }, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard(), { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังอากาศ 14 ใบ"] }, { tap: "kanban.card.back" }, { gone: "kanban.card.title" }, { wait: "kanban.board.error" }, { tap: "kanban.board.card.r1" }, { wait: "kanban.card.title-unsaved" }, { sleep: 700 }] },
  { name: "tab-card-draft-th-light", value: ["kanban.card.comment", "ยังพิมพ์ไม่จบ"], route: TB, tab: true, writes: [], steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard(), { type: ["kanban.card.comment", "ยังพิมพ์ไม่จบ"] }, { tap: "kanban.board.card.r2" }, { sleep: 1200 }, { tap: "kanban.board.card.r1" }, { sleep: 1200 }] },
  { name: "tab-card-th-light", route: TB, tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard()] },
  { name: "tab-card-th-dark", route: TB, tab: true, dark: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard()] },
  { name: "tab-card-sheet-th-light", route: TB, tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...sheet("kanban.card.people", "kanban.people.pick.u4")] },
  { name: "tab-card-switch-th-light", route: TB, tab: true, writes: ["POST /cards/r2/move"], expect: "ย้ายไป “กำลังทำ” แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard(), { tap: "kanban.board.card.r2" }, { sleep: 1200 }, { tap: "kanban.card.column" }, { tap: "kanban.move.column.2" }, { wait: "kanban.card.undo" }, { sleep: 700 }] },
  { name: "tab-card-closed-th-light", route: TB, tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard(), { tap: "kanban.card.back" }, { gone: "kanban.card.title" }, { sleep: 800 }] },
  { name: "tab-card-portrait-th-light", route: TB, size: { w: 800, h: 1180 }, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, ...onCard()] },
  { name: "tab-card-link-th-light", route: "/kanban/c/r1?sys=kb1", tab: true, steps: onCard() },
];
// ───────── หน้าแรก (K5b) ─────────
const my = (id, title, boardId, boardName, columnName, due) => ({ id, cardNo: 1, title, boardId, boardName, columnName, dueAt: due ? D(due) : null, labels: [] });
const TASKS = () => [
  my("r2", "ต่อทะเบียนเรือ Sea Fox", "b1", "งานร้าน ป่าตอง", "รอทำ", "2024-12-21T20:00:00+07:00"),
  my("t3", "ส่งสรุปยอดทริปให้เจ้าของร้าน", "b10", "การตลาด", "รอทำ", "2024-12-24T17:00:00+07:00"),
  my("r1", "เติมถังอากาศ 12 ใบ", "b1", "งานร้าน ป่าตอง", "รอทำ", "2024-12-24T18:00:00+07:00"),
  my("d1", "ตอบลูกค้าเรื่องคอร์ส Open Water", "b6", "งานขาย", "กำลังทำ", "2024-12-24T23:59:00+07:00"),
  my("r4", "ทำใบเสนอราคาทริป 3 วัน 2 คืน", "b6", "งานขาย", "รอทำ", "2024-12-26T12:00:00+07:00"),
  my("r3", "เช็กสต็อกตะกั่วและชุดเว็ตสูท", "b1", "งานร้าน ป่าตอง", "รอทำ", "2024-12-28T12:00:00+07:00"),
];
const MORE = () => [
  my("q1", "ต่อประกันเรือประจำปี", "b7", "ซ่อมบำรุงเรือ", "รอทำ", "2025-01-02T12:00:00+07:00"),
  my("q2", "คิดโปรโมชันเดือนกุมภา", "b10", "การตลาด", "งานเข้า", null),
];
const inb = (id, title, source, at, note = null) => ({ id, ownerUserId: "u1", title, note, source, sourceLabel: "", fileIds: [], status: "OPEN", movedCardId: null, createdAt: D(at) });
const INB = () => [
  inb("n1", "ลูกค้าถามโปรดำน้ำเดือนหน้า", "CHAT", "2024-12-24T08:46:00+07:00", "คุณนัทถามโปรดำน้ำเดือนหน้า 4 คน อยากไปเกาะราชา มีคนไม่เคยดำ 2 คน ขอราคาพร้อมรถรับส่งจากป่าตอง"),
  inb("n2", "ใบแจ้งหนี้ค่าอากาศอัดเดือนนี้", "EMAIL", "2024-12-24T07:00:00+07:00"),
  inb("n3", "โทรยืนยันเรือกับกัปตัน", "MANUAL", "2024-12-24T06:30:00+07:00"),
  inb("n4", "หาคนแทนกะบ่ายวันเสาร์", "FORM", "2024-12-23T18:00:00+07:00"),
  inb("n5", "ซื้อน้ำดื่มขึ้นเรือ 5 แพ็ก", "MANUAL", "2024-12-23T12:00:00+07:00"),
];
const OPEN = { b1: [14, 2], b6: [9, 0], b7: [6, 1], b8: [3, 0], b9: [8, 0], b10: [11, 0] };
const PLACE1 = { systemId: "kb1", columnId: "k2", columnName: "รอทำ" };
const H = "/kanban", PLACE = { userId: "u1", places: { t1: { systemId: "kb1", boardId: "b1", boardName: "งานร้าน ป่าตอง", columnId: "k2", columnName: "รอทำ" } } }, GONE = { userId: "u1", places: { t1: { ...PLACE1, boardId: "b99", boardName: "บอร์ดเก่า" } } };
const home = [{ wait: "kanban.home.task.r1" }, { sleep: 700 }];
const inbox = [{ wait: "kanban.inbox.item.n1" }, { sleep: 500 }];
/** home: "empty" | "more" | "500" | "off" · role/roles: บทบาทในร้าน / ในบอร์ด · mock.home: {"METHOD ทาง": "403"|"409"|"hang"|"500"} */
const K5B = [
  { name: "home-th-light", route: H, writes: [], absent: ["kanban.boards.open.b1"], steps: home },
  { name: "home-th-dark", route: H, dark: true, steps: home },
  { name: "home-en-light", route: H, lang: "en", steps: home },
  { name: "home-more-th-light", route: H, home: "more", expect: "ไม่กำหนดวัน", steps: [...home, { end: "kanban.home.tasks" }] },
  { name: "home-empty-th-light", route: H, home: "empty", expect: "วันนี้ไม่มีงานค้าง", steps: [{ wait: "kanban.home.empty" }, { sleep: 500 }] },
  { name: "home-last-th-light", route: H, home: "last", writes: ["POST /cards/r1/complete"], expect: "วันนี้ไม่มีงานค้าง", steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.undo" }, { sleep: 6000 }] },
  { name: "home-last-th-dark", route: H, home: "last", dark: true, steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.undo" }, { sleep: 6000 }] },
  { name: "home-done-th-light", route: H, writes: ["POST /cards/r1/complete"], absent: ["kanban.home.task.r1", "kanban.home.undo"], steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.undo" }, { sleep: 400 }, { shot: true }, { sleep: 5500 }] },
  { name: "home-two-th-light", route: H, writes: ["POST /cards/t3/complete", "POST /cards/r1/complete"], absent: ["kanban.home.task.t3", "kanban.home.task.r1"], steps: [...home, { tap: "kanban.home.done.t3" }, { tap: "kanban.home.done.r1" }, { sleep: 400 }, { shot: true }, { sleep: 5500 }] },
  { name: "home-two-th-dark", route: H, dark: true, steps: [...home, { tap: "kanban.home.done.r2" }, { tap: "kanban.home.done.r1" }, { sleep: 400 }] },
  { name: "home-double-tap-th-light", route: H, writes: ["POST /cards/t3/complete", "POST /undo"], expect: "เอากลับมาแล้ว", steps: [...home, { same: "kanban.home.done.t3" }, { sleep: 800 }] },
  { name: "home-undone-th-light", route: H, writes: ["POST /cards/r1/complete", "POST /undo"], expect: "เอากลับมาแล้ว", steps: [...home, { tap: "kanban.home.done.r1" }, { tap: "kanban.home.undo" }, { wait: "kanban.home.done.r1" }, { sleep: 500 }] },
  { name: "home-done-failed-th-light", route: H, mock: { home: { "POST /cards/r1/complete": "409" } }, writes: ["POST /cards/r1/complete"], expect: "ยังไม่มีคอลัมน์", steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.error" }, { wait: "kanban.home.done.r1" }, { sleep: 400 }] },
  { name: "home-denied-th-light", route: H, mock: { home: { "POST /cards/r1/complete": "403" } }, absent: ["kanban.home.done.r1", "kanban.home.done.d1"], expect: "คุณยังไม่มีสิทธิ์ทำเครื่องหมายเสร็จ", steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.error" }, { sleep: 400 }] },
  { name: "home-offline-write-th-light", route: H, mock: { home: { "POST /cards/r1/complete": "hang" } }, expect: "เชื่อมต่อไม่ได้", steps: [...home, { tap: "kanban.home.done.r1" }, { sleep: 28000 }, { wait: "kanban.home.error" }, { wait: "kanban.home.done.r1" }, { sleep: 400 }] },
  { name: "home-viewer-th-light", route: H, role: "STAFF", roles: { b1: "VIEWER", b6: "VIEWER" }, writes: [], absent: ["kanban.home.done.r1", "kanban.home.done.d1"], steps: [...home, { sleep: 1500 }] },
  { name: "home-mixed-th-light", route: H, role: "STAFF", roles: { b1: "EDITOR", b6: "VIEWER" }, absent: ["kanban.home.done.d1"], steps: [{ wait: "kanban.home.done.r1" }, { sleep: 700 }] },
  { name: "home-error-th-light", route: H, home: "500", absent: ["kanban.home.add"], steps: [{ wait: "kanban.home.load-error" }, { sleep: 400 }] },
  { name: "home-offline-th-light", route: H, home: "off", expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.home.load-error" }, { sleep: 400 }] },
  { name: "home-no-system-th-light", route: H, home: "nosys", absent: ["kanban.home.add", "kanban.home.tab.tasks"], steps: [{ wait: "kanban.home.no-system" }, { sleep: 400 }] },
  { name: "home-open-th-light", route: H, steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard()] },
  { name: "home-back-th-light", route: H, writes: ["POST /cards/r1/complete"], absent: ["kanban.home.task.r1"], steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard(), { tap: "kanban.card.done" }, { sleep: 800 }, { tap: "kanban.card.back" }, { gone: "kanban.card.title" }, { sleep: 1500 }] },
  { name: "inbox-th-light", route: `${H}?tab=inbox`, expect: "งานเข้า 5", steps: inbox },
  { name: "inbox-th-dark", route: `${H}?tab=inbox`, dark: true, steps: inbox },
  { name: "inbox-en-light", route: `${H}?tab=inbox`, lang: "en", steps: inbox },
  { name: "inbox-empty-th-light", route: `${H}?tab=inbox`, home: "empty", steps: [{ wait: "kanban.home.empty" }, { sleep: 400 }] },
  { name: "inbox-item-th-light", route: `${H}?tab=inbox`, steps: [...inbox, { tap: "kanban.inbox.item.n1" }, { wait: "kanban.inbox.dismiss" }, { sleep: 400 }] },
  { name: "inbox-board-th-light", route: `${H}?tab=inbox`, steps: [...inbox, { tap: "kanban.inbox.place.n1" }, { wait: "kanban.place.board.b1" }, { sleep: 400 }] },
  { name: "inbox-column-th-light", route: `${H}?tab=inbox`, steps: [...inbox, { tap: "kanban.inbox.place.n1" }, { tap: "kanban.place.board.b1" }, { wait: "kanban.place.column.1" }, { sleep: 400 }] },
  { name: "inbox-placed-th-light", route: `${H}?tab=inbox`, writes: ["POST /inbox/n1/move"], expect: "ลงบอร์ด “งานร้าน ป่าตอง” แล้ว", absent: ["kanban.inbox.item.n1"], steps: [...inbox, { tap: "kanban.inbox.place.n1" }, { tap: "kanban.place.board.b1" }, { tap: "kanban.place.column.1" }, { wait: "kanban.home.toast" }, { sleep: 400 }] },
  { name: "inbox-dismissed-th-light", route: `${H}?tab=inbox`, writes: ["POST /inbox/n2/dismiss"], expect: "งานเข้า 4", steps: [...inbox, { tap: "kanban.inbox.item.n2" }, { tap: "kanban.inbox.dismiss" }, { wait: "kanban.home.undo" }, { sleep: 300 }, { shot: true }, { sleep: 5500 }] },
  { name: "inbox-dismiss-undo-th-light", route: `${H}?tab=inbox`, writes: [], expect: "งานเข้า 5", steps: [...inbox, { tap: "kanban.inbox.item.n2" }, { tap: "kanban.inbox.dismiss" }, { tap: "kanban.home.undo" }, { sleep: 5500 }] },
  { name: "inbox-swiped-th-light", route: `${H}?tab=inbox`, writes: ["POST /inbox/n3/dismiss"], expect: "งานเข้า 4", absent: ["kanban.inbox.item.n3"], steps: [...inbox, { swipe: ["kanban.inbox.item.n3", -150] }, { wait: "kanban.home.undo" }, { sleep: 500 }, { shot: true }, { sleep: 5500 }] },
  { name: "inbox-viewer-th-light", route: `${H}?tab=inbox`, role: "STAFF", roles: { b1: "VIEWER" }, absent: ["kanban.inbox.place.n1"], steps: [...inbox, { sleep: 1500 }] },
  { name: "boards-th-dark", route: `${H}?tab=boards`, dark: true, steps: [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "boards-en-light", route: `${H}?tab=boards`, lang: "en", steps: [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "boards-nocount-th-light", route: `${H}?tab=boards`, mock: { home: { "GET /overview": "500" } }, expect: "26 การ์ด", steps: [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "boards-empty-th-light", route: `${H}?tab=boards`, home: "empty", steps: [{ wait: "kanban.boards.empty" }, { sleep: 400 }] },
  { name: "quick-th-light", route: H, place: PLACE, steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "โทรยืนยันเรือกับกัปตัน"] }, { sleep: 400 }] },
  { name: "quick-th-dark", route: H, dark: true, place: PLACE, steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "โทรยืนยันเรือกับกัปตัน"] }, { sleep: 400 }] },
  { name: "quick-en-light", route: H, place: PLACE, lang: "en", steps: [{ wait: "kanban.home.task.r1" }, { tap: "kanban.home.add" }, { wait: "kanban.quick.title" }, { sleep: 400 }] },
  { name: "quick-inbox-th-light", route: H, steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "โทรยืนยันเรือกับกัปตัน"] }, { sleep: 400 }] },
  { name: "quick-archived-th-light", route: H, place: GONE, writes: ["POST /inbox"], expect: "งานเข้า 6", steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { sleep: 300 }, { shot: true }, { tap: "kanban.quick.save" }, { gone: "kanban.quick.sheet" }, { sleep: 400 }] },
  { name: "quick-title-only-th-light", route: H, place: PLACE, writes: [], expect: "งานเข้าเก็บได้แค่ชื่องาน", value: ["kanban.quick.detail", "ยาว 20 เมตร"], steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.quick.more" }, { type: ["kanban.quick.detail", "ยาว 20 เมตร"] }, { tap: "kanban.quick.place" }, { tap: "kanban.place.inbox" }, { wait: "kanban.quick.title-only" }, { tap: "kanban.quick.save" }, { sleep: 500 }] },
  { name: "quick-noted-th-light", route: H, writes: ["POST /inbox"], expect: "งานเข้า 6", steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.quick.save" }, { gone: "kanban.quick.sheet" }, { sleep: 400 }] },
  { name: "quick-saved-th-light", route: H, place: PLACE, writes: ["POST /boards/b1/cards"], expect: "เก็บไว้ที่ “งานร้าน ป่าตอง · รอทำ” แล้ว", steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.quick.save" }, { gone: "kanban.quick.sheet" }, { wait: "kanban.home.task.n1" }, { sleep: 400 }] },
  { name: "quick-place-th-light", route: H, steps: [...home, { tap: "kanban.home.add" }, { tap: "kanban.quick.place" }, { wait: "kanban.place.board.b1" }, { sleep: 400 }] },
  { name: "quick-due-th-light", route: H, place: PLACE, steps: [...home, { tap: "kanban.home.add" }, { tap: "kanban.quick.due" }, { wait: "kanban.due.save" }, { sleep: 400 }] },
  { name: "quick-who-th-light", route: H, place: PLACE, steps: [...home, { tap: "kanban.home.add" }, { tap: "kanban.quick.who" }, { wait: "kanban.quick.who.u4" }, { sleep: 400 }] },
  { name: "quick-full-th-light", route: H, writes: ["POST /boards/b1/cards"], body: { columnId: "k3", title: "ซื้อเชือกใหม่", dueAt: D("2024-12-25T18:00:00+07:00"), assigneeUserId: "u3", description: "ยาว 20 เมตร" }, steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.quick.place" }, { tap: "kanban.place.board.b1" }, { tap: "kanban.place.column.2" }, { tap: "kanban.quick.due" }, { tap: "kanban.due.tomorrow" }, { tap: "kanban.due.time" }, { tap: "kanban.due.hour.18" }, { tap: "kanban.due.save" }, { tap: "kanban.quick.who" }, { tap: "kanban.quick.who.u3" }, { tap: "kanban.quick.more" }, { type: ["kanban.quick.detail", "ยาว 20 เมตร"] }, { sleep: 300 }, { shot: true }, { tap: "kanban.quick.save" }, { gone: "kanban.quick.sheet" }] },
  { name: "quick-failed-th-light", route: H, place: PLACE, mock: { home: { "POST /boards/b1/cards": "500" } }, writes: ["POST /boards/b1/cards"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.quick.save" }, { wait: "kanban.quick.error" }, { sleep: 400 }] },
  { name: "quick-denied-th-light", route: H, mock: { home: { "POST /inbox": "403" } }, absent: ["kanban.home.add", "kanban.quick.sheet"], expect: "คุณยังไม่มีสิทธิ์เพิ่มงาน", steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.quick.save" }, { wait: "kanban.home.error" }, { sleep: 400 }] },
  { name: "tab-home-th-light", route: H, tab: true, steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard()] },
  { name: "tab-home-th-dark", route: H, tab: true, dark: true, steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard()] },
  { name: "tab-home-first-th-light", route: H, tab: true, expect: "เลย 2 วัน", absent: ["kanban.panel", "kanban.card.title"], steps: [...home] },
  { name: "tab-home-done-th-light", route: H, tab: true, writes: ["POST /cards/r1/complete"], steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard(), { tap: "kanban.home.done.r1" }, { sleep: 1500 }] },
  { name: "tab-home-closed-th-light", route: H, tab: true, steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard(), { tap: "kanban.card.back" }, { gone: "kanban.card.title" }, { sleep: 500 }] },
  { name: "tab-inbox-th-light", route: `${H}?tab=inbox`, tab: true, steps: [...inbox, { sleep: 400 }] },
  { name: "tab-boards-th-light", route: `${H}?tab=boards`, tab: true, steps: [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "tab-quick-th-light", route: H, tab: true, place: PLACE, steps: [...home, { tap: "kanban.home.add" }, { wait: "kanban.quick.title" }, { sleep: 500 }] },
];
/** คำสั่งของหน้าแรก — คืน [status, body] · "hang" · หรือ null ให้ตัวจำลองอื่นทำต่อ */
function homeApi(m, r, raw, spec, h, more) {
  const ok = (data) => [200, { data }];
  const H1 = spec.home;
  const bad = spec.mock?.home?.[`${m} ${r}`];
  if (bad === "hang") return "hang";
  if (bad === "403") return [403, { error: { code: "scope_missing", message_th: "ไม่มีสิทธิ์ทำรายการนี้" } }];
  if (bad === "409") return [409, { error: { code: "state_conflict", message_th: "บอร์ดนี้ยังไม่มีคอลัมน์ที่ตั้งเป็น 'เสร็จแล้ว' — ไปตั้งค่าคอลัมน์เสร็จก่อนจึงจะปัดเสร็จได้" } }];
  if (bad === "500") return [500, { error: { code: "internal", message_th: "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง" } }];
  h.tasks ??= H1 === "empty" ? [] : H1 === "last" ? [TASKS()[2]] : H1 === "more" ? [...TASKS(), ...MORE()] : TASKS();
  h.inbox ??= H1 === "empty" || H1 === "last" ? [] : INB();
  if (m === "GET" && /^\/(my-tasks|inbox|boards)$/.test(r) && H1 === "500") return [500, { error: { code: "internal", message_th: "ขัดข้อง" } }];
  if (m === "GET" && r === "/my-tasks") {
    const at = Date.parse(NOW), key = (t) => (!t.dueAt ? "none" : Date.parse(t.dueAt) < at ? "overdue" : t.dueAt < D("2024-12-25T00:00:00+07:00") ? "today" : t.dueAt < D("2024-12-30T00:00:00+07:00") ? "week" : "later");
    return ok({ counts: {}, groups: Object.fromEntries(["overdue", "today", "week", "later", "none"].map((k) => [k, h.tasks.filter((t) => key(t) === k)])), checklistItems: [], watching: [] });
  }
  if (m === "GET" && r === "/inbox") return ok(h.inbox);
  if (m === "GET" && r === "/boards" && H1 === "empty") return ok([]);
  if (m === "GET" && r === "/overview") return ok({ rows: [], total: 0, page: 1, pageSize: 1, boards: Object.entries(OPEN).map(([id, [count]]) => ({ id, name: id, color: "SLATE", count })), groups: Object.entries(OPEN).filter(([, [, n]]) => n).map(([key, [, n]]) => ({ key, label: key, rowIds: Array.from({ length: n }, (_, i) => `${key}${i}`) })), totals: {} });
  let x;
  if (m === "GET" && spec.roles && (x = /^\/boards\/([^/]+)$/.exec(r)) && x[1] !== "b1") return spec.roles[x[1]] ? ok({ id: x[1], name: x[1], role: spec.roles[x[1]], columns: [] }) : [404, { error: { code: "not_found", message_th: "ไม่พบบอร์ด" } }];
  if (m === "POST" && (x = /^\/cards\/([^/]+)\/complete$/.exec(r))) { h.gone = h.tasks.find((t) => t.id === x[1]) ?? h.gone; h.tasks = h.tasks.filter((t) => t.id !== x[1]); more(); return ok({ ok: true, cardId: x[1], fromColumnId: "k2", undoToken: "tk1" }); }
  if (m === "POST" && r === "/undo") { if (JSON.parse(raw).token !== "tk1") return [409, { error: { code: "state_conflict", message_th: "เลิกทำไม่ได้แล้ว" } }]; h.tasks.push(h.gone); return ok({ ok: true }); }
  if (m === "POST" && r === "/inbox") { const n = inb("n9", JSON.parse(raw).title, "MANUAL", NOW); h.inbox.unshift(n); return ok(n); }
  if (m === "POST" && (x = /^\/inbox\/([^/]+)\/(move|dismiss)$/.exec(r))) { h.inbox = h.inbox.filter((t) => t.id !== x[1]); return ok({ ok: true, cardId: "n1" }); }
  if (m === "POST" && spec.k5b && r === "/boards/b1/cards") { const b = JSON.parse(raw); if (b.assigneeUserId === "u1") h.tasks.push(my("n1", b.title, "b1", "งานร้าน ป่าตอง", "รอทำ", b.dueAt)); return ok({ id: "n1", ...b, completedAt: null, labels: [] }); }
  return null;
}
// ───────── เซิร์ฟเวอร์รุ่นใหม่ (K3a+K3b) — จอเดียวกัน คำตอบรูปใหม่ ─────────
const UNIT = { b7: ["u1", "สาขาป่าตอง"], b8: ["u1", "สาขาป่าตอง"], b9: ["u2", "สาขากะตะ"] };
const DONE1 = "/kanban/c/x1?sys=kb1";
/** can: สิทธิ์ที่ปิด · rich ของ r1 · noGet: ทางที่ห้ามเรียก */
const K3 = [
  { name: "card-th-light", route: C1, writes: [], steps: onCard() },
  { name: "card-people-th-light", route: C1, role: "STAFF", mock: { members: "403" }, noGet: /\/table$/, steps: sheet("kanban.card.people", "kanban.people.pick.u5") },
  { name: "card-people-saved-th-light", route: C1, writes: ["PATCH /cards/r1/assignees"], body: { add: ["u3"], remove: [] }, steps: [...sheet("kanban.card.people", "kanban.people.pick.u5"), { tap: "kanban.people.pick.u3" }, { tap: "kanban.people.save" }, { sleep: 500 }] },
  { name: "card-labels-saved-th-light", route: C1, writes: ["PATCH /cards/r1/labels"], body: { add: ["l2"], remove: ["l1"] }, steps: [...sheet("kanban.card.labels", "kanban.labels.sheet"), { tap: "kanban.labels.pick.l2" }, { tap: "kanban.labels.pick.l1" }, { tap: "kanban.labels.save" }, { sleep: 500 }] },
  { name: "card-mirror-th-light", route: C1, rich: { mirror: true }, writes: ["PATCH /checklist-items/s2"], expect: "2 จาก 3", steps: [...onCard(), { wait: "kanban.card.people" }, { wait: "kanban.card.labels" }, { tap: "kanban.card.step.s2" }, { sleep: 400 }] },
  { name: "card-mirror-labels-th-light", route: C1, rich: { mirror: true }, mock: { labels: "404" }, writes: ["PATCH /cards/r1/labels"], body: { add: [], remove: ["l1"] }, steps: [...sheet("kanban.card.labels", "kanban.labels.save"), { shot: true }, { tap: "kanban.labels.pick.l1" }, { tap: "kanban.labels.save" }, { sleep: 500 }] },
  { name: "card-can-th-light", route: C1, can: ["label", "archive", "comment"], absent: ["kanban.card.comment"], steps: [...onCard(), { wait: "kanban.card.step-add.0" }] },
  { name: "card-readonly-th-light", route: C1, can: ["update", "move", "complete", "archive", "comment", "assign", "label"], absent: ["kanban.card.comment", "kanban.card.done", "kanban.card.column", "kanban.card.step-add.0"], steps: onCard() },
  { name: "card-conflict-th-light", route: C1, rich: {}, writes: ["PATCH /cards/r1"], expect: "มีคนแก้การ์ดนี้ก่อนหน้านี้", steps: [...onCard(), { other: { rename: "เติมถังอากาศ 20 ใบ" } }, { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังอากาศ 14 ใบ"] }, { key: "Enter" }, { wait: "kanban.card.title-unsaved" }, { sleep: 700 }] },
  { name: "card-conflict-en-light", route: C1, lang: "en", rich: {}, expect: "Someone changed this card first", steps: [...onCard(), { other: { rename: "Fill 20 tanks" } }, { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "Fill 14 tanks"] }, { key: "Enter" }, { wait: "kanban.card.title-unsaved" }, { sleep: 700 }] },
  // K7e-R3: รู้ว่ายังไม่ได้บันทึก แต่ยังอ่านของจริงไม่จบ · เหตุที่มาช้ากว่าแถบย้อนของสิ่งที่เพิ่งกด
  { name: "card-held-detail-th-light", route: C1, rich: {}, writes: ["PATCH /cards/r1"], absent: ["kanban.card.undo", "kanban.card.toast", "kanban.card.error"], steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { fill: ["kanban.detail.input", "ใช้ถัง 15 ลิตร"] }, { other: { description: "<p>เปลี่ยนเป็นถัง 10 ลิตร</p>" } }, { slow: 12000 }, { tap: "kanban.detail.save" }, { wait: "kanban.card.detail-unsaved" }, { sleep: 700 }] },
  ...[{ name: "card-late-th-light", expect: "มีคนแก้การ์ดนี้ก่อนหน้านี้" }, { name: "card-late-en-dark", lang: "en", dark: true, expect: "Someone changed this card first" }].map(({ dark, ...x }) => ({ route: C1, rich: {}, ...(dark ? { dark } : {}), writes: ["PATCH /cards/r1", "POST /cards/r1/complete"], absent: ["kanban.card.undo"], steps: [...onCard(), { other: { rename: "เติมถังอากาศ 20 ใบ" } }, { slow: 1500 }, { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังอากาศ 14 ใบ"] }, { key: "Enter" }, { wait: "kanban.card.title-unsaved" }, { tap: "kanban.card.done" }, { wait: "kanban.card.undo" }, { sleep: 2600 }, ...(dark ? [] : [{ shot: true }]), { wait: "kanban.card.error" }, { sleep: 400 }], ...x })),
  { name: "card-conflict-detail-th-light", route: C1, rich: {}, writes: ["PATCH /cards/r1", "PATCH /cards/r1"], absent: ["kanban.detail.sheet", "kanban.card.detail-unsaved"], expect: "ใช้ถัง 15 ลิตร", steps: [...sheet("kanban.card.detail", "kanban.detail.input"), { fill: ["kanban.detail.input", "ใช้ถัง 15 ลิตร"] }, { other: { description: "<p>เปลี่ยนเป็นถัง 10 ลิตร</p>" } }, { tap: "kanban.detail.save" }, { wait: "kanban.card.detail-unsaved" }, { sleep: 700 }, { tap: "kanban.card.detail" }, { tap: "kanban.detail.save" }, { wait: "kanban.detail.clash" }, { shot: true }, { tap: "kanban.detail.save" }, { sleep: 600 }] },
  { name: "card-reopen-th-light", route: DONE1, writes: ["POST /cards/x1/reopen"], expect: "ย้ายไป “รอทำ” แล้ว", steps: [...onCard(), { tap: "kanban.card.done" }, { wait: "kanban.card.undo" }, { sleep: 700 }] },
  { name: "card-reopen-old-th-light", srv: "old", route: DONE1, writes: ["POST /cards/x1/reopen"], steps: [...onCard(), { tap: "kanban.card.done" }, { wait: "kanban.move.sheet" }, { sleep: 700 }] },
  { name: "home-staff-th-light", route: H, role: "STAFF", viewer: ["b6"], absent: ["kanban.home.done.d1"], noGet: /^\/boards\/b\d+$/, steps: [{ wait: "kanban.home.done.r1" }, { sleep: 1200 }] },
  { name: "boards-th-light", route: `${H}?tab=boards`, noGet: /^\/overview/, expect: "สาขากะตะ", steps: [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "boards-th-dark", route: `${H}?tab=boards`, dark: true, steps: [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "inbox-dismissed-th-light", route: `${H}?tab=inbox`, writes: ["POST /inbox/n2/dismiss"], expect: "งานเข้า 4", steps: [...inbox, { tap: "kanban.inbox.item.n2" }, { tap: "kanban.inbox.dismiss" }, { wait: "kanban.home.undo" }, { sleep: 300 }] },
  { name: "inbox-dismiss-undo-th-light", route: `${H}?tab=inbox`, writes: ["POST /inbox/n2/dismiss", "POST /inbox/n2/reopen"], expect: "งานเข้า 5", steps: [...inbox, { tap: "kanban.inbox.item.n2" }, { tap: "kanban.inbox.dismiss" }, { tap: "kanban.home.undo" }, { sleep: 900 }] },
  { name: "quick-note-th-light", route: H, writes: ["POST /inbox"], body: { title: "ซื้อเชือกใหม่", note: "ยาว 20 เมตร" }, expect: "งานเข้า 6", steps: [...home, { tap: "kanban.home.add" }, { type: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.quick.more" }, { type: ["kanban.quick.detail", "ยาว 20 เมตร"] }, { sleep: 300 }, { shot: true }, { tap: "kanban.quick.save" }, { gone: "kanban.quick.sheet" }, { sleep: 400 }] },
  { name: "tab-home-th-light", route: H, tab: true, steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard()] },
];
/** คำตอบรุ่นใหม่ของทางที่ต่างจากรุ่นก่อน · null = ใช้ตัวจำลองเดิม */
function k3Api(m, r, raw, spec, h, base) {
  const ok = (data) => [200, { data }];
  const no = (s, code, th) => [s, { error: { code, message_th: th, message_en: "x" } }];
  const body = raw ? JSON.parse(raw) : {};
  const tagsOf = (names) => LABELS.filter((l) => names.includes(l.name));
  const kind = { can: Object.fromEntries(["update", "move", "complete", "archive", "restore", "comment", "assign", "label", ...(spec.d ? ["moveToBoard"] : [])].map((k) => [k, k !== "restore" && !spec.can?.includes(k)])) };

  let x;
  if (m === "GET" && spec.mock?.members && /\/members$/.test(r)) return no(403, "forbidden", "ต้องเป็นผู้ดูแลบอร์ด");
  if (m === "GET" && spec.mock?.labels && /\/labels$/.test(r)) return no(404, "not_found", "ไม่พบบอร์ด");
  if (m === "GET" && /^\/boards\/[^/]+\/assignees$/.test(r)) return ok([...TEAM, { userId: "u5", name: "กล้า" }, { userId: "u6", name: "พนักงานที่ยังไม่ตั้งชื่อ (9k2c)" }].map(({ userId, name }) => ({ userId, name })));
  if (m === "GET" && r === "/boards") return ok(BOARD_LIST.map((b) => ({ ...b, unitId: UNIT[b.id]?.[0] ?? null, unitName: UNIT[b.id]?.[1] ?? null, openCount: OPEN[b.id][0], overdueCount: OPEN[b.id][1], viewerCan: { createCard: !spec.viewer?.includes(b.id) } })));
  if (m === "GET" && r === "/my-tasks") { const g = base()[1].data; for (const k in g.groups) g.groups[k] = g.groups[k].map((t) => ({ ...t, viewerCan: { complete: !spec.viewer?.includes(t.boardId), update: true } })); return ok({ ...g, truncated: false }); }
  if (m === "GET" && (x = /^\/cards\/([^/]+)(\/detail)?$/.exec(r))) {
    const got = base(); if (got[0] !== 200) return got;
    const d = got[1].data, more = h.rich[x[1]], contentVersion = `${h.ver ?? 1}`;
    if (!x[2]) return ok({ ...d, contentVersion, mirror: { isMirror: !!more.mirror, sourceBoardId: more.mirror ? "b77" : null } });
    const names = (more.people ?? []).map((u) => ({ userId: u, name: TEAM.find((p) => p.userId === u).name }));
    return ok({ ...d, assignees: names, labels: tagsOf(d.labels), role: "EDITOR", viewerCan: { ...kind.can, ...(spec.rich?.mirror ? { moveToBoard: undefined } : {}) }, contentVersion, isMirror: !!more.mirror, sourceArchived: false, columns: [] });
  }
  if (m === "PATCH" && /^\/cards\/[^/]+$/.test(r)) { if (!body.ifContentVersion) return no(422, "validation", "ทดสอบ: ไม่ได้ส่งรุ่น"); if (body.ifContentVersion !== `${h.ver ?? 1}`) return no(409, "state_conflict", "มีคนแก้การ์ดนี้ไปก่อนแล้ว — ยังไม่ได้บันทึก"); h.ver = (h.ver ?? 1) + 1; const got = base(); got[1].data.contentVersion = `${h.ver}`; return got; }
  if (m === "PATCH" && (x = /^\/cards\/([^/]+)\/(assignees|labels)$/.exec(r))) {
    const k = h.card(x[1]), more = h.rich[x[1]];
    const now = x[2] === "labels" ? tagsOf(k.labels).map((l) => l.id) : more.people;
    const next = [...now.filter((i) => !body.remove.includes(i)), ...body.add];
    if (x[2] === "labels") k.labels = LABELS.filter((l) => next.includes(l.id)).map((l) => l.name); else more.people = next;
    return ok({ ok: true, changed: true, [x[2] === "labels" ? "labelIds" : "assigneeUserIds"]: next, added: body.add, removed: body.remove });
  }
  if (m === "POST" && (x = /^\/cards\/([^/]+)\/reopen$/.exec(r))) { h.reopen(x[1], "k2"); return ok({ ok: true, cardId: x[1], columnId: "k2", columnName: "รอทำ", completedAt: null, changed: true }); }
  if (m === "POST" && (x = /^\/inbox\/([^/]+)\/reopen$/.exec(r))) { const n = INB().find((q) => q.id === x[1]); h.hm.inbox.push(n); return ok({ ok: true, itemId: n.id, status: "OPEN", item: n }); }
  if (m === "POST" && r === "/inbox") { const got = base(); got[1].data.note = body.note ?? null; return got; }
  return null;
}
/** two = ร้านมีบอร์ดงานสองใบ (kb1 · kb2) · only = X-Shark-System เดียวที่จอยิงได้ · web = ต้องพาไปหน้า WebView ด้วยพาธนี้ */
const menuOf = (screen) => [{ tap: `kanban.${screen}.menu` }, { wait: "sys-open-web" }, { sleep: 500 }];
const onBoards = [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }];
const onBoard = [{ wait: "kanban.board.card.r1" }, { sleep: 800 }];
const NATIVE = [
  { name: "sys-boards-th-light", route: "/kanban?sys=kb2&tab=boards", two: true, only: "kb2", steps: onBoards },
  { name: "sys-none-th-light", route: "/kanban?tab=boards", two: true, expect: "งานคลังสินค้า", steps: onBoards },
  { name: "sys-other-shop-th-light", route: "/kanban?sys=zzz&tab=boards", two: true, expect: "งานคลังสินค้า", steps: onBoards },
  { name: "sys-menu-th-light", route: "/kanban?sys=kb2&tab=boards", two: true, only: "kb2", expect: "เปิดแบบเว็บ", steps: [...onBoards, ...menuOf("home")] },
  { name: "sys-menu-th-dark", route: "/kanban?sys=kb2&tab=boards", two: true, dark: true, steps: [...onBoards, ...menuOf("home")] },
  { name: "sys-menu-en-light", route: "/kanban?sys=kb2&tab=boards", two: true, lang: "en", expect: "Open web version", steps: [...onBoards, ...menuOf("home")] },
  { name: "sys-home-th-light", route: "/kanban?sys=kb1", only: "kb1", steps: [{ wait: "kanban.home.task.r1" }, { sleep: 700 }] },
  { name: "sys-board-th-light", route: B1, only: "kb1", steps: onBoard },
  { name: "sys-board-menu-th-light", route: B1, expect: "เปิดแบบเว็บ", steps: [...onBoard, ...menuOf("board")] },
  { name: "sys-web-th-light", route: "/kanban?sys=kb2&tab=boards", two: true, web: "/app/sys/kb2", steps: [...onBoards, ...menuOf("home"), { shot: true }, { tap: "sys-open-web" }, { sleep: 1500 }] },
  { name: "sys-board-web-th-light", route: B1, web: "/app/sys/kb1", steps: [...onBoard, ...menuOf("board"), { shot: true }, { tap: "sys-open-web" }, { sleep: 1500 }] },
  { name: "sys-error-web-th-light", route: "/kanban?sys=kb2", home: "off", web: "/app/sys/kb2", steps: [{ wait: "kanban.home.load-error" }, ...menuOf("home"), { shot: true }, { tap: "sys-open-web" }, { sleep: 1500 }] },
  { name: "tab-sys-boards-th-light", route: "/kanban?sys=kb2&tab=boards", two: true, only: "kb2", tab: true, steps: onBoards },
  { name: "tab-sys-menu-th-light", route: "/kanban?sys=kb2&tab=boards", two: true, tab: true, steps: [...onBoards, ...menuOf("home")] },
  { name: "tab-sys-board-th-light", route: TB, only: "kb1", tab: true, steps: onBoard },
  { name: "tab-sys-board-menu-th-light", route: TB, tab: true, steps: [...onBoard, ...menuOf("board")] },
];
// ───── TABFIX (เจ้าของลองแท็บเล็ตจริง 24 ธ.ค.) — แผงการ์ดเลื่อนข้าง + ปุ่มกลม + · ภาพลง ../tabfix ─────
const PT = { w: 800, h: 1180 };
const tapCard = (id) => [...onBoard, { tap: `kanban.board.card.${id}` }, ...onCard()];
const tapTask = (id) => [...home, { tap: `kanban.home.task.${id}` }, ...onCard()];
const NOFAB = ["kanban.board.add", "kanban.home.add"], NOPANEL = ["kanban.panel", "kanban.card.title"];
const DOWN = { end: "kanban.board.column.3" }, HDOWN = { end: "kanban.home.tasks" };
const both = (name, x) => [{ name: `${name}-th-light`, ...x }, { name: `${name}-th-dark`, dark: true, ...x }];
const TABFIX = [
  ...both("tab-home", { route: H, tab: true, absent: NOPANEL, sized: { "kanban.home.add": 54 }, steps: home }),
  { name: "tab-home-en-light", route: H, tab: true, lang: "en", absent: NOPANEL, steps: home },
  ...both("tab-home-card", { route: H, tab: true, absent: NOFAB, steps: tapTask("r1") }),
  { name: "tab-inbox-th-light", route: `${H}?tab=inbox`, tab: true, absent: NOPANEL, steps: inbox },
  { name: "tab-boards-th-light", route: `${H}?tab=boards`, tab: true, absent: [...NOFAB, ...NOPANEL], steps: onBoards },
  { name: "tab-empty-th-light", route: H, tab: true, home: "empty", steps: [{ wait: "kanban.home.empty" }, { sleep: 700 }] },
  { name: "tab-quick-th-light", route: H, tab: true, place: PLACE, absent: ["kanban.home.add"], steps: [...home, { tap: "kanban.home.add" }, { wait: "kanban.quick.title" }, { sleep: 500 }] },
  { name: "tab-home-undo-th-light", route: H, tab: true, apart: [["kanban.home.toast", "kanban.home.add"]], steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.undo" }, { sleep: 400 }] },
  ...both("tab-board", { route: TB, tab: true, absent: NOPANEL, sized: { "kanban.board.add": 54 }, steps: onBoard }),
  { name: "tab-board-en-light", route: TB, tab: true, lang: "en", steps: onBoard },
  ...both("tab-board-card", { route: TB, tab: true, absent: NOFAB, apart: [["kanban.board.card.r1", "kanban.panel"]], steps: tapCard("r1") }),
  { name: "tab-board-card-en-light", route: TB, tab: true, lang: "en", absent: NOFAB, steps: tapCard("r1") },
  // การ์ดคอลัมน์ขวาสุดอยู่ใต้แผง ⇒ บอร์ดต้องเลื่อนให้เห็นคอลัมน์นั้นครบ
  { name: "tab-board-card-last-th-light", route: TB, tab: true, absent: NOFAB, apart: [["kanban.board.column.3", "kanban.panel"]], steps: [...tapCard("x1"), { sleep: 600 }] },
  { name: "tab-board-card-last-closed-th-light", route: TB, tab: true, absent: NOPANEL, steps: [...tapCard("x1"), { tap: "kanban.card.back" }, { gone: "kanban.panel" }, { wait: "kanban.board.add" }, { sleep: 700 }] },
  { name: "tab-board-switch-th-light", route: TB, tab: true, expect: "เลย 2 วัน", steps: [...tapCard("r1"), { frames: ["kanban.board.card.r2", "still"] }, { sleep: 900 }] },
  { name: "tab-board-closed-th-light", route: TB, tab: true, absent: NOPANEL, steps: [...tapCard("r1"), { tap: "kanban.card.back" }, { gone: "kanban.panel" }, { wait: "kanban.board.add" }, { sleep: 500 }] },
  // เปิดใบใหม่ระหว่างแผงกำลังเลื่อนออก: แผงต้องกลับมาและไม่หายไปเอง
  { name: "tab-board-reopen-th-light", route: TB, tab: true, absent: NOFAB, expect: "เลย 2 วัน", steps: [...tapCard("r1"), { quick: ["kanban.card.back", "kanban.board.card.r2"] }, { sleep: 1500 }, { wait: "kanban.card.title" }] },
  { name: "tab-board-slide-in-th-light", route: TB, tab: true, steps: [...onBoard, { frames: ["kanban.board.card.r1", "in"] }, { sleep: 900 }] },
  { name: "tab-board-slide-out-th-light", route: TB, tab: true, absent: NOPANEL, steps: [...tapCard("r1"), { frames: ["kanban.card.back", "out"] }, { sleep: 900 }] },
  { name: "tab-board-slide-mid-th-light", route: TB, tab: true, steps: [...onBoard, { mid: "kanban.board.card.x1" }, { shot: true }, { sleep: 900 }] },
  { name: "tab-home-slide-mid-th-light", route: H, tab: true, steps: [...home, { mid: "kanban.home.task.r1" }, { shot: true }, { sleep: 900 }] },
  { name: "tab-board-reduce-th-light", route: TB, tab: true, reduce: true, absent: NOFAB, steps: [...onBoard, { frames: ["kanban.board.card.r1", "jump"] }, { sleep: 900 }] },
  { name: "tab-board-reduce-closed-th-light", route: TB, tab: true, reduce: true, absent: NOPANEL, steps: [...tapCard("r1"), { tap: "kanban.card.back" }, { gone: "kanban.panel" }, { wait: "kanban.board.add" }] },
  { name: "tab-board-card-move-th-light", route: TB, tab: true, expect: "ย้ายไป “กำลังทำ” แล้ว", absent: NOPANEL, steps: [...tapCard("r1"), { hold: ["kanban.board.card.r2", 450] }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  { name: "tab-board-card-drag-th-light", route: TB, tab: true, posts: 1, expect: "ย้ายไป “งานเข้า” แล้ว", absent: NOPANEL, steps: [...tapCard("r1"), { drag: ["kanban.board.card.r2", -240, 60], mid: true }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  // ลากไปตรงที่แผงเคยอยู่: แผงปิดตั้งแต่ยก ⇒ ลงคอลัมน์ที่เห็นใต้นิ้ว ไม่ไหลไปคอลัมน์ท้าย
  { name: "tab-board-card-drag-edge-th-light", route: TB, tab: true, posts: 1, expect: "ย้ายไป “กำลังทำ” แล้ว", absent: NOPANEL, steps: [...tapCard("r1"), { drag: ["kanban.board.card.r2", 260, 0], mid: true }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  // บอร์ดเลื่อนอยู่ในที่เผื่อท้ายแถว แล้วลากขึ้นลงในคอลัมน์เดิม: บอร์ดห้ามเลื่อนใต้นิ้ว (การ์ดจะลงผิดคอลัมน์) · วางแล้วจึงกลับเข้าขอบ
  { name: "tab-board-card-drag-tail-th-light", route: TB, tab: true, posts: 1, expect: "จัดลำดับการ์ดแล้ว", absent: NOPANEL, steps: [...tapCard("x1"), { sleep: 600 }, { drag: ["kanban.board.card.d1", 0, 120], mid: true }, { wait: "kanban.board.undo" }, { sleep: 900 }] },
  { name: "port-board-card-drag-th-light", route: TB, size: PT, posts: 1, expect: "ย้ายไป “กำลังทำ” แล้ว", absent: NOPANEL, steps: [...tapCard("r1"), { drag: ["kanban.board.card.r2", 230, 0], mid: true }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  // หน้าแรก: แผงเปิดแล้วจอแคบลง ⇒ รายการต้องเต็มจอ ไม่เยื้อง
  { name: "narrow-home-card-th-light", route: H, tab: true, absent: ["kanban.panel"], flush: "kanban.home.tab.tasks", flushAt: 32, steps: [...tapTask("r1"), { view: { w: 600, h: 820 } }, { sleep: 1200 }] },
  { name: "narrow-home-back-th-light", route: H, tab: true, absent: NOFAB, steps: [...tapTask("r1"), { view: { w: 600, h: 820 } }, { sleep: 800 }, { view: { w: 1180, h: 820 } }, { sleep: 1200 }, { wait: "kanban.card.title" }] },
  // กดย้อน (x) แล้วแตะใบใหม่หลังลากเสร็จ: แผงเปิดได้อีก
  { name: "tab-board-card-drag-reopen-th-light", route: TB, tab: true, absent: NOFAB, apart: [["kanban.board.card.r1", "kanban.panel"]], steps: [...tapCard("x1"), { drag: ["kanban.board.card.d1", 0, 120] }, { sleep: 200 }, { tap: "kanban.board.card.r1" }, ...onCard(), { sleep: 600 }] },
  { name: "tab-end-th-light", route: TB, tab: true, above: [["kanban.board.card.last", "kanban.board.add"]], steps: [...onBoard, DOWN] },
  { name: "tab-undo-th-light", route: TB, tab: true, apart: [["kanban.board.toast", "kanban.board.add"]], steps: [...onBoard, { hold: ["kanban.board.card.r1", 450] }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.undo" }, { sleep: 400 }] },
  { name: "tab-viewer-th-light", route: "/kanban/b/b5?sys=kb1", tab: true, absent: NOFAB, steps: onBoard },
  { name: "tab-viewer-card-th-light", route: "/kanban/b/b5?sys=kb1", tab: true, absent: NOFAB, steps: tapCard("r1") },
  // ── แนวตั้ง ──
  { name: "port-home-th-light", route: H, size: PT, absent: NOPANEL, steps: home },
  ...both("port-home-card", { route: H, size: PT, absent: NOFAB, steps: tapTask("r1") }),
  ...both("port-board", { route: TB, size: PT, absent: NOPANEL, steps: onBoard }),
  ...both("port-board-card", { route: TB, size: PT, absent: NOFAB, apart: [["kanban.board.card.r1", "kanban.panel"]], steps: tapCard("r1") }),
  { name: "port-home-dark-th-dark", route: H, size: PT, dark: true, steps: home },
  { name: "port-board-card-move-th-light", route: TB, size: PT, absent: NOPANEL, apart: [["kanban.board.toast", "kanban.board.add"]], steps: [...tapCard("r1"), { hold: ["kanban.board.card.r2", 450] }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  // หมุนจอ/แบ่งจอขณะแผงเปิด
  { name: "turn-board-card-th-light", route: TB, tab: true, absent: NOFAB, apart: [["kanban.board.card.r1", "kanban.panel"]], steps: [...tapCard("r1"), { view: PT }, { sleep: 1200 }] },
  { name: "narrow-board-card-th-light", route: TB, tab: true, absent: ["kanban.panel", ...NOFAB], steps: [...tapCard("r1"), { view: { w: 600, h: 820 } }, { sleep: 1200 }, { wait: "kanban.card.title" }] },
  { name: "narrow-board-closed-th-light", route: TB, tab: true, absent: NOPANEL, apart: [["kanban.board.card.r1", "kanban.board.add"]], steps: [...tapCard("r1"), { view: { w: 600, h: 820 } }, { sleep: 800 }, { tap: "kanban.card.back" }, { wait: "kanban.board.add" }, { sleep: 700 }] },
  // ── โทรศัพท์ ──
  ...both("home", { route: H, sized: { "kanban.home.add": 54 }, steps: home }),
  { name: "home-en-light", route: H, lang: "en", steps: home },
  { name: "home-end-th-light", route: H, home: "more", above: [["kanban.home.task.last", "kanban.home.add"]], steps: [...home, HDOWN] },
  { name: "home-undo-th-light", route: H, apart: [["kanban.home.toast", "kanban.home.add"]], steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.undo" }, { sleep: 400 }] },
  { name: "home-viewer-th-light", route: H, role: "STAFF", roles: { b1: "VIEWER", b6: "VIEWER" }, steps: [...home, { sleep: 1500 }] },
  { name: "inbox-th-light", route: `${H}?tab=inbox`, steps: inbox },
  ...both("board", { route: B1, sized: { "kanban.board.add": 54 }, steps: onBoard }),
  { name: "board-en-light", route: B1, lang: "en", steps: onBoard },
  { name: "board-end-th-light", route: "/kanban/b/b1?sys=kb1&col=3", above: [["kanban.board.card.last", "kanban.board.add"]], steps: [{ wait: "kanban.board.card.x1" }, { sleep: 800 }, DOWN] },
  { name: "board-undo-th-light", route: B1, apart: [["kanban.board.toast", "kanban.board.add"]], steps: [...onBoard, { hold: ["kanban.board.card.r1", 450] }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.undo" }, { sleep: 400 }] },
  { name: "board-viewer-th-light", route: "/kanban/b/b5?sys=kb1&col=1", absent: NOFAB, steps: onBoard },
  { name: "board-card-th-light", route: B1, absent: ["kanban.panel"], steps: tapCard("r1") },
  { name: "board-add-th-light", route: B1, steps: [...onBoard, { tap: "kanban.board.add" }, { wait: "kanban.add.title" }, { sleep: 600 }] },
];
const SHOTS = [
  { name: "boards-th-light", route: "/kanban?tab=boards", steps: [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "board-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }] },
  { name: "board-th-dark", route: B1, dark: true, steps: [{ wait: "kanban.board.card.r1" }] },
  { name: "board-en-light", route: B1, lang: "en", steps: [{ wait: "kanban.board.card.r1" }] },
  { name: "drag-th-light", route: B1 + "&demoDrag=1&demoOver=2", steps: [{ wait: "kanban.board.lifted" }, { sleep: 1500 }] },
  { name: "move-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { wait: "kanban.move.sheet" }, { sleep: 600 }] },
  { name: "add-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { wait: "kanban.add.title" }, { sleep: 600 }] },
  { name: "undo-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { wait: "kanban.move.sheet" }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.undo" }, { sleep: 400 }] },
  { name: "empty-th-light", route: "/kanban/b/b3?sys=kb1&col=1", steps: [{ wait: "kanban.board.column.1" }, { sleep: 800 }] },
  { name: "error-th-light", route: "/kanban/b/b4?sys=kb1&col=1", steps: [{ wait: "kanban.board.load-error" }] },
  { name: "viewer-th-light", route: "/kanban/b/b5?sys=kb1&col=1", steps: [{ wait: "kanban.board.card.r1" }] },
  { name: "board-end-th-light", route: "/kanban/b/b1?sys=kb1&col=3", steps: [{ wait: "kanban.board.card.x1" }, { sleep: 800 }, { end: "kanban.board.column.3" }] },
  { name: "tab-end-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.x1" }, { sleep: 800 }, { end: "kanban.board.column.3" }] },
  { name: "tab-move-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { wait: "kanban.move.sheet" }, { sleep: 600 }] },
  { name: "tab-undo-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.undo" }, { sleep: 400 }] },
  { name: "tab-board-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }] },
  { name: "tab-board-th-dark", route: "/kanban/b/b2?sys=kb1", tab: true, dark: true, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }] },
  { name: "tab-drag-th-light", route: "/kanban/b/b2?sys=kb1&demoDrag=1&demoOver=2", tab: true, steps: [{ wait: "kanban.board.lifted" }, { sleep: 1500 }] },
  // ── รอบแก้ตามผู้ตรวจ ──
  { name: "hold-move-th-light", route: B1, steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { wait: "kanban.move.sheet" }, { sleep: 600 }] },
  { name: "added-th-light", route: B1, posts: 1, expect: "เพิ่มการ์ดไว้ท้าย “รอทำ” แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { gone: "kanban.add.sheet" }, { sleep: 400 }, { end: "kanban.board.column.1" }] },
  { name: "tab-add-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { wait: "kanban.add.column.0" }, { sleep: 600 }] },
  { name: "tab-added-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, posts: 1, expect: "เพิ่มการ์ดไว้ท้าย “กำลังทำ” แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { tap: "kanban.add.column.2" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { gone: "kanban.add.sheet" }, { sleep: 400 }] },
  { name: "denied-th-light", route: B1, mock: { move: "403" }, posts: 1, expect: "คุณยังไม่มีสิทธิ์ย้ายการ์ดในบอร์ดนี้", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { tap: "kanban.move.column.2" }, { wait: "kanban.board.error" }, { sleep: 400 }, { gone: "kanban.move.sheet" }] },
  { name: "denied-add-th-light", route: B1, mock: { create: "403" }, posts: 1, expect: "คุณยังไม่มีสิทธิ์เพิ่มการ์ดในบอร์ดนี้", steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { wait: "kanban.board.error" }, { gone: "kanban.board.add" }, { sleep: 300 }] },
  { name: "timeout-move-th-light", route: B1, mock: { move: "hang" }, posts: 2, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { hold: ["kanban.board.card.r1", 450] }, { tap: "kanban.move.column.2" }, { sleep: 28000 }, { wait: "kanban.board.error" }, { sleep: 400 }] },
  { name: "timeout-add-th-light", route: B1, mock: { create: "hang" }, posts: 1, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.board.card.r1" }, { tap: "kanban.board.add" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { wait: "kanban.add.error" }, { sleep: 400 }] },
  { name: "placed-end-th-light", route: B1, mock: { move: "end" }, posts: 1, expect: "วางไว้ท้าย “รอทำ” ให้แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r3", 0, -110] }, { wait: "kanban.board.toast" }, { sleep: 500 }] },
  { name: "dragged-th-light", route: B1, posts: 1, expect: "จัดลำดับการ์ดแล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r1", 0, 220] }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  // จับชิดขอบซ้ายแล้วลากลง 700 ms: ต้องยังอยู่คอลัมน์เดิม (เดิมพลิกไปคอลัมน์ก่อนหน้า)
  { name: "dragged-edge-th-light", route: B1, posts: 1, expect: "จัดลำดับการ์ดแล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r1", 0, 220], atX: 30 }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  { name: "tab-dragged-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, posts: 1, expect: "ย้ายไป “กำลังทำ” แล้ว", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r1", 274, 60] }, { wait: "kanban.board.undo" }, { sleep: 500 }] },
  // เริ่มที่คอลัมน์ท้ายบนจอกว้าง: คอลัมน์ซ้ายต้องไม่ว่าง
  { name: "tab-col3-th-light", route: "/kanban/b/b2?sys=kb1&col=3", tab: true, steps: [{ wait: "kanban.board.card.i1" }, { sleep: 600 }] },
  // จอแคบลงข้ามเกณฑ์แท็บเล็ตระหว่างยกการ์ด: ปุ่มเพิ่มต้องกลับมา และเพิ่มการ์ดได้จริง
  { name: "resize-drag-th-light", route: "/kanban/b/b2?sys=kb1", tab: true, posts: 1, expect: "เพิ่มการ์ดไว้ท้าย", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { drag: ["kanban.board.card.r1", 60, 40], resize: { w: 600, h: 820 } }, { sleep: 800 }, { tap: "kanban.board.add" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { gone: "kanban.add.sheet" }, { sleep: 400 }] },
  // ───── รวมกับสวิตช์ native ของฐาน (?sys · เมนู ⋯ เปิดแบบเว็บ) — ร้านที่มีบอร์ดงานสองใบ ─────
  ...NATIVE,
  // ───── K5a จอการ์ด (ภาพลง ../k5a) ─────
  ...K5.map((x) => ({ k5: true, ...x })),
  // ───── K5b หน้าแรก (ภาพลง ../k5b) ─────
  ...K5B.map((x) => ({ k5: true, k5b: true, ...x })),
  // ───── เซิร์ฟเวอร์รุ่นใหม่ (ภาพลง ../k3) ─────
  ...K3.map((x) => ({ k5: true, k5b: true, k3: true, ...x, name: `k3-${x.name}` })),
  // ───── TABFIX (ภาพลง ../tabfix) ─────
  ...TABFIX.map((x) => ({ k5: true, k5b: !x.route.includes("/b/"), tf: true, ...x, name: `tf-${x.name}` })),
];
// ───────── ค้นหา · เมนู · คลัง · สร้างบอร์ด (K5c) ─────────
const HITS = [
  { ...my("r1", "เติมถังอากาศ 12 ใบ", "b1", "งานร้าน ป่าตอง", "รอทำ", "2024-12-24T18:00:00+07:00"), completedAt: null },
  { ...my("h2", "ส่งถังอากาศตรวจสภาพประจำปี", "b7", "ซ่อมบำรุงเรือ", "กำลังทำ", "2024-12-30T12:00:00+07:00"), completedAt: null },
  { ...my("h3", "สั่งซื้อถังอากาศเพิ่ม 6 ใบ", "b9", "งานร้าน กะตะ", "งานเข้า", null), completedAt: null },
];
const MIXED = [{ ...my("h4", "ล้างถังอากาศหลังทริป", "b1", "งานร้าน ป่าตอง", "รอทำ", "2024-12-21T20:00:00+07:00"), completedAt: null }, ...HITS, { ...my("h5", "นับถังอากาศคงเหลือ", "b1", "งานร้าน ป่าตอง", "เสร็จแล้ว", "2024-12-20T12:00:00+07:00"), completedAt: D("2024-12-20T10:00:00+07:00") }];
const ARCH = () => ({
  cards: [["a1", "ส่งชุดเว็ตสูทไปซ่อม", "2024-12-21", "ธนา"], ["a2", "สั่งซื้อโอริงล็อตเก่า", "2024-12-18", "สมชาย"], ["a3", "ทำป้ายราคาหน้าร้าน", "2024-12-15", "ปุ๊ก"], ["a4", "จองรถรับส่งลูกค้ากลุ่มญี่ปุ่น", "2024-12-12", "ธนา"]].map(([id, title, d, name], i) => ({ id, cardNo: i, title, archivedAt: D(`${d}T10:00:00+07:00`), archivedBy: { userId: "u", name }, columnName: "รอทำ" })),
  columns: [{ id: "k9", name: "รอของเข้า", archivedAt: D("2024-12-10T10:00:00+07:00"), cardCount: 2 }],
});
const TPL = [["dive-shop", "ร้านดำน้ำ/ทัวร์ทางน้ำ"], ["hotel", "โรงแรม/ที่พัก"], ["restaurant", "ร้านอาหาร"], ["clinic", "คลินิก/สถานพยาบาล"], ["retail", "ร้านค้าปลีก"], ["weekly", "งานประจำสัปดาห์ (ใช้ได้ทุกธุรกิจ)"]].map(([key, name], i) => ({ id: `t${i}`, key, name, scope: "PLATFORM", structure: { columns: Array(i > 3 ? 4 : 5).fill({}), cards: Array([3, 2, 2, 2, 3, 4][i]).fill({}), labels: [] } })); // จำนวนจาก scripts/seed-kanban-templates.mts
/** คืน [status, body] · "hang" · null = ให้ตัวจำลองเดิมทำต่อ — รูปคำตอบคัดจาก ops/{misc,boards,columns,watch,cards}.ts */
function k5cApi(m, r, q, raw, spec, st, boardOf, live) {
  const ok = (data, extra) => [200, { data, ...extra }];
  const bad = spec.fail?.[`${m} ${r}`];
  if (bad === "hang" || bad === "off") return bad;
  if (bad) return [bad, { error: bad === 403 ? { code: "scope_missing", message_th: "ไม่มีสิทธิ์ทำรายการนี้" } : { code: "internal", message_th: "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง" } }];
  const body = raw ? JSON.parse(raw) : {};
  const danger = () => (body.confirm === true && body.reason?.length >= 5 ? null : [422, { error: { code: "confirm_required", message_th: "ขาด confirm" } }]);
  let x;
  if (m === "GET" && r === "/search" && spec.failMine && q.assignee === "me") return [500, { error: { code: "internal", message_th: "ทดสอบ" } }];
  if (m === "GET" && r === "/search") { (st.q ??= []).push(q); const l = (spec.hits === "mixed" ? MIXED : HITS).filter((h) => !q.q || h.title.includes(q.q)).filter((h) => !q.boardId || h.boardId === q.boardId).filter((h) => !q.due || (q.due === "today" || q.due === "this_week" ? h.id === "r1" : q.due === "overdue" ? h.id === "h4" : false)); return ok(l, { total: spec.total ?? l.length, nextCursor: null, ...(spec.d ? { truncated: spec.total > l.length } : {}) }); }
  if (m === "GET" && r === "/templates") return ok(TPL);
  if (m === "GET" && r === "/boards" && spec.unstar) return ok(BOARD_LIST.filter((b) => !st.gone?.includes(b.id)).map((b) => ({ ...b, starred: false })));
  if (m === "GET" && r === "/boards" && st.gone) return ok(BOARD_LIST.filter((b) => !st.gone.includes(b.id)));
  if (m === "POST" && r === "/boards") { live.n9 = { id: "n9", name: body.name, unitId: null, cardCount: 0, starred: false, role: "ADMIN", columns: [col("k1", "สัปดาห์นี้", []), col("k2", "กำลังทำ", []), col("k3", "เสร็จ", [], true)] }; return ok({ id: "n9", name: body.name }); }
  if ((x = /^\/boards\/([^/]+)$/.exec(r))) {
    const b = boardOf(x[1]);
    if (spec.nodone) for (const k of b.columns) k.isDoneColumn = false;
    if (m === "GET" && spec.menuCan) return ok({ ...b, viewerCan: { moveCard: true, createCard: true, ...spec.menuCan } });
    if (m === "GET" && spec.nocol) return ok({ ...b, columns: st.made ?? [] });
    if (m === "GET" && spec.watch !== undefined) return ok({ ...b, watching: spec.watch });
    if (m === "PATCH") { b.name = body.name; return ok({ ...b }); }
    if (m === "DELETE") { (st.gone ??= []).push(x[1]); return danger() ?? ok({ ok: true, boardId: x[1], status: "ARCHIVED" }); }
  }
  if ((x = /^\/boards\/([^/]+)\/(star|watch|columns|archive)$/.exec(r))) {
    if (x[2] === "archive") { st.arch ??= spec.arch === "empty" ? { cards: [], columns: [] } : ARCH(); const f = (l, k) => l.filter((y) => !q.q || y[k].includes(q.q)); return ok({ cards: f(st.arch.cards, "title"), columns: f(st.arch.columns, "name") }); }
    if (x[2] === "columns") { const made = { id: "k7", name: body.name, isDoneColumn: false, cards: [] }; if (spec.nocol) st.made = [made]; else boardOf(x[1]).columns.push(made); return ok(made); }
    return ok({ ok: true });
  }
  if ((x = /^\/columns\/([^/]+)(\/\w+)?$/.exec(r))) {
    const b = Object.values(live).find((y) => y.columns.some((k) => k.id === x[1])) ?? Object.values(live)[0];
    const i = b.columns.findIndex((k) => k.id === x[1]);
    if (m === "PATCH") { if (body.name) b.columns[i].name = body.name; if (body.isDoneColumn !== undefined) { b.columns[i].isDoneColumn = body.isDoneColumn; for (const k of b.columns[i].cards) k.completedAt = body.isDoneColumn ? D(NOW) : null; } return ok(b.columns[i]); }
    if (m === "DELETE") { const no = danger(); if (no) return no; [st.col] = b.columns.splice(i, 1); return ok({ ok: true }); }
    if (x[2] === "/restore") { if (st.arch) st.arch.columns = []; if (st.col) b.columns.push(st.col); return ok({ ok: true }); }
    if (x[2] === "/move") { const [k] = b.columns.splice(i, 1); const at = b.columns.findIndex((y) => y.id === (body.beforeColumnId ?? body.afterColumnId)); b.columns.splice(body.beforeColumnId ? at : at + 1, 0, k); return ok({ ok: true, placedAt: "between" }); }
  }
  if ((x = /^\/cards\/([^/]+)\/(duplicate|watch|restore)$/.exec(r))) {
    if (x[2] === "duplicate") return ok({ id: "copy1", title: "สำเนา" });
    if (x[2] === "watch") { st.watching = m === "PUT"; return ok({ ok: true, watching: st.watching }); }
    if (st.arch) { delete st.rich[x[1]]?.archivedCard; const was = st.arch.cards.find((y) => y.id === x[1]); if (was) for (const b of Object.values(live)) b.columns[1].cards.push(card(was.id, "k2", was.title)); st.arch.cards = st.arch.cards.filter((y) => y.id !== x[1]); return ok({ id: x[1], columnId: "k2" }); }
  }
  if (m === "DELETE" && r === "/cards/copy1") return danger() ?? ok({ id: "copy1" });
  return null;
}
/** เซิร์ฟเวอร์ K3d/e — ช่องและคำสั่งใหม่ (รูปคำตอบคัดจาก ops/{boards,cards}.ts ของ session/native-kanban) · null = ให้ตัวจำลองอื่นทำต่อ */
const MENU_CAN = ["moveCard", "createCard", "restoreCard", "createColumn", "renameColumn", "configureColumn", "moveColumn", "archiveColumn", "restoreColumn", "rename", "archive"];
function k3dApi(m, r, raw, spec, st, boardOf, live) {
  const ok = (data, extra) => [200, { data, ...extra }];
  const no = (s, code, th, en = "x") => [s, { error: { code, message_th: th, message_en: en } }];
  const how = spec.fail?.[`${m} ${r}`];
  if (how === "full") return no(409, "state_conflict", "คอลัมน์เต็ม (5/5) — ปิดงานที่ค้างก่อน", "The target column is at its WIP limit.");
  if (how) return null;
  let x;
  if (m === "GET" && r === "/boards") return ok(BOARD_LIST.map((b) => ({ ...b, unitId: UNIT[b.id]?.[0] ?? null, unitName: UNIT[b.id]?.[1] ?? null, openCount: OPEN[b.id][0], overdueCount: OPEN[b.id][1], viewerCan: { createCard: !spec.alone && b.id !== "b8" } })), { viewerCan: { createBoard: spec.createBoard ?? true } });
  if (m === "GET" && r === "/units") return spec.noUnits ? no(403, "scope_missing", "ไม่มีสิทธิ์") : ok([{ id: "u1", name: "สาขาป่าตอง" }, { id: "u2", name: "สาขากะตะ" }]);
  if (m === "GET" && (x = /^\/boards\/([^/]+)$/.exec(r)) && BOARDS[x[1]]) return ok({ ...boardOf(x[1]), starred: spec.starred ?? false, watching: spec.watch ?? false, viewerCan: Object.fromEntries(MENU_CAN.map((k) => [k, !spec.cannot?.includes(k)])) });
  if (m === "POST" && (x = /^\/cards\/([^/]+)\/move-to-board$/.exec(r))) {
    const body = JSON.parse(raw), to = boardOf(body.boardId), from = Object.values(live).find((b) => b.columns.some((c) => c.cards.some((k) => k.id === x[1])));
    const c = from.columns.find((q) => q.cards.some((k) => k.id === x[1])), k = c.cards.find((q) => q.id === x[1]), at = to.columns.find((q) => q.id === body.columnId);
    c.cards = c.cards.filter((q) => q !== k); at.cards.push(k); st.back = () => { at.cards = at.cards.filter((q) => q !== k); c.cards.unshift(k); };
    return ok({ ok: true, cardId: k.id, boardId: to.id, boardName: to.name, columnId: at.id, cardNo: 7, position: "a1", placedAt: "end", completedAt: null, from: { boardId: from.id, columnId: c.id, cardNo: 3 }, createdLabels: [], droppedLabels: [], hiddenFields: [], unseenAssignees: [], activeMirrors: 0, undoToken: "mv1", ...spec.news });
  }
  if (m === "POST" && r === "/undo" && JSON.parse(raw).token === "mv1") { if (spec.undoGone) return no(409, "state_conflict", "เลิกทำไม่ได้แล้ว (อาจใช้ไปแล้วหรือหมดเวลา)"); st.back(); return ok({ ok: true, kind: "card.moveToBoard" }); }
  if (m === "PATCH" && (x = /^\/cards\/([^/]+)\/(assignees|labels)$/.exec(r))) { const b = JSON.parse(raw); st.diff = { added: b.add, removed: b.remove }; }
  return null;
}
const S = "/kanban/search", AR = "/kanban/archive/b1?sys=kb1";
const typed = [{ wait: "kanban.search.input" }, { type: ["kanban.search.input", "ถังอากาศ"] }, { sleep: 900 }];
const bm = [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { tap: "kanban.board.menu" }, { wait: "kanban.board-menu.sheet" }, { sleep: 500 }];
const colMenu = [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { hold: ["kanban.board.tab.1", 700] }, { wait: "kanban.column-menu.rename" }, { sleep: 400 }];
const arch = [{ wait: "kanban.archive.open.a1" }, { sleep: 500 }];
const nb = [{ wait: "kanban.boards.open.b1" }, { sleep: 500 }, { tap: "kanban.boards.create" }, { wait: "kanban.new-board.name" }, { sleep: 500 }];
const K5C = [
  { name: "search-start-th-light", route: S, writes: [], noGet: /^\/search$/, expect: "อยากหางานอะไร", steps: [{ wait: "kanban.search.input" }, { sleep: 500 }] },
  { name: "search-th-light", route: S, expect: "พบ 3 งาน", searches: 2, steps: [...typed, { tap: "kanban.search.mine" }, { sleep: 500 }] },
  { name: "search-th-dark", route: S, dark: true, steps: [...typed, { tap: "kanban.search.mine" }, { sleep: 500 }] },
  { name: "search-en-light", route: S, lang: "en", hits: "mixed", steps: [...typed] },
  { name: "search-mixed-th-light", route: S, hits: "mixed", total: 240, expect: "แสดง 5 จาก 240 งาน", searches: 1, steps: typed },
  { name: "search-week-th-light", route: S, expect: "พบ 1 งาน", searches: 2, steps: [{ wait: "kanban.search.week" }, { tap: "kanban.search.week" }, { sleep: 600 }] },
  { name: "search-none-th-light", route: S, expect: "ไม่พบงานที่ตรงกัน", steps: [{ wait: "kanban.search.input" }, { type: ["kanban.search.input", "zzz"] }, { wait: "kanban.search.empty" }] },
  { name: "search-error-th-light", route: S, fail: { "GET /search": 500 }, steps: [{ wait: "kanban.search.open" }, { tap: "kanban.search.open" }, { wait: "kanban.search.error" }] },
  { name: "search-refilter-failed-th-light", route: S, failMine: true, absent: ["kanban.search.hit.r1"], steps: [...typed, { wait: "kanban.search.hit.r1" }, { tap: "kanban.search.mine" }, { wait: "kanban.search.error" }, { sleep: 400 }] },
  { name: "search-label-th-light", route: S, steps: [{ wait: "kanban.search.label" }, { tap: "kanban.search.label" }, { wait: "kanban.search.label.l1" }, { sleep: 500 }] },
  { name: "search-labelled-th-light", route: S, expect: "ด่วน", searches: 1, steps: [{ wait: "kanban.search.label" }, { tap: "kanban.search.label" }, { tap: "kanban.search.label.l1" }, { sleep: 600 }] },
  { name: "search-person-th-light", route: S, absent: ["kanban.search.person.u1"], steps: [{ wait: "kanban.search.person" }, { tap: "kanban.search.person" }, { wait: "kanban.search.person.u2" }, { sleep: 500 }] },
  { name: "search-open-th-light", route: H, steps: [...home, { tap: "kanban.home.search" }, ...typed, { tap: "kanban.search.hit.r1" }, ...onCard()] },
  { name: "search-back-th-light", route: H, expect: "พบ 3 งาน", steps: [...home, { tap: "kanban.home.search" }, ...typed, { tap: "kanban.search.hit.r1" }, ...onCard(), { tap: "kanban.card.back" }, { gone: "kanban.card.title" }, { sleep: 700 }] },
  { name: "tab-search-th-light", route: S, tab: true, steps: [...typed, { tap: "kanban.search.hit.r1" }, ...onCard()] },
  { name: "tab-search-th-dark", route: S, tab: true, dark: true, steps: typed },
  { name: "boardmenu-th-light", route: B1, unstar: true, writes: [], absent: ["kanban.board-menu.archive"], expect: "ติดดาวบอร์ดนี้", steps: bm },
  { name: "boardmenu-th-dark", route: B1, dark: true, unstar: true, steps: bm },
  { name: "boardmenu-en-light", route: B1, lang: "en", unstar: true, steps: bm },
  { name: "boardmenu-watch-th-light", route: B1, unstar: true, watch: false, writes: ["PUT /boards/b1/watch"], expect: "จะแจ้งเตือนทุกความเคลื่อนไหว", steps: [...bm, { shot: true }, { tap: "kanban.board-menu.watch" }, { outside: true }] },
  { name: "boardmenu-viewer-th-light", route: "/kanban/b/b5?sys=kb1&col=1", absent: ["kanban.board-menu.columns", "kanban.board-menu.rename"], expect: "คลังเก็บ", steps: bm },
  { name: "boardmenu-editor-th-light", route: B1, roles: { b1: "EDITOR" }, absent: ["kanban.board-menu.rename", "kanban.board-menu.archive"], expect: "จัดการคอลัมน์", steps: bm },
  { name: "boardmenu-star-th-light", route: B1, unstar: true, writes: ["PUT /boards/b1/star"], expect: "ติดดาวแล้ว", steps: [...bm, { tap: "kanban.board-menu.star" }, { wait: "kanban.board.toast" }, { sleep: 400 }] },
  { name: "tab-boardmenu-th-light", route: TB, tab: true, steps: bm },
  { name: "columns-th-light", route: B1, steps: [...bm, { tap: "kanban.board-menu.columns" }, { wait: "kanban.board-menu.add" }, { sleep: 400 }] },
  { name: "columnmenu-th-light", route: B1, expect: "คอลัมน์ รอทำ", steps: colMenu },
  { name: "columnmenu-th-dark", route: B1, dark: true, steps: colMenu },
  { name: "columnmenu-empty-th-light", route: "/kanban/b/b3?sys=kb1&col=1", expect: "เก็บคอลัมน์เข้าคลัง", steps: [{ wait: "kanban.board.tab.1" }, { sleep: 900 }, { hold: ["kanban.board.tab.1", 700] }, { wait: "kanban.column-menu.archive" }, { sleep: 400 }] },
  { name: "tab-columnmenu-th-light", route: TB, tab: true, expect: "คอลัมน์ กำลังทำ", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { hold: ["kanban.board.head.2", 500] }, { wait: "kanban.column-menu.rename" }, { sleep: 400 }] },
  { name: "columnmenu-done-th-light", route: B1, writes: ["PATCH /columns/k3"], expect: "งานที่เข้าคอลัมน์นี้ถือว่าเสร็จ", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { hold: ["kanban.board.tab.2", 700] }, { tap: "kanban.column-menu.done" }, { wait: "kanban.board-menu.confirm" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.column-menu.done" }, { sleep: 500 }] },
  { name: "columnmenu-done-ask-th-light", route: B1, writes: [], expect: "การ์ด 3 ใบในคอลัมน์นี้จะนับเป็นงานเสร็จทันที", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { hold: ["kanban.board.tab.2", 700] }, { tap: "kanban.column-menu.done" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }] },
  { name: "columnmenu-done-ask-en-light", route: B1, lang: "en", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { hold: ["kanban.board.tab.2", 700] }, { tap: "kanban.column-menu.done" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }] },
  { name: "columnmenu-done-failed-th-light", route: "/kanban/b/b3?sys=kb1&col=1", fail: { "PATCH /columns/k2": 500 }, writes: ["PATCH /columns/k2"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [{ wait: "kanban.board.tab.1" }, { sleep: 900 }, { hold: ["kanban.board.tab.1", 700] }, { tap: "kanban.column-menu.done" }, { wait: "kanban.board-menu.error" }, { sleep: 400 }] },
  { name: "columnmenu-done-failed-th-dark", route: "/kanban/b/b3?sys=kb1&col=1", dark: true, fail: { "PATCH /columns/k2": 500 }, steps: [{ wait: "kanban.board.tab.1" }, { sleep: 900 }, { hold: ["kanban.board.tab.1", 700] }, { tap: "kanban.column-menu.done" }, { wait: "kanban.board-menu.error" }, { sleep: 400 }] },
  { name: "columnmenu-done-offline-th-light", route: B1, fail: { "PATCH /columns/k3": "off" }, writes: ["PATCH /columns/k3", "PATCH /columns/k3"], expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { hold: ["kanban.board.tab.2", 700] }, { tap: "kanban.column-menu.done" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.board-menu.error" }, { sleep: 400 }] },
  { name: "boardmenu-watch-failed-th-light", route: B1, unstar: true, watch: false, fail: { "PUT /boards/b1/watch": 500 }, expect: "ทดสอบ: ระบบขัดข้อง", steps: [...bm, { tap: "kanban.board-menu.watch" }, { wait: "kanban.board-menu.error" }, { sleep: 400 }] },
  { name: "columnmenu-undone-th-light", route: B1, writes: ["PATCH /columns/k4"], expect: "ไม่นับว่าเสร็จแล้ว", steps: [...bm, { tap: "kanban.board-menu.columns" }, { tap: "kanban.board-menu.column.3" }, { tap: "kanban.column-menu.done" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }, { shot: true }, { tap: "kanban.board-menu.confirm" }, { sleep: 400 }, { outside: true }] },
  { name: "columnmenu-done-denied-th-light", route: B1, fail: { "PATCH /columns/k3": 403 }, absent: ["kanban.column-menu.done", "kanban.board-menu.sheet"], expect: "คุณยังไม่มีสิทธิ์จัดการคอลัมน์", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { hold: ["kanban.board.tab.2", 700] }, { tap: "kanban.column-menu.done" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.board-menu.error" }, { sleep: 300 }, { shot: true }, { outside: true }, { wait: "kanban.board.error" }, { sleep: 300 }] },
  { name: "columnmenu-en-light", route: B1, lang: "en", steps: colMenu },
  { name: "boardmenu-can-th-light", route: B1, unstar: true, menuCan: { rename: false, createColumn: false, renameColumn: false, moveColumn: false, archiveColumn: false }, absent: ["kanban.board-menu.rename", "kanban.board-menu.columns"], expect: "คลังเก็บ", steps: bm },
  { name: "card-no-done-column-th-light", route: B1, nodone: true, writes: [], expect: "ยังไม่มีคอลัมน์งานเสร็จ", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { tap: "kanban.board.card.r1" }, ...onCard(), { tap: "kanban.card.done" }, { wait: "kanban.card.error" }, { sleep: 400 }] },
  { name: "column-moved-th-light", route: B1, writes: ["POST /columns/k2/move"], steps: [...colMenu, { tap: "kanban.column-menu.right" }, { sleep: 900 }] },
  { name: "column-renamed-th-light", route: B1, writes: ["PATCH /columns/k2"], expect: "เปลี่ยนชื่อแล้ว", steps: [...colMenu, { tap: "kanban.column-menu.rename" }, { fill: ["kanban.board-menu.name", "ต้องทำ"] }, { shot: true }, { tap: "kanban.board-menu.save" }, { gone: "kanban.board-menu.sheet" }, { sleep: 400 }] },
  { name: "column-added-th-light", route: B1, writes: ["POST /boards/b1/columns"], expect: "เพิ่มคอลัมน์ “รอตรวจ” แล้ว", steps: [...colMenu, { tap: "kanban.column-menu.add" }, { type: ["kanban.board-menu.name", "รอตรวจ"] }, { tap: "kanban.board-menu.save" }, { gone: "kanban.board-menu.sheet" }, { sleep: 700 }] },
  { name: "column-gone-th-light", route: "/kanban/b/b3?sys=kb1&col=1", writes: ["DELETE /columns/k2", "POST /columns/k2/restore", "POST /columns/k2/move"], expect: "เอาคอลัมน์กลับมาแล้ว", steps: [{ wait: "kanban.board.tab.1" }, { sleep: 900 }, { hold: ["kanban.board.tab.1", 700] }, { tap: "kanban.column-menu.archive" }, { wait: "kanban.board.undo" }, { sleep: 400 }, { shot: true }, { tap: "kanban.board.undo" }, { sleep: 700 }] },
  { name: "column-first-th-light", route: B1, nocol: true, steps: [{ wait: "kanban.board.first-column" }, { sleep: 400 }] },
  { name: "column-first-added-th-light", route: B1, nocol: true, writes: ["POST /boards/b1/columns"], steps: [{ tap: "kanban.board.first-column" }, { type: ["kanban.board-menu.name", "รอทำ"] }, { tap: "kanban.board-menu.save" }, { gone: "kanban.board-menu.sheet" }, { sleep: 700 }] },
  { name: "board-rename-failed-th-light", route: B1, fail: { "PATCH /boards/b1": 500 }, value: ["kanban.board-menu.name", "งานร้านใหม่"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...bm, { tap: "kanban.board-menu.settings" }, { tap: "kanban.settings.about" }, { tap: "kanban.settings.name" }, { fill: ["kanban.board-menu.name", "งานร้านใหม่"] }, { tap: "kanban.board-menu.save" }, { wait: "kanban.board-menu.error" }, { sleep: 300 }] },
  { name: "board-rename-denied-th-light", route: B1, fail: { "PATCH /boards/b1": 403 }, absent: ["kanban.board-menu.name"], expect: "คุณยังไม่มีสิทธิ์เปลี่ยนชื่อบอร์ดนี้", steps: [...bm, { tap: "kanban.board-menu.settings" }, { tap: "kanban.settings.about" }, { tap: "kanban.settings.name" }, { fill: ["kanban.board-menu.name", "งานร้านใหม่"] }, { tap: "kanban.board-menu.save" }, { sleep: 700 }, { sleep: 300 }] },
  { name: "cardmenu-viewer-th-light", route: "/kanban/c/v1?sys=kb1", absent: ["kanban.menu.move", "kanban.menu.copy", "kanban.menu.archive"], expect: "ติดตามการ์ดนี้", steps: sheet("kanban.card.menu", "kanban.menu.sheet") },
  { name: "card-watched-th-light", route: C1, writes: ["PUT /cards/r1/watch"], expect: "ติดตามแล้ว", steps: [...sheet("kanban.card.menu", "kanban.menu.sheet"), { tap: "kanban.menu.watch" }, { wait: "kanban.card.toast" }, { sleep: 300 }] },
  { name: "card-copied-th-light", route: C1, writes: ["POST /cards/r1/duplicate", "DELETE /cards/copy1"], expect: "เก็บสำเนาเข้าคลังแล้ว", steps: [...sheet("kanban.card.menu", "kanban.menu.sheet"), { tap: "kanban.menu.copy" }, { wait: "kanban.card.undo" }, { sleep: 300 }, { shot: true }, { tap: "kanban.card.undo" }, { sleep: 500 }] },
  { name: "card-menu-step-th-light", route: C1, writes: [], steps: [...sheet("kanban.card.menu", "kanban.menu.sheet"), { tap: "kanban.menu.step" }, { wait: "kanban.card.step-input" }, { sleep: 400 }] },
  { name: "archive-th-light", route: AR, writes: [], steps: arch },
  { name: "archive-th-dark", route: AR, dark: true, steps: arch },
  { name: "archive-en-light", route: AR, lang: "en", steps: arch },
  { name: "archive-from-menu-th-light", route: B1, steps: [...bm, { tap: "kanban.board-menu.archived" }, ...arch] },
  { name: "archive-columns-th-light", route: AR, expect: "2 การ์ด", steps: [...arch, { tap: "kanban.archive.tab.columns" }, { sleep: 400 }] },
  { name: "archive-find-th-light", route: AR, absent: ["kanban.archive.open.a2"], expect: "ทำป้ายราคาหน้าร้าน", steps: [...arch, { type: ["kanban.archive.find", "ป้าย"] }, { sleep: 1000 }] },
  { name: "archive-restored-th-light", route: AR, writes: ["POST /cards/a1/restore"], absent: ["kanban.archive.open.a1"], expect: "กู้คืนแล้ว ไว้ท้าย “รอทำ”", steps: [...arch, { tap: "kanban.archive.restore.a1" }, { wait: "kanban.archive.toast" }, { sleep: 400 }] },
  { name: "archive-restored-many-th-light", route: AR, writes: ["POST /cards/a1/restore", "POST /cards/a2/restore", "POST /cards/a3/restore"], absent: ["kanban.archive.open.a1", "kanban.archive.open.a2", "kanban.archive.open.a3"], expect: "การ์ด 1", steps: [...arch, { all: ["kanban.archive.restore.a1", "kanban.archive.restore.a2", "kanban.archive.restore.a3"] }, { wait: "kanban.archive.toast" }, { sleep: 600 }] },
  { name: "tab-archive-restored-th-light", route: AR, tab: true, writes: ["POST /cards/a1/restore"], absent: ["kanban.archive.open.a1", "kanban.card.undo"], archCard: true, steps: [...arch, { tap: "kanban.archive.open.a1" }, ...onCard(), { see: "การ์ดนี้อยู่ในคลัง" }, { tap: "kanban.card.undo" }, { wait: "kanban.card.comment" }, { sleep: 700 }] },
  { name: "archive-restore-failed-th-light", route: AR, fail: { "POST /cards/a1/restore": 500 }, expect: "ทดสอบ: ระบบขัดข้อง", steps: [...arch, { tap: "kanban.archive.restore.a1" }, { wait: "kanban.archive.error" }, { wait: "kanban.archive.open.a1" }, { sleep: 400 }] },
  { name: "archive-column-back-th-light", route: AR, writes: ["POST /columns/k9/restore"], expect: "กู้คืนคอลัมน์แล้ว", steps: [...arch, { tap: "kanban.archive.tab.columns" }, { tap: "kanban.archive.restore.k9" }, { sleep: 600 }] },
  { name: "archive-viewer-th-light", route: AR, roles: { b1: "VIEWER" }, absent: ["kanban.archive.restore.a1"], steps: arch },
  { name: "archive-empty-th-light", route: AR, arch: "empty", steps: [{ wait: "kanban.archive.empty" }, { sleep: 400 }] },
  { name: "archive-load-error-th-light", route: AR, fail: { "GET /boards/b1/archive": 500 }, steps: [{ wait: "kanban.archive.error" }, { sleep: 400 }] },
  { name: "tab-archive-th-light", route: AR, tab: true, steps: arch },
  { name: "newboard-cta-th-light", route: `${H}?tab=boards`, steps: [{ wait: "kanban.boards.create" }, { sleep: 700 }] },
  { name: "newboard-staff-th-light", route: `${H}?tab=boards`, role: "STAFF", absent: ["kanban.boards.create"], steps: [{ wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "newboard-th-light", route: `${H}?tab=boards`, expect: "งานตัวอย่าง 4 ใบ", steps: [...nb, { type: ["kanban.new-board.name", "งานเปิดสาขาราไวย์"] }, { sleep: 400 }] },
  { name: "newboard-th-dark", route: `${H}?tab=boards`, dark: true, steps: nb },
  { name: "newboard-sees-th-light", route: `${H}?tab=boards`, steps: [...nb, { tap: "kanban.new-board.sees" }, { wait: "kanban.new-board.sees.TENANT" }, { sleep: 300 }] },
  { name: "newboard-template-th-light", route: `${H}?tab=boards`, expect: "4 คอลัมน์ · งานตัวอย่าง 4 ใบ", steps: [...nb, { tap: "kanban.new-board.template" }, { wait: "kanban.new-board.template.0" }, { sleep: 300 }] },
  { name: "newboard-manager-th-light", route: `${H}?tab=boards`, role: "MANAGER", absent: ["kanban.new-board.template.blank"], steps: [...nb, { tap: "kanban.new-board.template" }, { wait: "kanban.new-board.template.0" }, { sleep: 300 }] },
  { name: "newboard-made-th-light", route: `${H}?tab=boards`, writes: ["POST /boards"], body: { name: "งานเปิดสาขาราไวย์", visibility: "TENANT", template: "t5" }, expect: "งานเปิดสาขาราไวย์", steps: [...nb, { type: ["kanban.new-board.name", "งานเปิดสาขาราไวย์"] }, { tap: "kanban.new-board.sees" }, { tap: "kanban.new-board.sees.TENANT" }, { tap: "kanban.new-board.save" }, { wait: "kanban.board.menu" }, { sleep: 800 }] },
  { name: "newboard-failed-th-light", route: `${H}?tab=boards`, fail: { "POST /boards": 500 }, value: ["kanban.new-board.name", "งานใหม่"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...nb, { type: ["kanban.new-board.name", "งานใหม่"] }, { tap: "kanban.new-board.save" }, { wait: "kanban.new-board.error" }, { sleep: 300 }] },
  { name: "tab-newboard-th-light", route: `${H}?tab=boards`, tab: true, steps: nb },
];
SHOTS.push(...K5C.map((x) => ({ k5: true, k5b: true, k5c: true, ...x })));
// ───────── K5d: จอ K5c บนแท็บเล็ตแนวใหม่ + คำสั่ง K3d (ภาพลง ../k5d) ─────────
const hitsOf = [{ wait: "kanban.search.input" }, { type: ["kanban.search.input", "ถังอากาศ"] }, { wait: "kanban.search.hit.r1" }, { sleep: 500 }];
const tapHit = [...hitsOf, { tap: "kanban.search.hit.r1" }, ...onCard()];
const tapArch = [...arch, { tap: "kanban.archive.open.a1" }, ...onCard()];
const toBoards = [...sheet("kanban.card.menu", "kanban.menu.sheet"), { tap: "kanban.menu.board" }, { wait: "kanban.to-board.b6" }, { sleep: 400 }];
const toCols = [...toBoards, { tap: "kanban.to-board.b6" }, { wait: "kanban.to-column.1" }, { sleep: 400 }];
const moved = [...toCols, { tap: "kanban.to-column.0" }, { gone: "kanban.to-board.sheet" }, { wait: "kanban.card.undo" }, { sleep: 700 }];
const NEWS = { unseenAssignees: [{ userId: "u2", name: "สมชาย" }], droppedLabels: ["ด่วน"], hiddenFields: ["ขนาดถัง"], activeMirrors: 1 };
const MV = "POST /cards/r1/move-to-board";
const BT = `${H}?tab=boards`;
const K5D = [
  // ── ก. แท็บเล็ต: ไม่แบ่งสองคอลัมน์ · แผงเลื่อนจากขวา · ปุ่ม + กลม ──
  { name: "tab-search-start-th-light", route: S, tab: true, absent: NOPANEL, steps: [{ wait: "kanban.search.start" }, { sleep: 500 }] },
  ...both("tab-search", { route: S, tab: true, absent: NOPANEL, steps: hitsOf }),
  { name: "tab-search-en-light", route: S, tab: true, lang: "en", absent: NOPANEL, steps: hitsOf },
  ...both("tab-search-card", { route: S, tab: true, still: ["kanban.search.hit.r1"], steps: tapHit }),
  { name: "tab-search-slide-th-light", route: S, tab: true, steps: [...hitsOf, { frames: ["kanban.search.hit.r1", "in"] }, { sleep: 900 }] },
  { name: "tab-search-closed-th-light", route: S, tab: true, absent: NOPANEL, steps: [...tapHit, { tap: "kanban.card.back" }, { gone: "kanban.panel" }, { sleep: 600 }] },
  { name: "tab-search-error-th-light", route: S, tab: true, fail: { "GET /search": 500 }, steps: [{ wait: "kanban.search.open" }, { tap: "kanban.search.open" }, { wait: "kanban.search.error" }] },
  { name: "port-search-th-light", route: S, size: PT, absent: NOPANEL, steps: hitsOf },
  { name: "port-search-card-th-light", route: S, size: PT, still: ["kanban.search.hit.r1"], steps: tapHit },
  { name: "narrow-search-card-th-light", route: S, tab: true, absent: ["kanban.panel"], flush: "kanban.search.mine", flushAt: 28, steps: [...tapHit, { view: { w: 600, h: 820 } }, { sleep: 1200 }] },
  ...both("tab-archive", { route: AR, tab: true, absent: NOPANEL, steps: arch }),
  ...both("tab-archive-card", { route: AR, tab: true, archCard: true, still: ["kanban.archive.open.a1"], steps: tapArch }),
  { name: "tab-archive-restored-th-light", route: AR, tab: true, archCard: true, writes: ["POST /cards/a1/restore"], absent: ["kanban.archive.open.a1", "kanban.card.undo"], steps: [...tapArch, { tap: "kanban.card.undo" }, { wait: "kanban.card.comment" }, { sleep: 700 }] }, // "กู้คืน" ของแถวอยู่ใต้แผง (K7j) ⇒ กู้จากแถบในแผง
  { name: "tab-archive-restored-row-th-light", route: AR, tab: true, archCard: true, writes: ["POST /cards/a1/restore"], absent: ["kanban.archive.open.a1", ...NOPANEL], steps: [...tapArch, { tap: "kanban.card.back" }, { gone: "kanban.panel" }, { tap: "kanban.archive.restore.a1" }, { wait: "kanban.archive.toast" }, { sleep: 700 }] },
  { name: "port-archive-card-th-light", route: AR, size: PT, archCard: true, still: ["kanban.archive.open.a1"], steps: tapArch },
  { name: "port-archive-th-dark", route: AR, size: PT, dark: true, absent: NOPANEL, steps: arch },
  ...both("tab-boards", { route: BT, tab: true, absent: ["kanban.home.add", ...NOPANEL], sized: { "kanban.boards.create": 54 }, steps: onBoards }),
  { name: "tab-newboard-th-light", route: BT, tab: true, absent: ["kanban.boards.create"], steps: nb },
  { name: "port-boards-th-light", route: BT, size: PT, sized: { "kanban.boards.create": 54 }, steps: onBoards },
  ...both("boards", { route: BT, sized: { "kanban.boards.create": 54 }, steps: onBoards }),
  { name: "tab-boardmenu-th-light", route: TB, tab: true, absent: ["kanban.board.add"], expect: "เปิดแบบเว็บ", steps: bm },
  // ── ข. ย้ายไปบอร์ดอื่น ──
  ...both("menu", { d: true, route: C1, expect: "ย้ายไปบอร์ดอื่น", steps: sheet("kanban.card.menu", "kanban.menu.sheet") }),
  { name: "menu-old-th-light", k3: true, d: false, route: C1, absent: ["kanban.menu.board"], steps: sheet("kanban.card.menu", "kanban.menu.sheet") },
  { name: "menu-mirror-th-light", d: true, rich: { mirror: true }, route: C1, absent: ["kanban.menu.board"], steps: sheet("kanban.card.menu", "kanban.menu.sheet") },
  { name: "move-other-th-light", d: true, route: C1, steps: [...sheet("kanban.card.column", "kanban.move.sheet"), { wait: "kanban.move.other" }] },
  { name: "to-board-th-light", d: true, route: C1, absent: ["kanban.to-board.b1", "kanban.to-board.b8"], steps: toBoards },
  { name: "to-board-none-th-light", d: true, alone: true, route: C1, expect: "ยังไม่มีบอร์ดอื่น", steps: [...sheet("kanban.card.menu", "kanban.menu.sheet"), { tap: "kanban.menu.board" }, { wait: "kanban.to-board.none" }, { sleep: 400 }] },
  ...both("to-column", { d: true, route: C1, writes: [], expect: "คนที่ไม่ได้อยู่ในบอร์ด “งานขาย” จะไม่เห็นการ์ดอีก", steps: toCols }),
  { name: "to-column-en-light", d: true, lang: "en", route: C1, steps: toCols },
  { name: "moved-th-light", d: true, route: C1, writes: [MV], body: { boardId: "b6", columnId: "s1" }, expect: "ย้ายไปบอร์ด “งานขาย” แล้ว", steps: moved },
  ...both("moved-news", { d: true, news: NEWS, route: C1, expect: "สมชาย จะเปิดงานนี้ไม่ได้แล้ว", steps: moved }),
  { name: "moved-news-en-light", d: true, lang: "en", news: NEWS, route: C1, steps: moved },
  { name: "moved-undone-th-light", d: true, route: C1, writes: [MV, "POST /undo"], expect: "งานร้าน ป่าตอง", steps: [...moved, { tap: "kanban.card.undo" }, { wait: "kanban.card.toast" }, { sleep: 900 }] },
  { name: "moved-undo-gone-th-light", d: true, undoGone: true, route: C1, writes: [MV, "POST /undo"], expect: "เลิกทำไม่ได้แล้ว", steps: [...moved, { tap: "kanban.card.undo" }, { wait: "kanban.card.error" }, { sleep: 700 }] },
  { name: "move-full-th-light", d: true, fail: { [MV]: "full" }, route: C1, writes: [MV], expect: "คอลัมน์เต็ม (5/5)", steps: [...toCols, { tap: "kanban.to-column.1" }, { wait: "kanban.to-column.error" }, { sleep: 400 }] },
  { name: "move-offline-th-light", d: true, fail: { [MV]: "off" }, route: C1, writes: [MV, MV], expect: "เชื่อมต่อไม่ได้", steps: [...toCols, { tap: "kanban.to-column.1" }, { wait: "kanban.to-column.error" }, { sleep: 400 }] },
  { name: "move-denied-th-light", d: true, fail: { [MV]: 403 }, route: C1, absent: ["kanban.to-board.sheet"], expect: "คุณยังไม่มีสิทธิ์ย้ายการ์ดนี้ไปบอร์ดอื่น", steps: [...toCols, { tap: "kanban.to-column.1" }, { wait: "kanban.card.error" }, { sleep: 400 }] },
  { name: "tab-to-column-th-light", d: true, route: TB, tab: true, steps: [...tapCard("r1"), { tap: "kanban.card.menu" }, { tap: "kanban.menu.board" }, { tap: "kanban.to-board.b6" }, { wait: "kanban.to-column.1" }, { sleep: 400 }] },
  { name: "tab-moved-th-light", d: true, news: NEWS, route: TB, tab: true, absent: ["kanban.board.card.r1"], writes: [MV], expect: "ลูกค้าใหม่", steps: [...tapCard("r1"), { tap: "kanban.card.menu" }, { tap: "kanban.menu.board" }, { tap: "kanban.to-board.b6" }, { tap: "kanban.to-column.0" }, { wait: "kanban.card.undo" }, { sleep: 1200 }] },
  { name: "port-moved-th-light", d: true, news: NEWS, route: TB, size: PT, steps: [...tapCard("r1"), { tap: "kanban.card.menu" }, { tap: "kanban.menu.board" }, { tap: "kanban.to-board.b6" }, { tap: "kanban.to-column.0" }, { wait: "kanban.card.undo" }, { sleep: 1200 }] },
  // ── เมนูบอร์ด · สร้างบอร์ด · ค้นหา · ย้อนคน/ป้าย ──
  ...both("boardmenu", { d: true, starred: true, watch: false, route: B1, noGet: /^\/boards$/, expect: "เอาดาวออก", steps: [...bm, { wait: "kanban.board-menu.watch" }] }),
  { name: "boardmenu-cannot-th-light", d: true, cannot: ["rename", "createColumn", "renameColumn", "configureColumn", "moveColumn", "archiveColumn", "restoreColumn"], route: B1, absent: ["kanban.board-menu.columns", "kanban.board-menu.rename"], steps: bm },
  { name: "columnmenu-cannot-th-light", d: true, cannot: ["configureColumn"], route: B1, absent: ["kanban.column-menu.done"], steps: colMenu },
  ...both("newboard", { d: true, route: BT, expect: "ทั้งกิจการ", steps: [...nb, { type: ["kanban.new-board.name", "งานเปิดสาขาราไวย์"] }, { wait: "kanban.new-board.unit" }, { sleep: 400 }] }),
  { name: "newboard-unit-th-light", d: true, route: BT, steps: [...nb, { tap: "kanban.new-board.unit" }, { wait: "kanban.new-board.unit.u1" }, { sleep: 300 }] },
  { name: "newboard-made-th-light", d: true, route: BT, writes: ["POST /boards"], body: { name: "งานใหม่", visibility: "PRIVATE", template: "t5", unitId: "u2" }, steps: [...nb, { type: ["kanban.new-board.name", "งานใหม่"] }, { tap: "kanban.new-board.unit" }, { tap: "kanban.new-board.unit.u2" }, { shot: true }, { tap: "kanban.new-board.save" }, { wait: "kanban.board.menu" }, { sleep: 500 }] },
  { name: "newboard-staff-th-light", d: true, role: "STAFF", noUnits: true, route: BT, absent: ["kanban.new-board.unit"], steps: [...nb, { tap: "kanban.new-board.template" }, { wait: "kanban.new-board.template.blank" }, { tap: "kanban.sheet.back" }, { sleep: 400 }] },
  { name: "newboard-cannot-th-light", d: true, role: "MANAGER", createBoard: false, route: BT, absent: ["kanban.boards.create"], steps: onBoards },
  { name: "tab-newboard-unit-th-light", d: true, route: BT, tab: true, steps: [...nb, { wait: "kanban.new-board.unit" }] },
  { name: "search-board-th-light", d: true, route: B1, searches: 1, expect: "พบ 1 งาน", absent: ["kanban.search.hit.h2"], steps: [...onBoard, { tap: "kanban.board.search" }, ...hitsOf] },
  { name: "search-board-off-th-light", d: true, route: B1, searches: 2, expect: "พบ 3 งาน", steps: [...onBoard, { tap: "kanban.board.search" }, ...hitsOf, { tap: "kanban.search.board" }, { wait: "kanban.search.hit.h2" }, { sleep: 400 }] },
  { name: "tab-search-board-th-light", d: true, route: TB, tab: true, steps: [...onBoard, { tap: "kanban.board.search" }, { wait: "kanban.search.board" }, { sleep: 600 }] },
  { name: "search-week-th-light", d: true, route: BT, searches: 1, expect: "พบ 1 งาน", steps: [...onBoards, { tap: "kanban.home.search" }, { tap: "kanban.search.week" }, { sleep: 700 }] },
  { name: "search-more-th-light", d: true, total: 240, route: BT, expect: "แสดง 3 จาก 240 งาน", steps: [...onBoards, { tap: "kanban.home.search" }, ...hitsOf] },
  { name: "people-undo-th-light", d: true, route: C1, writes: ["PATCH /cards/r1/assignees", "PATCH /cards/r1/assignees"], body: { add: [], remove: ["u3"] }, expect: "เอากลับมาแล้ว", steps: [...sheet("kanban.card.people", "kanban.people.pick.u5"), { tap: "kanban.people.pick.u3" }, { tap: "kanban.people.save" }, { wait: "kanban.card.undo" }, { sleep: 400 }, { shot: true }, { tap: "kanban.card.undo" }, { sleep: 800 }] },
  { name: "labels-undo-th-light", d: true, route: C1, writes: ["PATCH /cards/r1/labels", "PATCH /cards/r1/labels"], body: { add: ["l1"], remove: ["l2"] }, steps: [...sheet("kanban.card.labels", "kanban.labels.sheet"), { tap: "kanban.labels.pick.l2" }, { tap: "kanban.labels.pick.l1" }, { tap: "kanban.labels.save" }, { wait: "kanban.card.undo" }, { sleep: 400 }, { shot: true }, { tap: "kanban.card.undo" }, { sleep: 800 }] },
];
SHOTS.push(...K5D.map((x) => ({ k5: true, k5b: true, k5c: true, k5d: true, ...(x.d ? { k3: true } : {}), ...x, name: `d-${x.name}` })));
// ───────── K6a: รายการของบอร์ด · สรุป · ภาพรวมทุกบอร์ด ─────────
BOARDS.b12 = () => ({ ...BOARDS.b1(), id: "b12", name: "งานซ่อมทั้งร้าน", columns: [col("k2", "รอทำ", Array.from({ length: 317 }, (_, i) => card(`z${i}`, "k2", `${["เปลี่ยนวาล์วถัง", "ซ่อมไฟใต้น้ำ", "เช็กเข็มขัดตะกั่ว"][i % 3]} เบอร์ ${i + 1}`, { ...(i % 4 ? {} : { due: `2024-12-${String(18 + (i % 13)).padStart(2, "0")}T18:00:00+07:00` }), u: ["u1", "u2", "u3"][i % 3] }))), col("k4", "เสร็จแล้ว", DONE(12), true)] });
BOARDS.b13 = () => ({ ...BOARDS.b1(), id: "b13", name: "งานเปิดสาขา", columns: [col("k2", "รอทำ", []), col("k4", "เสร็จแล้ว", DONE(2), true)] });
// ตรงกับภาพแบบ ListView/ListSelect: รอทำ 6 · กำลังทำ 3
BOARDS.b14 = () => ({ ...BOARDS.b1(), id: "b14", columns: BOARDS.b1().columns.slice(1) });
// ตัวเลขเท่าภาพแบบ Summary: 14 · 2 · 9 · 3 · สัปดาห์ 6/11/8/9
BOARDS.b15 = (role = "ADMIN") => { const b = BOARDS.b1(role); b.columns[0].cards.slice(0, 3).forEach((k) => (k.assigneeUserId = null)); b.columns[0].cards[4].dueAt = D("2024-12-23T08:00:00+07:00"); b.columns[3].cards = [["2024-12-04", 6], ["2024-12-10", 11], ["2024-12-18", 8], ["2024-12-23", 9]].flatMap(([day, n], w) => Array.from({ length: n }, (_, i) => card(`w${w}-${i}`, "k4", "งานที่เสร็จ", { done: `${day}T10:00:00+07:00`, u: "u1" }))); return { ...b, id: "b15" }; };
const ov = (id, title, boardId, boardName, who, due) => ({ id, cardNo: 1, title, columnId: "k2", columnName: "รอทำ", assignees: who ? [{ userId: who[0], name: who[1] }] : [], dueAt: due ? D(due) : null, completedAt: null, labels: [], boardId, boardName, boardColor: "SLATE" });
const OV = [
  ov("r2", "ต่อทะเบียนเรือ Sea Fox", "b1", "งานร้าน ป่าตอง", ["u2", "สมชาย"], "2024-12-21T20:00:00+07:00"),
  ov("o2", "เปลี่ยนน้ำมันเครื่องเรือ", "b7", "ซ่อมบำรุงเรือ", ["u2", "สมชาย"], "2024-12-23T08:00:00+07:00"),
  ov("o3", "ส่งใบเสนอราคากลุ่มบริษัท", "b6", "งานขาย", ["u1", "ธนา"], "2024-12-23T08:30:00+07:00"),
  ov("r1", "เติมถังอากาศ 12 ใบ", "b1", "งานร้าน ป่าตอง", ["u1", "ธนา"], "2024-12-24T18:00:00+07:00"),
  ov("o5", "โพสต์โปรปีใหม่", "b9", "การตลาด", ["u3", "ปุ๊ก"], "2024-12-24T23:59:00+07:00"),
  ov("o6", "โทรยืนยันกลุ่มวันเสาร์", "b6", "งานขาย", null, "2024-12-24T23:59:00+07:00"),
  ov("d1", "ตอบลูกค้าเรื่องคอร์ส", "b1", "งานร้าน ป่าตอง", ["u1", "ธนา"], "2024-12-24T23:59:00+07:00"),
];
/** เซิร์ฟเวอร์ K3f (K6b): คำสั่งชุดข้ามใบได้ · ครบเวลา (budget ใบ) = remaining · รหัสย้อน · summary เต็ม
 *  mirrors/room/changed = ใบสะท้อน · ที่ว่างของคอลัมน์ปลายทาง · ใบที่มีคนแก้ต่อก่อนย้อน */
function k6bSets(m, r, body, spec, st, boardOf, live, find) {
  const ok = (data) => [200, { data }]; const mirror = (id) => !!spec.mirrors?.includes(id); if (spec.blind && st.undid && m === "GET") return spec.blind;
  const keep = (ids) => { const t = `T${Object.keys((st.tok ??= {})).length + 1}`; const b = find(ids[0]).b; st.tok[t] = { b, ids, was: ids.map((id) => { const f = find(id); return { id, col: f.cl, next: f.cl.cards.slice(f.i + 1).map((k) => k.id), card: structuredClone(f.cl.cards[f.i]) }; }) }; return t; };
  let x;
  if (m === "GET" && (x = /^\/boards\/([^/]+)$/.exec(r)) && BOARDS[x[1]]) { const b = boardOf(x[1]); return ok({ ...b, starred: false, watching: false, viewerCan: Object.fromEntries([...MENU_CAN, "bulkUpdate", "bulkArchive"].map((k) => [k, !spec.cannot?.includes(k)])), columns: b.columns.map((c) => ({ ...c, cards: c.cards.map((k) => ({ ...k, isMirror: mirror(k.id) })) })) }); }
  if (m === "GET" && (x = /^\/boards\/([^/]+)\/summary$/.exec(r))) { const { columns } = boardOf(x[1]); const open = columns.flatMap((c) => c.cards.filter((k) => !k.completedAt)); return ok({ openCount: open.length, overdueCount: open.filter((k) => k.dueAt && Date.parse(k.dueAt) < Date.parse(NOW)).length, unassignedOpenCount: open.filter((k) => !k.assigneeUserId).length, columns: columns.map((c) => ({ id: c.id, name: c.name, isDoneColumn: c.isDoneColumn, cardCount: c.cards.length, openCount: c.cards.filter((k) => !k.completedAt).length })), throughput: ["2024-11-04", "2024-11-11", "2024-11-18", "2024-11-25", "2024-12-02", "2024-12-09", "2024-12-16", "2024-12-23"].map((weekStart, i) => ({ weekStart, created: 0, completed: [1, 1, 1, 1, 6, 11, 12, 9][i] })) }); }
  if (m === "POST" && (x = /^\/boards\/[^/]+\/cards\/bulk(-archive)?$/.exec(r))) {
    if (body.skipProblems !== true) return [422, { error: { code: "validation", message_th: "ข้อสอบ: ต้องส่ง skipProblems" } }];
    const skipped = []; let ids = body.cardIds.filter((id) => { const no = mirror(id) && (body.addLabelIds || body.addAssigneeUserIds); if (no) skipped.push({ id, reason: "การ์ดสะท้อน — แก้ผู้รับผิดชอบหรือป้ายได้ที่ต้นฉบับ" }); return !no; });
    if (body.toColumnId && spec.room !== undefined) for (const id of ids.splice(spec.room)) skipped.push({ id, reason: "คอลัมน์ปลายทางเต็มเพดานงาน" });
    const remaining = spec.budget ? ids.splice(spec.budget) : []; const undoToken = ids.length ? keep(ids) : null;
    if (spec.unknown && (st.lots = (st.lots ?? 0) + 1) % 2 && st.lots < 4) { st.unknown = true; ids = ids.slice(0, spec.unknown === true ? 1 : spec.unknown); } else st.unknown = false;
    for (const id of ids) { const f = find(id); if (x[1]) { (st.arch ??= {})[id] = [f.cl, f.cl.cards.splice(f.i, 1)[0]]; continue; } const k = f.cl.cards[f.i]; if (body.toColumnId) { f.cl.cards.splice(f.i, 1); const to = f.b.columns.find((c) => c.id === body.toColumnId); to.cards.push({ ...k, completedAt: to.isDoneColumn ? (k.completedAt ?? D(NOW)) : null }); } if ("dueAt" in body) k.dueAt = body.dueAt; if (body.addLabelIds) k.labels = [...new Set([...k.labels, ...LABELS.filter((l) => body.addLabelIds.includes(l.id)).map((l) => l.name)])]; if (body.addAssigneeUserIds) k.assigneeUserId ??= body.addAssigneeUserIds[0]; }
    if (st.unknown) return [409, { error: { code: "idempotency_outcome_unknown", message_th: "ไม่รู้ผล" } }];
    return ok({ ok: true, updated: ids.length, skipped, remaining, undoToken });
  }
  if (m === "POST" && (x = /^\/cards\/([^/]+)\/move$/.exec(r))) { const undoToken = keep([x[1]]); const f = find(x[1]); const [k] = f.cl.cards.splice(f.i, 1); const to = f.b.columns.find((c) => c.id === body.toColumnId); const at = body.beforeCardId ? to.cards.findIndex((q) => q.id === body.beforeCardId) : body.afterCardId ? to.cards.findIndex((q) => q.id === body.afterCardId) + 1 : to.cards.length; k.completedAt = to.isDoneColumn ? D(NOW) : null; to.cards.splice(at, 0, k); return ok({ columnId: to.id, completedAt: k.completedAt, placedAt: "between", undoToken }); }
  if (m === "POST" && r === "/undo") {
    st.undid = true; if (spec.gone) { const f = find(spec.gone); if (f) f.cl.cards.splice(f.i, 1); } const t = spec.expired ? null : st.tok?.[body.token]; if (!t) return [409, { error: { code: "state_conflict", message_th: "ย้อนไม่ได้แล้ว" } }]; delete st.tok[body.token];
    const skipped = t.ids.filter((id) => spec.changed?.includes(id)).map((id) => ({ id, reason: "การ์ดนี้ถูกแก้หรือย้ายต่อหลังจากนั้นแล้ว — ไม่ได้ย้อน" })); const no = new Set(skipped.map((q) => q.id));
    for (const w of [...t.was].reverse()) { if (no.has(w.id)) continue; const f = find(w.id); if (f) f.cl.cards.splice(f.i, 1); const at = w.col.cards.findIndex((k) => w.next.includes(k.id)); w.col.cards.splice(at < 0 ? w.col.cards.length : at, 0, w.card); }
    return ok({ ok: true, kind: "cards.bulk", restored: t.ids.length - skipped.length, skipped });
  }
  return null;
}
const VIEW = (id, name, filters, scope = "PRIVATE") => ({ id, boardId: null, ownerUserId: scope === "PRIVATE" ? "u1" : null, name, scope, config: { view: "table", filters }, sortOrder: 0 });
/** คืน [status, body] · "hang" · "off" · null = ตัวจำลองอื่นทำต่อ */
function k6Api(m, r, q, raw, spec, st, boardOf, live) {
  const ok = (data) => [200, { data }];
  const bad = spec.fail?.[`${m} ${r}`];
  if (bad === "full") return [409, { error: { code: "state_conflict", message_th: "คอลัมน์ปลายทางรับไม่พอ (มี 3 จากเพดาน 4 · จะย้ายเข้า 3) · ยังไม่ได้แก้การ์ดใบไหนเลย", message_en: "The target column does not have room. Nothing was changed." } }];
  if (bad === "off" || bad === "hang") return bad;
  /** n ครั้งแรกเท่านั้น: 429 ถี่เกินเพดาน · 500 */
  const part = spec.once?.[`${m} ${r}`];
  if (part && ((st.hits ??= {})[r] = (st.hits[r] ?? 0) + 1) <= part[1]) return [part[0], { error: { code: part[0] === 429 ? "rate_limited" : "internal", message_th: part[0] === 429 ? "ทำรายการถี่เกินไป" : "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง" } }];
  if (Array.isArray(bad)) { if (((st.nth ??= {})[r] = (st.nth[r] ?? 0) + 1) >= bad[1]) return bad[0]; }
  else if (bad) return [bad, { error: bad === 403 ? { code: "scope_missing", message_th: "ไม่มีสิทธิ์ทำรายการนี้" } : { code: "internal", message_th: "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง" } }];
  const body = raw ? JSON.parse(raw) : {};
  const find = (id) => { for (const b of Object.values(live)) for (const cl of b.columns) { const i = cl.cards.findIndex((k) => k.id === id); if (i >= 0) return { b, cl, i }; } };
  let x;
  if (spec.sets) { const got = k6bSets(m, r, body, spec, st, boardOf, live, find); if (got) return got; }
  if (m === "GET" && (x = /^\/boards\/([^/]+)\/table$/.exec(r))) return ok({ total: 0, rows: [...TEAM.map((p) => ({ id: p.userId, assignees: [p] })), ...boardOf(x[1]).columns.flatMap((c) => c.cards.map((k) => ({ id: k.id, assignees: k.assigneeUserId ? [{ userId: k.assigneeUserId, name: TEAM.find((p) => p.userId === k.assigneeUserId).name }] : [] })))] });
  if (m === "GET" && spec.team && /\/assignees$/.test(r)) return ok([...TEAM, { userId: "u5", name: "กล้า" }].map(({ userId, name }) => ({ userId, name })));
  if (m === "GET" && r === "/overview" && !q.group) { const l = boardOf(q.board).columns.flatMap((c) => c.cards.filter((k) => !k.completedAt).map((k) => ({ id: k.id, columnId: c.id, title: k.title, boardName: "x", dueAt: k.dueAt, assignees: k.assigneeUserId ? [{ userId: "u1", name: "x" }] : [] }))); const at = (Number(q.page) - 1) * 200; return ok({ rows: l.slice(at, at + 200), total: l.length, boards: [] }); }
  if (m === "GET" && r === "/overview" && spec.ovGone && q.board) return ok({ rows: [], total: 0, boards: [], page: 1, pageSize: 200 });
  if (m === "GET" && r === "/overview" && q.group === "due") {
    const all = spec.ovMany ? Array.from({ length: 260 }, (_, i) => ov(`m${i}`, `งานค้างเก่า ${i + 1}`, "b1", "งานร้าน ป่าตอง", ["u2", "สมชาย"], "2024-12-20T08:00:00+07:00")) : spec.ovNone ? [] : OV;
    const rows = all.filter((o) => (!q.assignee || o.assignees.some((a) => a.userId === (q.assignee === "me" ? "u1" : q.assignee))) && (!q.board || q.board.split(",").includes(o.boardId)));
    const late = rows.filter((o) => Date.parse(o.dueAt) < Date.parse(NOW)), today = rows.filter((o) => !late.includes(o));
    const total = rows.length + (spec.ovMany ? 40 : q.assignee || q.board ? 6 : 44);
    return ok({ rows: rows.slice(0, 200), total, page: 1, pageSize: 200, boards: BOARD_LIST.filter((b) => OPEN[b.id]).map((b) => ({ id: b.id, name: b.name, color: "SLATE", count: OPEN[b.id][0] })), groups: [{ key: "overdue", rowIds: late.map((o) => o.id) }, { key: "today", rowIds: today.map((o) => o.id) }], totals: {}, ...(spec.sets ? { filteredTotals: { open: total, overdue: late.length, dueToday: today.length, dueWeek: 0 } } : {}) });
  }
  st.views ??= spec.views ? [VIEW("v1", "งานของสมชาย", { assignee: "u2" }), VIEW("v2", "หน้าร้านกับงานขาย", { board: "b1,b6" }, "BOARD"), VIEW("v3", "ป้ายด่วน", { label: "ด่วน" })] : [];
  if (r === "/views" && m === "GET") return ok(st.views);
  if (r === "/views" && m === "POST") { const v = { ...VIEW(`v${10 + st.views.length}`, body.name, body.config.filters), config: body.config }; st.views.push(v); return ok(v); }
  if (m === "DELETE" && (x = /^\/views\/(.+)$/.exec(r))) { st.views = st.views.filter((v) => v.id !== x[1]); return ok({ ok: true }); }
  if (m === "POST" && /^\/boards\/[^/]+\/cards\/bulk$/.test(r)) {
    if (!body.toColumnId) {
      for (const id of body.cardIds) { const k = find(id); const c = k.cl.cards[k.i]; const nm = (l) => LABELS.filter((x2) => l?.includes(x2.id)).map((x2) => x2.name); if ("dueAt" in body) c.dueAt = body.dueAt; c.labels = [...c.labels.filter((n) => !nm(body.removeLabelIds).includes(n)), ...nm(body.addLabelIds).filter((n) => !c.labels.includes(n))]; if (body.addAssigneeUserIds) c.assigneeUserId ??= body.addAssigneeUserIds[0]; }
      return ok({ ok: true, updated: body.cardIds.length, skipped: [] });
    }
    for (const id of body.cardIds) { const f = find(id); const to = f.b.columns.find((c) => c.id === body.toColumnId); const [k] = f.cl.cards.splice(f.i, 1); to.cards.push({ ...k, completedAt: to.isDoneColumn ? (k.completedAt ?? D(NOW)) : null }); }
    return ok({ ok: true, updated: body.cardIds.length, skipped: [] });
  }
  if (m === "POST" && /^\/boards\/[^/]+\/cards\/bulk-archive$/.test(r)) {
    if (body.confirm !== true || !(body.reason?.length >= 5)) return [422, { error: { code: "confirm_required", message_th: "ขาด confirm" } }];
    st.arch ??= {};
    for (const id of body.cardIds) { const f = find(id); st.arch[id] = [f.cl, f.cl.cards.splice(f.i, 1)[0]]; }
    return ok({ ok: true, updated: body.cardIds.length, skipped: [] });
  }
  if (m === "POST" && (x = /^\/cards\/([^/]+)\/restore$/.exec(r)) && st.arch?.[x[1]]) { const [cl, k] = st.arch[x[1]]; cl.cards.push(k); return ok({ ...k, columnId: cl.id }); }
  return null;
}
const L1 = "/kanban/list/b14?sys=kb1", S1 = "/kanban/summary/b15?sys=kb1", O1 = "/kanban/overview?sys=kb1";
const lst = [{ wait: "kanban.list.row.r1" }, { sleep: 700 }];
const three = [...lst, { hold: ["kanban.list.row.r2", 600] }, { tap: "kanban.list.row.r1" }, { tap: "kanban.list.row.r3" }, { sleep: 400 }];
const big = [{ wait: "kanban.list.row.z0" }, { sleep: 700 }, { tap: "kanban.list.menu" }, { tap: "kanban.list.menu.pick" }, { tap: "kanban.list.pick-all" }, { sleep: 600 }];
const sumr = [{ wait: "kanban.summary.weeks" }, { sleep: 700 }];
const over = [{ wait: "kanban.overview.row.r1" }, { sleep: 700 }];
const BULK = "POST /boards/b14/cards/bulk", BYE = "POST /boards/b14/cards/bulk-archive";
const K6A = [
  // ── รายการ ──
  ...both("list", { route: L1, writes: [], expect: "จัดกลุ่ม: คอลัมน์", absent: ["kanban.list.row.x1", "kanban.list.actions"], sized: { "kanban.list.add": 54 }, steps: lst }),
  { name: "list-en-light", route: L1, lang: "en", expect: "Group: Column", steps: lst },
  { name: "list-from-menu-th-light", route: B1, steps: [...bm, { shot: true }, { tap: "kanban.board-menu.list" }, { wait: "kanban.list.row.r1" }, { sleep: 500 }] },
  { name: "list-due-th-light", route: L1, expect: "ไม่กำหนดวัน", steps: [...lst, { tap: "kanban.list.group" }, { tap: "kanban.list.group.due" }, { sleep: 400 }] },
  { name: "list-person-th-light", route: L1, expect: "จัดกลุ่ม: ผู้รับผิดชอบ", steps: [...lst, { tap: "kanban.list.group" }, { tap: "kanban.list.group.person" }, { sleep: 400 }] },
  { name: "list-group-sheet-th-light", route: L1, steps: [...lst, { tap: "kanban.list.group" }, { sleep: 300 }] },
  { name: "list-sort-th-light", route: L1, expect: "เรียง: ลำดับบนบอร์ด", steps: [...lst, { tap: "kanban.list.sort" }, { tap: "kanban.list.sort.board" }, { sleep: 400 }] },
  { name: "list-menu-th-light", route: L1, steps: [...lst, { tap: "kanban.list.menu" }, { sleep: 300 }] },
  { name: "list-done-th-light", route: L1, expect: "เสร็จ 22 ธ.ค.", steps: [...lst, { tap: "kanban.list.menu" }, { tap: "kanban.list.menu.done" }, { tap: "kanban.list.menu-sheet-dim" }, { end: "kanban.list.list" }, { sleep: 400 }] },
  { name: "list-end-th-light", route: L1, expect: "กดค้างที่แถวเพื่อเลือกหลายงาน", above: [["kanban.list.row.last", "kanban.list.add"]], steps: [...lst, { end: "kanban.list.list" }] },
  { name: "list-search-th-light", route: L1, steps: [...lst, { tap: "kanban.list.filter" }, { wait: "kanban.search.input" }, { sleep: 500 }] },
  { name: "list-open-th-light", route: L1, steps: [...lst, { tap: "kanban.list.row.r1" }, ...onCard()] },
  { name: "list-add-th-light", route: L1, writes: ["POST /boards/b14/cards"], expect: "เพิ่มการ์ดไว้ท้าย “รอทำ” แล้ว", steps: [...lst, { tap: "kanban.list.add" }, { tap: "kanban.add.column.0" }, { type: ["kanban.add.title", "ซื้อเชือกใหม่"] }, { tap: "kanban.add.submit" }, { gone: "kanban.add.sheet" }, { sleep: 500 }] },
  { name: "list-viewer-th-light", route: "/kanban/list/b5?sys=kb1", absent: ["kanban.list.add", "kanban.list.actions"], steps: [...lst, { hold: ["kanban.list.row.r2", 600] }, { sleep: 700 }] },
  { name: "list-viewer-menu-th-light", route: "/kanban/list/b5?sys=kb1", absent: ["kanban.list.menu.pick"], steps: [...lst, { tap: "kanban.list.menu" }, { sleep: 300 }] },
  { name: "list-empty-th-light", route: "/kanban/list/b13?sys=kb1", expect: "ไม่มีงานค้างในบอร์ดนี้", steps: [{ wait: "kanban.list.empty" }, { sleep: 500 }] },
  { name: "list-error-th-light", route: "/kanban/list/b4?sys=kb1", absent: ["kanban.list.add"], steps: [{ wait: "kanban.list.load-error" }, { sleep: 400 }] },
  { name: "list-big-th-light", route: "/kanban/list/b12?sys=kb1", expect: "317", maxRows: 110, steps: [{ wait: "kanban.list.row.z0" }, { sleep: 700 }] },
  { name: "list-big-end-th-light", route: "/kanban/list/b12?sys=kb1", maxRows: 200, steps: [{ wait: "kanban.list.row.z0" }, { sleep: 500 }, { end: "kanban.list.list" }, { end: "kanban.list.list" }, { sleep: 600 }] },
  // ── เลือกหลายงาน ──
  ...both("select", { route: L1, team: true, writes: [], expect: "ทำกับ 3 งานที่เลือก", absent: ["kanban.list.add", "kanban.list.group"], steps: three }),
  { name: "select-old-th-light", route: L1, absent: ["kanban.list.do.assign"], steps: three },
  { name: "select-en-light", route: L1, team: true, lang: "en", expect: "3 selected", steps: three },
  { name: "select-none-th-light", route: L1, expect: "แตะงานที่ต้องการ", absent: ["kanban.list.actions"], steps: [...lst, { tap: "kanban.list.menu" }, { tap: "kanban.list.menu.pick" }, { sleep: 400 }] },
  { name: "select-all-th-light", route: L1, expect: "เลือกแล้ว 9 งาน", steps: [...lst, { tap: "kanban.list.menu" }, { tap: "kanban.list.menu.pick" }, { tap: "kanban.list.pick-all" }, { sleep: 400 }] },
  { name: "select-end-th-light", route: L1, above: [["kanban.list.row.last", "kanban.list.actions"]], steps: [...three, { end: "kanban.list.list" }] },
  { name: "select-low-th-light", route: "/kanban/list/b1?sys=kb1", writes: [], expect: "ทำกับ 1 งานที่เลือก", above: [["kanban.list.row.r3", "kanban.list.actions"]], steps: [...lst, { hold: ["kanban.list.row.r3", 600] }, { sleep: 900 }] },
  { name: "select-move-th-light", route: L1, steps: [...three, { tap: "kanban.list.do.move" }, { wait: "kanban.move.sheet" }, { sleep: 400 }] },
  { name: "select-moved-th-light", route: L1, writes: [BULK], body: { cardIds: ["r1", "r2", "r3"], toColumnId: "k3" }, expect: "ย้าย 3 งานไป “กำลังทำ” แล้ว", steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.1" }, { wait: "kanban.list.undo" }, { sleep: 600 }] },
  { name: "select-moved-undo-th-light", route: L1, writes: [BULK, "POST /cards/r1/move", "POST /cards/r2/move", "POST /cards/r3/move"], expect: "ย้ายกลับที่เดิมแล้ว", steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.1" }, { tap: "kanban.list.undo" }, { sleep: 1500 }] },
  { name: "select-done-th-light", route: L1, writes: [BULK], body: { cardIds: ["r1", "r2", "r3"], toColumnId: "k4" }, absent: ["kanban.list.row.r1", "kanban.list.row.r2"], expect: "ทำเสร็จแล้ว 3 งาน", steps: [...three, { tap: "kanban.list.do.done" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.list.undo" }, { sleep: 600 }] },
  { name: "select-dropped-th-light", route: L1, writes: [BYE], absent: ["kanban.list.row.r1"], expect: "เก็บ 3 งานเข้าคลังแล้ว", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.list.undo" }, { sleep: 600 }] },
  { name: "select-dropped-undo-th-light", route: L1, writes: [BYE, "POST /cards/r1/restore", "POST /cards/r1/move", "POST /cards/r2/restore", "POST /cards/r2/move", "POST /cards/r3/restore", "POST /cards/r3/move"], expect: "เอากลับมาแล้ว", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { tap: "kanban.list.undo" }, { wait: "kanban.list.row.r1" }, { sleep: 2000 }] },
  { name: "select-full-th-light", route: L1, fail: { [BULK]: "full" }, writes: [BULK], expect: "คอลัมน์ปลายทางรับไม่พอ", steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.1" }, { wait: "kanban.list.error" }, { wait: "kanban.list.row.r1" }, { sleep: 500 }] },
  { name: "select-offline-th-dark", dark: true, route: L1, fail: { [BYE]: "off" }, writes: [BYE, BYE], expect: "เชื่อมต่อไม่ได้", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.list.error" }, { wait: "kanban.list.row.r1" }, { sleep: 500 }] },
  { name: "select-denied-th-light", route: L1, fail: { [BYE]: 403 }, writes: [BYE], expect: "คุณยังไม่มีสิทธิ์เก็บการ์ดเข้าคลัง", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.list.error" }, { wait: "kanban.list.row.r1" }, { sleep: 500 }] },
  { name: "select-denied-again-th-light", route: L1, fail: { [BYE]: 403 }, absent: ["kanban.list.do.drop"], expect: "ทำกับ 3 งานที่เลือก", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.list.error" }, { sleep: 800 }, ...three.slice(2)] },
  // ── ถามก่อน · เกินเพดาน · ความคืบหน้า · ย้อนไม่ครบ · คน/ป้าย/วัน ──
  ...both("ask-drop", { route: L1, writes: [], expect: "เก็บ 3 งานเข้าคลังใช่ไหม", steps: [...three, { tap: "kanban.list.do.drop" }, { sleep: 400 }] }),
  { name: "ask-done-th-light", route: L1, writes: [], expect: "ทำเสร็จ 3 งานใช่ไหม", steps: [...three, { tap: "kanban.list.do.done" }, { sleep: 400 }] },
  { name: "ask-cancel-th-light", route: L1, writes: [], expect: "ทำกับ 3 งานที่เลือก", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.cancel" }, { sleep: 500 }] },
  { name: "ask-move-done-th-light", route: L1, writes: [], expect: "วันที่ทำเสร็จจะถูกลบ", steps: [...lst, { tap: "kanban.list.menu" }, { tap: "kanban.list.menu.done" }, { tap: "kanban.list.menu.pick" }, { end: "kanban.list.list" }, { tap: "kanban.list.row.x12" }, { sleep: 600 }, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.0" }, { sleep: 400 }] },
  { name: "over-th-light", route: "/kanban/list/b12?sys=kb1", writes: [], expect: "ทำได้ครั้งละไม่เกิน 50 งาน เอาออกอีก 1 งานก่อน", absent: ["kanban.list.do.drop"], steps: [...big, { end: "kanban.list.list" }, { end: "kanban.list.list" }, { tap: "kanban.list.row.z102" }, { sleep: 500 }] },
  { name: "first50-th-light", route: "/kanban/list/b12?sys=kb1", expect: "เลือกแล้ว 50 งาน", steps: big },
  { name: "working-th-light", route: "/kanban/list/b12?sys=kb1", fail: { "POST /boards/b12/cards/bulk-archive": ["hang", 2] }, expect: "กำลังทำ 25 จาก 50", steps: [...big, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.list.undo" }, { sleep: 900 }] },
  { name: "dropped50-undo-th-light", route: "/kanban/list/b12?sys=kb1", expect: "เอากลับมาที่คอลัมน์เดิมแล้ว", steps: [...big, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 1500 }, { tap: "kanban.list.undo" }, { sleep: 2500 }] },
  { name: "undo-wait-th-light", route: L1, once: { "POST /cards/r2/restore": [429, 9] }, expect: "กำลังเอากลับ 1 จาก 3 · รอระบบสักครู่", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { tap: "kanban.list.undo" }, { sleep: 1500 }] },
  { name: "undo-waited-th-light", route: L1, once: { "POST /cards/r2/restore": [429, 1] }, expect: "เอากลับมาแล้ว", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { tap: "kanban.list.undo" }, { sleep: 13000 }] },
  ...both("undo-left", { route: L1, once: { "POST /cards/r2/restore": [500, 1] }, expect: "ยังไม่ได้เอากลับ 2 งาน", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { tap: "kanban.list.undo" }, { wait: "kanban.list.error" }, { sleep: 6500 }] }),
  { name: "undo-again-th-light", route: L1, once: { "POST /cards/r2/restore": [500, 1] }, expect: "เอากลับมาแล้ว", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { tap: "kanban.list.undo" }, { wait: "kanban.list.error" }, { sleep: 900 }, { tap: "kanban.list.undo" }, { wait: "kanban.list.row.r3" }, { sleep: 1200 }] },
  { name: "left-screen-th-light", route: B1, fail: { "POST /boards/b1/cards/bulk-archive": 500 }, expect: "“งานร้าน ป่าตอง” ยังไม่ได้เก็บ 1 งาน", steps: [...bm, { tap: "kanban.board-menu.list" }, { wait: "kanban.list.row.r1" }, { hold: ["kanban.list.row.i2", 600] }, { tap: "kanban.list.do.drop" }, { all: ["kanban.board-menu.confirm"] }, { all: ["kanban.list.back"] }, { wait: "kanban.board.error" }, { sleep: 600 }] },
  ...both("many-people", { route: L1, team: true, steps: [...three, { tap: "kanban.list.do.assign" }, { wait: "kanban.many.person.u4" }, { tap: "kanban.many.person.u4" }, { sleep: 300 }] }),
  { name: "many-people-saved-th-light", route: L1, team: true, writes: [BULK], body: { cardIds: ["r1", "r2", "r3"], addAssigneeUserIds: ["u4"] }, expect: "มอบหมาย 3 งานแล้ว", steps: [...three, { tap: "kanban.list.do.assign" }, { tap: "kanban.many.person.u4" }, { tap: "kanban.many.save" }, { wait: "kanban.list.undo" }, { sleep: 600 }] },
  { name: "many-labels-th-light", route: L1, steps: [...three, { tap: "kanban.list.do.label" }, { tap: "kanban.many.label.l1" }, { sleep: 300 }] },
  { name: "many-labels-saved-th-light", route: L1, writes: [BULK], body: { cardIds: ["r2", "r3"], addLabelIds: ["l1"] }, expect: "ติดป้าย 2 งานแล้ว", steps: [...three, { tap: "kanban.list.do.label" }, { tap: "kanban.many.label.l1" }, { tap: "kanban.many.save" }, { wait: "kanban.list.undo" }, { sleep: 600 }] },
  { name: "many-labels-undo-th-light", route: L1, writes: [BULK, BULK], body: { cardIds: ["r2", "r3"], removeLabelIds: ["l1"] }, expect: "เอากลับมาแล้ว", steps: [...three, { tap: "kanban.list.do.label" }, { tap: "kanban.many.label.l1" }, { tap: "kanban.many.save" }, { tap: "kanban.list.undo" }, { sleep: 900 }] },
  { name: "many-due-th-light", route: L1, steps: [...three, { tap: "kanban.list.do.due" }, { wait: "kanban.due.save" }, { sleep: 400 }] },
  { name: "many-due-saved-th-light", route: L1, writes: [BULK], expect: "ตั้งกำหนดส่ง 3 งานแล้ว", steps: [...three, { tap: "kanban.list.do.due" }, { tap: "kanban.due.tomorrow" }, { tap: "kanban.due.save" }, { wait: "kanban.list.undo" }, { sleep: 600 }] },
  { name: "many-due-undo-th-light", route: L1, writes: [BULK, BULK, BULK, BULK], expect: "เลย 2 วัน", steps: [...three, { tap: "kanban.list.do.due" }, { tap: "kanban.due.tomorrow" }, { tap: "kanban.due.save" }, { tap: "kanban.list.undo" }, { sleep: 1500 }] },
  { name: "tab-many-people-th-light", team: true, route: "/kanban/list/b2?sys=kb1", tab: true, steps: [...three, { tap: "kanban.list.do.assign" }, { wait: "kanban.many.person.u4" }, { sleep: 400 }] },
  { name: "overview-gone-th-light", route: O1, ovGone: true, absent: ["kanban.overview.save", "kanban.overview.kpi.open"], expect: "เปิดบอร์ดนี้ไม่ได้แล้ว", steps: [...over, { tap: "kanban.overview.filter" }, { tap: "kanban.overview.pick-board" }, { tap: "kanban.overview.board.b7" }, { wait: "kanban.overview.gone" }, { sleep: 400 }] },
  // ── แท็บเล็ต ──
  { name: "tab-list-th-light", route: "/kanban/list/b2?sys=kb1", tab: true, steps: lst },
  { name: "tab-list-th-dark", route: "/kanban/list/b2?sys=kb1", tab: true, dark: true, steps: lst },
  { name: "tab-list-card-th-light", route: "/kanban/list/b2?sys=kb1", tab: true, absent: ["kanban.list.add"], still: ["kanban.list.row.r1"], steps: [...lst, { tap: "kanban.list.row.r1" }, ...onCard()] },
  { name: "tab-select-th-light", team: true, route: "/kanban/list/b2?sys=kb1", tab: true, steps: three },
  { name: "port-list-card-th-light", route: L1, size: PT, still: ["kanban.list.row.r1"], steps: [...lst, { tap: "kanban.list.row.r1" }, ...onCard()] },
  { name: "port-list-th-light", route: L1, size: PT, steps: lst },
  // ── สรุป ──
  ...both("summary", { route: S1, expect: "งานที่เสร็จ รายสัปดาห์", steps: sumr }),
  { name: "summary-en-light", route: S1, lang: "en", expect: "Done this week", steps: sumr },
  { name: "summary-from-menu-th-light", route: B1, steps: [...bm, { tap: "kanban.board-menu.summary" }, ...sumr] },
  { name: "summary-viewer-th-light", route: "/kanban/summary/b5?sys=kb1", steps: sumr },
  { name: "summary-empty-th-light", route: "/kanban/summary/b13?sys=kb1", steps: sumr },
  { name: "summary-error-th-light", route: "/kanban/summary/b4?sys=kb1", steps: [{ wait: "kanban.summary.load-error" }, { sleep: 400 }] },
  { name: "tab-summary-th-light", route: S1, tab: true, steps: sumr },
  { name: "port-summary-th-dark", route: S1, size: PT, dark: true, steps: sumr },
  // ── ภาพรวม ──
  { name: "home-menu-th-light", route: "/kanban?sys=kb1", steps: [...home, { tap: "kanban.home.menu" }, { wait: "kanban.home.menu.overview" }, { sleep: 400 }] },
  { name: "overview-from-menu-th-light", route: "/kanban?sys=kb1", steps: [...home, { tap: "kanban.home.menu" }, { tap: "kanban.home.menu.overview" }, ...over] },
  ...both("overview", { route: O1, writes: [], expect: "ครบกำหนดวันนี้", absent: ["kanban.overview.save"], steps: over }),
  { name: "overview-en-light", route: O1, lang: "en", expect: "All open tasks", steps: over },
  { name: "overview-filter-th-light", route: O1, views: true, absent: ["kanban.overview.view.v3", "kanban.overview.drop.v2"], steps: [...over, { tap: "kanban.overview.filter" }, { wait: "kanban.overview.view.v1" }, { sleep: 400 }] },
  { name: "overview-board-th-light", route: O1, steps: [...over, { tap: "kanban.overview.filter" }, { tap: "kanban.overview.pick-board" }, { sleep: 300 }] },
  { name: "overview-person-th-light", route: O1, steps: [...over, { tap: "kanban.overview.filter" }, { tap: "kanban.overview.pick-person" }, { wait: "kanban.overview.person.u2" }, { sleep: 300 }] },
  ...both("overview-filtered", { route: O1, expect: "บันทึกมุมมองนี้", absent: ["kanban.overview.row.o5"], steps: [...over, { tap: "kanban.overview.filter" }, { tap: "kanban.overview.pick-person" }, { tap: "kanban.overview.person.u2" }, { wait: "kanban.overview.save" }, { wait: "kanban.overview.row.r2" }, { sleep: 400 }] }),
  { name: "overview-saved-th-light", route: O1, writes: ["POST /views"], body: { name: "งานของสมชาย", config: { view: "table", sort: "due", filters: { assignee: "u2" } } }, expect: "บันทึกมุมมอง “งานของสมชาย” แล้ว", absent: ["kanban.overview.save"], steps: [...over, { tap: "kanban.overview.filter" }, { tap: "kanban.overview.pick-person" }, { tap: "kanban.overview.person.u2" }, { tap: "kanban.overview.save" }, { type: ["kanban.board-menu.name", "งานของสมชาย"] }, { tap: "kanban.board-menu.save" }, { gone: "kanban.board-menu.name" }, { sleep: 500 }] },
  { name: "overview-view-th-light", route: O1, views: true, expect: "หน้าร้านกับงานขาย", absent: ["kanban.overview.row.o5", "kanban.overview.save"], steps: [...over, { tap: "kanban.overview.filter" }, { tap: "kanban.overview.view.v2" }, { wait: "kanban.overview.row.o3" }, { sleep: 400 }] },
  { name: "overview-view-dropped-th-light", route: O1, views: true, writes: ["DELETE /views/v1", "POST /views"], expect: "เอากลับมาแล้ว", steps: [...over, { tap: "kanban.overview.filter" }, { tap: "kanban.overview.drop.v1" }, { wait: "kanban.overview.undo" }, { sleep: 400 }, { shot: true }, { tap: "kanban.overview.undo" }, { sleep: 900 }] },
  { name: "overview-empty-th-light", route: O1, ovNone: true, expect: "วันนี้ไม่มีงานต้องเร่ง", steps: [{ wait: "kanban.overview.empty" }, { sleep: 500 }] },
  { name: "overview-more-th-light", route: O1, ovMany: true, expect: "260", maxRows: 110, steps: [{ wait: "kanban.overview.row.m0" }, { sleep: 500 }] },
  { name: "overview-error-th-light", route: O1, fail: { "GET /overview": 500 }, steps: [{ wait: "kanban.overview.error" }, { sleep: 400 }] },
  { name: "overview-noviews-th-light", route: O1, fail: { "GET /views": 500 }, absent: ["kanban.overview.save"], steps: [...over, { tap: "kanban.overview.filter" }, { tap: "kanban.overview.pick-person" }, { tap: "kanban.overview.person.me" }, { wait: "kanban.overview.chip.person" }, { sleep: 600 }] },
  { name: "overview-open-th-light", route: O1, steps: [...over, { tap: "kanban.overview.row.r1" }, ...onCard()] },
  { name: "tab-overview-th-light", route: O1, tab: true, steps: over },
  { name: "tab-overview-card-th-light", route: O1, tab: true, still: ["kanban.overview.row.r1"], steps: [...over, { tap: "kanban.overview.row.r1" }, ...onCard()] },
  { name: "port-overview-th-light", route: O1, size: PT, steps: over },
  // ── แก้ตามผู้ตรวจ K5d ──
  { name: "search-two-th-light", route: "/kanban/search?sys=kb2", two: true, only: "kb2", expect: "ค้นจากทุกบอร์ดใน “บอร์ดคลังสินค้า” ที่คุณเห็นได้", steps: [{ type: ["kanban.search.input", "เ"] }, { wait: "kanban.search.results" }, { sleep: 1200 }] },
];
// ───────── คำสั่งชุดของเซิร์ฟเวอร์ K3f (K6b) ─────────
const LB = "/kanban/list/b12?sys=kb1", BB = "POST /boards/b12/cards/bulk", BD = "POST /boards/b12/cards/bulk-archive", UN = "POST /undo";
const dropAll = [...big, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }];
const withDone = [...lst, { tap: "kanban.list.menu" }, { tap: "kanban.list.menu.done" }, { tap: "kanban.list.menu.pick" }, { tap: "kanban.list.row.r1" }, { tap: "kanban.list.row.r2" }, { end: "kanban.list.list" }, { tap: "kanban.list.row.x12" }, { sleep: 600 }, { tap: "kanban.list.do.move" }];
const K6B = [
  { name: "first200-th-light", route: LB, expect: "เลือกแล้ว 200 งาน", steps: big },
  { name: "ask-drop200-th-light", route: LB, writes: [], expect: "เก็บ 200 งานเข้าคลังใช่ไหม", steps: [...big, { tap: "kanban.list.do.drop" }, { sleep: 400 }] },
  ...both("working", { route: LB, fail: { [BD]: ["hang", 3] }, writes: [BD, BD, BD], expect: "กำลังทำ 100 จาก 200", steps: [...dropAll, { wait: "kanban.list.undo" }, { sleep: 1500 }] }),
  { name: "remaining-th-light", route: LB, budget: 30, fail: { [BD]: ["hang", 4] }, writes: [BD, BD, BD, BD], expect: "กำลังทำ 80 จาก 200", steps: [...dropAll, { sleep: 1800 }] },
  { name: "remaining-done-th-light", route: LB, budget: 30, writes: [BD, BD, BD, BD, BD, BD, BD, BD], expect: "เก็บ 200 งานเข้าคลังแล้ว", steps: [...dropAll, { sleep: 3000 }] },
  { name: "undo200-working-th-light", route: LB, fail: { [UN]: ["hang", 3] }, writes: [BD, BD, BD, BD, UN, UN, UN], expect: "กำลังเอากลับ 100 จาก 200", steps: [...dropAll, { sleep: 2500 }, { tap: "kanban.list.undo" }, { sleep: 1200 }] },
  { name: "undo200-th-light", route: LB, writes: [BD, BD, BD, BD, UN, UN, UN, UN], expect: "เอากลับมาแล้ว", steps: [...dropAll, { sleep: 2500 }, { tap: "kanban.list.undo" }, { sleep: 2500 }] },
  ...both("mirror", { route: L1, mirrors: ["r2"], writes: [BULK], body: { cardIds: ["r3"], addLabelIds: ["l1"], skipProblems: true }, expect: "ติดป้าย 1 งานแล้ว · ข้ามการ์ดสะท้อน 1 ใบ แก้ได้ที่การ์ดต้นฉบับ", steps: [...three, { tap: "kanban.list.do.label" }, { tap: "kanban.many.label.l1" }, { tap: "kanban.many.save" }, { wait: "kanban.list.undo" }, { sleep: 700 }] }),
  { name: "mirror-only-th-light", route: L1, team: true, mirrors: ["r1", "r2", "r3"], writes: [], expect: "ที่เลือกเป็นการ์ดสะท้อนทั้ง 3 ใบ", steps: [...three, { tap: "kanban.list.do.assign" }, { tap: "kanban.many.person.u4" }, { tap: "kanban.many.save" }, { wait: "kanban.list.error" }, { sleep: 600 }] },
  ...both("room", { route: L1, room: 2, writes: [BULK], expect: "ทำแล้ว 2 งาน อีก 1 งานยังไม่ได้ทำ · คอลัมน์ปลายทางเต็มเพดานงาน", steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.1" }, { wait: "kanban.list.error" }, { sleep: 700 }] }),
  { name: "room-en-light", route: L1, lang: "en", room: 2, writes: [BULK], expect: "2 done, 1 not done · some cannot take this change", steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.1" }, { wait: "kanban.list.error" }, { sleep: 700 }] },
  ...both("undo-part", { route: L1, changed: ["r2"], writes: [BYE, UN], expect: "ยังไม่ได้เอากลับ 1 งาน · 1 งานมีคนแก้หรือย้ายต่อแล้ว", absent: ["kanban.list.row.r2", "kanban.list.undo"], steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 800 }, { tap: "kanban.list.undo" }, { wait: "kanban.list.error" }, { sleep: 700 }] }),
  { name: "undo-one-th-light", route: L1, writes: [BULK, UN], expect: "ย้ายกลับที่เดิมแล้ว", steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.1" }, { sleep: 800 }, { tap: "kanban.list.undo" }, { sleep: 900 }] },
  ...both("ask-into-done", { route: L1, writes: [], expect: "ทำเสร็จ 3 งานใช่ไหม", steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.2" }, { sleep: 500 }] }),
  { name: "into-done-th-light", route: L1, writes: [BULK], body: { cardIds: ["r1", "r2", "r3"], toColumnId: "k4", skipProblems: true }, steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.2" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.list.undo" }, { sleep: 700 }] },
  { name: "failed-th-light", route: L1, fail: { [BYE]: 500 }, writes: [BYE], expect: "ยังไม่ได้เก็บ 3 งาน", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.list.error" }, { sleep: 700 }] },
  { name: "no-archive-th-light", route: L1, cannot: ["bulkArchive"], absent: ["kanban.list.do.drop"], expect: "ทำกับ 3 งานที่เลือก", steps: three },
  // ── แก้ตามผู้ตรวจ K6b: รหัสหมดอายุ · รอผลชุดที่ค้าง · ถามก่อนย้ายงานเสร็จออก ──
  ...both("ask-out-of-done", { route: L1, writes: [], expect: "ย้อนกลับได้เฉพาะตอนที่แถบ “ย้อนกลับ” ยังอยู่", steps: [...withDone, { tap: "kanban.move.column.1" }, { sleep: 500 }] }),
  ...both("expired-done", { route: L1, expired: true, writes: [BULK, UN, "POST /cards/r1/move", "POST /cards/r2/move"], expect: "ยังไม่ได้เอากลับ 1 งาน · 1 งานหมดเวลาย้อนแล้ว แก้ที่การ์ดได้เอง", absent: ["kanban.list.undo"], steps: [...withDone, { tap: "kanban.move.column.1" }, { tap: "kanban.board-menu.confirm" }, { sleep: 800 }, { tap: "kanban.list.undo" }, { wait: "kanban.list.error" }, { sleep: 900 }] }),
  { name: "expired-drop-th-light", route: L1, expired: true, writes: [BYE, UN, "POST /cards/r1/restore", "POST /cards/r1/move", "POST /cards/r2/restore", "POST /cards/r2/move", "POST /cards/r3/restore", "POST /cards/r3/move"], expect: "เอากลับมาแล้ว", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 800 }, { tap: "kanban.list.undo" }, { sleep: 2500 }] },
  ...both("wait-last", { route: LB, fail: { [BD]: ["hang", 2] }, writes: [BD, BD], expect: "กำลังเอากลับ · รอผลของชุดที่ส่งไปแล้ว", steps: [...dropAll, { sleep: 1200 }, { tap: "kanban.list.undo" }, { sleep: 800 }] }),
  { name: "check-back-th-light", route: L1, expired: true, blind: "hang", expect: "กำลังตรวจว่ากลับมาครบไหม", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 800 }, { tap: "kanban.list.undo" }, { sleep: 900 }] },
  { name: "slow-back-th-light", route: L1, unknown: true, writes: [BYE, BYE], expect: "เก็บ 3 งานเข้าคลังแล้ว · ถ้าย้อน 1 งานจะช้ากว่าปกติ", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 1500 }] },
  { name: "slow-tail-th-light", route: LB, unknown: 30, expect: "เก็บ 200 งานเข้าคลังแล้ว · ถ้าย้อน 60 งานจะช้าและไปอยู่ท้ายคอลัมน์", steps: [...dropAll, { sleep: 3000 }] },
  { name: "touched-slow-th-light", route: L1, expired: true, gone: "r2", writes: [BULK, UN, "POST /cards/r1/move", "POST /cards/r3/move"], expect: "ยังไม่ได้เอากลับ 1 งาน · 1 งานมีคนแก้หรือย้ายต่อแล้ว", absent: ["kanban.list.undo"], steps: [...three, { tap: "kanban.list.do.move" }, { tap: "kanban.move.column.1" }, { sleep: 800 }, { tap: "kanban.list.undo" }, { wait: "kanban.list.error" }, { sleep: 900 }] },
  { name: "left-undo-th-light", route: B1, expired: true, blind: "late-off", expect: "“งานร้าน ป่าตอง” ยังไม่ได้เอากลับ 1 งาน", steps: [...bm, { tap: "kanban.board-menu.list" }, { wait: "kanban.list.row.r1" }, { hold: ["kanban.list.row.i2", 600] }, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 800 }, { tap: "kanban.list.undo" }, { all: ["kanban.list.back"] }, { wait: "kanban.board.error" }, { sleep: 600 }] },
  { name: "late-then-move-th-light", route: B1, fail: { "POST /boards/b1/cards/bulk-archive": 500, "POST /cards/r1/move": "off" }, expect: "เชื่อมต่อไม่ได้", steps: [...bm, { tap: "kanban.board-menu.list" }, { wait: "kanban.list.row.r1" }, { hold: ["kanban.list.row.i2", 600] }, { tap: "kanban.list.do.drop" }, { all: ["kanban.board-menu.confirm"] }, { all: ["kanban.list.back"] }, { wait: "kanban.board.error" }, { sleep: 600 }, { see: "ยังไม่ได้เก็บ 1 งาน" }, { hold: ["kanban.board.card.r1", 450] }, { tap: "kanban.move.column.2" }, { sleep: 1200 }] },
  { name: "bar-stays-th-light", route: L1, writes: [BYE], expect: "ย้อนกลับ", steps: [...three, { tap: "kanban.list.do.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 9800 }, { wait: "kanban.list.undo" }] },
  { name: "card-undo-th-light", route: C1, writes: ["POST /cards/r1/move", UN], body: { token: "T1" }, expect: "ย้ายกลับที่เดิมแล้ว", steps: [...onCard(), { tap: "kanban.card.column" }, { tap: "kanban.move.column.2" }, { sleep: 700 }, { tap: "kanban.card.undo" }, { sleep: 900 }] },
  { name: "drag-undo-th-light", route: TB, tab: true, writes: ["POST /cards/r2/move", UN], body: { token: "T1" }, expect: "ย้ายกลับที่เดิมแล้ว", steps: [...onBoard, { drag: ["kanban.board.card.r2", 260, 0], mid: true }, { wait: "kanban.board.undo" }, { sleep: 700 }, { tap: "kanban.board.undo" }, { sleep: 1000 }] },
  { name: "summary-th-light", route: S1, expect: "งานที่เสร็จรวมการ์ดในคลังแล้ว ไม่นับการ์ดสะท้อน", steps: sumr },
  { name: "overview-th-light", route: O1, expect: "ครบกำหนดวันนี้", steps: over },
];
SHOTS.push(...K6B.map((x) => ({ k5: true, k5b: true, k5c: true, k6: true, k6b: true, sets: true, ...x, name: `7-${x.name}` })));
SHOTS.push(...K6A.map((x) => ({ k5: true, k5b: true, k5c: true, k6: true, ...x, name: `6-${x.name}` })));
// ───────── ตั้งค่าบอร์ด · สมาชิก · ป้าย (K7a) ─────────
// srv: "now" (K3h — ปริยาย) · "full" (เซิร์ฟเวอร์บอกว่าเปิดคำสั่งครบ — ยังไม่มีจริง) · "old" (ไม่มี viewerCan) · fail: {"METHOD ทาง": 403|500|422|"hang"}
const SB = "/kanban/settings/b1?sys=kb1", MB = "/kanban/members/b1?sys=kb1", LBL = "/kanban/labels/b1?sys=kb1";
const T7 = (o = {}) => [["u1", "ธนา", "ADMIN", "OWNER"], ["u2", "สมชาย", "EDITOR", "MANAGER"], ["u3", "ปุ๊ก", "EDITOR", "STAFF"], ["u4", "นิด", "VIEWER", "STAFF"]].map(([userId, name, role, tenantRole]) => ({ userId, name, email: `${userId}@example.com`, role, tenantRole, ...o[userId] }));
const L7 = () => [4, 3, 7, 2, 5, 6].map((cardCount, i) => ({ ...LABELS[i], name: ["ด่วน", "เอกสาร", "งานขาย", "ทีมงาน", "ซ่อม", "ลูกค้า"][i], color: ["AMBER", "BLUE", "GREEN", "PURPLE", "RED", "SLATE"][i], cardCount }));
function k7Api(m, r, raw, spec, h, boardOf) {
  const ok = (data, x = {}) => [200, { data, ...x }];
  const body = raw ? JSON.parse(raw) : {};
  const srv = spec.srv ?? "now";
  h.k7 ??= { members: spec.team7 ?? T7(), labels: spec.labels7 ?? L7(), name: "งานร้าน ป่าตอง", visibility: spec.sees7 ?? "PRIVATE", unitId: spec.unit7 ? "n1" : null, n: 0 };
  const d = h.k7, role = spec.roles?.b1 ?? "ADMIN", U = { n1: "สาขาป่าตอง", n2: "สาขากะตะ" };
  const f = spec.fail?.[`${m} ${r}`];
  if (f === "hang") return "hang";
  if (f === "off") return "off";
  if (f === "late") return "late-off";
  if (f) return [f, { error: { code: f === 403 ? "scope_missing" : f === 422 ? "validation" : "internal", message_th: spec.why ?? "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง", message_en: "Something went wrong" } }];
  if (m === "GET" && r === "/boards/b1") {
    const admin = role === "ADMIN", edit = role !== "VIEWER", full = srv === "full";
    const viewerCan = { moveCard: edit, createCard: edit, restoreCard: edit, bulkUpdate: edit, bulkArchive: edit, createColumn: edit, renameColumn: edit, moveColumn: edit, configureColumn: admin, archiveColumn: admin, restoreColumn: admin, rename: admin, archive: admin, ...(full ? { setVisibility: admin, setUnit: admin, manageMembers: admin, createLabel: edit, editLabel: edit, deleteLabel: edit } : {}) };
    return ok({ ...boardOf("b1"), name: d.name, visibility: d.visibility, unitId: d.unitId, role, ...(srv === "old" ? {} : { watching: false, starred: true, viewerCan }) });
  }
  if (m === "GET" && r === "/boards") return ok(BOARD_LIST.map((b) => (b.id === "b1" ? { ...b, name: d.name, unitId: d.unitId, ...(srv === "old" ? {} : { unitName: U[d.unitId] ?? null }) } : b)));
  if (m === "GET" && r === "/boards/b1/access-preview") return srv === "full" ? ok({ losing: 3, gaining: 0, losingAssignees: 1, mirrorsElsewhere: 2, ...spec.preview7 }) : [404, { error: { code: "not_found", message_th: "ไม่พบปลายทางนี้", message_en: "No API operation matches this path." } }];
  if (m === "GET" && r === "/units") return ok(Object.entries(U).map(([id, name]) => ({ id, name })));
  if (m === "GET" && r === "/boards/b1/members") return role === "ADMIN" ? ok(d.members) : [403, { error: { code: "forbidden", message_th: "ต้องเป็นผู้ดูแลบอร์ด" } }];
  if (m === "GET" && r === "/boards/b1/assignees") return ok([...T7().map(({ userId, name }) => ({ userId, name })), { userId: "u5", name: "กล้า" }, { userId: "u6", name: "ฝน" }, { userId: "u7", name: "พนักงานที่ยังไม่ตั้งชื่อ (9k2c)" }]);
  if (m === "GET" && r === "/boards/b1/labels") return ok(d.labels);
  let x;
  if (m === "PATCH" && r === "/boards/b1") { Object.assign(d, body); return ok({ ok: true }); }
  if (m === "POST" && r === "/boards/b1/members") { d.members.push({ userId: body.userId, name: body.userId === "u5" ? "กล้า" : "ฝน", role: body.role, tenantRole: "STAFF" }); return ok({ ok: true }); }
  if ((x = /^\/boards\/b1\/members\/(.+)$/.exec(r))) { if (m === "PATCH") d.members.find((q) => q.userId === x[1]).role = body.role; else d.members = d.members.filter((q) => q.userId !== x[1]); return ok({ ok: true }); }
  if (m === "POST" && r === "/boards/b1/labels") { const l = { id: `ln${++d.n}`, ...body, cardCount: 0 }; d.labels.push(l); return ok(l); }
  if ((x = /^\/labels\/(.+)$/.exec(r))) { if (m === "PATCH") Object.assign(d.labels.find((q) => q.id === x[1]), body); else d.labels = d.labels.filter((q) => q.id !== x[1]); return ok({ ok: true }); }
  return null;
}
const st7 = [{ wait: "kanban.settings.about" }, { sleep: 600 }], mb7 = [{ wait: "kanban.members.row.u1" }, { sleep: 600 }], lb7 = [{ wait: "kanban.labels.row.l1" }, { sleep: 600 }];
const F7 = { srv: "full" }, NOADD = ["kanban.members.add", "kanban.members.access.u2"];
const about = [...st7, { tap: "kanban.settings.about" }, { wait: "kanban.settings.name" }, { sleep: 400 }];
const yes7 = { tap: "kanban.board-menu.confirm" };
const K7A = [
  // ── ตั้งค่าบอร์ด ──
  ...both("settings", { route: SB, writes: [], expect: "4 คน", steps: st7 }),
  { name: "settings-en-light", route: SB, lang: "en", expect: "Members and access", steps: st7 },
  { name: "tab-settings-th-light", route: SB, tab: true, steps: st7 },
  { name: "tab-settings-th-dark", route: SB, tab: true, dark: true, steps: st7 },
  { name: "settings-old-th-light", route: SB, srv: "old", expect: "เฉพาะสมาชิก", steps: st7 },
  { name: "settings-editor-th-light", route: SB, roles: { b1: "EDITOR" }, noGet: /members$/, absent: ["kanban.settings.members"], steps: st7 },
  { name: "settings-viewer-th-light", route: SB, roles: { b1: "VIEWER" }, noGet: /members$/, absent: ["kanban.settings.members"], steps: st7 },
  { name: "settings-part-th-light", route: SB, fail: { "GET /boards/b1/members": 500 }, absent: ["kanban.settings.load-error"], steps: st7 },
  { name: "settings-error-th-light", route: SB, fail: { "GET /boards/b1": "off" }, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.settings.load-error" }, { sleep: 400 }] },
  { name: "menu-th-light", route: B1, expect: "ตั้งค่าบอร์ด", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.menu" }, { wait: "kanban.board-menu.settings" }, { sleep: 500 }] },
  { name: "menu-viewer-th-light", route: B1, roles: { b1: "VIEWER" }, absent: ["kanban.board-menu.settings"], steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.menu" }, { wait: "kanban.board-menu.archived" }, { sleep: 500 }] },
  { name: "menu-open-th-light", route: B1, writes: [], steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.menu" }, { tap: "kanban.board-menu.settings" }, ...st7] },
  ...both("about", { route: SB, absent: ["kanban.settings.sees.TENANT"], expect: "ทั้งกิจการ", steps: about }),
  { name: "about-editor-th-light", route: SB, roles: { b1: "EDITOR" }, writes: [], absent: ["kanban.board-menu.name"], steps: [...about, { tap: "kanban.settings.name" }] },
  { name: "about-full-th-light", route: SB, ...F7, unit7: true, expect: "สาขาป่าตอง", steps: about },
  { name: "rename-th-light", route: SB, steps: [...about, { tap: "kanban.settings.name" }, { wait: "kanban.board-menu.name" }, { sleep: 400 }] },
  { name: "renamed-th-light", route: SB, writes: ["PATCH /boards/b1"], body: { name: "งานร้าน กะตะ" }, expect: "งานร้าน กะตะ", steps: [...about, { tap: "kanban.settings.name" }, { fill: ["kanban.board-menu.name", "งานร้าน กะตะ"] }, { twice: "kanban.board-menu.save" }, { wait: "kanban.settings.name" }, { sleep: 500 }] },
  { name: "rename-failed-th-light", route: SB, fail: { "PATCH /boards/b1": 500 }, value: ["kanban.board-menu.name", "งานร้าน กะตะ"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...about, { tap: "kanban.settings.name" }, { fill: ["kanban.board-menu.name", "งานร้าน กะตะ"] }, { tap: "kanban.board-menu.save" }, { sleep: 700 }] },
  { name: "sees-th-light", route: SB, ...F7, steps: [...about, { tap: "kanban.settings.sees" }, { wait: "kanban.settings.sees.TENANT" }, { sleep: 400 }] },
  ...both("ask-open", { route: SB, ...F7, preview7: { losing: 0, gaining: 5, losingAssignees: 0 }, writes: [], expect: "5 คนจะเปิดบอร์ดนี้ได้เพิ่ม", steps: [...about, { tap: "kanban.settings.sees" }, { tap: "kanban.settings.sees.TENANT" }, { sleep: 400 }] }),
  { name: "ask-close-th-light", route: SB, ...F7, sees7: "TENANT", unit7: true, writes: [], expect: "ในนั้น 1 คนยังมีงานค้างในบอร์ดนี้", steps: [...about, { tap: "kanban.settings.sees" }, { tap: "kanban.settings.sees.PRIVATE" }, { sleep: 400 }] },
  { name: "opened-th-light", route: SB, ...F7, writes: ["PATCH /boards/b1"], body: { visibility: "TENANT" }, expect: "ทุกคนในร้าน", steps: [...about, { tap: "kanban.settings.sees" }, { tap: "kanban.settings.sees.TENANT" }, yes7, { sleep: 600 }] },
  { name: "open-failed-th-light", route: SB, ...F7, fail: { "PATCH /boards/b1": 500 }, expect: "ทดสอบ: ระบบขัดข้อง", steps: [...about, { tap: "kanban.settings.sees" }, { tap: "kanban.settings.sees.TENANT" }, yes7, { sleep: 900 }] },
  { name: "ask-close-nocount-th-light", route: SB, ...F7, sees7: "TENANT", fail: { "GET /boards/b1/access-preview": 500 }, writes: [], expect: "ยกเว้นเจ้าของร้าน", steps: [...about, { tap: "kanban.settings.sees" }, { tap: "kanban.settings.sees.PRIVATE" }, { sleep: 400 }] },
  { name: "about-nounits-th-light", route: SB, ...F7, unit7: true, fail: { "GET /units": 403 }, absent: ["kanban.settings.unit"], steps: about },
  { name: "unit-th-light", route: SB, ...F7, unit7: true, steps: [...about, { tap: "kanban.settings.unit" }, { wait: "kanban.settings.unit.n2" }, { sleep: 400 }] },
  { name: "ask-unit-th-light", route: SB, ...F7, unit7: true, writes: [], expect: "เปลี่ยนสาขาของบอร์ดใช่ไหม", steps: [...about, { tap: "kanban.settings.unit" }, { tap: "kanban.settings.unit.n2" }, { sleep: 400 }] },
  // ── สมาชิก ──
  ...both("members", { route: MB, writes: [], absent: NOADD, expect: "ดูอย่างเดียว", steps: mb7 }),
  { name: "members-en-light", route: MB, lang: "en", absent: NOADD, steps: mb7 },
  { name: "tab-members-th-light", route: MB, tab: true, absent: NOADD, steps: mb7 },
  { name: "members-old-th-light", route: MB, srv: "old", absent: NOADD, steps: mb7 },
  { name: "members-editor-th-light", route: MB, roles: { b1: "EDITOR" }, noGet: /members$/, expect: "ดูรายชื่อได้เฉพาะผู้ดูแลบอร์ด", absent: ["kanban.members.row.u1", ...NOADD], steps: [{ wait: "kanban.members.hidden" }, { sleep: 400 }] },
  { name: "members-noname-th-light", route: MB, team7: T7({ u3: { name: "puk.dive@example.com" }, u4: { name: "081-234-5678" } }), expect: "พนักงานที่ยังไม่ตั้งชื่อ (u3)", steps: mb7 },
  { name: "members-noname-en-light", route: MB, lang: "en", ...F7, team7: T7({ u3: { name: "puk.dive@example.com" } }), expect: "No name yet (u3)", steps: mb7 },
  { name: "members-empty-th-light", route: MB, team7: [], steps: [{ wait: "kanban.members.empty" }, { sleep: 400 }] },
  { name: "members-error-th-light", route: MB, fail: { "GET /boards/b1/members": 500 }, steps: [{ wait: "kanban.members.load-error" }, { sleep: 400 }] },
  ...both("members-full", { route: MB, ...F7, absent: ["kanban.members.access.u1"], steps: mb7 }),
  { name: "members-full-en-light", route: MB, ...F7, lang: "en", steps: mb7 },
  { name: "tab-members-full-th-light", route: MB, ...F7, tab: true, steps: mb7 },
  { name: "tab-members-full-th-dark", route: MB, ...F7, tab: true, dark: true, steps: mb7 },
  ...both("role", { route: MB, ...F7, steps: [...mb7, { tap: "kanban.members.access.u4" }, { wait: "kanban.members.role.EDITOR" }, { sleep: 400 }] }),
  { name: "role-set-th-light", route: MB, ...F7, writes: ["PATCH /boards/b1/members/u4"], body: { role: "EDITOR" }, absent: ["kanban.members.sheet"], steps: [...mb7, { tap: "kanban.members.access.u4" }, { tap: "kanban.members.role.EDITOR" }, { sleep: 600 }] },
  { name: "last-admin-th-light", route: MB, ...F7, team7: T7({ u1: { role: "EDITOR" }, u2: { role: "ADMIN" } }), absent: ["kanban.members.drop", "kanban.members.role.EDITOR"], expect: "เป็นผู้ดูแลคนเดียวในรายชื่อ", steps: [...mb7, { tap: "kanban.members.access.u2" }, { wait: "kanban.members.last-admin" }, { sleep: 400 }] },
  { name: "ask-lower-th-light", route: MB, ...F7, role: "STAFF", team7: T7({ u1: { tenantRole: "STAFF" }, u2: { role: "ADMIN" } }), writes: [], expect: "ลดสิทธิ์ของตัวเองใช่ไหม", steps: [...mb7, { tap: "kanban.members.access.u1" }, { tap: "kanban.members.role.EDITOR" }, { sleep: 400 }] },
  { name: "ask-leave-th-light", route: MB, ...F7, role: "STAFF", team7: T7({ u1: { tenantRole: "STAFF" }, u2: { role: "ADMIN" } }), writes: [], expect: "เอาตัวเองออกจากบอร์ดใช่ไหม", steps: [...mb7, { tap: "kanban.members.access.u1" }, { tap: "kanban.members.drop" }, { sleep: 400 }] },
  ...both("ask-drop", { route: MB, ...F7, writes: [], expect: "เอา นิด ออกจากบอร์ดใช่ไหม", steps: [...mb7, { tap: "kanban.members.access.u4" }, { tap: "kanban.members.drop" }, { sleep: 400 }] }),
  { name: "ask-drop-en-light", route: MB, ...F7, lang: "en", sees7: "TENANT", expect: "can still look", steps: [...mb7, { tap: "kanban.members.access.u4" }, { tap: "kanban.members.drop" }, { sleep: 400 }] },
  { name: "dropped-th-light", route: MB, ...F7, writes: ["DELETE /boards/b1/members/u4"], absent: ["kanban.members.row.u4", "kanban.members.sheet"], steps: [...mb7, { tap: "kanban.members.access.u4" }, { tap: "kanban.members.drop" }, yes7, { sleep: 600 }] },
  { name: "drop-failed-th-light", route: MB, ...F7, fail: { "DELETE /boards/b1/members/u4": 500 }, expect: "ทดสอบ: ระบบขัดข้อง", steps: [...mb7, { tap: "kanban.members.access.u4" }, { tap: "kanban.members.drop" }, yes7, { wait: "kanban.members.error" }, { wait: "kanban.members.row.u4" }, { sleep: 500 }] },
  ...both("add", { route: MB, ...F7, absent: ["kanban.members.pick.u4"], expect: "เพิ่ม 2 คน", steps: [...mb7, { tap: "kanban.members.add" }, { tap: "kanban.members.pick.u5" }, { tap: "kanban.members.pick.u6" }, { sleep: 400 }] }),
  { name: "tab-add-th-light", route: MB, ...F7, tab: true, absent: ["kanban.members.add"], steps: [...mb7, { tap: "kanban.members.add" }, { tap: "kanban.members.pick.u5" }, { sleep: 400 }] },
  { name: "added-th-light", route: MB, ...F7, writes: ["POST /boards/b1/members", "POST /boards/b1/members"], body: { userId: "u6", role: "VIEWER" }, steps: [...mb7, { tap: "kanban.members.add" }, { tap: "kanban.members.pick.u5" }, { tap: "kanban.members.pick.u6" }, { tap: "kanban.members.as.VIEWER" }, { twice: "kanban.members.save" }, { wait: "kanban.members.row.u6" }, { sleep: 600 }] },
  { name: "add-denied-th-light", route: MB, ...F7, fail: { "POST /boards/b1/members": 403 }, writes: ["POST /boards/b1/members"], absent: [...NOADD, "kanban.members.row.u5"], expect: "คุณยังไม่มีสิทธิ์จัดการสมาชิกของบอร์ดนี้", steps: [...mb7, { tap: "kanban.members.add" }, { tap: "kanban.members.pick.u5" }, { tap: "kanban.members.save" }, { wait: "kanban.members.error" }, { sleep: 500 }] },
  // ── ป้าย ──
  ...both("labels", { route: LBL, writes: [], expect: "7 การ์ด", steps: lb7 }),
  { name: "labels-viewer-th-light", route: LBL, roles: { b1: "VIEWER" }, absent: ["kanban.labels.add"], steps: lb7 },
  { name: "labels-editor-th-light", route: LBL, roles: { b1: "EDITOR" }, steps: [...lb7, { wait: "kanban.labels.add" }] },
  { name: "labels-old-th-light", route: LBL, srv: "old", steps: [...lb7, { wait: "kanban.labels.add" }] },
  { name: "labels-empty-th-light", route: LBL, labels7: [], steps: [{ wait: "kanban.labels.empty" }, { sleep: 400 }] },
  { name: "labels-full-th-light", route: LBL, ...F7, expect: "แตะป้ายเพื่อแก้ชื่อ", steps: lb7 },
  { name: "labels-full-en-light", route: LBL, ...F7, lang: "en", steps: lb7 },
  { name: "tab-labels-th-light", route: LBL, tab: true, steps: lb7 },
  { name: "tab-labels-full-th-dark", route: LBL, ...F7, tab: true, dark: true, steps: lb7 },
  ...both("label-add", { route: LBL, steps: [...lb7, { tap: "kanban.labels.add" }, { type: ["kanban.labels.name", "รอลูกค้า"] }, { tap: "kanban.labels.color.PURPLE" }, { sleep: 400 }] }),
  { name: "label-added-th-light", route: LBL, writes: ["POST /boards/b1/labels"], body: { name: "รอลูกค้า", color: "PURPLE" }, expect: "รอลูกค้า", absent: ["kanban.labels.sheet"], steps: [...lb7, { tap: "kanban.labels.add" }, { type: ["kanban.labels.name", "รอลูกค้า"] }, { tap: "kanban.labels.color.PURPLE" }, { twice: "kanban.labels.submit" }, { wait: "kanban.labels.row.ln1" }, { sleep: 500 }] },
  { name: "label-same-th-light", route: LBL, writes: [], expect: "มีป้ายชื่อนี้ในบอร์ดแล้ว", steps: [...lb7, { tap: "kanban.labels.add" }, { type: ["kanban.labels.name", "ด่วน"] }, { tap: "kanban.labels.submit" }, { sleep: 400 }] },
  { name: "label-add-failed-th-light", route: LBL, fail: { "POST /boards/b1/labels": 422 }, why: "ป้ายกำกับได้สูงสุด 30 ป้ายต่อบอร์ด — ลบป้ายที่ไม่ได้ใช้ก่อน", value: ["kanban.labels.name", "รอลูกค้า"], expect: "สูงสุด 30 ป้าย", steps: [...lb7, { tap: "kanban.labels.add" }, { type: ["kanban.labels.name", "รอลูกค้า"] }, { tap: "kanban.labels.submit" }, { sleep: 700 }] },
  { name: "label-denied-th-light", route: LBL, fail: { "POST /boards/b1/labels": 403 }, absent: ["kanban.labels.add", "kanban.labels.sheet"], expect: "คุณยังไม่มีสิทธิ์จัดการป้ายของบอร์ดนี้", steps: [...lb7, { tap: "kanban.labels.add" }, { type: ["kanban.labels.name", "รอลูกค้า"] }, { tap: "kanban.labels.submit" }, { wait: "kanban.labels.error" }, { sleep: 500 }] },
  { name: "label-late-th-light", route: SB, fail: { "POST /boards/b1/labels": "late" }, expect: "ตั้งค่าของบอร์ด “งานร้าน ป่าตอง” บางอย่างยังไม่ได้บันทึก · เชื่อมต่อไม่ได้", steps: [...st7, { tap: "kanban.settings.labels" }, ...lb7, { tap: "kanban.labels.add" }, { type: ["kanban.labels.name", "รอลูกค้า"] }, { all: ["kanban.labels.submit"] }, { all: ["kanban.labels.back"] }, { wait: "kanban.settings.error" }, { sleep: 500 }] },
  ...both("label-edit", { route: LBL, ...F7, steps: [...lb7, { tap: "kanban.labels.row.l3" }, { wait: "kanban.labels.name" }, { sleep: 400 }] }),
  { name: "label-edited-th-light", route: LBL, ...F7, writes: ["PATCH /labels/l3"], body: { name: "ขายหน้าร้าน" }, expect: "ขายหน้าร้าน", steps: [...lb7, { tap: "kanban.labels.row.l3" }, { fill: ["kanban.labels.name", "ขายหน้าร้าน"] }, { tap: "kanban.labels.submit" }, { sleep: 700 }] },
  ...both("ask-label", { route: LBL, ...F7, writes: [], expect: "ลบป้าย “งานขาย” ใช่ไหม", steps: [...lb7, { tap: "kanban.labels.row.l3" }, { tap: "kanban.labels.drop" }, { sleep: 400 }] }),
  { name: "label-dropped-th-light", route: LBL, ...F7, writes: ["DELETE /labels/l3"], absent: ["kanban.labels.row.l3", "kanban.labels.sheet"], steps: [...lb7, { tap: "kanban.labels.row.l3" }, { tap: "kanban.labels.drop" }, yes7, { sleep: 600 }] },
  { name: "label-drop-failed-th-light", route: LBL, ...F7, fail: { "DELETE /labels/l3": 500 }, expect: "ทดสอบ: ระบบขัดข้อง", steps: [...lb7, { tap: "kanban.labels.row.l3" }, { tap: "kanban.labels.drop" }, yes7, { wait: "kanban.labels.error" }, { wait: "kanban.labels.row.l3" }, { sleep: 500 }] },
  { name: "tab-label-edit-th-light", route: LBL, ...F7, tab: true, steps: [...lb7, { tap: "kanban.labels.row.l3" }, { wait: "kanban.labels.name" }, { sleep: 400 }] },
];
SHOTS.push(...K7A.map((x) => ({ k5: true, k5b: true, k5c: true, k7: true, ...x, name: `8-${x.name}` })));
// ───────── กฎอัตโนมัติ · รายงาน (K7b) ─────────
// fail: {"METHOD ทาง": 403 (scope_missing)|"403f" (forbidden)|500|"off"|"hang"|"unknown"} · next7b: true (boards.list ส่ง openCount/overdueCount แบบรุ่นถัดไป · ค่าเริ่ม = production ไม่ส่ง) · noBoards7b / oneBoard7b · rules7b: {b1:[…]} · runs7b: จำนวนแถวประวัติ
// ตัวเลขต่อบอร์ด (OPEN7) ใช้ทั้ง boards.list (รุ่นถัดไป) และ overview ?group=board (production) · รายงานกรองตาม boardId จริง (ลดตามสัดส่วนบอร์ด)
const OPEN7 = { b1: [14, 3], b6: [7, 1], b7: [5, 0] };
const RB = "/kanban/rules/b1?sys=kb1", RP = "/kanban/reports?sys=kb1";
const RULE = (id, name, sentence, o = {}) => ({ id, name, kind: o.kind ?? "RULE", event: null, enabled: o.on ?? true, runsThisMonth: o.runs ?? 0, sentence, conditions: [], actions: [{ type: "notify", params: {} }], scheduleCron: null, dueOffsetDays: null });
const RULES7 = () => ({
  b1: [
    RULE("ru1", "งานเสร็จแล้วแจ้งเจ้าของ", "เมื่อการ์ดถูกย้ายเข้าคอลัมน์ “เสร็จแล้ว” ในบอร์ดนี้ ให้ทำ แจ้งเตือนผู้ดูแลบอร์ด “งานเสร็จแล้ว”", { runs: 3 }),
    RULE("ru2", "งานด่วนมอบให้ผู้จัดการ", "เมื่อมีการติดป้าย “ด่วน” ในบอร์ดนี้ ให้ทำ มอบหมายให้ สมชาย", { runs: 2 }),
    RULE("ru3", "เตือนงานเลยกำหนด", "ทุกวัน 08:00 ให้ทำ แจ้งเตือนผู้รับผิดชอบ “งานเลยกำหนดแล้ว”", { kind: "SCHEDULED", runs: 9 }),
    RULE("ru4", "ปุ่มลัด: ส่งสรุปงานประจำวัน", "เมื่อกดปุ่ม “ส่งสรุปงานประจำวัน” บนบอร์ด ให้ทำ เขียนความเห็น “ส่งสรุปแล้ว”", { kind: "BOARD_BUTTON", on: false }),
  ],
  b6: [RULE("ru5", "ลูกค้าใหม่แจ้งทีมขาย", "เมื่อมีการ์ดใหม่ในบอร์ดนี้ ให้ทำ แจ้งเตือนผู้ดูแลบอร์ด “มีลูกค้าใหม่”", { runs: 5 }), RULE("ru6", "ใบเสนอราคาครบ 3 วัน", "3 วันหลังครบกำหนด ให้ทำ เขียนความเห็น “ตามลูกค้าต่อ”", { kind: "DUE_DATE" })],
  b7: [],
});
const RUNS7 = (n) => Array.from({ length: n }, (_, i) => {
  const at = new Date(Date.parse(NOW) - (i * 47 + 12) * 60_000).toISOString();
  const bad = i === 2 ? "การกระทำที่ 2 (ย้ายไปคอลัมน์): คอลัมน์เต็ม (5/5) — ปิดงานที่ค้างก่อน" : i === 5 ? "การกระทำที่ 1 (ยิงเว็บฮุคไป): connect ECONNREFUSED 10.0.0.1:443" : i === 4 ? "due:2026-12-26 · การกระทำที่ 1 (ย้ายไปคอลัมน์): คอลัมน์เต็ม (5/5)" : i === 6 ? "due:2026-12-26 · การกระทำที่ 2 (ยิงเว็บฮุคไป): ปลายทางตอบรหัส 500" : null;
  return { id: `run${i + 1}`, ruleId: "ru1", ruleName: i === 7 ? "กฎที่ถูกลบไปแล้ว" : ["งานเสร็จแล้วแจ้งเจ้าของ", "งานด่วนมอบให้ผู้จัดการ", "เตือนงานเลยกำหนด"][i % 3], status: bad ? "FAILED" : "OK", detail: bad, cardId: i % 2 ? null : `r${(i % 5) + 1}`, cardTitle: i % 2 ? null : ["เติมถังอากาศ 12 ใบ", "ต่อทะเบียนเรือ Sea Fox", "ทำใบเสนอราคาทริป 3 วัน"][i % 3], createdAt: at };
});
const WEEKS7 = () => Array.from({ length: 8 }, (_, i) => ({ weekStart: new Date(Date.parse("2024-11-04T00:00:00+07:00") + i * 7 * 86_400_000 + 7 * 3600_000).toISOString().slice(0, 10), created: [9, 12, 7, 11, 14, 10, 8, 13][i], completed: [6, 10, 9, 8, 12, 11, 7, 10][i] }));
function k7bApi(m, r, q, raw, spec, h) {
  const ok = (data, x = {}) => [200, { data, ...x }];
  const f = spec.fail?.[`${m} ${r}`];
  if (f === "hang") return "hang";
  if (f === "off") return "off";
  if (f === "403f") return [403, { error: { code: "forbidden", message_th: "ต้องเป็นผู้ดูแลบอร์ดนี้", message_en: "Forbidden" } }];
  if (f === "unknown") return [404, { error: { code: "not_found", message_th: "ไม่พบปลายทางนี้", message_en: "No API operation matches this path." } }];
  if (f) return [f, { error: { code: f === 403 ? "scope_missing" : "internal", message_th: f === 403 ? "ต้องเป็นผู้ดูแลบอร์ดและมีสิทธิ์ตั้งกฎอัตโนมัติ" : "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง", message_en: f === 403 ? "Forbidden" : "Something went wrong" } }];
  const body = raw ? JSON.parse(raw) : {};
  h.k7b ??= { rules: spec.rules7b ?? RULES7(), runs: RUNS7(spec.runs7b ?? 36) };
  const d = h.k7b;
  let x;
  if (m === "GET" && r === "/boards") return ok(spec.noBoards7b ? [] : BOARD_LIST.slice(0, spec.oneBoard7b ? 1 : 3).map((b, i) => ({ ...b, ...(spec.next7b ? { openCount: OPEN7[b.id]?.[0] ?? 0, overdueCount: OPEN7[b.id]?.[1] ?? 0 } : {}) })));
  if (m === "GET" && (x = /^\/boards\/([^/]+)\/automation\/rules$/.exec(r))) return ok(d.rules[x[1]] ?? []);
  if (m === "PUT" && (x = /^\/automation\/rules\/([^/]+)\/toggle$/.exec(r))) { for (const l of Object.values(d.rules)) { const q2 = l.find((y) => y.id === x[1]); if (q2) q2.enabled = body.enabled; } return ok({ ok: true, ruleId: x[1], enabled: body.enabled }); }
  if (m === "DELETE" && (x = /^\/automation\/rules\/([^/]+)$/.exec(r))) { if (body.confirm !== true || !(body.reason?.length >= 5)) return [422, { error: { code: "confirm_required", message_th: "ขาด confirm" } }]; for (const k of Object.keys(d.rules)) d.rules[k] = d.rules[k].filter((y) => y.id !== x[1]); return ok({ ok: true, ruleId: x[1] }); }
  if (m === "GET" && /^\/boards\/[^/]+\/automation\/runs$/.test(r)) { const take = Number(q.take ?? 50), from = q.cursor ? Number(q.cursor) : 0; const items = d.runs.slice(from, from + take); return ok({ items, nextCursor: from + take < d.runs.length ? String(from + take) : null, usage: { used: d.runs.length ? 14 : 0, limit: 1000 } }); }
  const part = (n) => (q.boardId ? Math.ceil(n / 3) : n); // รายงานของบอร์ดเดียว = ตัวเลขน้อยลง (ตัวจำลองกรองตาม boardId จริง)
  if (m === "GET" && r === "/reports/workload") return ok({ rows: [["u1", "ธนา", 12, 3, 4, 9], ["u2", "สมชาย", 9, 1, 2, 7], ["u3", "ปุ๊ก", 8, 0, 3, 5], ["u4", "นิด", 4, 0, 1, 2], ["none", "ไม่มีผู้รับผิดชอบ", 3, 1, 0, 0]].map(([userId, name, open, overdue, dueWeek, done30d]) => ({ userId, name, open: part(open), overdue: part(overdue), dueWeek: part(dueWeek), done30d: part(done30d) })) });
  if (m === "GET" && r === "/reports/overdue") return ok({ total: 7, rows: [["r2", "ต่อทะเบียนเรือ Sea Fox", "งานร้าน ป่าตอง", "รอทำ", 3, "สมชาย"], ["o2", "เปลี่ยนน้ำมันเครื่องเรือ", "ซ่อมบำรุงเรือ", "รอทำ", 1, "สมชาย"], ["o3", "ส่งใบเสนอราคากลุ่มบริษัท", "งานขาย", "กำลังคุย", 1, "ธนา"], ["o9", "ตามจ่ายค่าท่าเรือ", "งานร้าน ป่าตอง", "รอทำ", 0, null]].map(([cardId, title, boardName, columnName, daysOverdue, who]) => ({ cardId, cardNo: 1, title, boardId: "b1", boardName, columnName, dueAt: D("2024-12-21T20:00:00+07:00"), daysOverdue, assignees: who ? [{ userId: "u2", name: who }] : [] })) });
  if (m === "GET" && r === "/reports/throughput") return ok({ weeks: WEEKS7() });
  if (m === "GET" && r === "/reports/aging") return ok({ buckets: [{ key: "0-7", label: "0-7 วัน", count: 14 }, { key: "8-14", label: "8-14 วัน", count: 6 }, { key: "15-30", label: "15-30 วัน", count: 3 }, { key: "31+", label: "31+ วัน", count: 1 }], byColumn: [{ boardId: "b1", boardName: "งานร้าน ป่าตอง", columnName: "รอทำ", open: 9, avgDays: 12.4, maxDays: 38 }, { boardId: "b6", boardName: "งานขาย", columnName: "กำลังคุย", open: 5, avgDays: 6.2, maxDays: 15 }] });
  if (m === "GET" && r === "/overview" && q.group === "board") { const ids = Object.keys(OPEN7); return ok({ rows: [], total: 0, page: 1, pageSize: 1, boards: ids.map((id) => ({ id, name: id, color: "SLATE", count: OPEN7[id][0] })), groups: ids.filter((id) => OPEN7[id][1] > 0).map((id) => ({ key: id, label: id, rowIds: Array.from({ length: OPEN7[id][1] }, (_, i) => `${id}-${i}`) })) }); }
  if (m === "GET" && r === "/overview") { const who = q.assignee; const rows = OV.filter((y) => y.assignees[0]?.userId === who); return ok({ rows, total: rows.length, page: 1, pageSize: 200, boards: [...new Map(rows.map((y) => [y.boardId, { id: y.boardId, name: y.boardName, color: "SLATE", count: 1 }])).values()], groups: [] }); }
  return null;
}
const rl7 = [{ wait: "kanban.rules.row.ru1" }, { sleep: 700 }], rp7 = [{ wait: "kanban.reports.people.u1" }, { sleep: 700 }];
const tabRp = (tab, wait) => [{ wait: "kanban.reports.tab.workload" }, { tap: `kanban.reports.tab.${tab}` }, { wait }, { sleep: 600 }];
const K7B = [
  // ── กฎ ──
  ...both("rules", { route: RB, writes: [], expect: "กฎของบอร์ดนี้", steps: rl7 }),
  { name: "rules-en-light", route: RB, lang: "en", writes: [], expect: "Rules on this board", steps: rl7 },
  { name: "tab-rules-th-light", route: RB, tab: true, writes: [], steps: rl7 },
  { name: "tab-rules-th-dark", route: RB, tab: true, dark: true, writes: [], steps: rl7 },
  { name: "rules-empty-th-light", route: "/kanban/rules/b7?sys=kb1", expect: "บอร์ดนี้ยังไม่มีกฎอัตโนมัติ", steps: [{ wait: "kanban.rules.empty" }, { wait: "kanban.rules.history" }, { sleep: 400 }] },
  { name: "rules-empty-runs-th-light", route: "/kanban/rules/b7?sys=kb1", runs7b: 0, writes: [], expect: "ยังไม่มีกฎที่ทำงาน", steps: [{ wait: "kanban.rules.empty" }, { tap: "kanban.rules.history" }, { wait: "kanban.rules.runs-empty" }, { sleep: 400 }] },
  { name: "rules-pick-th-light", route: "/kanban/rules/pick?sys=kb1", writes: [], steps: rl7 },
  { name: "rules-denied-th-light", route: RB, fail: { "GET /boards/b1/automation/rules": 403 }, expect: "ต้องเป็นผู้ดูแลบอร์ดและมีสิทธิ์ตั้งกฎอัตโนมัติ", steps: [{ wait: "kanban.rules.denied" }, { sleep: 500 }] },
  { name: "rules-denied-next-th-light", route: "/kanban/rules/pick?sys=kb1", fail: { "GET /boards/b1/automation/rules": "403f" }, expect: "ลูกค้าใหม่แจ้งทีมขาย", writes: [], steps: [{ wait: "kanban.rules.row.ru5" }, { sleep: 500 }] },
  { name: "rules-pick-scope-th-light", route: "/kanban/rules/pick?sys=kb1", fail: { "GET /boards/b1/automation/rules": 403 }, expect: "ต้องเป็นผู้ดูแลบอร์ดและมีสิทธิ์ตั้งกฎอัตโนมัติ", absent: ["kanban.rules.no-board"], noGet: /^\/boards\/b[67]\/automation\/rules$/, steps: [{ wait: "kanban.rules.denied" }, { sleep: 600 }] },
  // ข1: ถูกปฏิเสธรายบอร์ดครบทุกใบ — จอต้องนิ่ง (calm = สคริปต์แทบไม่ทำงานใน 1.5 วินาทีหลังวาดเสร็จ)
  ...both("rules-pick-all-denied", { route: "/kanban/rules/pick?sys=kb1", calm: true, fail: { "GET /boards/b1/automation/rules": "403f", "GET /boards/b6/automation/rules": "403f", "GET /boards/b7/automation/rules": "403f" }, expect: "ต้องเป็นผู้ดูแลบอร์ดและมีสิทธิ์ตั้งกฎอัตโนมัติ", absent: ["kanban.rules.no-board", "kanban.rules.add"], writes: [], steps: [{ wait: "kanban.rules.denied" }, { sleep: 600 }] }),
  { name: "menu-all-denied-th-light", route: "/kanban?sys=kb1", k6: true, calm: true, fail: { "GET /boards/b1/automation/rules": "403f", "GET /boards/b6/automation/rules": "403f", "GET /boards/b7/automation/rules": "403f" }, absent: ["kanban.home.menu.rules"], steps: [...home, { tap: "kanban.home.menu" }, { tap: "kanban.home.menu.rules" }, { wait: "kanban.rules.denied" }, { tap: "kanban.rules.back" }, { wait: "kanban.home.task.r1" }, { tap: "kanban.home.menu" }, { wait: "kanban.home.menu.reports" }, { sleep: 400 }] },
  { name: "rules-pick-missing-th-light", route: "/kanban/rules/pick?sys=kb1", fail: { "GET /boards/b1/automation/rules": "unknown" }, expect: "กฎอัตโนมัติยังใช้ในแอปไม่ได้", absent: ["kanban.rules.no-board"], steps: [{ wait: "kanban.rules.denied" }, { sleep: 500 }] },
  { name: "rules-noboard-th-light", route: "/kanban/rules/pick?sys=kb1", noBoards7b: true, expect: "ร้านนี้ยังไม่มีบอร์ด", steps: [{ wait: "kanban.rules.no-board" }, { sleep: 400 }] },
  { name: "rules-oneboard-th-light", route: RB, oneBoard7b: true, writes: [], steps: [...rl7, { wait: "kanban.rules.board-name" }] },
  { name: "rules-missing-th-light", route: RB, fail: { "GET /boards/b1/automation/rules": "unknown" }, expect: "กฎอัตโนมัติยังใช้ในแอปไม่ได้", steps: [{ wait: "kanban.rules.denied" }, { sleep: 500 }] },
  { name: "rules-error-th-light", route: RB, fail: { "GET /boards/b1/automation/rules": "off" }, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.rules.load-error" }, { sleep: 400 }] },
  { name: "rule-switched-th-light", route: RB, writes: ["PUT /automation/rules/ru4/toggle"], body: { enabled: true }, steps: [...rl7, { tap: "kanban.rules.switch.ru4" }, { sleep: 800 }] },
  { name: "rule-switch-failed-th-light", route: RB, fail: { "PUT /automation/rules/ru4/toggle": 500 }, writes: ["PUT /automation/rules/ru4/toggle"], expect: "เปลี่ยนสวิตช์ของกฎ “ปุ่มลัด: ส่งสรุปงานประจำวัน” ไม่สำเร็จ · ทดสอบ: ระบบขัดข้อง", steps: [...rl7, { tap: "kanban.rules.switch.ru4" }, { sleep: 1000 }] },
  { name: "rule-switch-denied-th-light", route: RB, fail: { "PUT /automation/rules/ru4/toggle": 403 }, writes: ["PUT /automation/rules/ru4/toggle"], expect: "คุณยังไม่มีสิทธิ์ตั้งกฎอัตโนมัติของบอร์ดนี้", steps: [...rl7, { tap: "kanban.rules.switch.ru4" }, { sleep: 1000 }] },
  ...both("rule-sheet", { route: RB, writes: [], expect: "เมื่อมีการติดป้าย", steps: [...rl7, { tap: "kanban.rules.row.ru2" }, { wait: "kanban.rules.sheet" }, { sleep: 500 }] }),
  { name: "rule-sheet-en-light", route: RB, lang: "en", writes: [], steps: [...rl7, { tap: "kanban.rules.row.ru3" }, { wait: "kanban.rules.sheet" }, { sleep: 500 }] },
  { name: "tab-rule-sheet-th-light", route: RB, tab: true, writes: [], steps: [...rl7, { tap: "kanban.rules.row.ru2" }, { wait: "kanban.rules.sheet" }, { sleep: 500 }] },
  ...both("rule-ask", { route: RB, writes: [], expect: "ลบกฎ “งานด่วนมอบให้ผู้จัดการ” ใช่ไหม?", steps: [...rl7, { tap: "kanban.rules.row.ru2" }, { tap: "kanban.rules.drop" }, { sleep: 500 }] }),
  { name: "rule-dropped-th-light", route: RB, writes: ["DELETE /automation/rules/ru2"], body: { confirm: true, reason: "ลบกฎจากแอป Lekha" }, absent: ["kanban.rules.row.ru2", "kanban.rules.sheet"], expect: "ลบกฎ “งานด่วนมอบให้ผู้จัดการ” แล้ว", steps: [...rl7, { tap: "kanban.rules.row.ru2" }, { tap: "kanban.rules.drop" }, yes7, { sleep: 900 }] },
  { name: "rule-drop-busy-th-light", route: RB, fail: { "DELETE /automation/rules/ru2": "hang" }, writes: ["DELETE /automation/rules/ru2"], expect: "ลบกฎ “งานด่วนมอบให้ผู้จัดการ” ใช่ไหม?", steps: [...rl7, { tap: "kanban.rules.row.ru2" }, { tap: "kanban.rules.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 500 }, { tap: "kanban.board-menu.cancel" }, { sleep: 500 }] },
  { name: "rule-drop-busy-en-dark", route: RB, lang: "en", dark: true, fail: { "DELETE /automation/rules/ru2": "hang" }, writes: ["DELETE /automation/rules/ru2"], steps: [...rl7, { tap: "kanban.rules.row.ru2" }, { tap: "kanban.rules.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 500 }, { tap: "kanban.board-menu.cancel" }, { sleep: 500 }] },
  { name: "menu-two-th-light", route: "/kanban?tab=boards", k6: true, two: true, writes: [], expect: "กฎอัตโนมัติ · ", steps: [{ wait: "kanban.home.menu" }, { sleep: 1500 }, { tap: "kanban.home.menu" }, { wait: "kanban.home.menu.rules" }, { sleep: 400 }] },
  { name: "rule-drop-failed-th-light", route: RB, fail: { "DELETE /automation/rules/ru2": 500 }, writes: ["DELETE /automation/rules/ru2"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...rl7, { tap: "kanban.rules.row.ru2" }, { tap: "kanban.rules.drop" }, yes7, { sleep: 900 }] },
  // ── ประวัติ ──
  ...both("runs", { route: RB, writes: [], expect: "เดือนนี้ใช้ไป 14 จาก 1000 ครั้ง", steps: [...rl7, { tap: "kanban.rules.history" }, { wait: "kanban.rules.run.run1" }, { sleep: 600 }] }),
  { name: "runs-en-light", route: RB, lang: "en", writes: [], steps: [...rl7, { tap: "kanban.rules.history" }, { wait: "kanban.rules.run.run1" }, { sleep: 600 }] },
  { name: "runs-failed-th-light", route: RB, writes: [], expect: "ทำไม่สำเร็จที่ขั้นที่ 2 (ย้ายไปคอลัมน์) — คอลัมน์เต็ม (5/5) — ปิดงานที่ค้างก่อน", steps: [...rl7, { tap: "kanban.rules.history" }, { wait: "kanban.rules.run.run3" }, { sleep: 600 }] },
  { name: "runs-due-failed-th-light", route: RB, writes: [], expect: "ทำไม่สำเร็จที่ขั้นที่ 1 (ย้ายไปคอลัมน์) — คอลัมน์เต็ม (5/5)", steps: [...rl7, { tap: "kanban.rules.history" }, { wait: "kanban.rules.run.run5" }, { sleep: 600 }] },
  { name: "runs-more-th-light", route: RB, writes: [], expect: "ดูเพิ่ม", steps: [...rl7, { tap: "kanban.rules.history" }, { wait: "kanban.rules.runs-more" }, { sleep: 300 }] },
  { name: "runs-paged-th-light", route: RB, writes: [], absent: ["kanban.rules.runs-more"], steps: [...rl7, { tap: "kanban.rules.history" }, { tap: "kanban.rules.runs-more" }, { wait: "kanban.rules.run.run36" }, { sleep: 500 }] },
  { name: "runs-empty-th-light", route: RB, runs7b: 0, expect: "ยังไม่มีกฎที่ทำงาน", steps: [...rl7, { tap: "kanban.rules.history" }, { wait: "kanban.rules.runs-empty" }, { sleep: 500 }] },
  { name: "runs-error-th-light", route: RB, fail: { "GET /boards/b1/automation/runs": 500 }, steps: [...rl7, { tap: "kanban.rules.history" }, { wait: "kanban.rules.runs-error" }, { sleep: 500 }] },
  // ── รายงาน ──
  ...both("workload", { route: RP, writes: [], expect: "แตะชื่อเพื่อดูรายการงานของคนนั้น", absent: ["kanban.reports.export"], steps: rp7 }),
  { name: "workload-en-light", route: RP, lang: "en", writes: [], expect: "Tap a name to see that person's work", steps: rp7 },
  { name: "tab-workload-th-light", route: RP, tab: true, writes: [], steps: rp7 },
  { name: "tab-workload-th-dark", route: RP, tab: true, dark: true, writes: [], steps: rp7 },
  { name: "tab-workload-en-light", route: RP, tab: true, lang: "en", writes: [], steps: rp7 },
  { name: "person-th-light", route: RP, writes: [], expect: "ค้าง 12 · เลยกำหนด 3", steps: [...rp7, { tap: "kanban.reports.people.u1" }, { wait: "kanban.reports.person.r1" }, { sleep: 500 }] },
  { name: "person-dark-th-dark", route: RP, dark: true, writes: [], steps: [...rp7, { tap: "kanban.reports.people.u1" }, { wait: "kanban.reports.person.r1" }, { sleep: 500 }] },
  { name: "person-none-th-light", route: RP, writes: [], absent: ["kanban.reports.person-sheet", "kanban.reports.people.none"], steps: [...rp7, { wait: "kanban.reports.people" }, { sleep: 300 }] },
  { name: "person-error-th-light", route: RP, fail: { "GET /overview": 500 }, steps: [...rp7, { tap: "kanban.reports.people.u1" }, { wait: "kanban.reports.person-error" }, { sleep: 500 }] },
  ...both("late", { route: RP, writes: [], expect: "เลย 3 วัน", steps: tabRp("overdue", "kanban.reports.late.r2") }),
  { name: "late-more-th-light", route: RP, writes: [], expect: "แสดง 4 งานที่เลยมานานที่สุด จากทั้งหมด 7", steps: tabRp("overdue", "kanban.reports.late.r2") },
  { name: "tab-late-th-light", route: RP, tab: true, writes: [], steps: tabRp("overdue", "kanban.reports.late.r2") },
  { name: "open-th-light", route: RP, writes: [], expect: "งานค้างแต่ละบอร์ด", steps: tabRp("open", "kanban.reports.open-bars") },
  { name: "open-dark-th-dark", route: RP, dark: true, writes: [], steps: tabRp("open", "kanban.reports.open-bars") },
  { name: "open-next-th-light", route: RP, next7b: true, writes: [], expect: "งานค้างแต่ละบอร์ด", steps: tabRp("open", "kanban.reports.open-bars") },
  { name: "open-none-th-light", route: RP, fail: { "GET /overview": "unknown" }, writes: [], expect: "ยังดูตัวเลขงานค้างของแต่ละบอร์ดในแอปไม่ได้", steps: tabRp("open", "kanban.reports.open-none") },
  { name: "open-noboard-th-light", route: RP, noBoards7b: true, writes: [], expect: "ร้านนี้ยังไม่มีบอร์ด", steps: tabRp("open", "kanban.reports.no-board") },
  { name: "open-picked-th-light", route: RP, writes: [], steps: [...tabRp("open", "kanban.reports.open-bars"), { tap: "kanban.reports.board" }, { tap: "kanban.reports.board.b6" }, { sleep: 900 }] },
  ...both("through", { route: RP, writes: [], expect: "สร้างใหม่เทียบกับเสร็จ รายสัปดาห์", steps: tabRp("throughput", "kanban.reports.throughput") }),
  { name: "through-en-light", route: RP, lang: "en", writes: [], steps: tabRp("throughput", "kanban.reports.throughput") },
  ...both("aging", { route: RP, writes: [], expect: "งานค้างมานานแค่ไหน", steps: tabRp("aging", "kanban.reports.age-bars") }),
  { name: "aging-en-light", route: RP, lang: "en", writes: [], steps: tabRp("aging", "kanban.reports.age-bars") },
  { name: "board-sheet-th-light", route: RP, writes: [], steps: [...rp7, { tap: "kanban.reports.board" }, { wait: "kanban.reports.board.b6" }, { sleep: 400 }] },
  { name: "board-picked-th-light", route: RP, writes: [], expect: "งานขาย", steps: [...rp7, { tap: "kanban.reports.board" }, { tap: "kanban.reports.board.b6" }, { sleep: 900 }] },
  { name: "reports-denied-th-light", route: RP, fail: { "GET /reports/workload": 403 }, expect: "ต้องได้รับสิทธิ์ดูรายงานจากเจ้าของร้านก่อน", absent: ["kanban.reports.tab.workload"], steps: [{ wait: "kanban.reports.denied" }, { sleep: 500 }] },
  { name: "reports-missing-th-light", route: RP, fail: { "GET /reports/workload": "unknown" }, expect: "รายงานยังใช้ในแอปไม่ได้", steps: [{ wait: "kanban.reports.denied" }, { sleep: 500 }] },
  { name: "reports-error-th-light", route: RP, fail: { "GET /reports/workload": "off" }, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.reports.load-error" }, { sleep: 400 }] },
  // ── ทางเข้า ──
  { name: "menu-th-light", route: "/kanban?sys=kb1", k6: true, expect: "กฎอัตโนมัติ", steps: [...home, { tap: "kanban.home.menu" }, { wait: "kanban.home.menu.rules" }, { sleep: 400 }] },
  { name: "menu-reports-th-light", route: "/kanban?sys=kb1", k6: true, writes: [], steps: [...home, { tap: "kanban.home.menu" }, { tap: "kanban.home.menu.reports" }, ...rp7] },
  { name: "menu-rules-th-light", route: "/kanban?sys=kb1", k6: true, writes: [], steps: [...home, { tap: "kanban.home.menu" }, { tap: "kanban.home.menu.rules" }, ...rl7] },
  { name: "menu-denied-th-light", route: "/kanban?sys=kb1", k6: true, fail: { "GET /reports/workload": 403 }, absent: ["kanban.home.menu.reports"], steps: [...home, { tap: "kanban.home.menu" }, { tap: "kanban.home.menu.reports" }, { wait: "kanban.reports.denied" }, { tap: "kanban.reports.back" }, { wait: "kanban.home.task.r1" }, { tap: "kanban.home.menu" }, { wait: "kanban.home.menu.rules" }, { sleep: 400 }] },
  { name: "settings-rules-th-light", route: SB, k7: true, expect: "กฎอัตโนมัติ", steps: [...st7, { wait: "kanban.settings.rules" }] },
  { name: "settings-rules-editor-th-light", route: SB, k7: true, roles: { b1: "EDITOR" }, absent: ["kanban.settings.rules"], steps: st7 },
  { name: "settings-rules-open-th-light", route: SB, k7: true, steps: [...st7, { tap: "kanban.settings.rules" }, ...rl7] },
];
SHOTS.push(...K7B.map((x) => ({ k5: true, k5b: true, k5c: true, k7b: true, ...x, name: `9-${x.name}` })));
// ───────── ตัวสร้าง/แก้กฎ (K7c) ─────────
// ใช้ตัวจำลองของ K7b ต่อ · dry7c: จำนวนการ์ดที่ตรง (ไม่ส่ง = 12) · fail แบบ "422:ข้อความ" = เซิร์ฟเวอร์ไม่รับ (ข้อความตามโค้ดจริง automation.ts)
const RF = "/kanban/rule/new?boardId=b1&sys=kb1&name=" + encodeURIComponent("งานร้าน ป่าตอง");
const RE = (id) => RF.replace("/new?", `/${id}?`);
const FULL = (id, name, o) => ({ id, name, kind: "RULE", event: null, enabled: true, runsThisMonth: 3, sentence: "เมื่อการ์ดถูกย้ายเข้าคอลัมน์ “เสร็จแล้ว” ในบอร์ดนี้ ให้ทำ แจ้งเตือนผู้ดูแลบอร์ด “งานเสร็จแล้ว”", scheduleCron: null, dueOffsetDays: null, conditions: [], ...o });
const RULES7C = () => ({ ...RULES7(), b1: [
  FULL("ru1", "งานเสร็จแล้วแจ้งเจ้าของ", { event: "kanban.card.moved", conditions: [{ field: "column", op: "is", value: "k4" }], actions: [{ type: "notify", params: { to: ["u1"], message: "งานเสร็จแล้ว" } }] }),
  FULL("ru2", "ส่งเข้าระบบบัญชี", { event: "kanban.card.completed", sentence: "เมื่องานเสร็จ ในบอร์ดนี้ ให้ทำ แจ้งเตือนผู้ดูแลบอร์ด “ส่งแล้ว” และ ยิงเว็บฮุคไป https://hook.shop.example/…", conditions: [{ field: "label", op: "has", value: "l1" }], actions: [{ type: "notify", params: { to: "admins", message: "ส่งแล้ว" } }, { type: "webhook", params: { url: "https://hook.shop.example/…" } }] }),
  ...RULES7().b1.slice(2),
] });
/** กฎที่สร้างจากหน้าเว็บ: ค่าของช่องข้อมูลเป็นข้อความทุกชนิด · กฎตามเวลาที่แจ้งผู้รับผิดชอบ (ล้มทุกครั้ง) */
const WEB7C = () => ({ b1: [
  FULL("w1", "ยังไม่จ่าย", { event: "kanban.card.completed", conditions: [{ field: "custom_field", op: "eq", value: { fieldId: "f3", value: "false" } }], actions: [{ type: "notify", params: { to: "admins", message: "ยังไม่จ่าย" } }] }),
  FULL("w2", "เตือนทุกเช้า", { kind: "SCHEDULED", scheduleCron: "0 8 * * *", actions: [{ type: "notify", params: { to: "assignees", message: "ดูงานวันนี้" } }, { type: "notify", params: { to: "admins", message: "สรุปงาน" } }] }),
] });
const FIELDS7C = [["f1", "ชื่อลูกค้า", "TEXT", {}], ["f2", "ยอดขาย", "NUMBER", { unit: "บาท" }], ["f3", "จ่ายแล้ว", "CHECKBOX", {}], ["f4", "ขนาดกลุ่ม", "SELECT", { choices: ["เล็ก", "กลาง", "ใหญ่"] }], ["f5", "วันส่งของ", "DATE", {}]].map(([id, name, type, options], i) => ({ id, boardId: "b1", name, type, options, showOnCard: false, sortOrder: i }));
function k7cApi(m, r, raw, spec) {
  const ok = (data) => [200, { data }];
  const f = spec.fail?.[`${m} ${r}`];
  if (typeof f === "string" && f.startsWith("422:")) return [422, { error: { code: "unprocessable", message_th: f.slice(4), message_en: "The request could not be completed." } }];
  if (f) return null; // ที่เหลือให้ k7bApi ตอบ
  if (m === "GET" && r === "/boards/b1/fields") return ok(FIELDS7C);
  if (m === "GET" && r === "/boards/b1/card-templates") return ok([{ id: "tp1", name: "ออกทริปวันเดียว" }, { id: "tp2", name: "รับเรือกลับ" }]);
  if (m === "POST" && r === "/boards/b1/automation/rules/dry-run") { const n = spec.dry7c ?? 12; const t = ["เติมถังอากาศ 12 ใบ ก่อนทริปพรุ่งนี้เช้า", "ต่อทะเบียนเรือ Sea Fox", "เช็กสต็อกตะกั่วและชุดเว็ตสูท ไซซ์ M", "ทำใบเสนอราคาทริป 3 วัน 2 คืน"]; return ok({ total: n, matched: Array.from({ length: n }, (_, i) => ({ cardId: `m${i}`, cardNo: 31 + i, title: t[i % 4], actions: ["x"] })) }); }
  if (m === "POST" && r === "/boards/b1/automation/rules") { const b = JSON.parse(raw); return ok({ id: "ru9", boardId: "b1", enabled: true, ...b }); }
  if (m === "PATCH" && /^\/automation\/rules\//.test(r)) return ok({ id: r.split("/").at(-1), boardId: "b1", ...JSON.parse(raw) });
  return null;
}
const K = "kanban.rule.", go7 = { tap: `${K}next` };
const s1 = [{ wait: `${K}when.moved` }, { sleep: 700 }], s2 = [...s1, go7, { wait: `${K}cards.all` }], s3 = [...s2, go7, { wait: `${K}do.notify` }], s3w = [...s3, { tap: `${K}to` }, { tap: `${K}pick.who.u1` }, { tap: `${K}pick.done` }, { sleep: 300 }], s4 = [...s3, go7, { wait: `${K}name` }], s4w = [...s3w, go7, { wait: `${K}name` }];
const four = (pre, o) => [["1", s1], ["2", s2], ["3", s3w], ["4", s4w]].map(([n, steps]) => ({ name: `${pre}${n}`, route: RF, writes: [], steps, ...o }));
const doAct = (type) => (type === "notify" ? s3 : ["assign", "move_column", "add_label"].includes(type) ? [...s3, { tap: `${K}do.${type}` }] : [...s3, { tap: `${K}do.other` }, { tap: `${K}pick.do.${type}` }]);
const act = (type, more = [], o = {}) => ({ name: `do-${type}`, route: RF, writes: [], steps: [...doAct(type), ...more, { sleep: 400 }], ...o });
const SAVED = "POST /boards/b1/automation/rules", DRY = `${SAVED}/dry-run`;
const NAME7 = { fill: [`${K}name`, "งานเสร็จแล้วแจ้งเจ้าของ"] };
const K7C = [
  ...four("s", {}).map((x) => ({ ...x, name: `${x.name}-th-light` })), ...four("s", { dark: true }).map((x) => ({ ...x, name: `${x.name}-th-dark` })), ...four("s", { lang: "en" }).map((x) => ({ ...x, name: `${x.name}-en-light` })), ...four("tab-s", { tab: true }).map((x) => ({ ...x, name: `${x.name}-th-light` })),
  { name: "s4-tried", route: RF, writes: [DRY], expect: "มีการ์ดที่ตรงเงื่อนไข 12 ใบ ในการ์ดที่มีความเคลื่อนไหว 30 วันนี้", steps: [...s4w, NAME7, { tap: `${K}try` }, { sleep: 700 }] },
  { name: "s4-tried-list", route: RF, writes: [DRY], expect: "#31", steps: [...s4w, { tap: `${K}try` }, { tap: `${K}try-toggle` }, { sleep: 500 }] },
  { name: "s4-tried-none", route: RF, dry7c: 0, writes: [DRY], expect: "ยังไม่มีการ์ดที่ตรง", steps: [...s4w, { tap: `${K}try` }, { sleep: 700 }] },
  { name: "s4-tried-cap", route: RF, dry7c: 200, writes: [DRY], expect: "ตรงเงื่อนไข 200 ใบขึ้นไป", steps: [...s4w, { tap: `${K}try` }, { sleep: 700 }] },
  { name: "s4-tried-cap-end", route: RF, dry7c: 200, writes: [DRY], expect: "และอีก 180 ใบขึ้นไป", steps: [...s4w, { tap: `${K}try` }, { tap: `${K}try-toggle` }, { end: `${K}body` }] },
  { name: "s4-tried-due", route: RF, writes: [DRY], expect: "รวมใบที่เสร็จแล้ว", steps: [...s1, { tap: `${K}when.due` }, go7, go7, go7, { wait: `${K}name` }, { tap: `${K}try` }, { sleep: 700 }] },
  { name: "s4-try-fail", route: RF, fail: { [DRY]: 500 }, writes: [DRY], expect: "ลองไม่สำเร็จ", steps: [...s4w, { tap: `${K}try` }, { sleep: 700 }] },
  { name: "s4-tried-en-dark", route: RF, lang: "en", dark: true, writes: [DRY], steps: [...s4w, { tap: `${K}try` }, { tap: `${K}try-toggle` }, { sleep: 500 }] },
  { name: "s1-other", route: RF, writes: [], expect: "ทำขั้นตอนครบทุกข้อ", steps: [...s1, { tap: `${K}when.other` }, { sleep: 400 }] },
  { name: "s1-other-on", route: RF, writes: [], steps: [...s1, { tap: `${K}when.other` }, { tap: `${K}pick.when.completed` }, { sleep: 400 }] },
  { name: "s1-column", route: RF, writes: [], expect: "คอลัมน์ไหนก็ได้", steps: [...s1, { tap: `${K}column` }, { sleep: 400 }] },
  { name: "s1-due", route: RF, writes: [], steps: [...s1, { tap: `${K}when.due` }, { tap: `${K}due` }, { tap: `${K}pick.due.before` }, { fill: [`${K}due-days`, "2"] }, { sleep: 400 }] },
  { name: "s1-due-sheet", route: RF, writes: [], steps: [...s1, { tap: `${K}when.due` }, { tap: `${K}due` }, { sleep: 400 }] },
  { name: "s1-due-bad", route: RF, writes: [], expect: "1 ถึง 30", steps: [...s1, { tap: `${K}when.due` }, { tap: `${K}due` }, { tap: `${K}pick.due.after` }, { fill: [`${K}due-days`, "45"] }, go7, { sleep: 400 }] },
  { name: "s1-schedule", route: RF, writes: [], expect: "จันทร์ พุธ", steps: [...s1, { tap: `${K}when.schedule` }, { tap: `${K}weekdays` }, { tap: `${K}pick.day.1` }, { tap: `${K}pick.day.3` }, { tap: `${K}pick.done` }, { sleep: 400 }] },
  { name: "s1-days", route: RF, writes: [], steps: [...s1, { tap: `${K}when.schedule` }, { tap: `${K}weekdays` }, { tap: `${K}pick.day.1` }, { sleep: 400 }] },
  { name: "s1-hour", route: RF, writes: [], steps: [...s1, { tap: `${K}when.schedule` }, { tap: `${K}hour` }, { sleep: 400 }] },
  { name: "s1-button", route: RF, writes: [], steps: [...s1, { tap: `${K}when.button` }, { sleep: 400 }] },
  { name: "s2-label", route: RF, writes: [], steps: [...s2, { tap: `${K}cards.label-has` }, { sleep: 500 }] },
  { name: "s2-more", route: RF, writes: [], expect: "ช่องข้อมูลของบอร์ด", steps: [...s2, { tap: `${K}cards.more` }, { sleep: 400 }] },
  { name: "s2-fields", route: RF, writes: [], expect: "วันส่งของ", steps: [...s2, { tap: `${K}cards.more` }, { tap: `${K}pick.conds.custom_field` }, { sleep: 600 }] },
  { name: "s2-many", route: RF, writes: [], expect: "การ์ดต้องตรงทุกข้อ", steps: [...s2, { tap: `${K}cards.label-has` }, { tap: `${K}pick.cond.l1` }, { tap: `${K}cond-add` }, { tap: `${K}pick.conds.due-within_days` }, { tap: `${K}cond-add` }, { tap: `${K}pick.conds.custom_field` }, { tap: `${K}pick.cond.f2` }, { tap: `${K}cond.2.op` }, { tap: `${K}pick.op.gt` }, { fill: [`${K}cond.2.text`, "5000"] }, { sleep: 400 }] },
  { name: "s2-tick-off", route: RF, writes: [], expect: "นับเฉพาะการ์ดที่เคยกรอกช่องนี้", steps: [...s2, { tap: `${K}cards.more` }, { tap: `${K}pick.conds.custom_field` }, { tap: `${K}pick.cond.f3` }, { tap: `${K}cond.0.pick` }, { tap: `${K}pick.value.1` }, { sleep: 400 }] },
  { name: "s2-date", route: RF, writes: [], expect: "ช่องวันที่ใช้ได้เฉพาะ", steps: [...s2, { tap: `${K}cards.more` }, { tap: `${K}pick.conds.custom_field` }, { tap: `${K}pick.cond.f5` }, { type: [`${K}cond.0.text`, "2026-12"] }, { sleep: 400 }] },
  { name: "s2-date-en-dark", route: RF, lang: "en", dark: true, writes: [], expect: "Only counts cards", steps: [...s2, { tap: `${K}cards.more` }, { tap: `${K}pick.conds.custom_field` }, { tap: `${K}pick.cond.f5` }, { tap: `${K}cond-add` }, { tap: `${K}pick.conds.custom_field` }, { tap: `${K}pick.cond.f1` }, { tap: `${K}cond.1.op` }, { tap: `${K}pick.op.neq` }, { sleep: 400 }] },
  { name: "s2-person-find", route: RF, writes: [], steps: [...s2, { tap: `${K}cards.assignee-is` }, { type: [`${K}pick.find`, "สม"] }, { sleep: 400 }] },
  { name: "s2-none", route: RF, writes: [], expect: "ไม่ดูเงื่อนไข", steps: [...s1, { tap: `${K}when.schedule` }, go7, { wait: `${K}no-conds` }, { sleep: 400 }] },
  { name: "s3-other", route: RF, writes: [], expect: "เปิดคำขออนุมัติ", steps: [...s3, { tap: `${K}do.other` }, { sleep: 400 }] },
  { name: "s3-who", route: RF, writes: [], expect: "ผู้ดูแลบอร์ดและเจ้าของร้าน", steps: [...s3, { tap: `${K}to` }, { sleep: 600 }] },
  { name: "s3-who-find", route: RF, writes: [], absent: [`${K}pick.who.admins`], steps: [...s3, { tap: `${K}to` }, { type: [`${K}pick.find`, "สม"] }, { sleep: 400 }] },
  { name: "s3-who-find-none", route: RF, lang: "en", dark: true, writes: [], steps: [...s3, { tap: `${K}to` }, { type: [`${K}pick.find`, "zz"] }, { sleep: 400 }] },
  { name: "s3-card-var", route: RF, writes: [], expect: "กฎแบบนี้ไม่มีการ์ด คำว่า {ชื่อการ์ด}", steps: [...s1, { tap: `${K}when.schedule` }, go7, go7, { fill: [`${K}message`, "ดู {ชื่อการ์ด}"] }, go7, { sleep: 400 }] },
  // จอเตี้ยเท่าที่เหลือตอนคีย์บอร์ดเปิด: ช่องที่พิมพ์อยู่ต้องอยู่เหนือปุ่มล่าง (คีย์บอร์ดจริงต้องลองบนเครื่อง)
  { name: "keyboard-url", route: RF, writes: [], above: [[`${K}url`, `${K}next`]], steps: [...doAct("webhook"), { type: [`${K}url`, "https://hook.shop.example/in"] }, { view: { w: 390, h: 508 } }, { sleep: 900 }] },
  { name: "keyboard-steps", route: RF, writes: [], above: [[`${K}steps-text`, `${K}next`]], steps: [...doAct("add_checklist"), { type: [`${K}steps-text`, "นับถัง"] }, { view: { w: 390, h: 508 } }, { sleep: 900 }] },
  { name: "s3-cardless", route: RF, writes: [], steps: [...s1, { tap: `${K}when.schedule` }, go7, go7, { wait: `${K}cardless` }, { sleep: 400 }] },
  act("notify", []), act("assign", [{ tap: `${K}person` }, { tap: `${K}pick.ref.u2` }]), act("move_column", [{ tap: `${K}to-column` }, { tap: `${K}pick.ref.k3` }]), act("add_label", [{ tap: `${K}label` }, { tap: `${K}pick.ref.l1` }]),
  act("comment", [{ type: [`${K}text`, "ส่งมอบแล้ว ขอบคุณทีมงาน"] }]), act("set_due", [{ tap: `${K}due-from` }, { tap: `${K}pick.two.true` }]), act("add_checklist", [{ type: [`${K}steps-text`, "นับถัง"] }]), act("create_card", [{ type: [`${K}card-title`, "ตามลูกค้าต่อ"] }, { tap: `${K}to-board` }, { tap: `${K}pick.ref.b6` }, { sleep: 500 }]), act("remove_label", []), act("unassign_all", []), act("archive", []), act("open_approval", [{ type: [`${K}baht`, "12500.50"] }]), act("webhook", [{ type: [`${K}url`, "https://hook.shop.example/in/abc"] }]),
  { name: "do-open_approval-bad", route: RF, writes: [], expect: "ทศนิยมไม่เกิน 2 ตำแหน่ง", steps: [...doAct("open_approval"), { type: [`${K}baht`, "12.345"] }, go7, { sleep: 400 }] },
  { name: "do-create_card-en-dark", route: RF, lang: "en", dark: true, writes: [], steps: [...doAct("create_card"), { sleep: 500 }] },
  { name: "s3-many", route: RF, writes: [], expect: "2. ย้ายไป", steps: [...s3, { tap: `${K}act-add` }, { tap: `${K}do.move_column` }, { tap: `${K}to-column` }, { tap: `${K}pick.ref.k3` }, go7, { wait: `${K}act.1` }, { sleep: 400 }] },
  { name: "s3-many-tab-dark", route: RF, tab: true, dark: true, writes: [], steps: [...s3, { tap: `${K}act-add` }, { tap: `${K}do.assign` }, { tap: `${K}person` }, { tap: `${K}pick.ref.u2` }, go7, { wait: `${K}act.1` }, { sleep: 400 }] },
  { name: "s3-empty-next", route: RF, writes: [], expect: "เลือกคนก่อน", steps: [...s3, { tap: `${K}do.assign` }, go7, { sleep: 400 }] },
  { name: "saved", route: RB, writes: [SAVED], body: { name: "เข้า เสร็จแล้ว → แจ้งเตือนคน", kind: "RULE", event: "kanban.card.moved", conditions: [{ field: "column", op: "is", value: "k4" }], actions: [{ type: "notify", params: { to: "admins", message: "{ชื่อการ์ด} ย้ายเข้า เสร็จแล้ว" } }] }, expect: "บันทึกกฎ “เข้า เสร็จแล้ว → แจ้งเตือนคน” แล้ว", steps: [...rl7, { tap: "kanban.rules.add" }, ...s4, go7, { wait: "kanban.rules.toast" }, { sleep: 400 }] },
  { name: "saving", route: RF, fail: { [SAVED]: "hang" }, writes: [SAVED], expect: "กำลังบันทึก", absent: [`${K}back`], steps: [...s4, go7, { sleep: 500 }] },
  // ค1: แท็บเล็ต กดบันทึกแล้วแตะรางไปจออื่น คำตอบมาทีหลัง — ต้องอยู่จอใหม่ · กลับมาแล้วจอตัวสร้างปิดเอง
  { name: "away-saved", route: RB, tab: true, slow7c: 5000, writes: [SAVED], at: "/secretary/settings", elsewhere: true, steps: [...rl7, { tap: "kanban.rules.add" }, ...s4, go7, { tapTop: "sec-rail-settings" }, { sleep: 6500 }] },
  { name: "away-back", route: RB, tab: true, slow7c: 5000, writes: [SAVED], at: "/kanban/rules/b1", elsewhere: true, absent: [`${K}next`], expect: "บันทึกกฎ “", steps: [...rl7, { tap: "kanban.rules.add" }, ...s4, go7, { tapTop: "sec-rail-settings" }, { sleep: 6500 }, { back: true }, { wait: "kanban.rules.toast" }, { sleep: 400 }] },
  { name: "save-422", route: RF, fail: { [SAVED]: "422:คอลัมน์ที่เลือกไม่ได้อยู่ในบอร์ดนี้" }, writes: [SAVED], expect: "คอลัมน์ที่เลือกไม่อยู่ในบอร์ดนี้แล้ว", steps: [...s4, go7, { wait: `${K}error` }, { sleep: 400 }] },
  { name: "save-500", route: RF, fail: { [SAVED]: 500 }, writes: [SAVED], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...s4, go7, { wait: `${K}error` }, { sleep: 400 }] },
  { name: "save-offline", route: RF, fail: { [SAVED]: "off" }, writes: [SAVED, SAVED], expect: "อาจบันทึกไปแล้ว", steps: [...s4, go7, { wait: `${K}error` }, { sleep: 400 }] },
  { name: "save-403", route: RF, fail: { [SAVED]: 403 }, writes: [SAVED], expect: "ยังไม่มีสิทธิ์ตั้งกฎ", steps: [...s4, go7, { wait: `${K}error` }, { sleep: 400 }] },
  { name: "ask", route: RF, writes: [], expect: "ทิ้งที่กรอกไว้ใช่ไหม", steps: [...s1, { tap: `${K}when.created` }, { tap: `${K}back` }, { sleep: 400 }] },
  { name: "ask-en-dark", route: RF, lang: "en", dark: true, writes: [], steps: [...s1, { tap: `${K}when.created` }, { tap: `${K}back` }, { sleep: 400 }] },
  { name: "edit", route: RE("ru1"), writes: [], expect: "แก้กฎ", steps: s1 },
  { name: "edit-4", route: RE("ru1"), writes: [], expect: "แจ้งเตือนธนา", steps: s4 },
  { name: "edit-mask-list", route: RE("ru2"), writes: [], expect: "ส่งข้อมูลไปเว็บฮุค", steps: [{ wait: `${K}when.moved` }, { sleep: 700 }, go7, go7, { wait: `${K}act.1` }, { sleep: 400 }] },
  { name: "edit-mask-open", route: RE("ru2"), writes: [], expect: "ระบบใช้ที่อยู่เดิมต่อ", steps: [{ wait: `${K}when.moved` }, { sleep: 700 }, go7, go7, { tap: `${K}act.1.open` }, { sleep: 400 }] },
  { name: "edit-mask-block", route: RE("ru2"), writes: [], expect: "พิมพ์ที่อยู่เต็มใหม่", steps: [{ wait: `${K}when.moved` }, { sleep: 700 }, go7, go7, { tap: `${K}act.1.up` }, go7, { sleep: 400 }] },
  { name: "edit-mask-name", route: RE("ru2"), writes: ["PATCH /automation/rules/ru2"], body: { name: "ชื่อใหม่" }, steps: [{ wait: `${K}when.moved` }, { sleep: 700 }, go7, go7, go7, { fill: [`${K}name`, "ชื่อใหม่"] }, go7, { sleep: 700 }] },
  { name: "edit-web-tick", route: RE("w1"), rules7b: WEB7C(), writes: [], expect: "ไม่ได้ติ๊ก", steps: [{ wait: `${K}when.moved` }, { sleep: 700 }, go7, { wait: `${K}cond.0` }, { sleep: 400 }] },
  { name: "edit-web-tick-4", route: RE("w1"), rules7b: WEB7C(), writes: [], expect: "จ่ายแล้ว เท่ากับ ไม่ได้ติ๊ก", steps: [{ wait: `${K}when.moved` }, { sleep: 700 }, go7, go7, go7, { sleep: 400 }] },
  { name: "edit-web-lone", route: RE("w2"), rules7b: WEB7C(), writes: [], expect: "จึงแจ้งผู้รับผิดชอบหรือผู้สร้างไม่ได้", steps: [{ wait: `${K}when.moved` }, { sleep: 700 }, go7, go7, { wait: `${K}act.0.lone` }, { sleep: 400 }] },
  { name: "edit-gone", route: RE("zzz"), writes: [], expect: "กฎนี้ถูกลบไปแล้ว", steps: [{ wait: `${K}gone` }, { sleep: 400 }] },
  { name: "edit-load-error", route: RE("ru1"), fail: { "GET /boards/b1/automation/rules": "off" }, writes: [], expect: "เชื่อมต่อไม่ได้", steps: [{ wait: `${K}load-error` }, { sleep: 400 }] },
  { name: "list-th-light", route: RB, writes: [], sized: { "kanban.rules.add": 54 }, expect: "แตะกฎเพื่อแก้ ทดลอง หรือลบ", steps: rl7 }, { name: "list-th-dark", route: RB, dark: true, writes: [], steps: rl7 }, { name: "list-en-light", route: RB, lang: "en", writes: [], steps: rl7 }, { name: "tab-list-th-light", route: RB, tab: true, writes: [], steps: rl7 },
  { name: "list-empty", route: "/kanban/rules/b7?sys=kb1", writes: [], expect: "แตะ + เพื่อสร้างกฎแรก", steps: [{ wait: "kanban.rules.empty" }, { wait: "kanban.rules.add" }, { sleep: 400 }] },
  { name: "list-sheet", route: RB, writes: [], expect: "แก้กฎ", steps: [...rl7, { tap: "kanban.rules.row.ru1" }, { wait: "kanban.rules.edit" }, { sleep: 500 }] }, { name: "list-sheet-tab", route: RB, tab: true, writes: [], absent: ["kanban.rules.add"], steps: [...rl7, { tap: "kanban.rules.row.ru1" }, { wait: "kanban.rules.edit" }, { sleep: 500 }] },
  { name: "list-edit", route: RB, writes: [], expect: "แก้กฎ", steps: [...rl7, { tap: "kanban.rules.row.ru1" }, { tap: "kanban.rules.edit" }, ...s1] },
  { name: "list-deleting", route: RB, fail: { "DELETE /automation/rules/ru2": "hang" }, writes: ["DELETE /automation/rules/ru2"], expect: "กำลังลบ…", steps: [...rl7, { tap: "kanban.rules.row.ru2" }, { tap: "kanban.rules.drop" }, { tap: "kanban.board-menu.confirm" }, { sleep: 500 }] },
];
SHOTS.push(...K7C.map((x) => ({ k5: true, k5b: true, k5c: true, k7b: true, k7c: true, rules7b: RULES7C(), ...x, name: `10-${x.name}` })));
// ───────── ปฏิทิน · ไทม์ไลน์ · ปฏิทินงานรวม (K7d) ─────────
// คำตอบมาจากโค้ดเซิร์ฟเวอร์จริง (kanban-plan-server.mjs) บนชุดข้อมูลตามภาพแบบ · วันในภาพ = พ. 23 ธ.ค. 2569 ตามแบบ Calendar.png (จออื่นของไฟล์นี้ยังเป็นปี 2567)
// fail: เหมือน K7b · db7d(db) = แก้ชุดข้อมูลของภาพนั้น · role7d = บทบาทบนบอร์ด
const NOW7D = "2026-12-23T09:00:00+07:00";
const T7D = { tenantId: "t", systemId: "s" };
const Z7 = (x) => (x ? new Date(`${x.length > 10 ? x : `${x}T12:00:00`}+07:00`) : null);
const c7 = (id, title, col7, who, due, o = {}) => ({ id, cardNo: 1, title, boardId: "b1", columnId: col7, dueAt: Z7(due), startAt: Z7(o.start), completedAt: Z7(o.done), status: "ACTIVE", assigneeUserId: who[0] ?? null, who, labels: [], description: null, mirrorOfId: o.mirror ?? null, recurrenceRule: null, recurrenceParentId: null, reminderMinutesBefore: null, archivedAt: null, archivedById: null, ...T7D, ...(o.b ? { boardId: o.b } : {}) });
const DB7D = () => {
  const cards = [
    c7("r1", "เติมถังอากาศ 12 ใบ", "k2", ["u1"], "2026-12-23T18:00:00"), c7("r2", "ตอบลูกค้าเรื่องคอร์ส", "k3", ["u1"], "2026-12-23T23:59:00"),
    c7("p1", "ส่งชุดเว็ตสูทไปซ่อม", "k4", ["u2"], "2026-12-04", { done: "2026-12-04" }), c7("p2", "สั่งซื้อสายยางใหม่", "k4", ["u3"], "2026-12-09", { done: "2026-12-09" }), c7("p3", "ปิดบิลลูกค้ากลุ่มเช้า", "k4", ["u1"], "2026-12-12", { done: "2026-12-12" }), c7("p4", "เช็กวันว่างเรือ Sea Fox", "k4", ["u1"], "2026-12-17", { done: "2026-12-16" }),
    c7("l1", "ต่อทะเบียนเรือ Sea Fox", "k2", ["u2"], "2026-12-21T20:00:00"), c7("w1", "ทำใบเสนอราคาทริป 3 วัน", "k2", ["u1"], "2026-12-26T12:00:00", { start: "2026-12-22T00:00:00" }),
    c7("w2", "ถ่ายรูปเรือใหม่ลงเพจ", "k3", ["u3", "u2"], "2026-12-27T12:00:00", { start: "2026-12-25T00:00:00" }), c7("w3", "เช็กสต็อกตะกั่วและเว็ตสูท", "k2", ["u3"], "2026-12-28T12:00:00", { start: "2026-12-26T00:00:00" }), c7("w4", "ซ่อมบำรุงเครื่องยนต์เรือประจำปี", "k3", ["u2"], "2027-01-20T12:00:00", { start: "2026-12-14T00:00:00" }), c7("w5", "โพสต์โปรปีใหม่", "k2", ["u3"], "2026-12-30T10:00:00"),
    c7("n1", "อบรมพนักงานใหม่ 2 คน เรื่องระบบขายหน้าร้าน", "k2", ["u3"], null), c7("n2", "จองรถรับส่งลูกค้ากลุ่มวันเสาร์", "k2", ["u2"], null), c7("n3", "ลูกค้าถามคอร์ส Open Water รอบเดือนหน้า", "k1", [], null), c7("n4", "เปลี่ยนน้ำมันเครื่องเรือ", "k2", [], null, { mirror: "s2" }),
    c7("s1", "ส่งใบเสนอราคากลุ่มบริษัท", "x1", ["u1"], "2026-12-23T15:00:00", { b: "b6" }), c7("s3", "โทรยืนยันกลุ่มวันเสาร์", "x1", [], "2026-12-26T09:00:00", { b: "b6" }), c7("s2", "เปลี่ยนน้ำมันเครื่องเรือ", "y1", ["u2"], "2026-12-29T09:00:00", { b: "b7" }),
  ];
  return {
    writes: [], kanbanCard: cards, kanbanCardAssignee: cards.flatMap((k) => k.who.map((userId) => ({ cardId: k.id, userId, tenantId: "t" }))),
    kanbanBoard: BOARD_LIST.slice(0, 3).map((b) => ({ id: b.id, name: b.name, color: "SLATE", status: "ACTIVE", visibility: "TENANT", unitId: null, ...T7D })),
    kanbanColumn: [["k1", "งานเข้า", "b1"], ["k2", "รอทำ", "b1"], ["k3", "กำลังทำ", "b1"], ["k4", "เสร็จแล้ว", "b1"], ["x1", "กำลังคุย", "b6"], ["y1", "รอทำ", "b7"]].map(([id, name, boardId]) => ({ id, name, boardId, status: "ACTIVE", ...T7D })),
    kanbanLabel: LABELS.map((l, i) => ({ ...l, sortOrder: i })), kanbanCardLabel: [["r1", "l1"], ["w1", "l3"], ["w1", "l1"], ["l1", "l2"]].map(([cardId, labelId]) => ({ cardId, labelId, tenantId: "t" })), user: TEAM.map((u) => ({ id: u.userId, name: u.name, email: "x@x.co" })),
    businessUnit: [{ id: "un1" }], appSystem: [{ id: "hr1", type: "HR" }], hrEmployeeUnit: [],
    appointment: [{ id: "a1", svc: "ดำน้ำ 2 ไดฟ์", customerName: "คุณเจน", startAt: Z7("2026-12-23T10:00:00"), endAt: Z7("2026-12-23T12:00:00"), status: "CONFIRMED", unitId: "un1" }, { id: "a2", svc: "เช็กอุปกรณ์", customerName: "คุณนัท", startAt: Z7("2026-12-25T09:00:00"), endAt: Z7("2026-12-25T10:00:00"), status: "CONFIRMED", unitId: "un1" }],
    hotelReservation: [], hrLeave: [{ id: "lv1", type: "VACATION", emp: "นิด", fromDate: Z7("2026-12-23T00:00:00"), toDate: Z7("2026-12-25T00:00:00"), status: "APPROVED" }],
  };
};
let plan7 = null;
async function k7dApi(m, r, q, raw, spec, h) {
  const ok = (data) => [200, { data }];
  const f = spec.fail?.[`${m} ${r}`];
  if (f === "hang" || f === "off") return f;
  if (spec.hang7d && q.from === new Date(`${spec.hang7d}T00:00:00+07:00`).toISOString()) return "hang"; // เดือนนั้นไม่ตอบ
  if (f === "unknown") return [404, { error: { code: "not_found", message_th: "ไม่พบปลายทางนี้", message_en: "No operation matches this path." } }];
  if (f) return [f, { error: { code: f === 403 ? "scope_missing" : "internal", message_th: f === 403 ? "ไม่มีสิทธิ์ทำรายการนี้" : "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง", message_en: f === 403 ? "Forbidden" : "Something went wrong" } }];
  plan7 ??= await planServer({ server: resolve(REPO_MOBILE, "../.."), root: resolve(REPO_MOBILE, "../..") });
  if (!h.db7) { h.db7 = DB7D(); spec.db7d?.(h.db7); }
  setDb(h.db7);
  globalThis.__role = spec.role7d ?? "ADMIN";
  const now = new Date(Date.parse(NOW7D) + (Date.now() - (h.t7 ??= Date.now()))), who = { userId: "u1", role: "OWNER", unitAccess: ["*"], permissions: {} };
  const filters = Object.fromEntries(["assignee", "status"].filter((k) => q[k]).map((k) => [k, q[k]])), body = raw ? JSON.parse(raw) : {};
  const wire = (x) => JSON.parse(JSON.stringify(x));
  let x;
  try {
    if (m === "GET" && r === "/boards") return ok(BOARD_LIST.slice(0, 3));
    if (m === "GET" && r === "/calendar") return ok(wire(await plan7.listSystemCalendar(T7D, who, { from: new Date(q.from), to: new Date(q.to), now })));
    if (m === "GET" && (x = /^\/boards\/([^/]+)\/calendar$/.exec(r))) return ok(wire(await plan7.listBoardCalendar(T7D, who, x[1], { from: new Date(q.from), to: new Date(q.to), now, filters, includeExternal: q.includeExternal === "true" })));
    if (m === "GET" && (x = /^\/boards\/([^/]+)\/timeline$/.exec(r))) { const w = plan7.timelineWindow(q.zoom, now, q.from); return ok(wire(await plan7.listBoardTimeline(T7D, who, x[1], { from: w.from, to: w.to, now, filters, group: q.group }))); }
    if (m === "GET" && (x = /^\/boards\/([^/]+)$/.exec(r))) { const b = h.db7.kanbanBoard.find((y) => y.id === x[1]); return ok(wire({ ...b, starred: true, role: globalThis.__role, columns: h.db7.kanbanColumn.filter((cl) => cl.boardId === b.id).map((cl) => ({ id: cl.id, name: cl.name, isDoneColumn: cl.id === "k4", cards: h.db7.kanbanCard.filter((k) => k.columnId === cl.id).map((k) => ({ ...k, dueAt: k.dueAt, labels: [] })) })) })); }
    const k = (x = /^\/cards\/([^/]+)(\/.*)?$/.exec(r)) && h.db7.kanbanCard.find((y) => y.id === x[1]);
    if (k && m === "GET" && x[2] === "/detail") { const b = h.db7.kanbanBoard.find((y) => y.id === k.boardId); return ok(wire({ cardId: k.id, title: k.title, board: { id: b.id, name: b.name }, column: { id: k.columnId }, completedAt: k.completedAt, assignees: TEAM.filter((p2) => k.who.includes(p2.userId)), labels: [] })); }
    if (k && m === "GET" && !x[2]) return ok({ ...wire(await plan7.getCardDetail(T7D, k.id)), checklists: [], comments: [], attachments: [], watching: false });
    if (k && ((m === "POST" && x[2] === "/due") || (m === "PATCH" && !x[2]))) { const d = (v) => (v === undefined ? undefined : v === null ? null : new Date(v)); await plan7.updateCardFields(T7D, k.id, { ...("dueAt" in body ? { dueAt: d(body.dueAt) } : {}), ...("startAt" in body ? { startAt: d(body.startAt) } : {}) }); return ok({ id: k.id }); }
  } catch (e) {
    return [e.status ?? 422, { error: { code: e.status === 404 ? "not_found" : "unprocessable", message_th: e.message, message_en: "Rejected" } }];
  }
  return null;
}
const CA = "/kanban/calendar/b1?sys=kb1", TI = "/kanban/timeline/b1?sys=kb1", AL = "/kanban/calendar/all?sys=kb1", DAY7 = (d) => `kanban.calendar.day.2026-12-${d}`;
const ca = [{ wait: DAY7(23) }, { wait: "kanban.calendar.row.r1" }, { sleep: 500 }], ti = [{ wait: "kanban.timeline.row.r1" }, { sleep: 500 }];
const caDone = [...ca, { tap: "kanban.calendar.menu" }, { tap: "kanban.calendar.menu.done" }, { tap: "kanban.calendar.sheet-dim" }, { sleep: 600 }];
const caOther = [...ca, { tap: "kanban.calendar.menu" }, { tap: "kanban.calendar.menu.other" }, { tap: "kanban.calendar.sheet-dim" }, { wait: "kanban.calendar.others" }, { sleep: 500 }];
const caTray = [...ca, { tap: "kanban.calendar.tray" }, { wait: "kanban.calendar.tray.n1" }, { sleep: 400 }], caDue = [...caTray, { tap: "kanban.calendar.tray.n1" }, { wait: "kanban.due.save" }, { sleep: 400 }];
const caSet = [...caDue, { tap: "kanban.due.tomorrow" }, { tap: "kanban.due.save" }];
const set2 = [{ tap: "kanban.calendar.tray" }, { tap: "kanban.calendar.tray.n2" }, { wait: "kanban.due.save" }, { tap: "kanban.due.tomorrow" }, { tap: "kanban.due.save" }];
const tiZoom = (z) => [...ti, { tap: "kanban.timeline.menu" }, { tap: "kanban.timeline.menu.zoom" }, { tap: `kanban.timeline.zoom.${z}` }, { sleep: 700 }], tiGroup = (g) => [...ti, { tap: "kanban.timeline.menu" }, { tap: "kanban.timeline.menu.group" }, { tap: `kanban.timeline.group-by.${g}` }, { sleep: 700 }];
const tiSheet = [...ti, { tap: "kanban.timeline.row.w1" }, { wait: "kanban.range.save" }, { sleep: 400 }];
const looks = (name, x, tab = true) => [{ name: `${name}-th-light`, ...x }, { name: `${name}-th-dark`, dark: true, ...x, expect: x.expect }, { name: `${name}-en-light`, lang: "en", ...x, expect: undefined }, ...(tab ? [{ name: `tab-${name}-th-light`, tab: true, ...x }] : [])];
const SETDUE = "POST /cards/n1/due", RANGE = "PATCH /cards/w1";
const K7D = [
  ...looks("cal", { route: CA, writes: [], expect: "พุธ 23 ธ.ค.", steps: ca }), ...looks("cal-week", { route: CA, writes: [], expect: "20 – 26 ธ.ค.", steps: [...ca, { tap: "kanban.calendar.mode.week" }, { sleep: 500 }] }),
  { name: "cal-done-th-light", route: CA, expect: "ธันวาคม 2569", steps: caDone }, { name: "cal-done-th-dark", route: CA, dark: true, steps: caDone },
  { name: "tab-cal-th-dark", route: CA, tab: true, dark: true, steps: ca }, { name: "tab-cal-card-th-light", route: CA, tab: true, steps: [...ca, { tap: "kanban.calendar.row.r1" }, ...onCard()] }, { name: "tab-cal-card-portrait", route: CA, size: PT, steps: [...ca, { tap: "kanban.calendar.row.r1" }, ...onCard()] },
  { name: "cal-card-back", route: CA, expect: "ยังไม่กำหนดวัน", steps: [...ca, { tap: "kanban.calendar.row.r1" }, ...onCard(), { tap: "kanban.card.back" }, { sleep: 900 }] },
  { name: "cal-empty-day", route: CA, expect: "ไม่มีงานครบกำหนดในวันที่เลือก", steps: [...ca, { tap: DAY7(24) }, { sleep: 400 }] }, { name: "cal-late-day", route: CA, expect: "เลย 1 วัน", steps: [...ca, { tap: DAY7(21) }, { sleep: 400 }] },
  { name: "cal-next-month", route: CA, expect: "มกราคม 2570", steps: [...ca, { tap: "kanban.calendar.next" }, { sleep: 900 }] }, { name: "cal-back-today", route: CA, expect: "ธันวาคม 2569", steps: [...ca, { tap: "kanban.calendar.next" }, { tap: "kanban.calendar.next" }, { tap: "kanban.calendar.today" }, { sleep: 700 }] },
  { name: "cal-tray", route: CA, writes: [], expect: "4 งาน", steps: caTray }, { name: "cal-tray-dark", route: CA, dark: true, steps: caTray }, { name: "tab-cal-tray", route: CA, tab: true, steps: caTray }, { name: "cal-due", route: CA, writes: [], steps: caDue }, { name: "cal-due-en", route: CA, lang: "en", steps: caDue },
  { name: "cal-due-picked-day", route: CA, writes: [], expect: "ส. 26 ธ.ค.", steps: [...ca, { tap: DAY7(26) }, { tap: "kanban.calendar.tray" }, { tap: "kanban.calendar.tray.n1" }, { wait: "kanban.due.save" }, { sleep: 400 }] },
  { name: "cal-set", route: CA, writes: [SETDUE], body: { dueAt: "2026-12-24T11:00:00.000Z" }, expect: "ตั้งกำหนดส่งแล้ว พรุ่งนี้ 18:00", steps: [...caSet, { wait: "kanban.calendar.undo" }, { sleep: 400 }] }, { name: "cal-set-undo", route: CA, writes: [SETDUE, SETDUE], body: { dueAt: null }, expect: "เอาวันเดิมกลับมาแล้ว", steps: [...caSet, { tap: "kanban.calendar.undo" }, { sleep: 900 }] },
  { name: "cal-set-waiting", route: CA, fail: { [SETDUE]: "hang" }, writes: [SETDUE], absent: ["kanban.calendar.undo", "kanban.calendar.toast"], expect: "3 งาน", steps: [...caSet, { sleep: 600 }] }, { name: "cal-set-fail", route: CA, fail: { [SETDUE]: 500 }, writes: [SETDUE], expect: "ยังไม่ได้เปลี่ยนวัน", absent: ["kanban.calendar.undo"], steps: [...caSet, { wait: "kanban.calendar.error" }, { sleep: 400 }] },
  { name: "cal-set-403", route: CA, fail: { [SETDUE]: 403 }, expect: "คุณยังไม่มีสิทธิ์แก้การ์ดนี้", steps: [...caSet, { wait: "kanban.calendar.error" }, { sleep: 400 }] }, { name: "cal-set-mirror", route: CA, writes: [], expect: "เป็นงานจากบอร์ดอื่น", steps: [...caTray, { tap: "kanban.calendar.tray.n4" }, { tap: "kanban.due.save" }, { wait: "kanban.calendar.error" }, { sleep: 400 }] }, { name: "cal-mirror-again", route: CA, writes: [], expect: "เปลี่ยนน้ำมันเครื่องเรือ", steps: [...caTray, { tap: "kanban.calendar.tray.n4" }, { tap: "kanban.due.save" }, { wait: "kanban.calendar.error" }, { tap: "kanban.calendar.tray" }, { tap: "kanban.calendar.tray.n4" }, ...onCard()] },
  { name: "tab-cal-set", route: CA, tab: true, writes: [SETDUE], steps: [...caSet, { wait: "kanban.calendar.undo" }, { sleep: 400 }] },
  { name: "cal-other", route: CA, expect: "ลาพักร้อน — นิด", steps: caOther }, { name: "cal-other-dark", route: CA, dark: true, steps: caOther }, { name: "cal-other-en", route: CA, lang: "en", expect: "View only", steps: caOther }, { name: "cal-other-only", route: CA, expect: "จากระบบอื่น", steps: [...caOther, { tap: DAY7(25) }, { sleep: 400 }] },
  { name: "cal-menu", route: CA, steps: [...ca, { tap: "kanban.calendar.menu" }, { wait: "kanban.calendar.menu.other" }, { sleep: 400 }] }, { name: "cal-person", route: CA, steps: [...ca, { tap: "kanban.calendar.menu" }, { tap: "kanban.calendar.menu.person" }, { wait: "kanban.calendar.person.me" }, { sleep: 500 }] }, { name: "cal-person-on", route: CA, expect: "ของฉัน", steps: [...ca, { tap: "kanban.calendar.menu" }, { tap: "kanban.calendar.menu.person" }, { tap: "kanban.calendar.person.me" }, { sleep: 900 }] },
  { name: "cal-viewer", route: CA, role7d: "VIEWER", writes: [], expect: "แตะงานเพื่อเปิดดู", steps: ca }, { name: "cal-loading", route: CA, hang7d: "2026-12-27", steps: [...ca, { tap: "kanban.calendar.next" }, { wait: "kanban.calendar.loading" }, { sleep: 400 }] }, { name: "cal-error", route: CA, fail: { "GET /boards/b1/calendar": "off" }, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.calendar.load-error" }, { sleep: 400 }] },
  { name: "cal-denied", route: CA, fail: { "GET /boards/b1/calendar": 403 }, calm: true, expect: "คุณยังไม่มีสิทธิ์ดูปฏิทินนี้", absent: ["kanban.calendar.menu"], steps: [{ wait: "kanban.calendar.denied" }, { sleep: 400 }] }, { name: "cal-missing", route: CA, fail: { "GET /boards/b1/calendar": "unknown" }, expect: "ลองเปิดแบบเว็บแทน", steps: [{ wait: "kanban.calendar.denied" }, { sleep: 400 }] },
  ...looks("time", { route: TI, writes: [], expect: "20 – 26 ธ.ค.", steps: ti }), { name: "tab-time-th-dark", route: TI, tab: true, dark: true, steps: ti },
  { name: "time-month", route: TI, expect: "ธันวาคม 2569", steps: tiZoom("month") }, { name: "time-month-dark-en", route: TI, dark: true, lang: "en", steps: tiZoom("month") }, { name: "time-quarter", route: TI, steps: tiZoom("quarter") }, { name: "tab-time-quarter", route: TI, tab: true, steps: tiZoom("quarter") }, { name: "time-next", route: TI, expect: "27 ธ.ค. 2569 – 2 ม.ค. 2570", steps: [...ti, { tap: "kanban.timeline.next" }, { sleep: 800 }] },
  { name: "time-by-column", route: TI, steps: tiGroup("column") }, { name: "time-by-person", route: TI, expect: "ปุ๊ก", steps: tiGroup("assignee") }, { name: "time-by-label", route: TI, expect: "ไม่มีป้าย", steps: tiGroup("label") }, { name: "time-menu", route: TI, steps: [...ti, { tap: "kanban.timeline.menu" }, { wait: "kanban.timeline.menu.done" }, { sleep: 400 }] },
  { name: "time-range", route: TI, writes: [], expect: "วันเริ่มและกำหนดส่ง", steps: tiSheet }, { name: "time-range-en-dark", route: TI, lang: "en", dark: true, steps: tiSheet }, { name: "time-range-start", route: TI, steps: [...tiSheet, { tap: "kanban.range.start" }, { sleep: 400 }] }, { name: "tab-time-range", route: TI, tab: true, steps: [...tiSheet, { tap: "kanban.range.end" }, { sleep: 400 }] },
  { name: "time-range-bad", route: TI, writes: [], expect: "วันเริ่มต้องไม่หลังกำหนดส่ง", steps: [...tiSheet, { tap: "kanban.range.start" }, { tap: "kanban.range.day-2026-12-29" }, { tap: "kanban.range.save" }, { sleep: 400 }] },
  { name: "time-range-saved", route: TI, writes: [RANGE], body: { startAt: "2026-12-20T17:00:00.000Z" }, expect: "แก้ช่วงวันแล้ว", steps: [...tiSheet, { tap: "kanban.range.start" }, { tap: "kanban.range.day-2026-12-21" }, { tap: "kanban.range.save" }, { wait: "kanban.timeline.undo" }, { sleep: 400 }] }, { name: "time-range-fail", route: TI, fail: { [RANGE]: 500 }, expect: "ยังไม่ได้เปลี่ยนวัน", steps: [...tiSheet, { tap: "kanban.range.start" }, { tap: "kanban.range.day-2026-12-21" }, { tap: "kanban.range.save" }, { wait: "kanban.timeline.error" }, { sleep: 400 }] },
  { name: "tab-time-card", route: TI, tab: true, steps: [...tiSheet, { tap: "kanban.range.open" }, ...onCard()] }, { name: "time-empty", route: TI, db7d: (d) => (d.kanbanCard = d.kanbanCard.filter((k) => !k.dueAt)), expect: "ไม่มีงานในช่วงนี้", steps: [{ wait: "kanban.timeline.empty" }, { sleep: 400 }] }, { name: "time-to-tray", route: TI, expect: "ยังไม่กำหนดวัน", steps: [...ti, { tap: "kanban.timeline.no-date" }, { wait: "kanban.calendar.tray.n1" }, { sleep: 500 }] },
  { name: "time-viewer", route: TI, role7d: "VIEWER", steps: ti }, { name: "time-missing", route: TI, fail: { "GET /boards/b1/timeline": "unknown" }, calm: true, expect: "ลองเปิดแบบเว็บแทน", steps: [{ wait: "kanban.timeline.denied" }, { sleep: 400 }] }, { name: "time-error", route: TI, fail: { "GET /boards/b1/timeline": 500 }, steps: [{ wait: "kanban.timeline.load-error" }, { sleep: 400 }] },
  ...looks("all", { route: AL, writes: [], expect: "ปฏิทินงานรวม", steps: ca }), { name: "all-board-sheet", route: AL, steps: [...ca, { tap: "kanban.calendar.pick.board" }, { sleep: 400 }] }, { name: "all-board", route: AL, expect: "ส่งใบเสนอราคากลุ่มบริษัท", absent: ["kanban.calendar.row.r1"], steps: [...ca, { tap: "kanban.calendar.pick.board" }, { tap: "kanban.calendar.board.b6" }, { sleep: 500 }] }, { name: "tab-all-card", route: AL, tab: true, steps: [...ca, { tap: "kanban.calendar.row.s1" }, ...onCard()] },
  { name: "all-denied", route: AL, fail: { "GET /calendar": 403 }, calm: true, expect: "คุณยังไม่มีสิทธิ์ดูปฏิทินนี้", steps: [{ wait: "kanban.calendar.denied" }, { sleep: 400 }] },
  { name: "menu-board", route: "/kanban/b/b1?sys=kb1", expect: "ดูเป็นปฏิทิน", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { tap: "kanban.board.menu" }, { wait: "kanban.board-menu.timeline" }, { sleep: 500 }] }, { name: "menu-board-to-cal", route: "/kanban/b/b1?sys=kb1", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { tap: "kanban.board.menu" }, { tap: "kanban.board-menu.calendar" }, ...ca] },
  { name: "menu-board-hidden", route: "/kanban/b/b1?sys=kb1", fail: { "GET /boards/b1/timeline": "unknown" }, absent: ["kanban.board-menu.timeline"], expect: "ดูเป็นปฏิทิน", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 700 }, { tap: "kanban.board.menu" }, { tap: "kanban.board-menu.timeline" }, { wait: "kanban.timeline.denied" }, { tap: "kanban.timeline.back" }, { sleep: 900 }, { tap: "kanban.board.menu" }, { wait: "kanban.board-menu.calendar" }, { sleep: 500 }] },
  // R1: ความกว้างเครื่องจริง · แผงการ์ดเปิดบนแท็บเล็ตแคบ (ภาพเบราว์เซอร์ไม่พิสูจน์การตกแถว — ข้อสอบ Yoga พิสูจน์)
  ...[360, 390, 393, 412, 430].map((w) => ({ name: `cal-w${w}`, route: CA, size: { w, h: 844 }, steps: ca })), { name: "tab-cal-card-768", route: CA, size: { w: 768, h: 1024 }, steps: [...ca, { tap: "kanban.calendar.row.r1" }, ...onCard()] }, { name: "time-range-start-360", route: TI, size: { w: 360, h: 780 }, steps: [...tiSheet, { tap: "kanban.range.start" }, { sleep: 400 }] },
  // ค3: ล้มกับสำเร็จอยู่คู่กัน · ล้มสองใบบอกครบ · ปิดจอแล้วล้มสองใบ จอบอร์ดบอกครบ
  ...["", "-dark-en"].map((x) => ({ name: `cal-fail-then-set${x}`, route: CA, ...(x ? { dark: true, lang: "en" } : { expect: "ยังไม่ได้เปลี่ยนวัน" }), fail: { [SETDUE]: 500 }, writes: [SETDUE, "POST /cards/n2/due"], steps: [...caSet, { wait: "kanban.calendar.error" }, ...set2, { wait: "kanban.calendar.undo" }, { wait: "kanban.calendar.error" }, { sleep: 400 }] })),
  { name: "tab-cal-fail-then-set", route: CA, tab: true, fail: { [SETDUE]: 500 }, steps: [...caSet, { wait: "kanban.calendar.error" }, ...set2, { wait: "kanban.calendar.undo" }, { wait: "kanban.calendar.error" }, { sleep: 400 }] },
  { name: "cal-fail-two", route: CA, fail: { [SETDUE]: 500, "POST /cards/n2/due": 500 }, expect: "เปลี่ยนวันไม่สำเร็จ 2 งาน", absent: ["kanban.calendar.undo"], steps: [...caSet, { wait: "kanban.calendar.error" }, ...set2, { sleep: 1200 }] },
  // ค4: มีคนแก้ต่อแล้ว ไม่ย้อน
  { name: "cal-undo-moved", route: CA, writes: [SETDUE], expect: "มีคนเปลี่ยนวันของ", absent: ["kanban.calendar.undo", "kanban.calendar.toast"], steps: [...caSet, { wait: "kanban.calendar.undo" }, { db7: ["n1", "2026-12-26T15:00:00"] }, { tap: "kanban.calendar.undo" }, { wait: "kanban.calendar.error" }, { sleep: 700 }] },
  { name: "time-undo-moved", route: TI, writes: [RANGE], expect: "ศ. 25", steps: [...tiSheet, { tap: "kanban.range.end" }, { tap: "kanban.range.day-2026-12-24" }, { tap: "kanban.range.save" }, { wait: "kanban.timeline.undo" }, { db7: ["w1", "2026-12-25T15:00:00"] }, { tap: "kanban.timeline.undo" }, { wait: "kanban.timeline.error" }, { sleep: 700 }] },
  { name: "time-due-only", route: TI, writes: [RANGE], body: { dueAt: "2026-12-24T05:00:00.000Z" }, expect: "ตั้งกำหนดส่งแล้ว", steps: [...tiSheet, { tap: "kanban.range.end" }, { tap: "kanban.range.day-2026-12-24" }, { tap: "kanban.range.save" }, { wait: "kanban.timeline.undo" }, { sleep: 400 }] },
  { name: "cal-set-next-month", route: CA, fail: { [SETDUE]: "hang" }, hang7d: "2026-12-27", expect: "อบรมพนักงานใหม่", absent: ["kanban.calendar.loading"], steps: [...caDue, { tap: "kanban.due.pick" }, { tap: "kanban.due.next" }, { tap: "kanban.due.day-2027-01-05" }, { tap: "kanban.due.save" }, { sleep: 900 }] },
  { name: "cal-missing-web", route: CA, fail: { "GET /boards/b1/calendar": "unknown" }, web: "/app/sys/kb1", elsewhere: true, steps: [{ wait: "kanban.calendar.open-web" }, { tap: "kanban.calendar.open-web" }, { sleep: 900 }] },
  { name: "menu-sys", route: "/kanban?sys=kb1", expect: "ปฏิทินงานรวม", steps: [{ wait: "kanban.home.menu" }, { sleep: 700 }, { tap: "kanban.home.menu" }, { wait: "kanban.home.menu.calendar" }, { sleep: 500 }] },
];
SHOTS.push(...K7D.map((x) => ({ k5: true, k5b: true, k5c: true, k7d: true, now: NOW7D, ...x, name: `11-${x.name}` })));
// กฎจากเว็บเมื่อโหลดรายการช่องไม่ได้: ค่าถูกล็อก ไม่เห็นคำว่า true (ค้างจากผู้ตรวจ K7c · ช่วง "กำลังโหลด…" ตรวจในข้อสอบ k7d)
SHOTS.push({ k5: true, k5b: true, k5c: true, k7b: true, k7c: true, name: "10-edit-web-wait", route: RE("w1"), rules7b: WEB7C(), fail: { "GET /boards/b1/fields": "off" }, writes: [], expect: "โหลดค่าไม่ได้", steps: [{ wait: `${K}when.moved` }, { sleep: 700 }, go7, { wait: `${K}cond.0.wait` }, { sleep: 400 }] });

// ───────── เก็บ/กู้ทั้งบอร์ด (K7e) ─────────
// คำตอบของ /boards* มาจากประตูแอป + คำสั่งตัวจริงบนฐานจำลอง (kanban-shelf-server.mjs --serve) · srv7e: "next" (รุ่นถัดไป — ปริยาย) · "prod" (worktree นี้)
// who7e: คนที่เปิดแอป (u1 เจ้าของ · u5 พนักงานที่มีสิทธิ์เก็บ · u3 ผู้แก้ไข) · seed7e: "none" (คลังว่าง) · "allGone" (ทุกบอร์ดอยู่ในคลัง) · "last" (เหลือ b1 บอร์ดเดียว) · fail: เหมือน K7b · step {other7e:"b1"} = เจ้าของเก็บบอร์ดนั้นจากเครื่องอื่น
const NEXT_ROOT = process.env.NEXT_SERVER ?? "/root/projects/shark-native-kanban";
const shelfPorts = {}, shelfKids = [];
async function shelfAt(srv) {
  return (shelfPorts[srv] ??= new Promise((ok, no) => {
    const root = srv === "prod" ? join(REPO_MOBILE, "../..") : NEXT_ROOT;
    const kid = spawn("pnpm", ["exec", "tsx", join(HERE, "kanban-shelf-server.mjs"), "--serve"], { cwd: join(REPO_MOBILE, "../.."), env: { ...process.env, SERVER_ROOT: root, TSX_TSCONFIG_PATH: join(root, "tsconfig.json") }, stdio: ["ignore", "pipe", "inherit"], detached: true });
    shelfKids.push(kid); kid.stdout.on("data", (x) => { const m = /PORT (\d+)/.exec(String(x)); if (m) ok(Number(m[1])); }); kid.on("exit", (c) => no(new Error(`เซิร์ฟเวอร์จำลองปิด ${c}`)));
  }));
}
async function shelfAsk(spec, sid, q, who = spec.who7e ?? "u1") {
  const port = await shelfAt(spec.srv7e ?? "next");
  return (await fetch(`http://127.0.0.1:${port}`, { method: "POST", body: JSON.stringify({ sid, now: spec.now, who, edit: spec.seed7e, q }) })).json();
}
async function k7eApi(m, r, q, req, spec, sid) {
  // k3l: เซิร์ฟเวอร์รุ่น K3l — บอร์ดถูกเก็บแล้ว (step other7e) การ์ดอ่าน/เขียนไม่ได้ (คำตอบจาก api/guards.ts boardOpenOrRetry)
  if (spec.k3l && spec.shut7 && /^\/cards\//.test(r)) return [409, { error: { code: "state_conflict", message_th: "บอร์ดนี้ถูกเก็บเข้าคลังแล้ว — กู้คืนบอร์ดก่อนจึงแก้ไขได้", message_en: "This board is archived. Restore the board first." } }];
  const f = spec.fail?.[`${m} ${r}`];
  if (f === "hang" || f === "off") return f;
  if (f === 413) return [413, { nope: 1 }]; // โฮสต์ตัดคำขอเอง ไม่มีซองของเรา
  if (f && f !== "lost" && f !== "lost1") return [f, { error: { code: f === 403 ? "scope_missing" : "internal", message_th: f === 403 ? "บัญชีของคุณยังไม่มีสิทธิ์ทำรายการนี้" : "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง", message_en: f === 403 ? "No permission" : "Something went wrong" } }];
  if (!spec.k7h) if (spec.k7f ? !/^\/(boards|units|cards|comments|attachments|fields)(\/|$)/.test(r) || /\/(table|automation)/.test(r) : !/^\/(boards|units)(\/|$)/.test(r) || /\/(table|assignees|automation)/.test(r)) return null;
  const raw = req.postData();
  const a = await shelfAsk(spec, sid, { method: m, path: r, query: q, ...(raw ? { body: JSON.parse(raw) } : {}), key: req.headers()["idempotency-key"] });
  if (f === "lost") return "off"; // ทำแล้ว แต่คำตอบหายกลางทาง
  if (f === "lost1") { delete spec.fail[`${m} ${r}`]; return "off"; } // หายครั้งเดียว (K7i)
  return [a.status, a.json];
}
const ST = "/kanban/settings/b1?sys=kb1", AB = "/kanban/archived-boards?sys=kb1", HB = `${H}?tab=boards&sys=kb1`, BV = "/kanban/b/b1?sys=kb1", DEL = "DELETE /boards/b1", RES = "POST /boards/a1/restore";
const st7e = [{ wait: "kanban.settings.archive-board" }, { sleep: 600 }], ask7e = [...st7e, { tap: "kanban.settings.archive-board" }, { wait: "kanban.settings.archive-sheet" }, { sleep: 400 }], keep7e = [...ask7e, { tap: "kanban.board-menu.confirm" }];
const ab = [{ wait: "kanban.archived-boards.row.a1" }, { sleep: 600 }], abOpen = [...ab, { tap: "kanban.archived-boards.row.a1" }, { wait: "kanban.archived-boards.restore" }, { sleep: 400 }], abDo = [...abOpen, { tap: "kanban.archived-boards.restore" }];
const hb = [{ wait: "kanban.boards.open.b1" }, { sleep: 900 }], NOWAY = ["kanban.boards.archived"], hbEnd = [...hb, { wait: "kanban.boards.archived" }];
const taken = [{ wait: "kanban.board.card.r1" }, { sleep: 600 }, { other7e: "b1" }, { tap: "kanban.board.menu" }, { tap: "kanban.board-menu.settings" }, { wait: "kanban.shelved" }, { sleep: 400 }];
const mineGone = [{ wait: "kanban.home.task.r1" }, { sleep: 600 }, { other7e: "b1" }, { tap: "kanban.home.task.r1" }, { wait: "kanban.shelved" }, { sleep: 700 }];
const three7e = (name, x) => looks(name, x);
const K7E = [
  ...three7e("settings", { route: ST, writes: [], expect: "เก็บบอร์ดเข้าคลัง", steps: st7e }), { name: "tab-settings-dark", route: ST, tab: true, dark: true, steps: st7e },
  { name: "settings-no", route: ST, who7e: "u4", role: "STAFF", writes: [], absent: ["kanban.settings.archive-board"], steps: [{ wait: "kanban.settings.about" }, { sleep: 900 }] },
  ...three7e("ask", { route: ST, writes: [], expect: "ยังไม่เก็บ", steps: ask7e }),
  { name: "ask-keep", route: ST, writes: [], absent: ["kanban.settings.archive-sheet"], steps: [...ask7e, { tap: "kanban.board-menu.cancel" }, { sleep: 400 }] },
  { name: "ask-busy", route: ST, fail: { [DEL]: "hang" }, writes: [DEL], expect: "กำลังเก็บ…", steps: [...keep7e, { tap: "kanban.settings.archive-sheet-dim" }, { sleep: 400 }] }, { name: "ask-busy-dark", route: ST, dark: true, fail: { [DEL]: "hang" }, steps: [...keep7e, { sleep: 400 }] },
  { name: "ask-fail", route: ST, fail: { [DEL]: 500 }, writes: [DEL], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...keep7e, { sleep: 600 }] }, { name: "ask-403", route: ST, fail: { [DEL]: 403 }, absent: ["kanban.settings.archive-sheet", "kanban.settings.archive-board"], expect: "ยังไม่มีสิทธิ์เก็บบอร์ดนี้", steps: [...keep7e, { sleep: 900 }] },
  // เก็บแล้ว: เริ่มจากหน้าแรกจริง ๆ (ออกจากตั้งค่า + บอร์ด กลับแท็บบอร์ด)
  ...["", "-dark-en"].map((x) => ({ name: `kept${x}`, route: HB, ...(x ? { dark: true, lang: "en" } : { expect: "เข้าคลังแล้ว" }), writes: [DEL], absent: ["kanban.boards.open.b1"], steps: [...hb, { tap: "kanban.boards.open.b1" }, { wait: "kanban.board.card.r1" }, { sleep: 500 }, { tap: "kanban.board.menu" }, { tap: "kanban.board-menu.settings" }, ...keep7e, { wait: "kanban.shelf.undo" }, { sleep: 900 }] })),
  { name: "kept-undo", route: HB, writes: [DEL, "POST /boards/b1/restore"], expect: "กลับมาแล้ว", steps: [...hb, { tap: "kanban.boards.open.b1" }, { wait: "kanban.board.card.r1" }, { sleep: 500 }, { tap: "kanban.board.menu" }, { tap: "kanban.board-menu.settings" }, ...keep7e, { wait: "kanban.shelf.undo" }, { sleep: 500 }, { tap: "kanban.shelf.undo" }, { wait: "kanban.boards.open.b1" }, { sleep: 700 }] },
  { name: "kept-from-link", route: ST, writes: [DEL], expect: "เข้าคลังแล้ว", steps: [...keep7e, { wait: "kanban.shelf.undo" }, { sleep: 900 }] },
  { name: "tab-kept", route: ST, tab: true, writes: [DEL], steps: [...keep7e, { wait: "kanban.shelf.undo" }, { sleep: 900 }] },
  // แท็บบอร์ด + เมนู
  ...three7e("boards", { route: HB, writes: [], expect: "บอร์ดในคลัง", steps: hbEnd }), { name: "boards-none", route: HB, seed7e: "none", absent: NOWAY, steps: hb }, { name: "boards-all-gone", route: HB, seed7e: "allGone", steps: [{ wait: "kanban.boards.archived" }, { sleep: 700 }] }, { name: "boards-staff", route: HB, who7e: "u3", role: "STAFF", absent: NOWAY, steps: hb },
  { name: "menu", route: HB, expect: "บอร์ดในคลัง", steps: [...hb, { tap: "kanban.home.menu" }, { wait: "kanban.home.menu.archived" }, { sleep: 500 }] }, { name: "menu-to-list", route: HB, steps: [...hb, { tap: "kanban.home.menu" }, { tap: "kanban.home.menu.archived" }, ...ab] },
  // บอร์ดในคลัง
  ...three7e("list", { route: AB, writes: [], expect: "เก็บเมื่อ 21 ธ.ค. · โดย ธนา", steps: ab }), { name: "tab-list-portrait-dark", route: AB, size: PT, dark: true, steps: ab }, { name: "list-360-en", route: AB, lang: "en", size: { w: 360, h: 780 }, steps: ab },
  { name: "empty", route: AB, seed7e: "none", expect: "ไม่มีบอร์ดในคลัง", steps: [{ wait: "kanban.archived-boards.empty" }, { sleep: 500 }] }, { name: "empty-dark-en", route: AB, seed7e: "none", dark: true, lang: "en", steps: [{ wait: "kanban.archived-boards.empty" }, { sleep: 500 }] },
  ...three7e("detail", { route: AB, writes: [], expect: "กู้บอร์ดคืน", steps: abOpen }),
  { name: "restoring", route: AB, fail: { [RES]: "hang" }, writes: [RES], expect: "กำลังกู้", absent: ["kanban.archived-boards.row.a1", "kanban.shelf.undo", "kanban.shelf.toast-close"], steps: [...abDo, { sleep: 600 }] }, ...["", "-dark-en"].map((x) => ({ name: `restored${x}`, route: AB, ...(x ? { dark: true, lang: "en" } : { expect: "กลับมาแล้ว" }), writes: [RES], absent: ["kanban.archived-boards.row.a1"], steps: [...abDo, { wait: "kanban.shelf.undo" }, { sleep: 500 }] })), { name: "restored-open", route: AB, writes: [RES], expect: "โปรโมชันสงกรานต์", steps: [...abDo, { tap: "kanban.shelf.undo" }, { wait: "kanban.board.card.a1-0" }, { sleep: 700 }] },
  { name: "restore-fail", route: AB, fail: { [RES]: 500 }, writes: [RES], expect: "ยังไม่ได้กู้", steps: [...abDo, { wait: "kanban.shelf.error" }, { wait: "kanban.archived-boards.row.a1" }, { sleep: 400 }] }, { name: "restore-fail-closed", route: AB, fail: { [RES]: 500 }, absent: ["kanban.shelf.error"], steps: [...abDo, { wait: "kanban.shelf.error" }, { tap: "kanban.shelf.toast-close" }, { sleep: 400 }] }, { name: "restore-403-en", route: AB, lang: "en", fail: { [RES]: 403 }, expect: "Ask the shop owner", steps: [...abDo, { wait: "kanban.shelf.error" }, { sleep: 500 }] },
  { name: "restore-one-fails", route: AB, fail: { [RES]: 500 }, writes: [RES, "POST /boards/a3/restore"], expect: "ย้ายร้านสาขากะตะ", steps: [...abDo, { wait: "kanban.shelf.error" }, { tap: "kanban.archived-boards.row.a3" }, { tap: "kanban.archived-boards.restore" }, { wait: "kanban.shelf.toast" }, { sleep: 500 }] },
  { name: "denied", route: AB, who7e: "u3", role: "STAFF", calm: true, expect: "ยังไม่มีสิทธิ์ดูบอร์ดในคลัง", absent: ["kanban.archived-boards.open-web"], steps: [{ wait: "kanban.archived-boards.denied" }, { sleep: 400 }] }, { name: "error", route: AB, fail: { "GET /boards/archived": "off" }, expect: "เชื่อมต่อไม่ได้", steps: [{ wait: "kanban.archived-boards.load-error" }, { sleep: 400 }] },
  // เซิร์ฟเวอร์ production วันนี้
  { name: "prod-settings", route: ST, srv7e: "prod", writes: [], absent: ["kanban.settings.archive-board"], steps: [{ wait: "kanban.settings.about" }, { sleep: 900 }] }, { name: "prod-boards", route: HB, srv7e: "prod", absent: NOWAY, calm: true, steps: hb }, { name: "prod-menu", route: HB, srv7e: "prod", absent: ["kanban.home.menu.archived"], steps: [...hb, { tap: "kanban.home.menu" }, { wait: "sys-open-web" }, { sleep: 500 }] }, { name: "prod-link", route: AB, srv7e: "prod", expect: "บอร์ดในคลังยังเปิดในแอปไม่ได้", steps: [{ wait: "kanban.archived-boards.open-web" }, { sleep: 400 }] },
  // คนอื่นเก็บบอร์ดขณะเปิดอยู่
  { name: "taken-settings", route: BV, expect: "บอร์ดนี้อยู่ในคลัง", steps: taken }, { name: "taken-board", route: BV, expect: "บอร์ดนี้อยู่ในคลัง", absent: ["kanban.board.add", "kanban.board.search"], steps: [...taken, { tap: "kanban.settings.back" }, { wait: "kanban.shelved.restore" }, { sleep: 700 }] }, { name: "taken-board-dark-en", route: BV, dark: true, lang: "en", steps: [...taken, { tap: "kanban.settings.back" }, { wait: "kanban.shelved.restore" }, { sleep: 700 }] }, { name: "tab-taken-board", route: BV, tab: true, steps: [...taken, { tap: "kanban.settings.back" }, { wait: "kanban.shelved.restore" }, { sleep: 700 }] },
  { name: "taken-staff", route: "/kanban/b/a1?sys=kb1", who7e: "u3", role: "STAFF", absent: ["kanban.shelved.restore"], expect: "ให้เจ้าของร้านหรือผู้ดูแลบอร์ดกู้คืนก่อน", steps: [{ wait: "kanban.shelved" }, { sleep: 700 }] }, { name: "taken-list", route: "/kanban/list/a1?sys=kb1", expect: "บอร์ดนี้อยู่ในคลัง", steps: [{ wait: "kanban.shelved" }, { sleep: 700 }] }, { name: "taken-restored", route: "/kanban/b/a1?sys=kb1", writes: [RES], expect: "กลับมาแล้ว", absent: ["kanban.shelved", "kanban.shelf.undo"], steps: [{ tap: "kanban.shelved.restore" }, { wait: "kanban.board.card.a1-0" }, { sleep: 700 }] }, ...["", "-dark-en"].map((x) => ({ name: `prod-taken${x}`, route: "/kanban/b/a1?sys=kb1", srv7e: "prod", ...(x ? { dark: true, lang: "en" } : {}), absent: ["kanban.shelved.restore", "kanban.shelved.open-web"], expect: x ? "The app cannot restore it yet" : "ยังกู้จากแอปไม่ได้", steps: [{ wait: "kanban.shelved.boards" }, { sleep: 700 }] })),
  // R1: เก็บบอร์ดสุดท้าย · การ์ดของบอร์ดในคลังเปิดจาก "งานของฉัน" (เซิร์ฟเวอร์ที่ยังไม่กรอง)
  { name: "kept-last", route: ST, seed7e: "last", writes: [DEL], expect: "ไม่มีบอร์ดที่ใช้งานอยู่", steps: [...keep7e, { wait: "kanban.shelf.undo" }, { wait: "kanban.boards.empty" }, { sleep: 900 }] }, { name: "kept-last-360-en", route: ST, seed7e: "last", lang: "en", dark: true, size: { w: 360, h: 640 }, steps: [...keep7e, { wait: "kanban.shelf.undo" }, { wait: "kanban.boards.empty" }, { sleep: 900 }] },
  { name: "kept-last-360-end", route: ST, seed7e: "last", size: { w: 360, h: 640 }, above: [["kanban.boards.archived", "kanban.shelf.toast"]], steps: [...keep7e, { wait: "kanban.shelf.undo" }, { wait: "kanban.boards.empty" }, { end: "kanban.home.boards" }] },
  ...["", "-dark-en"].map((x) => ({ name: `card-shelved${x}`, route: H, ...(x ? { dark: true, lang: "en" } : { expect: "บอร์ดนี้อยู่ในคลัง" }), absent: ["kanban.card.comment", "kanban.card.menu"], steps: mineGone })), { name: "tab-card-shelved", route: H, tab: true, absent: ["kanban.card.comment"], steps: mineGone },
  ...["", "-dark-en"].map((x) => ({ name: `prod-card-shelved${x}`, route: H, srv7e: "prod", ...(x ? { dark: true, lang: "en" } : { expect: "ยังกู้จากแอปไม่ได้" }), absent: ["kanban.shelved.restore", "kanban.shelved.open-web", "kanban.card.comment"], steps: mineGone })), { name: "card-shelved-restored", route: H, writes: ["POST /boards/b1/restore"], expect: "กลับมาแล้ว", absent: ["kanban.shelved"], steps: [...mineGone, { tap: "kanban.shelved.restore" }, { wait: "kanban.card.comment" }, { sleep: 700 }] },
  // R2: แก้ชื่อบนการ์ดที่เปิดค้าง / ย้ายบนบอร์ด หลังคนอื่นเพิ่งเก็บบอร์ด (เซิร์ฟเวอร์ K3l) · แผงการ์ดของแท็บเล็ตปิดเมื่อไปหน้ารวมบอร์ด · ชื่อยาวที่ 360 ไทย
  ...["", "-dark-en"].map((x) => ({ name: `card-unsaved${x}`, route: C1, k3l: true, ...(x ? { dark: true, lang: "en", expect: "Not saved · this board is archived" } : { expect: "ยังไม่ได้บันทึก · บอร์ดนี้อยู่ในคลัง" }), writes: ["PATCH /cards/r1"], absent: ["kanban.card.title", "kanban.card.comment"], steps: [...onCard(), { other7e: "b1" }, { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังอากาศ 14 ใบ"] }, { key: "Enter" }, { wait: "kanban.shelved" }, { wait: "kanban.card.error" }, { sleep: 700 }] })),
  { name: "card-unsaved-back", route: C1, k3l: true, writes: ["PATCH /cards/r1", "POST /boards/b1/restore"], expect: "ยังไม่ได้บันทึก", absent: ["kanban.shelved", "kanban.card.error"], steps: [...onCard(), { other7e: "b1" }, { tap: "kanban.card.title" }, { fill: ["kanban.card.title-input", "เติมถังอากาศ 14 ใบ"] }, { key: "Enter" }, { wait: "kanban.card.error" }, { back7e: true }, { tap: "kanban.shelved.restore" }, { wait: "kanban.card.title-unsaved" }, { sleep: 900 }] },
  { name: "board-unsaved", route: `${BV}&col=1`, k3l: true, writes: ["POST /cards/r1/move"], expect: "ยังไม่ได้บันทึก · บอร์ดนี้อยู่ในคลัง", steps: [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { other7e: "b1" }, { hold: ["kanban.board.card.r1", 450] }, { tap: "kanban.move.column.2" }, { wait: "kanban.shelved" }, { sleep: 900 }] },
  { name: "tab-card-shelved-go", route: H, tab: true, srv7e: "prod", absent: ["kanban.shelved", ...NOPANEL], steps: [...mineGone, { tap: "kanban.shelved.boards" }, { wait: "kanban.boards.open.b6" }, { sleep: 900 }] },
  { name: "list-360", route: AB, size: { w: 360, h: 780 }, steps: ab },
];
SHOTS.push(...K7E.map((x) => ({ k5: true, k5b: true, k5c: true, k7e: true, now: NOW7D, ...x, name: `12-${x.name}` })));
// น1: ย้อนกลับล้มเพราะเซิร์ฟเวอร์ = ลองอีกครั้ง + กากบาท · ปิดได้ (ข้อมูลของ K7d)
const undoFail = [...caSet, { wait: "kanban.calendar.undo" }, { fail7: { [SETDUE]: 500 } }, { tap: "kanban.calendar.undo" }, { wait: "kanban.calendar.error" }, { sleep: 500 }];
SHOTS.push(...[{ name: "again", expect: "ลองอีกครั้ง", steps: undoFail }, { name: "again-dark-en", dark: true, lang: "en", expect: "Try again", steps: undoFail }, { name: "again-360", size: { w: 360, h: 780 }, steps: undoFail }, { name: "again-closed", absent: ["kanban.calendar.error"], steps: [...undoFail, { tap: "kanban.calendar.toast-close" }, { sleep: 400 }] }].map((x) => ({ k5: true, k5b: true, k5c: true, k7d: true, k7eOut: true, now: NOW7D, route: CA, ...x, name: `12-${x.name}` })));
// R1: บอร์ดถูกเก็บขณะปฏิทิน/ไทม์ไลน์เปิดค้าง แล้วตั้งวัน = ไม่มีคำขอเขียน จอบอกว่าอยู่ในคลัง (เซิร์ฟเวอร์ production)
const caGone = [...caDue, { arch7: true }, { tap: "kanban.due.tomorrow" }, { tap: "kanban.due.save" }, { wait: "kanban.shelved" }, { sleep: 700 }], tiGone = [...tiSheet, { arch7: true }, { tap: "kanban.range.end" }, { tap: "kanban.range.day-2026-12-24" }, { tap: "kanban.range.save" }, { wait: "kanban.shelved" }, { sleep: 700 }];
SHOTS.push(...[{ name: "cal-shelved", route: CA, writes: [], expect: "ยังไม่ได้เปลี่ยนวัน", absent: ["kanban.calendar.menu"], steps: caGone }, { name: "cal-shelved-dark-en", route: CA, dark: true, lang: "en", steps: caGone }, { name: "time-shelved", route: TI, writes: [], expect: "บอร์ดนี้อยู่ในคลัง", steps: tiGone }, { name: "tab-time-shelved", route: TI, tab: true, writes: [], steps: tiGone }].map((x) => ({ k5: true, k5b: true, k5c: true, k7d: true, k7eOut: true, now: NOW7D, ...x, name: `12-${x.name}` })));
// ปุ่ม "เปิดแบบเว็บ" ของจอกฎ/รายงาน (ข้อมูลของ K7b)
SHOTS.push(...[{ name: "web-rules", route: RB, fail: { "GET /boards/b1/automation/rules": "unknown" }, expect: "เปิดแบบเว็บ", steps: [{ wait: "kanban.rules.open-web" }, { sleep: 500 }] }, { name: "web-rules-dark-en", route: RB, dark: true, lang: "en", fail: { "GET /boards/b1/automation/rules": "unknown" }, steps: [{ wait: "kanban.rules.open-web" }, { sleep: 500 }] }, { name: "web-reports", route: RP, fail: { "GET /reports/workload": "unknown" }, expect: "เปิดแบบเว็บ", steps: [{ wait: "kanban.reports.open-web" }, { sleep: 500 }] }, { name: "web-reports-open", route: RP, fail: { "GET /overview": "unknown" }, steps: tabRp("open", "kanban.reports.open-web") }, { name: "web-reports-go", route: RP, fail: { "GET /reports/workload": "unknown" }, web: "/app/sys/kb1", elsewhere: true, steps: [{ wait: "kanban.reports.open-web" }, { tap: "kanban.reports.open-web" }, { sleep: 900 }] }, { name: "tab-web-rules", route: RB, tab: true, fail: { "GET /boards/b1/automation/rules": "unknown" }, steps: [{ wait: "kanban.rules.open-web" }, { sleep: 500 }] }].map((x) => ({ k5: true, k5b: true, k5c: true, k7b: true, k7eOut: true, ...x, name: `12-${x.name}` })));

// ───────── แก้/ลบความเห็น · ไฟล์แนบ (K7f) — การ์ด ความเห็น ไฟล์ บอร์ด ตอบโดยคำสั่งตัวจริงบนฐานจำลองทั้งหมด ─────────
// who7e = คนที่เปิดแอป (รหัสผู้ใช้ของแอปตรงกัน) · seed7e: "k7f" | "k7f-empty" | "k7f-view" | "k7f-none" | "k7f-host" · step {pick:[testID, ไฟล์]} = เลือกไฟล์จริงผ่านหน้าต่างเลือกไฟล์ของเบราว์เซอร์ · no7f = ผู้ใช้ไม่ให้สิทธิ์กล้อง/รูป (จำลอง)
const PIC7 = { img: join(COPY, "qc-tank.jpg"), big: join(COPY, "qc-big.pdf"), broken: join(COPY, "IMG_0002.jpg"), heic: join(COPY, "IMG_0001.jpg") /* ไบต์ HEIC (เบราว์เซอร์ไม่ให้เลือก .HEIC จากช่องรูป) */, mov: join(COPY, "clip.mp4") };
const cm7f = [...onCard(), { tap: "kanban.card.comments" }, { wait: "kanban.comments.list" }, { sleep: 500 }], fl7f = [...onCard(), { tap: "kanban.card.files" }, { wait: "kanban.files.list" }, { sleep: 900 }];
const cmMenu = [...cm7f, { tap: "kanban.comments.menu.c1" }, { wait: "kanban.comment.edit" }, { sleep: 400 }], cmEdit = [...cmMenu, { tap: "kanban.comment.edit" }, { wait: "kanban.comment.editing" }, { sleep: 400 }], cmAsk = [...cmMenu, { tap: "kanban.comment.drop" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }];
const cmSave = [...cmEdit, { fill: ["kanban.card.comment", "ถังเปล่ามี 15 ใบ @สมชาย ช่วยเช็กวาล์วให้ด้วย"] }, { tap: "kanban.card.send" }, { sleep: 900 }];
const flAdd = [...fl7f, { tap: "kanban.files.add" }, { wait: "kanban.attach.camera" }, { sleep: 400 }], flUp = (f) => [...flAdd, { pick: ["kanban.attach.library", f] }, { sleep: 1200 }], flMenu = [...fl7f, { tap: "kanban.files.menu.f2" }, { wait: "kanban.file.drop" }, { sleep: 400 }], flAsk = [...flMenu, { tap: "kanban.file.drop" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }];
const PATCHC = "PATCH /comments/c1", DELC = "DELETE /comments/c1", UP7 = "POST /cards/r1/attachments", DELF = "DELETE /attachments/f2", NOCM = ["kanban.comments.menu.c1", "kanban.comments.menu.c2", "kanban.comments.menu.c3"], NOFL = ["kanban.files.add", "kanban.files.menu.f1", "kanban.files.menu.f2"];
const two7f = (name, x) => [{ name, ...x }, { name: `${name}-dark-en`, dark: true, lang: "en", ...x, expect: undefined }];
const panel7f = [{ wait: "kanban.board.card.r1" }, { sleep: 800 }, { tap: "kanban.board.card.r1" }, { wait: "kanban.card.title" }, { sleep: 700 }];
const K7F = [
  ...looks("comments", { writes: [], expect: "กดค้างที่ความเห็น", steps: cm7f }), ...two7f("comment-menu", { writes: [], steps: cmMenu }), { name: "comment-hold", writes: [], expect: "ทำอะไรกับความเห็นนี้", steps: [...cm7f, { hold: ["kanban.comments.mine", 700] }, { wait: "kanban.comment.sheet" }, { sleep: 400 }] },
  { name: "comment-menu-other", writes: [], absent: ["kanban.comment.edit"], steps: [...cm7f, { tap: "kanban.comments.menu.c2" }, { wait: "kanban.comment.drop" }, { sleep: 400 }] },
  ...looks("editing", { writes: [], expect: "กำลังแก้ความเห็น", value: ["kanban.card.comment", "ถังเปล่ามี 14 ใบ พอสำหรับทริปนี้ @สมชาย ช่วยเช็กวาล์วให้ด้วยนะ"], steps: cmEdit }), { name: "edit-cancel", writes: [], absent: ["kanban.comment.editing"], value: ["kanban.card.comment", ""], steps: [...cmEdit, { tap: "kanban.comment.cancel" }, { sleep: 400 }] },
  { name: "edited", writes: [PATCHC], body: { body: "ถังเปล่ามี 15 ใบ @[สมชาย](u2) ช่วยเช็กวาล์วให้ด้วย" }, expect: "แก้ไขแล้ว", absent: ["kanban.comment.editing"], steps: cmSave }, { name: "edit-wait", fail: { [PATCHC]: "hang" }, writes: [PATCHC], expect: "กำลังบันทึก", absent: ["kanban.comments.menu.c1"], steps: cmSave },
  ...two7f("edit-failed", { fail: { [PATCHC]: 500 }, writes: [PATCHC], value: ["kanban.card.comment", "ถังเปล่ามี 15 ใบ @สมชาย ช่วยเช็กวาล์วให้ด้วย"], expect: "กำลังแก้ความเห็น", steps: cmSave }),
  ...looks("comment-ask", { writes: [], expect: "ยังไม่ลบ", steps: cmAsk }), { name: "comment-dropped", writes: [DELC], expect: "ลบความเห็นแล้ว", absent: ["kanban.card.undo", "kanban.comments.menu.c1"], steps: [...cmAsk, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.card.toast" }, { sleep: 500 }] }, { name: "comment-drop-failed", fail: { [DELC]: 500 }, writes: [DELC], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...cmAsk, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.card.error" }, { sleep: 500 }] }, { name: "comment-kept", writes: [], absent: ["kanban.comment.sheet"], steps: [...cmAsk, { tap: "kanban.board-menu.cancel" }, { sleep: 400 }] },
  { name: "comments-view", who7e: "u3", role: "STAFF", seed7e: "k7f-view", absent: ["kanban.comments.menu.c1", "kanban.comments.menu.c2", "kanban.card.comment"], steps: cm7f }, { name: "comments-none", who7e: "u3", role: "STAFF", seed7e: "k7f-none", absent: [...NOCM, "kanban.card.comment"], steps: cm7f }, { name: "comments-prod", srv7e: "prod", writes: [], steps: cm7f }, { name: "comments-360-en", size: { w: 360, h: 780 }, lang: "en", steps: cm7f },
  // ไฟล์
  ...looks("files", { writes: [], expect: "1.2 MB", steps: fl7f }), ...two7f("files-empty", { seed7e: "k7f-empty", expect: "ยังไม่มีไฟล์", steps: fl7f }), ...looks("add", { writes: [], expect: "เลือกรูปในเครื่อง", steps: flAdd }), { name: "add-denied", no7f: "denied", writes: [], expect: "ยังไม่ได้อนุญาตให้ใช้กล้อง", steps: [...flAdd, { tap: "kanban.attach.camera" }, { wait: "kanban.attach.settings" }, { sleep: 400 }] }, { name: "add-denied-dark-en", dark: true, lang: "en", no7f: "denied", writes: [], steps: [...flAdd, { tap: "kanban.attach.library" }, { wait: "kanban.attach.settings" }, { sleep: 400 }] },
  { name: "uploading", fail: { [UP7]: "hang" }, writes: [UP7], expect: "กำลังอัปโหลด", steps: flUp(PIC7.img) }, { name: "uploading-dark-en", dark: true, lang: "en", fail: { [UP7]: "hang" }, steps: flUp(PIC7.img) }, { name: "uploaded", writes: [UP7], expect: "qc-tank.jpg", absent: ["kanban.files.uploading", "kanban.files.failed"], steps: flUp(PIC7.img) }, ...two7f("upload-failed", { fail: { [UP7]: 500 }, writes: [UP7], expect: "อัปโหลดไม่สำเร็จ", absent: ["kanban.card.error"], steps: flUp(PIC7.img) }), { name: "upload-413", fail: { [UP7]: 413 }, writes: [UP7], expect: "ไฟล์ใหญ่เกิน 3 MB", absent: ["kanban.files.retry"], steps: flUp(PIC7.img) }, { name: "upload-retry", fail: { [UP7]: 500 }, writes: [UP7, UP7], absent: ["kanban.files.failed"], expect: "qc-tank.jpg", steps: [...flUp(PIC7.img), { fail7: { [UP7]: undefined } }, { tap: "kanban.files.retry" }, { sleep: 1200 }] },
  ...two7f("too-big", { writes: [], expect: "ไฟล์ใหญ่เกิน 3 MB", above: [["kanban.card.error", "kanban.files.add"]], steps: [...flAdd, { pick: ["kanban.attach.file", PIC7.big] }, { sleep: 900 }] }), ...two7f("upload-broken", { writes: [], expect: "ลองบันทึกรูปใหม่", absent: ["kanban.files.retry"], steps: flUp(PIC7.broken) }), ...two7f("upload-heic", { writes: [], expect: "HEIC", absent: ["kanban.files.retry"], steps: flUp(PIC7.heic) }), { name: "bad-type", writes: [], expect: "แนบได้เฉพาะรูป", steps: [...flAdd, { pick: ["kanban.attach.file", PIC7.mov] }, { sleep: 900 }] },
  ...two7f("file-menu", { writes: [], steps: flMenu }), ...looks("file-ask", { writes: [], expect: "ยังไม่ลบ", steps: flAsk }), { name: "file-dropped", writes: [DELF], expect: "ลบไฟล์แล้ว", absent: ["kanban.card.undo", "kanban.files.menu.f2"], above: [["kanban.card.toast", "kanban.files.add"]], steps: [...flAsk, { tap: "kanban.board-menu.confirm" }, { wait: "kanban.card.toast" }, { sleep: 500 }] },
  { name: "photo", writes: [], steps: [...fl7f, { tap: "kanban.files.open.f1" }, { wait: "kanban.photo.image" }, { sleep: 900 }] }, { name: "photo-closed", absent: ["kanban.photo"], steps: [...fl7f, { tap: "kanban.files.open.f1" }, { tap: "kanban.photo.close" }, { sleep: 400 }] }, { name: "files-host", seed7e: "k7f-host", writes: [], expect: "ลองเปิดแบบเว็บแทน", steps: [...fl7f, { tap: "kanban.files.open.f2" }, { wait: "kanban.files.open-web" }, { sleep: 400 }] },
  { name: "files-view", who7e: "u3", role: "STAFF", seed7e: "k7f-view", absent: NOFL, steps: fl7f }, { name: "files-none", who7e: "u3", role: "STAFF", seed7e: "k7f-none", absent: NOFL, steps: fl7f }, { name: "files-prod", srv7e: "prod", writes: [], steps: fl7f },
  // การ์ด · เมนู · แผงขวาของแท็บเล็ต
  { name: "card", steps: onCard() }, { name: "card-empty", seed7e: "k7f-empty", expect: "ยังไม่มีไฟล์", steps: onCard() }, { name: "card-menu", expect: "แนบไฟล์หรือรูป", steps: [...onCard(), { tap: "kanban.card.menu" }, { wait: "kanban.menu.attach" }, { sleep: 400 }] }, { name: "card-menu-attach", expect: "แนบจาก", steps: [...onCard(), { tap: "kanban.card.menu" }, { tap: "kanban.menu.attach" }, { wait: "kanban.attach.camera" }, { sleep: 400 }] },
  { name: "tab-panel-comments", route: BV, tab: true, expect: "กดค้างที่ความเห็น", absent: ["kanban.board.add"], steps: [...panel7f, { tap: "kanban.card.comments" }, { wait: "kanban.comments.list" }, { sleep: 500 }] }, { name: "tab-panel-files", route: BV, tab: true, steps: [...panel7f, { tap: "kanban.card.files" }, { wait: "kanban.files.list" }, { sleep: 900 }] }, { name: "tab-panel-ask-dark", route: BV, tab: true, dark: true, steps: [...panel7f, { tap: "kanban.card.files" }, { tap: "kanban.files.menu.f2" }, { tap: "kanban.file.drop" }, { sleep: 500 }] },
];
SHOTS.push(...K7F.map((x) => ({ k5: true, k5b: true, k5c: true, k7e: true, k7f: true, route: C1, seed7e: "k7f", now: NOW7D, ...x, name: `13-${x.name}` })));

// ───────── K7g: เตือนก่อน · ทำซ้ำ · ช่องข้อมูลเพิ่มเติม ─────────
// seed7e "k7g*" (kanban-shelf-server.mjs) · step {ask7g:[METHOD, ทาง, เนื้อ, คน]} = คนอื่นทำผ่านเซิร์ฟเวอร์จำลองตัวจริงระหว่างที่จอเปิด
const FD = "/kanban/fields/b1?sys=kb1", REP = "PUT /cards/r1/recurrence", PAT = "PATCH /cards/r1", NEWF = "POST /boards/b1/fields", fv = (x) => `PUT /cards/r1/fields/${x}`;
const du = [...onCard(), { tap: "kanban.card.due" }, { wait: "kanban.due.repeat" }, { sleep: 500 }], duRem = [...du, { tap: "kanban.due.remind" }, { wait: "kanban.due.remind.none" }, { sleep: 300 }], duRep = [...du, { tap: "kanban.due.repeat" }, { wait: "kanban.due.repeat.none" }, { sleep: 300 }];
const fs7 = [...onCard(), { wait: "kanban.card.field.fa" }, { end: "kanban.card.scroll" }, { sleep: 400 }], fop = (x) => [...fs7, { tap: `kanban.card.field.${x}` }, { wait: "kanban.field.sheet" }, { sleep: 400 }];
const fl7g = [{ wait: "kanban.fields.row.fa" }, { sleep: 600 }], fNew = [...fl7g, { tap: "kanban.fields.add" }, { wait: "kanban.fields.submit" }, { sleep: 400 }], fEd = (x) => [...fl7g, { tap: `kanban.fields.row.${x}` }, { wait: "kanban.fields.submit" }, { sleep: 400 }], fAsk = [...fEd("fb"), { tap: "kanban.fields.drop" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }];
const STAFF7 = { who7e: "u3", role: "STAFF" };
const K7G = [
  // แผ่นกำหนดส่ง
  ...looks("due", { seed7e: "k7g-plain", writes: [], steps: du }), ...two7f("due-remind", { seed7e: "k7g-plain", writes: [], expect: "จะเตือนราว", steps: duRem }), ...looks("due-week", { writes: [], expect: "ระบบสร้างการ์ดใบใหม่", steps: duRep }),
  { name: "due-week-360", size: { w: 360, h: 640 }, steps: duRep }, { name: "due-week-360-en", size: { w: 360, h: 640 }, lang: "en", steps: [...duRep, { tap: "kanban.due.repeat.day.MO" }, { tap: "kanban.due.repeat.day.FR" }, { sleep: 300 }] },
  { name: "due-month", seed7e: "k7g-plain", writes: [], expect: "ทุกเดือน วันที่ 23", steps: [...duRep, { tap: "kanban.due.repeat.monthly" }, { sleep: 300 }] }, { name: "due-month-31", seed7e: "k7g-plain", expect: "วันสุดท้ายของเดือน", steps: [...du, { tap: "kanban.due.pick" }, { tap: "kanban.due.day-2026-12-31" }, { tap: "kanban.due.repeat" }, { tap: "kanban.due.repeat.monthly" }, { sleep: 300 }] },
  { name: "due-changed", seed7e: "k7g-plain", writes: [], expect: "ระบบสร้างการ์ดใบใหม่", steps: [...duRep, { tap: "kanban.due.repeat.daily" }, { tap: "kanban.due.repeat" }, { sleep: 300 }] },
  { name: "due-odd", seed7e: "k7g-odd", writes: [], expect: "มากสุด 2 วัน", steps: duRem }, { name: "due-odd-repeat", seed7e: "k7g-odd", writes: [], expect: "ทุก 3 วัน", steps: duRep }, { name: "due-nodue", seed7e: "k7g-nodue", writes: [], steps: duRem }, { name: "due-done", seed7e: "k7g-done", writes: [], expect: "จึงไม่เตือน", steps: duRem },
  { name: "due-born", seed7e: "k7g-born", writes: [], expect: "ใบนี้ระบบสร้างจากงานซ้ำ", steps: du }, { name: "due-mirror", seed7e: "k7g-mirror", writes: [], expect: "การ์ดต้นทาง", steps: du },
  { name: "due-saved", seed7e: "k7g-plain", writes: [PAT, REP], expect: "ทุกวัน จ. พ.", absent: ["kanban.due.sheet", "kanban.card.undo"], steps: [...duRem, { tap: "kanban.due.remind.1440" }, { tap: "kanban.due.repeat" }, { tap: "kanban.due.repeat.weekly" }, { tap: "kanban.due.repeat.day.MO" }, { tap: "kanban.due.save" }, { sleep: 900 }] },
  ...two7f("due-failed", { fail: { [PAT]: 500 }, writes: [PAT], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...duRem, { tap: "kanban.due.remind.1440" }, { tap: "kanban.due.save" }, { wait: "kanban.card.error" }, { sleep: 700 }] }),
  ...two7f("due-409", { writes: [PAT], expect: "มีคนแก้การ์ดนี้ก่อนหน้านี้", steps: [...duRem, { ask7g: ["PATCH", "/cards/r1", { reminderMinutesBefore: 2880 }, "u2"] }, { tap: "kanban.due.remind.1440" }, { tap: "kanban.due.save" }, { wait: "kanban.card.error" }, { sleep: 700 }] }),
  // R1: วันเริ่ม · เตือนไปแล้ว · ใบซ้ำเตือนวันส่ง · ล้างค่า · ข้อความค้าง · มีคนแก้ตัวเลือก
  ...looks("start", { seed7e: "k7g-early", writes: [], steps: [...du, { tap: "kanban.due.start" }, { sleep: 600 }] }), { name: "start-360", size: { w: 360, h: 640 }, seed7e: "k7g-early", steps: [...du, { tap: "kanban.due.start" }, { sleep: 800 }] }, ...two7f("start-bad", { seed7e: "k7g-early", writes: [], expect: "วันเริ่มต้องไม่หลังกำหนดส่ง", steps: [...du, { tap: "kanban.due.tomorrow" }, { sleep: 400 }] }), { name: "start-saved", seed7e: "k7g-plain", writes: [PAT], steps: [...du, { tap: "kanban.due.start" }, { tap: "kanban.due.start.day-2026-12-22" }, { tap: "kanban.due.save" }, { sleep: 700 }] },
  ...two7f("due-spent", { seed7e: "k7g-spent", writes: [], expect: "ถ้ากำหนดส่งนี้ยังไม่เคยเตือน", steps: [...duRem, { tap: "kanban.due.remind.60" }, { sleep: 400 }] }), ...two7f("due-early", { seed7e: "k7g-early", writes: [], expect: "ออกเช้ามืดวันนั้น", steps: du }), { name: "due-early-open", seed7e: "k7g-early", writes: [], expect: "ออกเช้ามืดวันนั้น", steps: duRep }, { name: "due-early-360", size: { w: 360, h: 640 }, seed7e: "k7g-early", expect: "ออกเช้ามืดวันนั้น", steps: [...duRep, { sleep: 600 }] },
  ...two7f("repeat-failed", { seed7e: "k7g-plain", fail: { [REP]: 500 }, writes: [PAT, REP], expect: "แต่ตั้งทำซ้ำไม่สำเร็จ", steps: [...duRem, { tap: "kanban.due.remind.1440" }, { tap: "kanban.due.repeat" }, { tap: "kanban.due.repeat.daily" }, { tap: "kanban.due.save" }, { wait: "kanban.card.error" }, { sleep: 700 }] }),
  ...two7f("field-undo", { writes: [fv("fa")], expect: "ล้าง “เบอร์ลูกค้า” แล้ว", steps: [...fop("fa"), { tap: "kanban.field.clear" }, { wait: "kanban.card.undo" }, { sleep: 500 }] }), ...two7f("field-kept", { fail: { [fv("fa")]: 500 }, expect: "ยังไม่ได้บันทึก แตะเพื่อแก้ต่อ", steps: [...fop("fa"), { fill: ["kanban.field.input", "089-000-1111"] }, { tap: "kanban.field.save" }, { sleep: 500 }, { outside: true }, { sleep: 500 }] }), { name: "field-kept-open", fail: { [fv("fa")]: 500 }, value: ["kanban.field.input", "089-000-1111"], expect: "ไม่ใช้ที่พิมพ์ไว้", steps: [...fop("fa"), { fill: ["kanban.field.input", "089-000-1111"] }, { tap: "kanban.field.save" }, { sleep: 500 }, { outside: true }, { tap: "kanban.card.field.fa" }, { sleep: 500 }] },
  ...two7f("fields-clash", { route: FD, writes: [], expect: "มีคนแก้ช่องนี้ก่อนหน้านี้", steps: [...fEd("fd"), { ask7g: ["PATCH", "/fields/fd", { options: { choices: ["สูง", "กลาง", "ต่ำ", "ด่วนมาก"] } }, "u2"] }, { fill: ["kanban.fields.choices", "สูง\nกลาง\nไม่รีบ"] }, { tap: "kanban.fields.submit" }, { sleep: 900 }] }),
  // R2
  { name: "due-moved", seed7e: "k7g-spent", writes: [], expect: "จะเตือนราว", steps: [...du, { tap: "kanban.due.nextWeek" }, { tap: "kanban.due.remind" }, { sleep: 400 }] }, { name: "start-360-end", size: { w: 360, h: 640 }, seed7e: "k7g-early", expect: "เอาวันเริ่มออก", steps: [...du, { tap: "kanban.due.start" }, { sleep: 600 }, { end: "kanban.due.scroll" }] }, ...looks("card-start", { seed7e: "k7g-early", writes: [], expect: "เริ่ม ส. 26 ธ.ค.", steps: onCard() }), { name: "card-start-360-en", size: { w: 360, h: 640 }, lang: "en", seed7e: "k7g-early", steps: onCard() },
  ...two7f("field-clear-ask", { seed7e: "k7g-odd", writes: [], expect: "เอากลับมาไม่ได้", steps: [...fop("fd"), { tap: "kanban.field.clear" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }] }), ...two7f("field-lost", { writes: [fv("fa")], expect: "ไม่มีบนการ์ดนี้แล้ว", steps: [...fop("fa"), { ask7g: ["DELETE", "/fields/fa", {}, "u2"] }, { fill: ["kanban.field.input", "089-000-1111"] }, { tap: "kanban.field.save" }, { wait: "kanban.card.lost-field" }, { sleep: 700 }] }),
  // การ์ด
  ...looks("card", { writes: [], expect: "เตือน 1 ชั่วโมงก่อน", steps: onCard() }), ...two7f("card-fields", { writes: [], expect: "฿4,500", steps: fs7 }), { name: "card-born", seed7e: "k7g-born", expect: "จากงานซ้ำ", steps: onCard() }, { name: "card-paused", expect: "หยุดไว้จนกว่าจะมีกำหนดส่ง", writes: ["POST /cards/r1/due"], steps: [...du, { tap: "kanban.due.clear" }, { sleep: 900 }] },
  { name: "card-empty", seed7e: "k7g-empty", absent: ["kanban.card.fields"], steps: [...onCard(), { end: "kanban.card.scroll" }] }, { name: "card-view", ...STAFF7, seed7e: "k7g-view", writes: [], steps: [...fs7, { tap: "kanban.card.field.fa" }] }, { name: "card-360-en", size: { w: 360, h: 640 }, lang: "en", steps: fs7 },
  // แผ่นกรอกค่า
  ...looks("field-text", { writes: [], steps: fop("fa") }), ...two7f("field-number", { writes: [], steps: fop("fb") }), ...two7f("field-date", { writes: [], steps: fop("fc") }), ...two7f("field-select", { writes: [], steps: fop("fd") }), ...two7f("field-check", { writes: [], steps: fop("fe") }), { name: "field-old-choice", seed7e: "k7g-odd", expect: "ไม่อยู่ในตัวเลือกแล้ว", steps: fop("fd") },
  { name: "field-bad", writes: [], expect: "ใส่ได้เฉพาะตัวเลข", steps: [...fop("fb"), { fill: ["kanban.field.input", "1,5"] }, { tap: "kanban.field.save" }, { sleep: 300 }] }, { name: "field-saved", writes: [fv("fb")], body: { value: 12500.5 }, expect: "฿12,500.50", absent: ["kanban.field.sheet"], steps: [...fop("fb"), { fill: ["kanban.field.input", "12,500.50"] }, { tap: "kanban.field.save" }, { sleep: 700 }] },
  { name: "field-date-saved", writes: [fv("fc")], body: { value: "2027-12-09T17:00:00.000Z" }, expect: "10 ธ.ค. 2570", steps: [...fop("fc"), { tap: "kanban.field.next-year" }, { tap: "kanban.field.day-2027-12-10" }, { sleep: 700 }] }, { name: "field-cleared", writes: [fv("fa")], body: { value: null }, steps: [...fop("fa"), { tap: "kanban.field.clear" }, { sleep: 700 }] },
  ...two7f("field-failed", { fail: { [fv("fa")]: 500 }, writes: [fv("fa")], value: ["kanban.field.input", "089-000-1111"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...fop("fa"), { fill: ["kanban.field.input", "089-000-1111"] }, { tap: "kanban.field.save" }, { sleep: 700 }] }), { name: "field-pick-failed", fail: { [fv("fd")]: 500 }, writes: [fv("fd")], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...fop("fd"), { tap: "kanban.field.pick.2" }, { wait: "kanban.card.error" }, { sleep: 500 }] },
  // จอจัดการช่อง
  ...looks("fields", { route: FD, writes: [], expect: "ตัวเลือก 3 ข้อ", steps: fl7g }), ...two7f("fields-empty", { route: FD, seed7e: "k7g-empty", expect: "ยังไม่มีช่องข้อมูลเพิ่มเติม", steps: [{ wait: "kanban.fields.empty" }, { sleep: 600 }] }), ...looks("fields-new", { route: FD, writes: [], steps: fNew }),
  ...two7f("fields-new-select", { route: FD, writes: [], steps: [...fNew, { fill: ["kanban.fields.name", "ช่องทางที่มา"] }, { tap: "kanban.fields.kind.SELECT" }, { fill: ["kanban.fields.choices", "หน้าร้าน\nโทรศัพท์\nLINE"] }, { sleep: 300 }] }), { name: "fields-new-number", route: FD, steps: [...fNew, { tap: "kanban.fields.kind.NUMBER" }, { sleep: 300 }] },
  { name: "fields-made", route: FD, writes: [NEWF], body: { name: "ช่องทางที่มา", type: "SELECT", options: { choices: ["หน้าร้าน", "LINE"] }, showOnCard: false }, expect: "ตัวเลือก 2 ข้อ", absent: ["kanban.fields.sheet"], steps: [...fNew, { fill: ["kanban.fields.name", "ช่องทางที่มา"] }, { tap: "kanban.fields.kind.SELECT" }, { fill: ["kanban.fields.choices", "หน้าร้าน\nLINE"] }, { tap: "kanban.fields.submit" }, { sleep: 900 }] },
  { name: "fields-same", route: FD, writes: [], expect: "มีช่องชื่อนี้ในบอร์ดแล้ว", steps: [...fNew, { fill: ["kanban.fields.name", "ยอดเงิน"] }, { tap: "kanban.fields.submit" }, { sleep: 300 }] }, { name: "fields-new-failed", route: FD, fail: { [NEWF]: 500 }, writes: [NEWF], value: ["kanban.fields.name", "ช่องใหม่"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...fNew, { fill: ["kanban.fields.name", "ช่องใหม่"] }, { tap: "kanban.fields.submit" }, { sleep: 700 }] },
  ...looks("fields-edit", { route: FD, writes: [], steps: fEd("fd") }), ...looks("fields-ask", { route: FD, writes: [], expect: "บนการ์ดทุกใบจะหายไปด้วย", steps: fAsk }), { name: "fields-dropped", route: FD, writes: ["DELETE /fields/fb"], absent: ["kanban.fields.row.fb"], steps: [...fAsk, { tap: "kanban.board-menu.confirm" }, { sleep: 800 }] },
  ...two7f("fields-sort", { route: FD, writes: [], steps: [...fl7g, { tap: "kanban.fields.sort" }, { sleep: 300 }] }), { name: "fields-sorted", route: FD, writes: ["PUT /boards/b1/fields/order", "PUT /boards/b1/fields/order"], body: { fieldIds: ["fb", "fc", "fa", "fd", "fe"] }, steps: [...fl7g, { tap: "kanban.fields.sort" }, { tap: "kanban.fields.down.fa" }, { tap: "kanban.fields.down.fa" }, { sleep: 700 }] },
  { name: "fields-full", route: FD, seed7e: "k7g-full", absent: ["kanban.fields.add"], expect: "ครบ 20 ช่องแล้ว", steps: [...fl7g, { end: "kanban.fields.body" }] }, { name: "fields-staff", route: FD, ...STAFF7, writes: [], absent: ["kanban.fields.add", "kanban.fields.sort"], steps: fl7g }, ...two7f("fields-denied", { route: FD, fail: { "GET /boards/b1/fields": 403 }, absent: ["kanban.fields.add"], expect: "ยังไม่มีสิทธิ์ดูช่องข้อมูล", steps: [{ wait: "kanban.fields.denied" }, { sleep: 600 }] }),
  // ตั้งค่าบอร์ด · แท็บเล็ต
  ...two7f("settings", { route: ST, expect: "ช่องข้อมูลเพิ่มเติม", steps: [{ wait: "kanban.settings.fields" }, { sleep: 600 }] }), { name: "settings-staff", route: ST, ...STAFF7, absent: ["kanban.settings.fields"], steps: [{ wait: "kanban.settings.labels" }, { sleep: 600 }] }, { name: "settings-to-fields", route: ST, at: "/kanban/fields/b1", steps: [{ tap: "kanban.settings.fields" }, ...fl7g] },
  { name: "tab-panel", route: BV, tab: true, absent: ["kanban.board.add"], steps: [...panel7f, { end: "kanban.card.scroll" }, { sleep: 400 }] }, { name: "tab-panel-due-dark", route: BV, tab: true, dark: true, steps: [...panel7f, { tap: "kanban.card.due" }, { tap: "kanban.due.repeat" }, { sleep: 500 }] }, { name: "tab-panel-field-en", route: BV, tab: true, lang: "en", steps: [...panel7f, { end: "kanban.card.scroll" }, { tap: "kanban.card.field.fc" }, { sleep: 500 }] },
];
SHOTS.push(...K7G.map((x) => ({ k5: true, k5b: true, k5c: true, k7e: true, k7f: true, k7g: true, srv7e: "prod", route: C1, seed7e: "k7g", now: NOW7D, ...x, name: `14-${x.name}` })));

// ───────── K7h: แม่แบบการ์ด · มุมมองที่บันทึกไว้ ─────────
// ทุกคำขอของบอร์ดงานตอบโดยประตูแอป/คำสั่งตัวจริงบนฐานจำลอง (srv7e "prod" = worktree นี้) · ชุดข้อมูล seed7e "k7h*" ใน kanban-shelf-server.mjs
const LT = "/kanban/list/b1?sys=kb1", TPS = "/kanban/templates/b1?sys=kb1", VWS = "/kanban/views/b1?sys=kb1", OV7 = "/kanban/overview?sys=kb1", P360 = { w: 360, h: 640 }, NEWV = "POST /boards/b1/views", UPV = (id) => `PATCH /views/${id}`;
const add7h = [{ wait: "kanban.board.card.r1" }, { sleep: 900 }, { tap: "kanban.board.add" }, { wait: "kanban.add.template" }, { sleep: 400 }], pick7h = [...add7h, { tap: "kanban.add.template" }, { wait: "kanban.template.pick.t1" }, { sleep: 400 }];
const save7h = [...onCard(), { tap: "kanban.card.menu" }, { tap: "kanban.menu.template" }, { wait: "kanban.board-menu.name" }, { sleep: 400 }];
const tl7h = [{ wait: "kanban.templates.row.t1" }, { sleep: 600 }], tf7h = (x) => [...tl7h, { tap: `kanban.templates.row.${x}` }, { wait: "kanban.templates.submit" }, { sleep: 400 }], tk7h = [...tf7h("t2"), { tap: "kanban.templates.drop" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }];
const ls7h = [{ wait: "kanban.list.view.v1" }, { wait: "kanban.list.row.r1" }, { sleep: 700 }], use7h = (v, r) => [...ls7h, { tap: `kanban.list.view.${v}` }, { wait: `kanban.list.row.${r}` }, { sleep: 500 }], grp7h = (g) => [{ tap: "kanban.list.group" }, { tap: `kanban.list.group.${g}` }, { sleep: 400 }];
const vl7h = [{ wait: "kanban.views.row.v1" }, { sleep: 600 }], vf7h = (x) => [...vl7h, { tap: `kanban.views.row.${x}` }, { wait: "kanban.views.submit" }, { sleep: 400 }], K7HV = { who7e: "u3", role: "STAFF", seed7e: "k7h-view" };
const K7H = [
  // แผ่นเพิ่มการ์ด → เลือกแม่แบบ → การ์ดขึ้น
  ...looks("add", { writes: [], expect: "สร้างจากแม่แบบ", steps: add7h }), ...looks("pick", { writes: [], expect: "6 ขั้นตอน", steps: pick7h }), { name: "pick-named", writes: [], expect: "การ์ดใหม่ชื่อ “เติมถังทริปเกาะเต่า”", steps: [...add7h, { fill: ["kanban.add.title", "เติมถังทริปเกาะเต่า"] }, { tap: "kanban.add.template" }, { wait: "kanban.template.named" }, { sleep: 400 }] },
  ...two7f("made", { writes: ["POST /card-templates/t2/cards"], body: { columnId: "k2" }, expect: "ทำใบเสนอราคาให้ลูกค้า", absent: ["kanban.template.sheet"], steps: [...pick7h, { tap: "kanban.template.pick.t2" }, { wait: "kanban.board.toast" }, { sleep: 900 }] }), ...two7f("made-failed", { fail: { "POST /card-templates/t2/cards": 500 }, writes: ["POST /card-templates/t2/cards"], expect: "ทดสอบ: ระบบขัดข้อง", steps: [...pick7h, { tap: "kanban.template.pick.t2" }, { wait: "kanban.board.error" }, { sleep: 700 }] }),
  { name: "add-none", seed7e: "k7h-none", absent: ["kanban.add.template"], steps: [{ wait: "kanban.board.card.r1" }, { sleep: 900 }, { tap: "kanban.board.add" }, { wait: "kanban.add.submit" }, { sleep: 900 }] }, { name: "pick-360-long", size: P360, seed7e: "k7h-long", steps: pick7h }, { name: "add-360-en", size: P360, lang: "en", steps: add7h },
  // บันทึกการ์ดเป็นแม่แบบ
  { name: "menu", route: C1, writes: [], expect: "บันทึกเป็นแม่แบบ", steps: [...onCard(), { tap: "kanban.card.menu" }, { wait: "kanban.menu.template" }, { sleep: 400 }] }, ...looks("save", { route: C1, writes: [], expect: "ไม่เก็บกำหนดส่ง", steps: save7h }), { name: "save-360-en", route: C1, size: P360, lang: "en", steps: save7h },
  ...two7f("saved", { route: C1, writes: ["POST /cards/r1/card-templates"], body: { name: "เตรียมถังก่อนทริป" }, expect: "บันทึกแม่แบบ “เตรียมถังก่อนทริป” แล้ว", steps: [...save7h, { fill: ["kanban.board-menu.name", "เตรียมถังก่อนทริป"] }, { tap: "kanban.board-menu.save" }, { wait: "kanban.card.toast" }, { sleep: 700 }] }), { name: "save-failed", route: C1, fail: { "POST /cards/r1/card-templates": 500 }, expect: "ทดสอบ: ระบบขัดข้อง", steps: [...save7h, { tap: "kanban.board-menu.save" }, { sleep: 700 }] },
  // จอแม่แบบ
  ...looks("templates", { route: TPS, writes: [], expect: "แตะแม่แบบเพื่อแก้หรือลบ", absent: ["kanban.templates.add"], steps: tl7h }), ...two7f("templates-empty", { route: TPS, seed7e: "k7h-none", expect: "ยังไม่มีแม่แบบการ์ด", steps: [{ wait: "kanban.templates.empty" }, { sleep: 600 }] }), ...looks("templates-edit", { route: TPS, writes: [], steps: tf7h("t1") }), ...two7f("templates-detail", { route: TPS, writes: [], expect: "แทนของเดิมทั้งหมด", steps: [...tf7h("t1"), { tap: "kanban.templates.detail-open" }, { sleep: 400 }] }), { name: "templates-detail-360", route: TPS, size: P360, steps: [...tf7h("t1"), { tap: "kanban.templates.detail-open" }, { sleep: 400 }] },
  ...looks("templates-ask", { route: TPS, writes: [], expect: "ยังอยู่ครบ", steps: tk7h }), { name: "templates-dropped", route: TPS, writes: ["DELETE /card-templates/t2"], absent: ["kanban.templates.row.t2"], steps: [...tk7h, { tap: "kanban.board-menu.confirm" }, { sleep: 800 }] }, ...two7f("templates-clash", { route: TPS, writes: [], expect: "มีคนเปลี่ยนเป็น “ใบเสนอราคา VIP”", steps: [...tf7h("t2"), { ask7g: ["PATCH", "/card-templates/t2", { name: "ใบเสนอราคา VIP" }, "u2"] }, { fill: ["kanban.templates.name", "เสนอราคาทริป"] }, { tap: "kanban.templates.submit" }, { sleep: 900 }] }),
  ...two7f("templates-sort", { route: TPS, writes: [], steps: [...tl7h, { tap: "kanban.templates.sort" }, { sleep: 300 }] }), { name: "templates-staff", route: TPS, ...STAFF7, seed7e: "k7h", writes: [], absent: ["kanban.templates.sort"], steps: tl7h }, ...two7f("templates-denied", { route: TPS, fail: { "GET /boards/b1/card-templates": 403 }, expect: "ยังไม่มีสิทธิ์ดูแม่แบบ", steps: [{ wait: "kanban.templates.denied" }, { sleep: 600 }] }),
  // จอรายการ
  ...looks("list", { route: LT, writes: [], absent: ["kanban.list.save-view"], steps: ls7h }), { name: "list-none", route: LT, seed7e: "k7h-none", absent: ["kanban.list.view.all", "kanban.list.save-view"], steps: [{ wait: "kanban.list.row.r1" }, { sleep: 900 }] }, ...two7f("list-picked", { route: LT, writes: [], expect: "กรอง: เลยกำหนด", absent: ["kanban.list.save-view"], steps: use7h("v1", "r2") }), ...looks("list-changed", { route: LT, writes: [], expect: "อัปเดตมุมมองนี้", steps: [...use7h("v1", "r2"), ...grp7h("due")] }),
  ...looks("list-web", { route: LT, writes: [], expect: "บางส่วนใช้ได้เฉพาะบนเว็บ", steps: use7h("v2", "r1") }), { name: "list-web-360-long", route: LT, size: P360, seed7e: "k7h-long", steps: [...use7h("v2", "r1"), ...grp7h("person")] }, { name: "list-changed-360-en", route: LT, size: P360, lang: "en", steps: [...use7h("v1", "r2"), ...grp7h("due")] }, { name: "list-viewer", route: LT, ...K7HV, expect: "บันทึกเป็นมุมมอง", absent: ["kanban.list.update-view", "kanban.list.add"], steps: [{ wait: "kanban.list.view.v1" }, { sleep: 700 }, { tap: "kanban.list.view.v1" }, { wait: "kanban.list.row.r2" }, ...grp7h("due")] },
  ...looks("filter", { route: LT, writes: [], steps: [...use7h("v3", "r1"), { tap: "kanban.list.narrow" }, { wait: "kanban.list.f.clear" }, { sleep: 400 }] }), { name: "filter-due", route: LT, writes: [], expect: "หลังวันนี้ ในสัปดาห์นี้", steps: [...ls7h, { tap: "kanban.list.narrow" }, { tap: "kanban.list.f.due" }, { sleep: 400 }] }, ...two7f("filter-who", { route: LT, writes: [], expect: "ยังไม่มีคนรับ", steps: [...ls7h, { tap: "kanban.list.narrow" }, { tap: "kanban.list.f.who" }, { wait: "kanban.list.person.none" }, { sleep: 400 }] }), { name: "filter-label", route: LT, steps: [...ls7h, { tap: "kanban.list.narrow" }, { tap: "kanban.list.f.label" }, { wait: "kanban.list.f.label.l0" }, { sleep: 400 }] },
  ...two7f("list-nomatch", { route: LT, expect: "ไม่มีงานตรงกับตัวกรอง", steps: [...ls7h, { tap: "kanban.list.narrow" }, { tap: "kanban.list.f.column" }, { tap: "kanban.list.f.column.k1" }, { tap: "kanban.list.f.due" }, { tap: "kanban.list.f.due.overdue" }, { outside: true }, { wait: "kanban.list.no-match" }, { sleep: 400 }] }), { name: "list-filter-failed", route: LT, fail: { "GET /boards/b1/table": 500 }, absent: ["kanban.list.row.r1"], steps: [{ wait: "kanban.list.view.v1" }, { sleep: 700 }, { tap: "kanban.list.view.v1" }, { wait: "kanban.list.filter-error" }, { sleep: 400 }] },
  // R1: มุมมองชนิดบอร์ดจากเว็บ · จัดกลุ่มตามกำหนดส่งของทุกคน · ไม่จัดกลุ่มเก็บจริง · รอผลอัปเดต · แถวป้ายจอ 360
  ...looks("list-board", { route: LT, seed7e: "k7h-web", writes: [], expect: "ผลอาจต่างจากหน้าบอร์ดบนเว็บ: การ์ดสะท้อน · คำค้น", steps: use7h("v5", "r1") }), { name: "list-board-360-en", route: LT, size: P360, lang: "en", seed7e: "k7h-web", steps: use7h("v5", "r1") }, { name: "list-webdue", route: LT, seed7e: "k7h-web", writes: [], expect: "หน้าเว็บไม่มีการจัดกลุ่มตามกำหนดส่ง", steps: use7h("v6", "r1") },
  { name: "list-none-kept", route: LT, seed7e: "k7h-web", writes: [UPV("v5")], body: { config: { view: "board", filters: { assignee: "me", q: "ถัง" }, group: "none" } }, expect: "จัดกลุ่ม: ไม่จัดกลุ่ม", absent: ["kanban.list.update-view"], steps: [...use7h("v5", "r1"), ...grp7h("none"), { tap: "kanban.list.update-view" }, { wait: "kanban.list.toast" }, { sleep: 600 }] },
  { name: "list-saving", route: LT, fail: { [UPV("v1")]: "hang" }, expect: "กำลังบันทึก", steps: [...use7h("v1", "r2"), ...grp7h("due"), { tap: "kanban.list.update-view" }, { sleep: 700 }] },
  { name: "list-360", route: LT, size: P360, steps: ls7h }, { name: "list-360-picked", route: LT, size: P360, steps: use7h("v1", "r2") },
  ...[{ name: "list-pick-all" }, { name: "list-pick-all-360-en", size: P360, lang: "en" }].map((x) => ({ route: LT, writes: [], steps: [...ls7h, { tap: "kanban.list.menu" }, { tap: "kanban.list.menu.pick" }, { wait: "kanban.list.pick-all" }, { sleep: 600 }, { tap: "kanban.list.pick-all" }, { wait: "kanban.list.actions" }, { sleep: 600 }], ...x })),
  // บันทึก/อัปเดตมุมมอง
  ...looks("view-save", { route: LT, writes: [], expect: "ทุกคนในบอร์ด", steps: [...ls7h, ...grp7h("person"), { tap: "kanban.list.save-view" }, { wait: "kanban.view-save.name" }, { sleep: 400 }] }), { name: "view-save-viewer", route: LT, ...K7HV, absent: ["kanban.view-save.scope.BOARD"], steps: [{ wait: "kanban.list.view.v1" }, { sleep: 700 }, ...grp7h("due"), { tap: "kanban.list.save-view" }, { wait: "kanban.view-save.name" }, { sleep: 400 }] },
  ...two7f("view-saved", { route: LT, writes: [NEWV], body: { name: "แยกตามคน", scope: "BOARD", config: { view: "table", filters: { status: "open" }, sort: "due", group: "assignee" } }, expect: "แยกตามคน", absent: ["kanban.list.save-view", "kanban.list.view-sheet"], steps: [...ls7h, ...grp7h("person"), { tap: "kanban.list.save-view" }, { fill: ["kanban.view-save.name", "แยกตามคน"] }, { tap: "kanban.view-save.scope.BOARD" }, { tap: "kanban.view-save.submit" }, { sleep: 1200 }] }),
  { name: "view-updated", route: LT, writes: [UPV("v2")], body: { config: { view: "calendar", filters: { label: "ด่วน" }, sort: "created", group: "assignee" } }, expect: "อัปเดตมุมมอง “ปฏิทินงานด่วน” แล้ว", steps: [...use7h("v2", "r1"), ...grp7h("person"), { tap: "kanban.list.update-view" }, { wait: "kanban.list.toast" }, { sleep: 600 }] }, ...two7f("view-clash", { route: LT, writes: [], expect: "มีคนแก้มุมมองนี้ก่อนหน้านี้", steps: [...use7h("v1", "r2"), ...grp7h("due"), { ask7g: ["PATCH", "/views/v1", { config: { view: "table", filters: { due: "overdue" }, sort: "updated" } }, "u2"] }, { tap: "kanban.list.update-view" }, { wait: "kanban.list.error" }, { sleep: 600 }] }),
  // R2: คำตอบหายแล้วลองใหม่ (แม่แบบ = ถูกเพิ่มไว้แล้ว · มุมมอง = เป็นแบบนี้อยู่แล้ว) · เหตุของมุมมองที่ไม่ได้เลือกอยู่ · คำเตือนกำหนดส่ง · ป้ายกรองจอ 360 หลังเปลี่ยนการจัดกลุ่ม
  ...[{ name: "made-before", expect: "การ์ดนี้ถูกเพิ่มไว้แล้ว" }, { name: "made-before-dark-en", dark: true, lang: "en", expect: "already added" }, { name: "made-before-360", size: P360 }, { name: "tab-made-before", tab: true }].map((x) => ({ fail: { "POST /card-templates/t2/cards": "lost" }, steps: [...pick7h, { tap: "kanban.template.pick.t2" }, { wait: "kanban.board.error" }, { sleep: 700 }, { fail7: { "POST /card-templates/t2/cards": null } }, { tap: "kanban.board.add" }, { wait: "kanban.add.template" }, { sleep: 400 }, { tap: "kanban.add.template" }, { wait: "kanban.template.pick.t2" }, { sleep: 400 }, { tap: "kanban.template.pick.t2" }, { wait: "kanban.board.toast" }, { sleep: 900 }], ...x })),
  ...two7f("view-same", { route: LT, fail: { [UPV("v1")]: "lost" }, expect: "เป็นแบบนี้อยู่แล้ว", absent: ["kanban.list.update-view"], steps: [...use7h("v1", "r2"), ...grp7h("due"), { tap: "kanban.list.update-view" }, { wait: "kanban.list.error" }, { sleep: 600 }, { fail7: { [UPV("v1")]: null } }, { tap: "kanban.list.update-view" }, { wait: "kanban.list.toast" }, { sleep: 600 }] }),
  { name: "view-named", route: LT, fail: { [UPV("v1")]: "hang" }, expect: "“งานเลยกำหนด” · ", steps: [...use7h("v1", "r2"), ...grp7h("due"), { tap: "kanban.list.update-view" }, { sleep: 400 }, { tap: "kanban.list.save-view" }, { fill: ["kanban.view-save.name", "ตามวันส่ง"] }, { tap: "kanban.view-save.submit" }, { sleep: 32000 }] },
  ...[{ name: "list-webdue-dark-en", dark: true, lang: "en", expect: "The web can’t group by due date" }, { name: "list-webdue-360", size: P360 }, { name: "tab-list-webdue", tab: true }].map((x) => ({ route: LT, seed7e: "k7h-web", writes: [], steps: use7h("v6", "r1"), ...x })),
  { name: "list-360-regroup", route: LT, size: P360, steps: [...use7h("v1", "r2"), ...grp7h("person")] }, { name: "list-360-regroup-en", route: LT, size: P360, lang: "en", dark: true, steps: [...use7h("v1", "r2"), ...grp7h("person")] },
  // จอมุมมอง · ภาพรวม · ตั้งค่า
  ...looks("views", { route: VWS, writes: [], expect: "เฉพาะฉัน", steps: vl7h }), ...two7f("views-empty", { route: VWS, seed7e: "k7h-none", expect: "ยังไม่มีมุมมองที่บันทึกไว้", steps: [{ wait: "kanban.views.empty" }, { sleep: 600 }] }), ...looks("views-edit", { route: VWS, writes: [], steps: vf7h("v1") }), ...two7f("views-ask", { route: VWS, writes: [], expect: "หายไปจากทุกคนในบอร์ด", steps: [...vf7h("v1"), { tap: "kanban.views.drop" }, { wait: "kanban.board-menu.confirm" }, { sleep: 400 }] }), { name: "views-sort", route: VWS, steps: [...vl7h, { tap: "kanban.views.sort" }, { sleep: 300 }] }, { name: "views-viewer", route: VWS, ...K7HV, absent: ["kanban.views.sort"], steps: [{ wait: "kanban.views.row.v4" }, { sleep: 600 }] }, { name: "views-360-long", route: VWS, size: P360, seed7e: "k7h-long", steps: vl7h },
  ...looks("overview", { route: OV7, writes: [], expect: "งานของสมชาย", steps: [{ wait: "kanban.overview.saved.o1" }, { sleep: 900 }] }), { name: "overview-picked", route: OV7, writes: [], steps: [{ wait: "kanban.overview.saved.o1" }, { tap: "kanban.overview.saved.o1" }, { sleep: 1200 }] },
  ...looks("settings", { route: ST, expect: "มุมมองที่บันทึกไว้", steps: [{ wait: "kanban.settings.templates" }, { sleep: 700 }] }), { name: "settings-staff", route: ST, ...STAFF7, seed7e: "k7h", absent: ["kanban.settings.templates"], steps: [{ wait: "kanban.settings.views" }, { sleep: 700 }] }, { name: "settings-no-views", route: ST, ...STAFF7, seed7e: "k7h", fail: { "GET /boards/b1/views": 403 }, absent: ["kanban.settings.templates", "kanban.settings.views"], steps: [{ wait: "kanban.settings.archive" }, { sleep: 900 }] }, { name: "settings-360-en", route: ST, size: P360, lang: "en", steps: [{ wait: "kanban.settings.templates" }, { sleep: 700 }] },
  // แท็บเล็ต: แผงขวาเปิดอยู่
  { name: "tab-list-panel", route: LT, tab: true, absent: ["kanban.list.add"], steps: [...use7h("v3", "r1"), { tap: "kanban.list.row.r1" }, { wait: "kanban.card.title" }, { sleep: 1200 }] }, { name: "tab-save-dark", route: LT, tab: true, dark: true, steps: [...ls7h, { tap: "kanban.list.row.r1" }, { wait: "kanban.card.title" }, { sleep: 1200 }, { tap: "kanban.card.menu" }, { tap: "kanban.menu.template" }, { sleep: 500 }] },
];
SHOTS.push(...K7H.map((x) => ({ k5: true, k5b: true, k5c: true, k7e: true, k7f: true, k7h: true, srv7e: "prod", route: `${BV}&col=1`, seed7e: "k7h", now: NOW7D, ...x, name: `15-${x.name}` })));

// ───────── K7i: ตามหลัง K3s/K3t (srv7e "next") · เปิดแบบเว็บสองจุด · ใบเดิมไม่ใช่ใบใหม่ ─────────
const C360 = (x) => ({ size: P360, ...x }), CARD7I = { k7e: true, k7f: true, k7g: true, srv7e: "next", route: C1 }, SHOP7I = "ตามเวลาของร้าน";
const take7i = (who = "u2") => ({ ask7g: ["PUT", "/cards/r1/fields/fa", { value: "089-999-0000 คุณเมย์" }, who] });
const typed7i = [...fop("fa"), { fill: ["kanban.field.input", "081-111-2222"] }, take7i(), { tap: "kanban.field.save" }, { sleep: 1200 }];
const mh7i = [{ wait: "kanban.home.menu" }, { sleep: 900 }, { tap: "kanban.home.menu" }, { wait: "kanban.home.menu.templates" }, { sleep: 400 }], mr7i = [...rp7, { tap: "kanban.reports.menu" }, { wait: "kanban.reports.menu.export" }, { sleep: 400 }];
const K7I = [
  ...looks("early", { ...CARD7I, seed7e: "k7g-early", writes: [], expect: SHOP7I, steps: du }), { name: "early-360", ...C360(CARD7I), seed7e: "k7g-early", expect: SHOP7I, steps: [...du, { end: "kanban.due.scroll" }, { sleep: 300 }] }, { name: "early-360-en", ...C360(CARD7I), lang: "en", seed7e: "k7g-early", steps: [...du, { end: "kanban.due.scroll" }, { sleep: 300 }] },
  { name: "early-old", ...CARD7I, srv7e: "prod", seed7e: "k7g-early", writes: [], expect: "ออกเช้ามืดวันนั้น", steps: du }, { name: "early-old-en", ...CARD7I, srv7e: "prod", lang: "en", seed7e: "k7g-early", steps: du },
  ...looks("told", { ...CARD7I, seed7e: "k7g-told", writes: [], expect: "เตือนไปแล้ว อ. 22 ธ.ค. 18:00", steps: du }), { name: "told-open-360", ...C360(CARD7I), seed7e: "k7g-told", expect: "เตือนไปแล้ว", steps: duRem }, { name: "told-moved", ...CARD7I, seed7e: "k7g-told", expect: "จะเตือนราว", steps: [...du, { tap: "kanban.due.nextWeek" }, { tap: "kanban.due.remind" }, { sleep: 400 }] },
  { name: "kid", ...CARD7I, seed7e: "k7g-kid", writes: [], expect: SHOP7I, steps: duRem }, { name: "kid-360-en", ...C360(CARD7I), lang: "en", seed7e: "k7g-kid", steps: duRem },
  ...two7f("taken", { ...CARD7I, seed7e: "k7g", expect: "มีคนแก้ช่องนี้เป็น", steps: typed7i }), { name: "taken-360", ...C360(CARD7I), seed7e: "k7g", expect: "มีคนแก้ช่องนี้เป็น", steps: typed7i },
  { name: "taken-pick", ...CARD7I, seed7e: "k7g", expect: "มีคนแก้ช่องนี้เป็น “ต่ำ”", steps: [...fop("fd"), { ask7g: ["PUT", "/cards/r1/fields/fd", { value: "ต่ำ" }, "u2"] }, { tap: "kanban.field.pick.1" }, { wait: "kanban.card.error" }, { sleep: 900 }] },
  ...looks("home-menu", { k7e: true, srv7e: "next", route: HB, expect: "แม่แบบบอร์ด", steps: mh7i }), { name: "home-menu-360-en", ...C360({ k7e: true, srv7e: "next" }), lang: "en", route: HB, steps: mh7i }, { name: "home-menu-staff", k7e: true, srv7e: "next", route: HB, ...STAFF7, absent: ["kanban.home.menu.templates"], steps: [{ wait: "kanban.home.menu" }, { sleep: 900 }, { tap: "kanban.home.menu" }, { wait: "sys-open-web" }, { sleep: 400 }] },
  ...looks("reports", { k7b: true, route: RP, writes: [], steps: rp7 }), ...looks("reports-menu", { k7b: true, route: RP, writes: [], expect: "ส่งออกรายงาน (CSV)", steps: mr7i }), { name: "reports-menu-360-en", ...C360({ k7b: true }), lang: "en", route: RP, steps: mr7i },
  ...two7f("added-before", { k7e: true, k7f: true, k7h: true, srv7e: "next", route: `${BV}&col=1`, seed7e: "k7h", fail: { "POST /boards/b1/cards": "lost1" }, expect: "การ์ดนี้ถูกเพิ่มไว้แล้ว", steps: [...add7h, { fill: ["kanban.add.title", "ล้างถังเก่า"] }, { tap: "kanban.add.submit" }, { wait: "kanban.add.error" }, { sleep: 700 }, { tap: "kanban.add.submit" }, { wait: "kanban.board.toast" }, { sleep: 700 }] }),
];
SHOTS.push(...K7I.map((x) => ({ k5: true, k5b: true, k5c: true, k7i: true, now: NOW7D, ...x, ...(x.fail ? { fail: { ...x.fail } } : {}), name: `16-${x.name}` })));
// ───────── K7i R1: เฉพาะจอที่คำเปลี่ยน (ใบลูกอาจไม่มีใบเตือน · เตือนไปแล้ว · มีเงื่อนไข · ข้อความค้างที่คนอื่นแก้ไปแล้ว · ชื่อที่คนอื่นเปลี่ยน · จดซ้ำเป็นใบเดิม) ─────────
const NOTE7I = "kanban.due.remind-note", shut7i = [{ tap: "kanban.field.sheet-dim" }, { gone: "kanban.field.sheet" }, { sleep: 400 }];
/** พิมพ์ → ส่งไม่ถึง → ปิดแผ่น → คนอื่นกรอก → เปิดแผ่นใหม่ → บันทึก */
const kept7i = [...fop("fa"), { fill: ["kanban.field.input", "081-111-2222"] }, { tap: "kanban.field.save" }, { wait: "kanban.board-menu.error" }, { sleep: 300 }, ...shut7i, take7i(), { fail7: { "PUT /cards/r1/fields/fa": null } }, { sleep: 500 }, { tap: "kanban.card.field.fa" }, { wait: "kanban.field.sheet" }, { sleep: 400 }, { tap: "kanban.field.save" }, { sleep: 1300 }];
const jot7i = [{ wait: "kanban.home.add" }, { sleep: 900 }, { tap: "kanban.home.add" }, { fill: ["kanban.quick.title", "ซื้อเชือกใหม่"] }, { sleep: 300 }, { tap: "kanban.quick.save" }, { wait: "kanban.quick.error" }, { sleep: 700 }, { tap: "kanban.quick.save" }, { gone: "kanban.quick.sheet" }, { sleep: 700 }];
const JOT7I = { k7e: true, k7f: true, k7h: true, srv7e: "next", seed7e: "k7h", route: H, place: PLACE, fail: { "POST /boards/b1/cards": "lost1" } };
const K7IR = [
  ...looks("kid", { ...CARD7I, seed7e: "k7g-kid", writes: [], expect: "อาจไม่มีใบเตือน", steps: duRem }), { name: "kid-360", ...C360(CARD7I), seed7e: "k7g-kid", expect: "อาจไม่มีใบเตือน", steps: duRem }, { name: "kid-360-en", ...C360(CARD7I), lang: "en", seed7e: "k7g-kid", steps: duRem },
  { name: "kid-late", ...CARD7I, seed7e: "k7g-kid", now: "2026-12-23T19:30:00+07:00", writes: [], absent: [NOTE7I], steps: duRem },
  ...two7f("told", { ...CARD7I, seed7e: "k7g-told", writes: [], expect: "ถ้าเลื่อนกำหนดส่ง จะเตือนตามกำหนดใหม่", steps: du }), { name: "told-360-en", ...C360(CARD7I), lang: "en", seed7e: "k7g-told", steps: duRem },
  ...two7f("maybe-old", { ...CARD7I, srv7e: "prod", seed7e: "k7g-spent", writes: [], expect: "ถ้าเลื่อนกำหนดส่ง จะเตือนตามกำหนดใหม่", steps: duRem }),
  ...two7f("kept-taken", { ...CARD7I, seed7e: "k7g", fail: { "PUT /cards/r1/fields/fa": 500 }, expect: "มีคนแก้ช่องนี้เป็น", steps: kept7i }),
  ...two7f("jotted", { ...JOT7I, expect: "งานนี้ถูกจดไว้แล้ว", steps: jot7i }), { name: "jotted-360-en", ...C360(JOT7I), lang: "en", steps: jot7i }, { name: "tab-jotted", tab: true, ...JOT7I, expect: "งานนี้ถูกจดไว้แล้ว", steps: jot7i },
];
SHOTS.push(...K7IR.map((x) => ({ k5: true, k5b: true, k5c: true, k7i: true, now: NOW7D, ...x, ...(x.fail ? { fail: { ...x.fail } } : {}), name: `17-${x.name}` })));
// ───────── K7i R2: การ์ดงานบุคคลเป็นแม่แบบไม่ได้ ─────────
const menu7i = [...onCard(), { tap: "kanban.card.menu" }, { wait: "kanban.menu.archive" }, { sleep: 400 }], MHR7I = { ...CARD7I, seed7e: "k7g-hr", writes: [], absent: ["kanban.menu.template"] };
const NO7I = { ...CARD7I, seed7e: "k7g-hr-late", writes: ["POST /cards/r1/card-templates"], absent: ["kanban.save-template.sheet"], steps: [...save7h, { tap: "kanban.board-menu.save" }, { wait: "kanban.card.error" }, { sleep: 1200 }] };
const K7IR2 = [
  { name: "menu-hr", ...MHR7I, expect: "เก็บเข้าคลัง", steps: menu7i }, { name: "menu-plain", ...CARD7I, seed7e: "k7g", writes: [], expect: "บันทึกเป็นแม่แบบ", steps: menu7i },
  { name: "refused", ...NO7I, expect: "การ์ดนี้มาจากงานบุคคล จึงบันทึกเป็นเทมเพลตไม่ได้" }, { name: "refused-360-dark-en", ...C360(NO7I), dark: true, lang: "en", expect: "Cards that come from HR records cannot be saved as a template" },
];
SHOTS.push(...K7IR2.map((x) => ({ k5: true, k5b: true, k5c: true, k7i: true, now: NOW7D, ...x, name: `18-${x.name}` })));
// ───────── K7i R3: ใบลูกของงานซ้ำที่เลือกเตือนใหม่ในแผ่นตอนเช้ามืด = ไม่สัญญาเวลา ─────────
const KID7I = { ...CARD7I, seed7e: "k7g-kid", now: "2026-12-23T05:00:00+07:00", writes: [], steps: [...duRem, { tap: "kanban.due.remind.2880" }, { sleep: 400 }] };
SHOTS.push(...[{ name: "kid-picked", ...KID7I, expect: "ออกต้นชั่วโมงถัดไป" }, { name: "kid-picked-360-en", ...C360(KID7I), lang: "en", expect: "at the next full hour" }].map((x) => ({ k5: true, k5b: true, k5c: true, k7i: true, ...x, name: `19-${x.name}` })));
for (const x of SHOTS) if (/^14-field-lost/.test(x.name)) x.apart = [["kanban.card.lost-field", "kanban.card.error"]]; // K7h ค: แถบไม่ทับข้อความค้าง
const ONLY = process.env.SHOTS ? new Set(process.env.SHOTS.split(",").map((s) => s.trim())) : null;
// ───────── K7j: แท็บเล็ต 8 จอ แผงปิด/เปิด ตั้งและนอน — รายการไม่ขยับไม่แคบ (ภาพลง ../k7j) ─────────
const HEAD7J = { home: ["search", "menu", "tab.boards"], overview: ["back", "filter"], search: ["back", "input", "person"], list: ["back", "filter", "menu", "narrow"], archive: ["back", "tab.columns", "find", "restore.a1"], timeline: ["back", "menu", "prev", "next"], "calendar-all": ["back", "menu", "mode.week", "next"], calendar: ["back", "menu", "mode.week", "next"] };
const AT7J = [["home", H, home, "kanban.home.task.r1"], ["overview", O1, over, "kanban.overview.row.r1"], ["search", S, hitsOf, "kanban.search.hit.r1"], ["list", "/kanban/list/b2?sys=kb1", lst, "kanban.list.row.r1"], ["archive", AR, arch, "kanban.archive.open.a1", { archCard: true }], ["timeline", TI, ti, "kanban.timeline.row.w1", { via: [{ wait: "kanban.range.save" }, { sleep: 400 }, { tap: "kanban.range.open" }] }], ["calendar-all", AL, ca, "kanban.calendar.row.r1", { also: [DAY7(23)] }], ["calendar", CA, ca, "kanban.calendar.row.r1", { also: [DAY7(23)] }]];
const K7J = AT7J.flatMap(([name, route, ready, row, { via = [], also = [], ...x } = {}]) => [["land", { w: 1180, h: 820 }], ["port", { w: 800, h: 1180 }]].flatMap(([way, size]) => {
  const base = { route, size, ...x, ...(/^(timeline|calendar)/.test(name) ? { k7d: true, now: NOW7D } : {}), ...(/^(list|overview)$/.test(name) ? { k6: true } : {}), ...(/^(search|archive)$/.test(name) ? { k5d: true } : {}) };
  return [{ ...base, name: `${way}-${name}-shut`, absent: NOPANEL, steps: ready }, { ...base, name: `${way}-${name}-open`, absent: ["kanban.home.add", "kanban.list.add"], still: [row, ...also, ...HEAD7J[name].map((x) => `kanban.${name.replace("-all", "")}.${x}`)], steps: [...ready, { tap: row }, ...via, ...onCard(), { sleep: 500 }] }];
}));
K7J.push({ name: "land-home-open-dark", route: H, tab: true, dark: true, still: ["kanban.home.task.r1"], steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard(), { sleep: 500 }] });
// แตะใบอื่นในส่วนที่ยังเห็น = แผงเปลี่ยนใบ รายการไม่ขยับ · ปิดแผง = กลับเหมือนเดิม · แถบย้อนกลับไม่จมใต้แผง
K7J.push(...[["land", { w: 1180, h: 820 }], ["port", { w: 800, h: 1180 }]].flatMap(([way, size]) => [
  { name: `${way}-home-next`, route: H, size, still: ["kanban.home.task.r1"], steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard(), { tapLeft: "kanban.home.task.r4" }, ...onCard(), { sleep: 500 }] },
  { name: `${way}-home-closed`, route: H, size, absent: NOPANEL, still: ["kanban.home.task.r1"], steps: [...home, { tap: "kanban.home.task.r1" }, ...onCard(), { tap: "kanban.card.back" }, { gone: "kanban.panel" }, { wait: "kanban.home.add" }, { sleep: 500 }] },
  { name: `${way}-home-toast`, route: H, size, apart: [["kanban.home.toast", "kanban.panel"]], steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.undo" }, { tapLeft: "kanban.home.task.r4" }, ...onCard(), { wait: "kanban.home.undo" }] },
]));
// R1: แถบแจ้งผลเลื่อนพร้อมแผงทั้งเปิดและปิด ไม่ถูกแผงบังเฟรมไหนเลย · เลื่อนรายการลง เปิดการ์ด ปิด = ตำแหน่งเลื่อนและแถวอยู่ที่เดิม (โทรศัพท์ = ไปจอการ์ดแล้วย้อนกลับ)
K7J.push(...[["land", { w: 1180, h: 820 }], ["port", { w: 800, h: 1180 }]].map(([way, size]) => ({ name: `${way}-bar-slides`, route: H, size, absent: NOPANEL, steps: [...home, { tap: "kanban.home.done.r1" }, { wait: "kanban.home.undo" }, { bar: ["kanban.home.task.r4", "kanban.home.toast", "in"] }, { bar: ["kanban.card.back", "kanban.home.toast", "out"] }, { sleep: 500 }] })));
K7J.push(...[["list", L1, lst, "kanban.list.row.", "kanban.list.list", { k6: true }], ["home", H, home, "kanban.home.task.r", "kanban.home.tasks", { by: 60 }], ["overview", O1, over, "kanban.overview.row.", "kanban.overview.list", { k6: true }]].flatMap(([name, route, ready, rows, list, { by = 120, ...x } = {}]) => [["land", { w: 1180, h: 420 }], ["port", { w: 800, h: 440 }], ["phone", { w: 390, h: 440 }]].map(([way, size]) => ({ ...x, name: `${way}-${name}-scrolled`, route, size, absent: NOPANEL, steps: [...ready, { down: [list, way === "phone" ? 120 : by] }, { openSeen: [list, rows] }, ...(way === "phone" ? [{ wait: "kanban.card.title" }, { sleep: 500 }] : [...onCard(), { stayed: list }]), { tap: "kanban.card.back" }, ...(way === "phone" ? [] : [{ gone: "kanban.panel" }]), { sleep: 700 }, { stayed: list }] }))));
SHOTS.push(...K7J.map((x) => ({ k5: true, k5b: true, k5c: true, k7j: true, ...x, name: `20-${x.name}` })));
/** SHOTS_PREFIX=9- = ทุกภาพของใบนั้น */
const PREFIX = process.env.SHOTS_PREFIX ?? null;
const skip = (name) => (PREFIX ? !name.startsWith(PREFIX) : !!ONLY && !ONLY.has(name));

const SESSION_WEB = `// QC ONLY PATCH: web export ไม่มี SecureStore → localStorage
const get = async (k: string) => (typeof localStorage === "undefined" ? null : localStorage.getItem(k));
const set = async (k: string, v: string) => { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); };
const del = async (k: string) => { if (typeof localStorage !== "undefined") localStorage.removeItem(k); };
export const getToken = () => get("shark_token");
export const setToken = (t: string) => set("shark_token", t);
export const getTenantId = () => get("shark_tenant");
export const setTenantId = (id: string) => set("shark_tenant", id);
export const getCachedBrand = () => get("shark_brand");
export const setCachedBrand = (json: string) => set("shark_brand", json);
export async function clearSession(): Promise<void> { await del("shark_token"); await del("shark_tenant"); await del("shark_brand"); }
`;

function prepare() {
  const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, CI: "1", EXPO_PUBLIC_QC: "1" } });
  mkdirSync(COPY, { recursive: true });
  sh(`rsync -a --delete --exclude node_modules --exclude dist --exclude .expo --exclude 'credentials*' --exclude 'qc/shots*' "${REPO_MOBILE}/" "${COPY}/"`);
  if (!existsSync(join(COPY, "node_modules"))) symlinkSync(BASE_MODULES, join(COPY, "node_modules"), "dir");
  writeFileSync(join(COPY, "src/lib/session.ts"), SESSION_WEB);
  const loginPath = join(COPY, "app/login.tsx");
  const login = readFileSync(loginPath, "utf8");
  if (!login.includes("QC ONLY PATCH")) writeFileSync(loginPath, login.replace(/GoogleSignin\.configure\(\{[\s\S]*?\}\);/, (m) => `// QC ONLY PATCH\ntry {\n  ${m}\n} catch {\n  /* web */\n}`));
  // ผู้ใช้ไม่ให้สิทธิ์กล้อง/รูป: เบราว์เซอร์ตอบ "อนุญาต" เสมอ จึงจำลองที่ปากทางของตัวเลือก
  const pickPath = join(COPY, "src/features/kanban/filePick.ts");
  writeFileSync(pickPath, readFileSync(pickPath, "utf8").replace("Promise<PickResult> {\n", "Promise<PickResult> {\n  const qcNo = (globalThis as { __pickNo?: \"denied\" }).__pickNo; // QC ONLY PATCH\n  if (qcNo) return { no: qcNo };\n"));
  sh("npx expo export --platform web --dev --output-dir dist --clear", COPY);
}

/** คำสั่งของจอการ์ด (K5a) — คืน [status, body] หรือ null ให้ตัวจำลองเดิมทำต่อ (เช่น /move) */
function cardApi(m, r, raw, { live, boardOf, rich }) {
  const body = raw ? JSON.parse(raw) : {};
  const ok = (data) => [200, { data }];
  const gone = [404, { error: { code: "not_found", message_th: "ไม่พบการ์ดนี้" } }];
  let x;
  const back = (id) => (rich[id] ??= id === "r1" || id === "v1" ? RICH() : { description: null, people: null, checklists: [], comments: [], attachments: [] });
  const steps = () => Object.values(rich).flatMap((k) => k.checklists);
  if ((x = /^\/cards\/([^/]+)(\/.*)?$/.exec(r))) {
    const id = x[1], sub = x[2] ?? "";
    if (rich.r1?.lost && m === "GET") return gone;
    if (id === "boom") return [500, { error: { code: "internal", message_th: "ขัดข้อง" } }];
    if (!Object.keys(live).length) boardOf(id === "v1" ? "b5" : "b1");
    let at = null;
    for (const [bid, b] of Object.entries(live)) for (const cl of b.columns) { const k = cl.cards.find((q) => q.id === (id === "v1" ? "r1" : id)); if (k) at = { b, bid, cl, k }; }
    const k = at?.k ?? back(id).archivedCard;
    if (!k) return gone;
    const more = back(id);
    const names = (ids) => ids.map((u) => TEAM.find((p) => p.userId === u)).map((p) => ({ userId: p.userId, name: p.name }));
    const row = () => ok({ ...k, description: more.description });
    if (m === "GET" && sub === "/detail") return ok({ cardId: id, title: k.title, board: { id: more.boardId ?? at.bid, name: live[at?.bid ?? more.boardId]?.name ?? "งานร้าน ป่าตอง" }, column: { id: more.columnId ?? at.cl.id }, completedAt: k.completedAt, assignees: more.mirror ? [] : names(more.people ?? (k.assigneeUserId ? [k.assigneeUserId] : [])), labels: k.labels });
    if (m === "GET" && !sub) return ok({ id, description: more.description, dueAt: k.dueAt, status: more.archivedCard ? "ARCHIVED" : "ACTIVE", checklists: more.checklists, comments: more.comments, attachments: more.attachments, mirror: { isMirror: !!more.mirror }, watching: false });
    if (m === "PATCH" && !sub) { if (body.title) k.title = body.title; if ("description" in body) more.description = body.description; return row(); }
    if (m === "POST" && sub === "/due") { k.dueAt = body.dueAt; return row(); }
    if (m === "PUT" && sub === "/assignees") { more.people = body.userIds; k.assigneeUserId = body.userIds[0] ?? null; return ok({ ok: true }); }
    if (m === "PUT" && sub === "/labels") { k.labels = LABELS.filter((l) => body.labelIds.includes(l.id)).map((l) => l.name); return ok({ ok: true }); }
    if (m === "POST" && sub === "/complete") { const to = at.b.columns.find((cl) => cl.isDoneColumn); at.cl.cards = at.cl.cards.filter((q) => q !== k); k.completedAt = D(NOW); to.cards.push(k); return ok({ ok: true }); }
    if (m === "DELETE" && !sub) { if (body.confirm !== true || !(body.reason?.length >= 5)) return [422, { error: { code: "confirm_required", message_th: "ขาด confirm" } }]; at.cl.cards = at.cl.cards.filter((q) => q !== k); Object.assign(more, { archivedCard: k, boardId: at.bid, columnId: at.cl.id }); return row(); }
    if (m === "POST" && sub === "/restore") { live[more.boardId].columns.find((cl) => cl.id === more.columnId).cards.push(k); delete more.archivedCard; return row(); }
    if (m === "POST" && sub === "/comments") { const c = { id: `m${more.comments.length + 1}`, body: body.body, author: { userId: "u1", name: "ธนา" }, createdAt: D(NOW), automationRuleId: null, aiGenerated: false }; more.comments.push(c); return ok({ ...c, authorName: null }); }
    if (m === "POST" && sub === "/checklists") { const l = { id: `cl${more.checklists.length + 1}`, title: body.title, items: [] }; more.checklists.push(l); return ok(l); }
    return null;
  }
  if (m === "POST" && (x = /^\/checklists\/([^/]+)\/items$/.exec(r))) { const l = steps().find((q) => q.id === x[1]); const s = { id: `s${l.items.length + 1}`, text: body.text, done: false }; l.items.push(s); return ok(s); }
  if ((x = /^\/checklist-items\/([^/]+)$/.exec(r))) {
    for (const l of steps()) { const i = l.items.findIndex((q) => q.id === x[1]); if (i < 0) continue; if (m === "DELETE") l.items.splice(i, 1); else l.items[i].done = body.done; return ok({ ok: true }); }
    return gone;
  }
  return null;
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2", ".ico": "image/x-icon" };
function serve(dir, port) {
  return new Promise((ok) => {
    const s = createServer((req, res) => {
      const u = new URL(req.url ?? "/", "http://x");
      let f = join(dir, decodeURIComponent(u.pathname));
      if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) f = join(dir, "index.html");
      res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
      res.end(readFileSync(f));
    });
    s.listen(port, "127.0.0.1", () => ok(s));
  });
}

let server = null;
if (process.env.QC_PREPARE === "1") {
  if (process.env.QC_SKIP_EXPORT !== "1") prepare();
  server = await serve(join(COPY, "dist"), PORT);
}
if (!SHOTS.some((s) => s.k7f && !skip(s.name))) { /* ไม่ใช้ไฟล์ตัวอย่าง */ }
else {
  execSync(`convert -size 900x700 gradient:"#7fb7d8"-"#1f4e6b" -fill "#e8b13a" -draw "roundrectangle 180,180 300,600 50,50" -draw "roundrectangle 390,140 510,600 50,50" -draw "roundrectangle 600,180 720,600 50,50" -quality 80 "${PIC7.img}"`);
  writeFileSync(PIC7.big, Buffer.concat([Buffer.from("%PDF-1.4"), Buffer.alloc(3.2 * 1024 * 1024)])); writeFileSync(PIC7.broken, Buffer.concat([readFileSync(PIC7.img).subarray(0, 20), Buffer.from([0, 0]), readFileSync(PIC7.img).subarray(20)])); writeFileSync(PIC7.heic, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(200)])); writeFileSync(PIC7.mov, "x");
}
const BASE = process.env.QC_BASE ?? `http://127.0.0.1:${PORT}`;
const UDD = `/tmp/chr-k4-${process.pid}`;
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${UDD}`] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };

const results = [];
try {
  for (const spec of SHOTS) {
    if (skip(spec.name)) continue;
    const dark = !!spec.dark;
    const size = spec.size ?? (spec.tab ? T : P);
    const outDir = spec.k7j ? join(OUT, "../k7j") : spec.k7i ? join(OUT, "../k7i") : spec.k7h ? join(OUT, "../k7h") : spec.k7g ? join(OUT, "../k7g") : spec.k7f ? join(OUT, "../k7f") : spec.k7e || spec.k7eOut ? join(OUT, "../k7e") : spec.k7d ? join(OUT, "../k7d") : spec.k7c ? join(OUT, "../k7c") : spec.k7b ? join(OUT, "../k7b") : spec.k7 ? join(OUT, "../k7a") : spec.k6b ? join(OUT, "../k6b") : spec.k6 ? join(OUT, "../k6a") : spec.k5d ? join(OUT, "../k5d") : spec.k5c ? join(OUT, "../k5c") : spec.tf ? join(OUT, "../tabfix") : spec.k3 ? join(OUT, "../k3") : spec.k5b ? join(OUT, "../k5b") : spec.k5 ? join(OUT, "../k5a") : OUT;
    mkdirSync(outDir, { recursive: true });
    const page = await browser.newPage();
    await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: 2 });
    await page.emulateTimezone("Asia/Bangkok");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, ...(spec.reduce ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [])]);
    await page.setRequestInterception(true);
    const other = [], unmocked = [], posts = [], writes = [], reqs = [], consoleErr = [];
    // ข้อมูลบอร์ดต่อเพจ (ย้ายแล้วจำไว้)
    const k3h = {};
    let slowRead = 0; // {slow: ms} = การอ่านการ์ดตอบช้าตั้งแต่นี้
    const live = {}, rich = spec.rich ? { r1: { ...RICH(), ...spec.rich } } : {}, hm = {}, k5c = { rich };
    if (spec.archCard) rich.a1 = { description: null, people: null, checklists: [], comments: [], attachments: [], archivedCard: card("a1", "k2", "ส่งชุดเว็ตสูทไปซ่อม"), boardId: "b1", columnId: "k2" };
    const boardOf = (id) => (live[id] ??= structuredClone(BOARDS[id]?.(spec.roles?.[id])));
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host === "shark-in-th.b-cdn.net") return void req.respond({ status: 200, headers: cors, contentType: "image/jpeg", body: readFileSync(PIC7.img) }); // ไฟล์จำลอง ไม่ออกเน็ต
      if (u.host !== "shark.in.th") return void req.continue();
      const j = (status, body) => { const send = () => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) }); return slowRead && req.method() === "GET" && /\/cards\//.test(u.pathname) ? void setTimeout(() => void send().catch(() => {}), slowRead) : send(); };
      const m = req.method(), p = u.pathname;
      if (m === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
      reqs.push(`${m} ${p}`);
      if (p === "/api/mobile/me") return j(200, spec.k7f && spec.who7e ? { user: { ...ME.user, id: spec.who7e, name: "ปุ๊ก" }, memberships: [{ ...ME.memberships[0], role: spec.role }] } : spec.role ? { ...ME, memberships: [{ ...ME.memberships[0], role: spec.role }] } : ME);
      if (p === "/api/mobile/secretary/systems") return spec.home === "off" ? void req.abort("internetdisconnected") : j(200, spec.home === "nosys" ? { items: [] } : spec.two ? { items: [...SYSTEMS.items, { ...SYSTEMS.items[0], key: "s-kb2", href: "/app/sys/kb2", label: "บอร์ดคลังสินค้า" }] } : SYSTEMS);
      const K = "/api/mobile/v1/kanban";
      if (!p.startsWith(K)) { unmocked.push(`${m} ${p}`); return j(404, { error: "not_found" }); }
      const r = p.slice(K.length);
      // รุ่นก่อน K3k จับทางนี้เป็น boards.get ของบอร์ดรหัส "archived" (ชุด K7e ถามเซิร์ฟเวอร์จำลองตัวจริงเอง)
      if (!spec.k7e && m === "GET" && r === "/boards/archived") return j(404, { error: { code: "not_found", message_th: "ไม่พบบอร์ดนี้", message_en: "The requested resource was not found." } });
      if (spec.only && req.headers()["x-shark-system"] !== spec.only) other.push(`${m} ${r} → ${req.headers()["x-shark-system"]}`);
      if (spec.two && m === "GET" && r === "/boards" && req.headers()["x-shark-system"] === "kb1") return j(200, { data: [{ id: "k1b", name: "งานคลังสินค้า", unitId: null, cardCount: 4, starred: false }] });
      let x;
      if (spec.k5b && m !== "GET") writes.push({ what: `${m} ${r}`, key: req.headers()["idempotency-key"], tenant: req.headers()["x-tenant-id"], body: req.postData() });
      if (spec.k7d || spec.k7e) {
        const go = async () => {
          const got = spec.k7e ? await k7eApi(m, r, Object.fromEntries(u.searchParams), req, spec, spec.name) : await k7dApi(m, r, Object.fromEntries(u.searchParams), req.postData(), spec, k5c);
          if (got === "off") return void req.abort("internetdisconnected");
          if (got === "hang") return;
          if (got) return j(got[0], got[1]);
          const old = homeApi(m, r, req.postData(), { ...spec, k5b: true }, hm, () => cardApi(m, r, req.postData(), { live, boardOf, rich })); // หน้าแรก (งานของฉัน งานเข้า)
          if (old && old !== "hang") return j(old[0], old[1]);
          const one7 = spec.k7e && cardApi(m, r, req.postData(), { live, boardOf, rich }); // จอการ์ดของชุด K7e (บอร์ดของการ์ดยังมาจากเซิร์ฟเวอร์จำลองตัวจริง)
          if (one7) return j(one7[0], one7[1]);
          if (m === "GET" && /^\/boards\/[^/]+\/labels$/.test(r)) return j(200, { data: LABELS });
          if (m === "GET" && /^\/boards\/[^/]+\/(members|assignees)$/.test(r)) return j(200, { data: TEAM });
          if (m === "GET" && /^\/boards\/[^/]+\/table$/.test(r)) return j(200, { data: { rows: PEOPLE.map((p2) => ({ assignees: [p2] })) } });
          unmocked.push(`${m} ${p}`);
          return j(404, { error: { code: "not_found", message_th: "ไม่พบ" } });
        };
        return void go().catch((e) => errors.push(`mock ${e.message}`));
      }
      if (spec.k7c) {
        const got = k7cApi(m, r, req.postData(), spec);
        if (got && spec.slow7c && m === "POST" && r === "/boards/b1/automation/rules") { return void setTimeout(() => void j(got[0], got[1]), spec.slow7c); }
        if (got) return j(got[0], got[1]);
      }
      if (spec.k7b) {
        const got = k7bApi(m, r, Object.fromEntries(u.searchParams), req.postData(), spec, k5c);
        if (got === "off") return void req.abort("internetdisconnected");
        if (got === "hang") return;
        if (got) return j(got[0], got[1]);
      }
      if (spec.k7) {
        const got = k7Api(m, r, req.postData(), spec, k5c, boardOf);
        if (got === "late-off") return void setTimeout(() => req.abort("internetdisconnected").catch(() => {}), 1500);
        if (got === "off") return void req.abort("internetdisconnected");
        if (got === "hang") return;
        if (got) return j(got[0], got[1]);
      }
      if (spec.d) {
        const got = k3dApi(m, r, req.postData(), spec, k5c, boardOf, live);
        if (got) return j(got[0], got[1]);
      }
      if (spec.k6) {
        const got = k6Api(m, r, Object.fromEntries(u.searchParams), req.postData(), spec, k5c, boardOf, live);
        if (got === "late-off") return void setTimeout(() => req.abort("internetdisconnected").catch(() => {}), 1500);
        if (got === "off") return void req.abort("internetdisconnected");
        if (got === "hang") return;
        if (got) return j(got[0], got[1]);
      }
      if (spec.k5c) {
        const got = k5cApi(m, r, Object.fromEntries(u.searchParams), req.postData(), spec, k5c, boardOf, live);
        if (got === "hang") return;
        if (got === "off") return void req.abort("internetdisconnected");
        if (got) return j(got[0], got[1]);
      }
      const old = () => homeApi(m, r, req.postData(), { ...spec, k5b: true }, hm, () => cardApi(m, r, req.postData(), { live, boardOf, rich })) ?? cardApi(m, r, req.postData(), { live, boardOf, rich });
      if (spec.k3 && spec.srv !== "old") {
        const find = (id) => { for (const b of Object.values(live)) for (const cl of b.columns) { const k = cl.cards.find((q) => q.id === id); if (k) return { b, cl, k }; } };
        const got = k3Api(m, r, req.postData(), spec, Object.assign(k3h, { rich, hm, card: (id) => find(id).k, reopen: (id, to) => { const f = find(id); f.cl.cards = f.cl.cards.filter((q) => q !== f.k); f.k.completedAt = null; f.b.columns.find((q) => q.id === to).cards.push(f.k); } }), old);
        if (got) return j(got[0], got[1]);
      } else if (/^PATCH \/cards\/[^/]+\/(assignees|labels)$/.test(`${m} ${r}`)) {
        if (!spec.k5b) writes.push({ what: `${m} ${r}`, key: req.headers()["idempotency-key"], tenant: req.headers()["x-tenant-id"], body: req.postData() });
        return j(405, { error: { code: "method_not_allowed", message_th: `ปลายทางนี้ไม่รองรับ ${m} — ใช้ได้: PUT`, message_en: `${m} is not supported on this path. Allowed: PUT` } });
      } else if (/^POST \/(cards|inbox)\/[^/]+\/reopen$|^GET \/boards\/[^/]+\/assignees$/.test(`${m} ${r}`)) {
        return j(404, { error: { code: "not_found", message_th: "ไม่พบปลายทางนี้ใน API บอร์ดงาน", message_en: "No API operation matches this path." } });
      }
      const hr = homeApi(m, r, req.postData(), spec, hm, () => cardApi(m, r, req.postData(), { live, boardOf, rich }));
      if (hr === "hang") return;
      if (hr && (spec.k5b || m === "GET")) return j(hr[0], hr[1]);
      if (m === "GET" && r === "/boards") return j(200, { data: BOARD_LIST });
      if (m === "GET" && (x = /^\/boards\/([^/]+)$/.exec(r))) {
        if (x[1] === "b4") return j(500, { error: { code: "internal", message_th: "เซิร์ฟเวอร์ขัดข้อง ลองใหม่อีกครั้ง", message_en: "Server error" } });
        const b = boardOf(x[1]);
        return b ? j(200, { data: b }) : j(404, { error: { code: "not_found", message_th: "ไม่พบบอร์ด" } });
      }
      if (m === "GET" && /^\/boards\/[^/]+\/(labels|members|table)$/.test(r) && spec.mock?.lists) return j(500, { error: { code: "internal", message_th: "ขัดข้อง" } });
      if (m === "GET" && /^\/boards\/[^/]+\/labels$/.test(r)) return j(200, { data: LABELS });
      if (m === "GET" && /^\/boards\/[^/]+\/table$/.test(r)) return j(200, { data: { rows: PEOPLE.map((p2) => ({ assignees: [p2] })) } });
      if (spec.k5 && !spec.k5b && m !== "GET") {
        writes.push({ what: `${m} ${r}`, key: req.headers()["idempotency-key"], tenant: req.headers()["x-tenant-id"], body: req.postData() });
        const h = spec.mock?.card?.[`${m} ${r.replace(/^\/cards\/[^/]+/, "")}`];
        if (h === "hang") return;
        if (h === "late") return void setTimeout(() => void j(500, { error: { code: "internal", message_th: "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง" } }).catch(() => {}), 4000);
        if (h === "403") return j(403, { error: { code: "scope_missing", message_th: "ไม่มีสิทธิ์ทำรายการนี้" } });
        if (h === "500") return j(500, { error: { code: "internal", message_th: "ทดสอบ: ระบบขัดข้อง ลองใหม่อีกครั้ง" } });
      }
      if (m === "GET" && /^\/boards\/[^/]+\/members$/.test(r)) return j(200, { data: TEAM });
      if (spec.k5) {
        const got = cardApi(m, r, req.postData(), { live, boardOf, rich });
        if (got) return j(got[0], got[1]);
      }
      const how = m === "POST" ? spec.mock?.[r.endsWith("/move") ? "move" : "create"] : undefined;
      if (m === "POST") posts.push({ path: r, key: req.headers()["idempotency-key"], tenant: req.headers()["x-tenant-id"], body: req.postData() });
      if (how === "hang") return; // เงียบ: ไม่ตอบเลย
      if (how === "403") return j(403, { error: { code: "scope_missing", message_th: "ไม่มีสิทธิ์ทำรายการนี้", message_en: "Not allowed" } });
      if (m === "POST" && (x = /^\/cards\/([^/]+)\/move$/.exec(r))) {
        const body = JSON.parse(req.postData() ?? "{}");
        for (const b of Object.values(live)) {
          let c = null;
          for (const cl of b.columns) { const i = cl.cards.findIndex((k) => k.id === x[1]); if (i >= 0) c = cl.cards.splice(i, 1)[0]; }
          const to = b.columns.find((cl) => cl.id === body.toColumnId);
          if (c && to) {
            let at = to.cards.length;
            if (how === "end") { /* เพื่อนบ้านหายไปแล้ว ⇒ ท้ายคอลัมน์ */ }
            else if (body.beforeCardId) at = Math.max(0, to.cards.findIndex((k) => k.id === body.beforeCardId));
            else if (body.afterCardId) at = to.cards.findIndex((k) => k.id === body.afterCardId) + 1;
            to.cards.splice(at, 0, c);
          }
        }
        return j(200, { data: { columnId: body.toColumnId, completedAt: null, placedAt: how === "end" || !(body.beforeCardId || body.afterCardId) ? "end" : "between" } });
      }
      if (m === "POST" && (x = /^\/boards\/([^/]+)\/cards$/.exec(r))) {
        const body = JSON.parse(req.postData() ?? "{}");
        const made = card("n1", body.columnId, body.title);
        boardOf(x[1])?.columns.find((cl) => cl.id === body.columnId)?.cards.push(made);
        return j(200, { data: made });
      }
      unmocked.push(`${m} ${p}`);
      return j(404, { error: { code: "not_found" } });
    });
    await page.evaluateOnNewDocument(
      (mode, lang, nowIso, place, no) => {
        if (no) globalThis.__pickNo = no;
        localStorage.clear();
        localStorage.setItem("shark_theme", mode);
        localStorage.setItem("shark_token", "qc-mock");
        localStorage.setItem("shark_tenant", "t1");
        localStorage.setItem("shark_lang", lang);
        if (place) localStorage.setItem("shark_kb_place", place);
        const RD = Date;
        const delta = RD.parse(nowIso) - RD.now();
        class FD extends RD {
          constructor(...a) { if (a.length === 0) super(RD.now() + delta); else super(...a); }
          static now() { return RD.now() + delta; }
        }
        globalThis.Date = FD;
      },
      dark ? "dark" : "light",
      spec.lang ?? "th",
      spec.now ?? NOW,
      spec.place ? JSON.stringify(spec.place) : null,
      spec.no7f ?? null,
    );
    const errors = [], notes = [];
    let shotTaken = false;
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message).slice(0, 300)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErr.push(msg.text().slice(0, 300)); });
    await page.goto(BASE + spec.route, { waitUntil: "networkidle0", timeout: 90000 }).catch((e) => errors.push("goto " + String(e.message).slice(0, 100)));
    await sleep(4000); // รอฉากเปิดแอป (โลโก้) หายก่อน
    let stood = null, parked = null; // ตำแหน่งก่อนแผงเปิด (spec.still) · แถวที่แตะหลังเลื่อนรายการ (openSeen)
    const spot = (id) => page.evaluate((x) => { const b = document.querySelector(`[data-testid="${x}"]`)?.getBoundingClientRect(); return b ? [b.left, b.top, b.width, b.height].map((v) => Math.round(v * 100) / 100) : null; }, id);
    for (const st of spec.steps ?? []) {
      try {
        if (st.wait) await page.waitForSelector(`[data-testid="${st.wait}"]`, { timeout: 25000 });
        if (st.tap && spec.still?.[0] === st.tap && !stood) { await page.waitForSelector(`[data-testid="${st.tap}"]`, { timeout: 20000 }); stood = await Promise.all(spec.still.map(spot)); }
        if (st.tap) { await page.waitForSelector(`[data-testid="${st.tap}"]`, { timeout: 20000 }); await page.click(`[data-testid="${st.tap}"]`); await sleep(700); }
        if (st.tapLeft) { const b = await (await page.waitForSelector(`[data-testid="${st.tapLeft}"]`, { timeout: 20000 })).boundingBox(); await page.mouse.click(b.x + 120, b.y + b.height / 2); await sleep(700); } // แตะส่วนซ้ายของแถว (ขวาอยู่ใต้แผง)
        if (st.hold) {
          const el = await page.waitForSelector(`[data-testid="${st.hold[0]}"]`, { timeout: 20000 });
          const b = await el.boundingBox();
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          await page.mouse.down();
          await sleep(st.hold[1]);
          await page.mouse.up();
          await sleep(500);
        }
        if (st.type) { await page.waitForSelector(`[data-testid="${st.type[0]}"]`, { timeout: 20000 }); await page.type(`[data-testid="${st.type[0]}"]`, st.type[1]); }
        if (st.other7e) spec.shut7 = true;
        if (st.other7e) await shelfAsk(spec, spec.name, { method: "DELETE", path: `/boards/${st.other7e}`, key: `other-${spec.name}`, body: { confirm: true, reason: "เก็บจากเครื่องอื่น" } }, "u1");
        if (st.ask7g) { const [method, path, body, who] = st.ask7g; const a = await shelfAsk(spec, spec.name, { method, path, body, key: `other-${spec.name}` }, who); if (a.status >= 400) throw new Error(`คนอื่นทำไม่สำเร็จ ${a.status}`); }
        if (st.back7e) spec.shut7 = false; // กำลังจะกู้บอร์ด
        if (st.pick) { const [fc] = await Promise.all([page.waitForFileChooser({ timeout: 10000 }), page.click(`[data-testid="${st.pick[0]}"]`)]); await fc.accept([st.pick[1]]); await sleep(500); }
        if (st.fail7) spec.fail = { ...spec.fail, ...st.fail7 };
        if (st.gone) await page.waitForSelector(`[data-testid="${st.gone}"]`, { hidden: true, timeout: 5000 });
        if (st.drag) {
          const b = await (await page.waitForSelector(`[data-testid="${st.drag[0]}"]`, { timeout: 20000 })).boundingBox();
          const x0 = st.atX ?? b.x + b.width / 2, y0 = b.y + b.height / 2;
          await page.mouse.move(x0, y0);
          await page.mouse.down();
          await sleep(500);
          for (let i = 1; i <= 12; i++) { await page.mouse.move(x0 + (st.drag[1] * i) / 12, y0 + (st.drag[2] * i) / 12); await sleep(30); }
          await sleep(700);
          if (st.mid === true) await page.screenshot({ path: join(outDir, `${spec.name}-mid.png`) });
          if (st.resize) { await page.setViewport({ width: st.resize.w, height: st.resize.h, deviceScaleFactor: 2 }); await sleep(600); }
          await page.mouse.up();
          await sleep(500);
        }
        if (st.swipe) {
          const b = await (await page.waitForSelector(`[data-testid="${st.swipe[0]}"]`, { timeout: 20000 })).boundingBox();
          const x0 = b.x + b.width - 20, y0 = b.y + b.height / 2;
          await page.mouse.move(x0, y0);
          await page.mouse.down();
          for (let i = 1; i <= 10; i++) { await page.mouse.move(x0 + (st.swipe[1] * i) / 10, y0); await sleep(20); }
          await page.mouse.up();
          await sleep(300);
        }
        if (st.end) {
          const b = await (await page.waitForSelector(`[data-testid="${st.end}"]`, { timeout: 20000 })).boundingBox();
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 3);
          for (let i = 0; i < 12; i++) { await page.mouse.wheel({ deltaY: 400 }); await sleep(60); }
          await sleep(400);
        }
        if (st.fill) { await (await page.waitForSelector(`[data-testid="${st.fill[0]}"]`, { timeout: 20000 })).click(); await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); await page.type(`[data-testid="${st.fill[0]}"]`, st.fill[1]); }
        // คนอื่นแก้การ์ดระหว่างนั้น แล้วผู้ใช้กลับเข้าแอป · vis = สถานะแอป (hidden = พับไป)
        if (st.slow) slowRead = st.slow;
        if (st.other) { if (st.other.rename) for (const b of Object.values(live)) for (const cl of b.columns) for (const k of cl.cards) if (k.id === "r1") k.title = st.other.rename; Object.assign(rich.r1, st.other); k3h.ver = (k3h.ver ?? 1) + 1; }
        if (st.db7) k5c.db7.kanbanCard.find((k) => k.id === st.db7[0]).dueAt = Z7(st.db7[1]); // คนอื่นแก้กำหนดส่ง
        if (st.arch7) k5c.db7.kanbanBoard.find((b) => b.id === "b1").status = "ARCHIVED"; // คนอื่นเก็บบอร์ดขณะปฏิทิน/ไทม์ไลน์เปิดค้าง
        if (st.vis) { await page.evaluate((v) => { Object.defineProperty(document, "visibilityState", { value: v, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, st.vis); await sleep(800); }
        if (st.view) { await page.setViewport({ width: st.view.w, height: st.view.h, deviceScaleFactor: 2 }); await sleep(400); }
        if (st.quick) await page.evaluate(async ([a, b]) => { const el = (id) => document.querySelector(`[data-testid="${id}"]`); el(a).click(); await new Promise((ok) => setTimeout(ok, 90)); (el(b).querySelector("[role=button]") ?? el(b)).click(); }, st.quick);
        if (typeof st.mid === "string") { await page.evaluate((id) => { const el = document.querySelector(`[data-testid="${id}"]`); (el.querySelector("[role=button]") ?? el).click(); }, st.mid); await page.waitForFunction(() => { const p = document.querySelector('[data-testid="kanban.panel"]'); return p && p.getBoundingClientRect().x < innerWidth - 120; }, { polling: "raf", timeout: 5000 }); }
        if (st.frames) {
          // ตำแหน่งซ้ายของแผงทุกเฟรม 700 ms หลังแตะ
          const [id, want] = st.frames;
          const xs = await page.evaluate(async (id2) => {
            const el = document.querySelector(`[data-testid="${id2}"]`);
            (el.querySelector("[role=button]") ?? el).click();
            const out = [], t0 = performance.now();
            while (performance.now() - t0 < 900) { await new Promise(requestAnimationFrame); const p = document.querySelector('[data-testid="kanban.panel"]'); out.push(p ? Math.round(p.getBoundingClientRect().x) : null); }
            return out;
          }, id);
          const seen = xs.filter((x) => x !== null), steps = new Set(seen).size, end = size.w - 562; // แผงครึ่งพื้นที่เนื้อหา 550 (จอ 1180) + ขอบแผ่น 12
          const mono = seen.every((x, i) => !i || (want === "out" ? x >= seen[i - 1] : x <= seen[i - 1]));
          const good = want === "in" ? steps >= 6 && mono && seen[0] > end + 300 && seen.at(-1) === end : want === "out" ? steps >= 5 && mono && xs.at(-1) === null : want === "still" ? steps === 1 : steps <= 2 && seen.at(-1) === end;
          if (!good) errors.push(`เลื่อนแผง (${want}) ผิด: ${JSON.stringify([...new Set(xs)])}`);
          notes.push(`${want}: ${steps} ตำแหน่ง ${seen[0]}→${seen.at(-1)}`);
        }
        if (st.bar) {
          // ทุกเฟรมหลังแตะ: ขอบของแถบแจ้งผลกับขอบซ้ายของแผง
          const [id, toast, want] = st.bar;
          const fr = await page.evaluate(async (tapId, barId) => {
            const q = (x) => document.querySelector(`[data-testid="${x}"]`), box = (x) => q(x)?.getBoundingClientRect(), el = q(tapId), b0 = box(barId), out = [[(b0.left + b0.right) / 2, b0.right, box("kanban.panel")?.left ?? null]], t0 = performance.now();
            (el.querySelector("[role=button]") ?? el).click();
            while (performance.now() - t0 < 900) { await new Promise(requestAnimationFrame); const b = box(barId); if (b) out.push([(b.left + b.right) / 2, b.right, box("kanban.panel")?.left ?? null].map((v) => v && Math.round(v * 10) / 10)); }
            return out;
          }, id, toast);
          const mid = fr.map((x) => x[0]), hid = fr.filter(([, r0, p]) => p !== null && r0 > p + 1), steps = new Set(mid).size, go = Math.abs(mid.at(-1) - mid[0]), jump = Math.max(...mid.slice(1).map((v, i) => Math.abs(v - mid[i])));
          notes.push(`แถบ (${want}) ${steps} ตำแหน่ง ${mid[0]}→${mid.at(-1)} ก้าวใหญ่สุด ${Math.round(jump)}`);
          if (hid.length) errors.push(`แถบถูกแผงบัง ${hid.length} เฟรม เช่น ${JSON.stringify(hid[0])}`);
          if (steps < 6 || jump > go * 0.6 || (want === "in" ? mid.at(-1) >= mid[0] : mid.at(-1) <= mid[0])) errors.push(`แถบไม่เลื่อนพร้อมแผง (${want}) ${JSON.stringify([...new Set(mid)])}`);
        }
        if (st.down) {
          const b = await (await page.waitForSelector(`[data-testid="${st.down[0]}"]`, { timeout: 20000 })).boundingBox();
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.wheel({ deltaY: st.down[1] }); await sleep(900);
        }
        if (st.openSeen) {
          // แตะแถวที่เห็นทั้งแถวในตัวเลื่อน (ส่วนซ้าย) แล้วจำตำแหน่งเลื่อนกับที่อยู่ของแถวไว้ — ไม่ใช้ page.click เพราะมันเลื่อนแถวเข้าจอเอง
          const at = await page.evaluate(([list, rows]) => { const L = document.querySelector(`[data-testid="${list}"]`), v = L.getBoundingClientRect(); for (const e of L.querySelectorAll(`[data-testid^="${rows}"]`)) { const b = e.getBoundingClientRect(), x = b.left + 120, y = b.top + b.height / 2; if (b.top >= v.top && b.bottom <= v.bottom && e.contains(document.elementFromPoint(x, y))) return { id: e.dataset.testid, x, y, was: [L.scrollTop, b.left, b.top, b.width] }; } return null; }, st.openSeen);
          if (!at) throw new Error("ไม่มีแถวที่เห็นทั้งแถว");
          if (at.was[0] < 40) throw new Error(`รายการไม่ได้เลื่อน (${at.was[0]})`);
          parked = at; await page.mouse.click(at.x, at.y); await sleep(700);
        }
        if (st.stayed) {
          const now = await page.evaluate(([list, id]) => { const L = document.querySelector(`[data-testid="${list}"]`), b = L?.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect(); return b ? [L.scrollTop, b.left, b.top, b.width] : null; }, [st.stayed, parked?.id]);
          notes.push(`เลื่อนค้าง ${parked?.id} ${JSON.stringify(now)}`);
          if (!parked || JSON.stringify(now) !== JSON.stringify(parked.was)) errors.push(`ตำแหน่งเลื่อนเปลี่ยน ${JSON.stringify(parked?.was)} → ${JSON.stringify(now)}`);
        }
        if (st.twice) { await page.evaluate((id) => { const el = document.querySelector(`[data-testid="${id}"]`); el.click(); el.click(); }, st.twice); await sleep(600); }
        if (st.same) { const b = await (await page.waitForSelector(`[data-testid="${st.same}"]`, { timeout: 20000 })).boundingBox(); for (let i = 0; i < 2; i++) { await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await sleep(150); } } // จุดเดิมบนจอสองครั้ง ไม่ว่าแถวไหนอยู่ตรงนั้น
        // ตัวที่อยู่บนสุดจริง (จอที่ถูกทับมี testID เดียวกันอยู่ข้างหลัง)
        if (st.tapTop) { const b = await page.evaluate((id) => { for (const el of document.querySelectorAll(`[data-testid="${id}"]`)) { const q = el.getBoundingClientRect(), x = q.x + q.width / 2, y = q.y + q.height / 2; if (q.width && el.contains(document.elementFromPoint(x, y))) return { x, y }; } return null; }, st.tapTop); if (!b) throw new Error("ไม่มีตัวที่แตะได้"); await page.mouse.click(b.x, b.y); await sleep(700); }
        if (st.back) { await page.evaluate(() => history.back()); await sleep(900); }
        if (st.outside) { await page.mouse.click(200, 60); await sleep(600); }
        if (st.all) await page.evaluate((ids) => { for (const id of ids) document.querySelector(`[data-testid="${id}"]`).click(); }, st.all); // แตะรัวก่อนคำตอบแรกมา
        if (st.see) { const x = await page.evaluate(() => document.body.innerText); if (!x.includes(st.see)) throw new Error(`ยังไม่พบ "${st.see}"`); }
        if (st.key) { await page.keyboard.press(st.key); await sleep(400); }
        if (st.shot) { await page.screenshot({ path: join(outDir, `${spec.name}.png`) }); shotTaken = true; } // ถ่ายตรงนี้ แล้วเดินต่อเพื่อตรวจคำขอ
        if (st.sleep) await sleep(st.sleep);
      } catch (e) { errors.push("step " + JSON.stringify(st) + " " + String(e.message).slice(0, 100)); }
    }
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(800);
    if (!shotTaken) await page.screenshot({ path: join(outDir, `${spec.name}.png`) });
    const texts = String(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 600).replace(/\n+/g, " | ");
    const all = String(await page.evaluate(() => document.body.innerText).catch(() => ""));
    if (spec.expect && !all.replace(/\u00a0/g, " ").includes(spec.expect)) errors.push(`ไม่พบข้อความ "${spec.expect}"`);
    if (spec.posts !== undefined && posts.length !== spec.posts) errors.push(`POST ${posts.length} ครั้ง ควรเป็น ${spec.posts}`);
    if (spec.writes && JSON.stringify(writes.map((q) => q.what)) !== JSON.stringify(spec.writes)) errors.push(`คำขอเขียน ${JSON.stringify(writes.map((q) => q.what))} ควรเป็น ${JSON.stringify(spec.writes)}`);
    if (spec.body && JSON.stringify(JSON.parse(writes.at(-1)?.body ?? "null")) !== JSON.stringify(spec.body)) errors.push(`เนื้อคำขอ ${writes.at(-1)?.body} ควรเป็น ${JSON.stringify(spec.body)}`);
    if (writes.some((q) => !q.key || !q.tenant)) errors.push("คำขอเขียนไม่มีคีย์กันซ้ำ/ร้าน");
    if (!spec.k5 && new Set(posts.map((q) => q.key)).size > 1) errors.push("ส่งซ้ำด้วยคีย์ต่างกัน");
    if (spec.value) { const v = await page.$eval(`[data-testid="${spec.value[0]}"]`, (el) => el.value).catch(() => null); if (v !== spec.value[1]) errors.push(`ช่อง ${spec.value[0]} มี "${v}" ควรเป็น "${spec.value[1]}"`); }
    if (spec.searches !== undefined && (k5c.q ?? []).length !== spec.searches) errors.push(`ค้น ${(k5c.q ?? []).length} ครั้ง ควรเป็น ${spec.searches}`);
    if (spec.noGet) for (const q of new Set(reqs.filter((q) => q.startsWith("GET ") && spec.noGet.test(q.slice(4).replace("/api/mobile/v1/kanban", ""))))) errors.push(`ไม่ควรเรียก ${q}`);
    if (spec.at && new URL(page.url()).pathname !== spec.at) errors.push(`อยู่ที่ ${new URL(page.url()).pathname} ควรเป็น ${spec.at}`);
    if (spec.calm) { const a = (await page.metrics()).ScriptDuration; await sleep(1500); const used = (await page.metrics()).ScriptDuration - a; notes.push(`สคริปต์ ${(used * 1000).toFixed(0)} ms/1.5 วิ`); if (used > 0.3) errors.push("จอวาดไม่หยุด"); }
    if (other.length && !spec.elsewhere) errors.push(`ยิงระบบอื่น ${other.join(", ")}`);
    if (spec.web) { const u = new URL(page.url()); if (u.pathname !== "/" || u.searchParams.get("open") !== spec.web) errors.push(`เปิดแบบเว็บพาไป ${u.pathname}${u.search}`); }
    for (const x of spec.absent ?? []) if (await page.$(`[data-testid="${x}"]`)) errors.push(`ต้องไม่มี ${x}`);
    if (spec.maxRows) { const n = await page.evaluate(() => document.querySelectorAll('[data-testid*=".row."]').length); notes.push(`วาด ${n} แถว`); if (n > spec.maxRows) errors.push(`วาด ${n} แถว เกิน ${spec.maxRows}`); }
    // ตำแหน่ง: still = [ชิ้นที่แตะเปิดแผง, …] อยู่ที่เดิมขนาดเดิมหลังแผงเปิด (K7j) · sized = เป้าแตะไม่เล็กกว่า · apart = สองชิ้นไม่ทับกัน · above = ใบสุดท้ายอยู่เหนือปุ่ม (.last = ใบล่างสุดบนจอ)
    const rect = (id) => page.evaluate((x) => { const all = [...document.querySelectorAll(x.endsWith(".last") ? `[data-testid^="${x.slice(0, -4)}"]` : `[data-testid="${x}"]`)].map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.right > 0 && b.left < innerWidth); const b = all.sort((p, q) => q.bottom - p.bottom)[0]; return b && { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; }, id);
    for (const [id, min] of Object.entries(spec.sized ?? {})) { const b = await rect(id); if (!b || b.w < min || b.h < min || b.w !== b.h) errors.push(`${id} ขนาด ${b?.w}×${b?.h}`); }
    if (spec.flush) { const b = await rect(spec.flush); if (!b || Math.abs(b.l - spec.flushAt) > 1) errors.push(`${spec.flush} ขอบซ้าย ${b?.l} ควรเป็น ${spec.flushAt}`); }
    for (const [a, b] of spec.apart ?? []) { const x = await rect(a), y = await rect(b); if (!x || !y || !(x.r <= y.l + 0.5 || y.r <= x.l + 0.5 || x.b <= y.t + 0.5 || y.b <= x.t + 0.5)) errors.push(`${a} ทับ ${b} ${JSON.stringify([x, y])}`); }
    if (spec.still) { const now = await Promise.all(spec.still.map(spot)); notes.push(`อยู่ที่เดิม ${JSON.stringify(now)}`); if (!stood || stood.includes(null) || JSON.stringify(stood) !== JSON.stringify(now)) errors.push(`ขยับหลังแผงเปิด ${JSON.stringify(stood)} → ${JSON.stringify(now)}`); }
    for (const [a, b] of spec.above ?? []) { const x = await rect(a), y = await rect(b); if (!x || !y || x.b > y.t) errors.push(`${a} ไม่พ้น ${b} ${JSON.stringify([x, y])}`); else notes.push(`ใบสุดท้ายห่างปุ่ม ${Math.round(y.t - x.b)}`); }
    await page.close();
    results.push({ name: spec.name, notes, errors, consoleErr: [...new Set(consoleErr)], unmocked: [...new Set(unmocked)], posts, writes, texts });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${spec.name}${errors.length ? " · " + errors.join(" | ") : ""}${notes.length ? " · " + notes.join(" · ") : ""}${unmocked.length ? " · unmocked: " + [...new Set(unmocked)].join(",") : ""}`);
  }
} finally {
  await browser.close();
  if (server) server.close();
  for (const kid of shelfKids) try { process.kill(-kid.pid); } catch { /* ปิดไปแล้ว */ }
  rmSync(UDD, { recursive: true, force: true });
}
writeFileSync(join(OUT, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), now: NOW, results }, null, 1));

// ───────── แผ่นเทียบคู่: ซ้าย = แบบ · ขวา = จอจริง ─────────
const MOCK = join(REPO_MOBILE, "../../ledger/native-plan/kanban-mockups/png");
const PAIRS5 = [["card", "Card", "card-th-light"], ["card-dark", "CardDark", "card-th-dark"], ["menu", "CardMenu", "card-menu-th-light"], ["move", "MoveSheet", "card-move-th-light"], ["due", "DueSheet", "card-due-th-light"], ["people", "PickPeople", "card-people-th-light"], ["labels", "PickLabels", "card-labels-th-light"], ["comments", "Comments", "card-comments-th-light"], ["files", "Files", "card-files-th-light"], ["tab", "TabTasks", "tab-card-th-light"]];
const PAIRS = [["board", "Board", "board-th-light"], ["drag", "BoardDrag", "drag-th-light"], ["move", "MoveSheet", "move-th-light"], ["dark", "BoardDark", "board-th-dark"], ["tab", "TabBoard", "tab-board-th-light"], ["boards", "Boards", "boards-th-light"]];
const PAIRS5B = [["home", "Main", "home-th-light"], ["home-dark", "MyTasksDark", "home-th-dark"], ["inbox", "Inbox", "inbox-th-light"], ["quick", "QuickAdd", "quick-th-light"], ["empty", "Empty", "home-last-th-light"], ["tab", "TabTasks", "tab-home-th-light"]];
const PAIRS5C = [["search", "Search", "search-th-light"], ["boardmenu", "BoardMenu", "boardmenu-th-light"], ["columnmenu", "ColumnMenu", "columnmenu-th-light"], ["cardmenu", "CardMenu", "card-menu-th-light"], ["archive", "Archive", "archive-th-light"], ["newboard", "NewBoard", "newboard-th-light"], ["boards", "Boards", "newboard-cta-th-light"]];
const PAIRS5D = [["search", "TabSearch", "d-tab-search-th-light"], ["search-card", "TabSearchCard", "d-tab-search-card-th-light"], ["archive", "TabArchive", "d-tab-archive-th-light"], ["boards", "TabBoards", "d-tab-boards-th-light"], ["phone-boards", "Boards", "d-boards-th-light"], ["cardmenu", "CardMenu", "d-menu-th-light"], ["move", "MoveSheet", "d-move-other-th-light"], ["newboard", "NewBoard", "d-newboard-th-light"], ["boardmenu", "BoardMenu", "d-boardmenu-th-light"]];
const PAIRS6 = [["list", "ListView", "6-list-th-light"], ["select", "ListSelect", "6-select-th-light"], ["people", "PickPeople", "6-many-people-th-light"], ["labels", "PickLabels", "6-many-labels-th-light"], ["due", "DueSheet", "6-many-due-th-light"], ["summary", "Summary", "6-summary-th-light"], ["overview", "Overview", "6-overview-th-light"], ["overview-filtered", "Overview", "6-overview-filtered-th-light"], ["sysmenu", "SysMenu", "6-home-menu-th-light"], ["boardmenu", "BoardMenu", "6-list-from-menu-th-light"]];
const PAIRS7 = [["settings", "BoardSettings", "8-settings-th-light"], ["settings-dark", "BoardSettingsDark", "8-settings-th-dark"], ["members", "Members", "8-members-th-light"], ["members-full", "Members", "8-members-full-th-light"], ["labels", "Labels", "8-labels-th-light"], ["labels-full", "Labels", "8-labels-full-th-light"], ["boardmenu", "BoardMenu", "8-menu-th-light"]];
const PAIRS7B = [["rules", "Rules", "9-rules-th-light"], ["rules-dark", "RulesDark", "9-rules-th-dark"], ["reports", "Reports", "9-workload-th-light"], ["sysmenu", "SysMenu", "9-menu-th-light"]];
const PAIRS7C = [["s1", "RuleBuilder", "10-s1-th-light"], ["s2", "RuleStep2", "10-s2-th-light"], ["s3", "RuleStep3", "10-s3-th-light"], ["s4", "RuleStep4", "10-s4-tried"], ["who", "PickPeople", "10-s3-who"], ["label", "PickLabels", "10-s2-label"]];
const PAIRS7D = [["calendar", "Calendar", "11-cal-done-th-light"], ["calendar-dark", "CalendarDark", "11-cal-done-th-dark"], ["timeline", "Timeline", "11-time-th-light"], ["due", "DueSheet", "11-cal-due"], ["range", "DueSheet", "11-time-range"], ["boardmenu", "BoardMenu", "11-menu-board"], ["sysmenu", "SysMenu", "11-menu-sys"]];
const PAIRS7E = [["settings", "BoardSettings", "12-settings-th-light"], ["settings-dark", "BoardSettingsDark", "12-settings-th-dark"], ["boards", "Boards", "12-boards-th-light"], ["list", "Archive", "12-list-th-light"], ["sysmenu", "SysMenu", "12-menu"]];
const PAIRS7F = [["comments", "Comments", "13-comments-th-light"], ["files", "Files", "13-files-th-light"], ["files-add", "Files", "13-add-th-light"], ["card", "Card", "13-card"], ["card-menu", "CardMenu", "13-card-menu"]];
const PAIRS7H = [["templates", "Labels", "15-templates-th-light"], ["views", "Labels", "15-views-th-light"], ["list", "ListView", "15-list-th-light"], ["settings", "BoardSettings", "15-settings-th-light"], ["settings-dark", "BoardSettingsDark", "15-settings-th-dark"], ["overview", "Overview", "15-overview-th-light"]];
const PAIRS7G = [["duesheet", "DueSheet", "14-due-th-light"], ["card", "Card", "14-card-th-light"], ["card-dark", "CardDark", "14-card-th-dark"], ["fields", "Labels", "14-fields-th-light"], ["settings", "BoardSettings", "14-settings"], ["settings-dark", "BoardSettingsDark", "14-settings-dark-en"]];
const PAIRS3 = [["boards", "Boards", "k3-boards-th-light"]];
for (const [name, mock, shot, dir] of [...PAIRS7H.map((x) => [...x, join(OUT, "../k7h")]), ...PAIRS7G.map((x) => [...x, join(OUT, "../k7g")]), ...PAIRS7F.map((x) => [...x, join(OUT, "../k7f")]), ...PAIRS7E.map((x) => [...x, join(OUT, "../k7e")]), ...PAIRS3.map((x) => [...x, join(OUT, "../k3")]), ...PAIRS.map((x) => [...x, OUT]), ...PAIRS5.map((x) => [...x, join(OUT, "../k5a")]), ...PAIRS5B.map((x) => [...x, join(OUT, "../k5b")]), ...PAIRS5C.map((x) => [...x, join(OUT, "../k5c")]), ...PAIRS5D.map((x) => [...x, join(OUT, "../k5d")]), ...PAIRS6.map((x) => [...x, join(OUT, "../k6a")]), ...PAIRS7.map((x) => [...x, join(OUT, "../k7a")]), ...PAIRS7B.map((x) => [...x, join(OUT, "../k7b")]), ...PAIRS7C.map((x) => [...x, join(OUT, "../k7c")]), ...PAIRS7D.map((x) => [...x, join(OUT, "../k7d")])]) {
  if (skip(shot)) continue;
  const a = join(MOCK, `${mock}.png`), b = join(dir, `${shot}.png`);
  if (!existsSync(a) || !existsSync(b)) continue;
  execSync(`convert \\( "${a}" -resize 200% -background gray50 -gravity east -splice 8x0 \\) "${b}" +append "${join(dir, `pair-${name}.png`)}"`);
}
