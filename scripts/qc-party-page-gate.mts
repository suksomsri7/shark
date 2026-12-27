// QC — หน้าโปรไฟล์ผู้ติดต่อ `/app/party/{id}`: สิทธิ์บอร์ดงานอย่างเดียวเปิดไม่ได้ (คำสั่งเจ้าของ 27 ธ.ค. 2569 — แทนข้อกำหนดเดิมของ K3.4)
// ไม่ใช้ฐานข้อมูล · หน้าตรวจด้วยการอ่านซอร์ส · รัน: pnpm exec tsx scripts/qc-party-page-gate.mts
import { readFileSync } from "node:fs";

const cks: { id: string; ok: boolean; sev: "CRITICAL" | "MAJOR" }[] = [];
const chk = (id: string, n: string, ok: unknown, act: unknown = "", sev: "CRITICAL" | "MAJOR" = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${JSON.stringify(act)?.slice(0, 600)}`}`);
};
/** ซอร์สที่ตัดคอมเมนต์ออก — คำในคำอธิบายไม่นับเป็นโค้ด */
const code = (p: string) => readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

// ═══ 1. ตัวตัดสิน ═══
const DIR = "src/app/app/party/[partyId]";
type Perms = Record<string, unknown>;
type Judge = (role: string, permissions: Perms) => boolean;
const access = (await import("@/app/app/party/[partyId]/access" as string)) as { canOpenParty: Judge; canSeePartyContact?: Judge };
const kanban = { "kanban.*": true, "kanban.board.read": true, "kanban.card.update": true };
// ผลที่ต้องได้: "all" = เห็นข้อมูลติดต่อครบ · "name" = เห็นแค่ชื่อ + งานที่เชื่อม · "none" = ไม่พบหน้า
type Want = "all" | "name" | "none";
const cases: [string, string, string, Perms, Want][] = [
  ["owner", "เจ้าของร้าน", "OWNER", {}, "all"],
  ["manager", "ผู้จัดการ", "MANAGER", {}, "all"],
  ["crm", "พนักงานมีสิทธิ์ CRM ข้อเดียว", "STAFF", { "crm.contact.read": true }, "all"],
  ["crmAll", "พนักงานมีสิทธิ์ CRM ทุกข้อ", "STAFF", { "crm.*": true }, "all"],
  ["member", "พนักงานมีสิทธิ์สมาชิกข้อเดียว", "STAFF", { "member.profile.read": true }, "all"],
  ["memberAll", "พนักงานมีสิทธิ์สมาชิกทุกข้อ", "STAFF", { "member.*": true }, "all"],
  ["kanbanCrm", "พนักงานมีบอร์ดงาน + CRM", "STAFF", { ...kanban, "crm.contact.read": true }, "all"],
  ["account", "พนักงานมีสิทธิ์บัญชีข้อเดียว", "STAFF", { "account.doc.view": true }, "none"],
  ["accountAll", "พนักงานมีสิทธิ์บัญชีทุกข้อ", "STAFF", { "account.*": true }, "none"],
  ["kanbanAccount", "พนักงานมีบอร์ดงาน + บัญชี", "STAFF", { ...kanban, "account.doc.view": true }, "name"],
  ["kanbanParty", "พนักงานมีบอร์ดงาน + ผู้ติดต่อ (คีย์ที่ด่านการ์ดนับ)", "STAFF", { ...kanban, "party.*": true }, "name"],
  ["accountPos", "พนักงานมีบัญชี + POS แต่ปิดบอร์ดงานไว้", "STAFF", { "account.*": true, "pos.*": true, "kanban.board.read": false }, "none"],
  ["accountMember", "พนักงานมีบัญชี + สมาชิก", "STAFF", { "account.*": true, "member.profile.read": true }, "all"],
  ["kanban", "พนักงานมีแค่สิทธิ์บอร์ดงาน", "STAFF", kanban, "none"],
  ["kanbanOne", "พนักงานมีสิทธิ์อ่านบอร์ดข้อเดียว", "STAFF", { "kanban.board.read": true }, "none"],
  ["kanbanOff", "พนักงานมีบอร์ดงาน แต่ปิด CRM/สมาชิก/บัญชีไว้ (false)", "STAFF", { ...kanban, "crm.contact.read": false, "member.*": false, "account.*": false }, "none"],
  ["notTrue", "ค่าสิทธิ์ที่ไม่ใช่ true ไม่นับ", "STAFF", { "crm.contact.read": "true", "member.*": 1, "account.*": "yes" }, "none"],
  ["lookalike", "คีย์ที่ชื่อคล้ายแต่คนละโมดูลไม่นับ", "STAFF", { "crmx.read": true, "membership.read": true, "accounting.read": true }, "none"],
  ["other", "พนักงานมีแค่ POS/จองคิว", "STAFF", { "pos.*": true, "booking.*": true }, "none"],
  ["none", "พนักงานไม่มีสิทธิ์", "STAFF", {}, "none"],
];
const WANT = { all: "เปิดได้ เห็นข้อมูลติดต่อครบ", name: "เปิดได้ เห็นแค่ชื่อ + งานที่เชื่อม", none: "ไม่พบหน้า" };
for (const [id, note, role, permissions, want] of cases) {
  const open = access.canOpenParty(role, permissions), contact = access.canSeePartyContact?.(role, permissions);
  chk(`PPG-1.${id}`, `${note} → ${WANT[want]}`, open === (want !== "none") && contact === (want === "all"), { open, contact });
}

// ไม่มีลิงก์ตาย: อ่านบอร์ดได้ (จึงเห็นการ์ด) + ผ่านด่านแสดงชื่อ/ปุ่ม "เปิด" ของแถวเชื่อมบนการ์ด ⇒ เปิดหน้าได้เสมอ (เรียกด่านจริงของบอร์ดงาน · import แบบไม่แตะฐาน)
const { LINK_TYPES } = (await import("@/lib/modules/kanban/link-resolvers" as string)) as { LINK_TYPES: { PARTY: { canView: (actor: unknown, target: unknown) => boolean } } };
const { canReadKanban } = (await import("@/lib/modules/kanban/access" as string)) as { canReadKanban: (actor: unknown) => boolean };
const linked = cases.filter(([, , role, permissions]) => {
  const actor = { userId: "u", role, unitAccess: ["*"], permissions };
  return canReadKanban(actor) && LINK_TYPES.PARTY.canView(actor, { title: "x" });
});
const dead = linked.filter(([, , role, permissions]) => !access.canOpenParty(role, permissions)).map(([id]) => id);
chk("PPG-1.link", "ทุกคนที่เห็นปุ่ม “เปิด” บนการ์ด เปิดหน้านี้ได้", dead.length === 0 && ["owner", "manager", "kanbanCrm", "kanbanAccount", "kanbanParty"].every((id) => linked.some(([x]) => x === id)), { dead, linked: linked.map(([id]) => id) });

// ═══ 2. หน้าเรียกตัวตัดสินนี้จริง ก่อนอ่านผู้ติดต่อ ═══
const page = code(`${DIR}/page.tsx`);
const gate = page.search(/if \(!canOpenParty\(auth\.active\.role, permissions\)\) notFound\(\);/);
chk("PPG-2.1", "หน้าเรียก canOpenParty แล้ว notFound() ก่อนอ่านผู้ติดต่อ", gate > 0 && gate < page.indexOf("getProfile(tenantId"), gate);
chk("PPG-2.2", "หน้าไม่ตัดสินสิทธิ์เอง (ไม่มีคีย์สิทธิ์ใด ๆ ในหน้า)", !/["'`](kanban|crm|member|account|party)\.["'`*]/.test(page));
chk("PPG-2.3", "ไม่ผ่านด่านกับไม่พบผู้ติดต่อ = notFound() เหมือนกัน", (page.match(/notFound\(\);/g) ?? []).length === 2 && /if \(!party\) notFound\(\);/.test(page));

const [head, crm, rows, box] = [page.split("const party = await")[0]!, page.split("const crmSystem = ")[1] ?? "", page.split("const contactRows")[1] ?? "", page.split('data-testid="party-contact"')[1] ?? ""];
chk("PPG-2.4", "ข้อมูลติดต่อ · ปุ่มดูใน CRM · บล็อก CRM ผูกกับ canSeeContact ทุกจุด (คนมีบอร์ดงาน + บัญชีไม่เห็น)",
  /const canSeeContact = canSeePartyContact\(auth\.active\.role, permissions\);/.test(head) && /^canSeeContact\s*\?/.test(crm) && /^[^=]*= canSeeContact\s*\?/.test(rows) && /^[\s\S]*?\{!canSeeContact \? \(/.test(box.split("contactRows")[0]!) && /\{canSeeContact && <PartyCrmBlock/.test(page)
  && !/party\.(phone|email|taxId|branchCode|address)/.test(page.replace(rows.split(": [];")[0]!, "")));

console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.filter((c) => c.ok).length, findings: cks.filter((c) => !c.ok).map((c) => ({ id: c.id, severity: c.sev })) })}`);
process.exit(cks.every((c) => c.ok) ? 0 : 1);
