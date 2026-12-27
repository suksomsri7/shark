// QC — หน้าโปรไฟล์ผู้ติดต่อ `/app/party/{id}`: สิทธิ์บอร์ดงานอย่างเดียวเปิดไม่ได้ (คำสั่งเจ้าของ 27 ธ.ค. 2569 — แทนข้อกำหนดเดิมของ K3.4)
// + ป๊อปอัป "เพิ่มการเชื่อม" ของบอร์ดงาน: ค้นล้ม = แสดงข้อความของเซิร์ฟเวอร์ ไม่ใช่ "ไม่พบผู้ติดต่อ" (PPG-3.*)
// ไม่ใช้ฐานข้อมูล · หน้าและป๊อปอัปรันโค้ดจริงกับของรอบข้างจำลอง · รัน: pnpm exec tsx scripts/qc-party-page-gate.mts
import { readFileSync } from "node:fs";
import ts from "typescript";

/* eslint-disable @typescript-eslint/no-explicit-any */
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

// รันหน้าจริงกับข้อมูลจำลอง แล้วค้นทั้งต้นไม้ (รวม props ที่ส่งให้คอมโพเนนต์ลูก) — ส่งก้อน party ทั้งก้อนลงจอ = เจอค่าลับ = แดง
const SECRET = { phone: "SECRET-phone", email: "SECRET-email", taxId: "SECRET-tax", branchCode: "SECRET-branch", address: "SECRET-address" };
const pageJs = ts.transpileModule(readFileSync(`${DIR}/page.tsx`, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, jsxFactory: "h", jsxFragmentFactory: "null", esModuleInterop: true } }).outputText;
async function openPage(permissions: Perms) {
  const reads: string[] = [];
  const named = (name: string) => Object.assign(() => null, { label: name });
  const mods: Record<string, unknown> = {
    "next/link": { default: named("Link") },
    "next/navigation": { notFound: () => { throw new Error("NOT_FOUND"); } },
    "@/lib/core/context": { requireTenant: async () => ({ user: { id: "u" }, active: { tenantId: "t", role: "STAFF", unitAccess: ["*"], permissions } }) },
    "@/lib/core/db": { tenantDb: () => ({ appSystem: { findMany: async () => [{ id: "k" }], findFirst: async () => (reads.push("crm"), { id: "crm-sys" }) } }) },
    "@/lib/modules/party": { getProfile: async () => (reads.push("party"), { id: "p1", kind: "PERSON", name: "ชื่อผู้ติดต่อ", createdAt: new Date(0), mergedIntoId: null, ...SECRET }) },
    "@/lib/modules/kanban/links": { listCardsForTarget: async () => [{ cardId: "c", cardNo: 7, title: "งานที่เชื่อม", boardId: "b", boardName: "บอร์ด", columnName: "ทำ", dueAt: null, status: "ACTIVE" }] },
    "@/lib/modules/kanban/access": { toActor: () => ({}) },
    "@/components/ui/PageHeader": { PageHeader: named("PageHeader") },
    "@/components/ui/EmptyState": { EmptyState: named("EmptyState") },
    "@/lib/ui/date": { formatThaiDate: () => "วันที่" },
    "@/lib/modules/crm/ui": { PartyCrmBlock: named("PartyCrmBlock") },
    "./access": access,
  };
  const need = (id: string) => { if (!(id in mods)) throw new Error(`หน้า import เพิ่ม: ${id} — เติมตัวจำลองในข้อสอบ`); const m = mods[id] as object; return "default" in m ? { __esModule: true, ...m } : m; };
  const h = (type: any, props: unknown, ...kids: unknown[]) => ({ type: typeof type === "string" ? type : type.label, props, kids });
  const mod = { exports: {} as any };
  new Function("h", "require", "module", "exports", pageJs)(h, need, mod, mod.exports);
  try { return { reads, out: JSON.stringify(await mod.exports.default({ params: Promise.resolve({ partyId: "p1" }) })) }; }
  catch (e) { return { reads, out: (e as Error).message }; }
}
const [nameOnly, full, boardOnly] = [await openPage({ ...kanban, "account.doc.view": true }), await openPage({ ...kanban, "crm.contact.read": true }), await openPage(kanban)];
chk("PPG-2.4", "บอร์ดงาน + บัญชี: ได้ชื่อ + งานที่เชื่อม · ไม่มีข้อมูลติดต่อ/ปุ่ม CRM/บล็อก CRM หลุดไปที่ใดในหน้า", nameOnly.out.includes("ชื่อผู้ติดต่อ") && nameOnly.out.includes("งานที่เชื่อม") && !/SECRET|PartyCrmBlock|party-open-crm/.test(nameOnly.out) && !nameOnly.reads.includes("crm"), nameOnly);
chk("PPG-2.5", "ตัวควบคุม: คนมีสิทธิ์ CRM เห็นข้อมูลติดต่อครบ + ปุ่ม + บล็อก CRM", Object.values(SECRET).every((v) => full.out.includes(v)) && /PartyCrmBlock/.test(full.out) && /party-open-crm/.test(full.out), full);
chk("PPG-2.6", "บอร์ดงานอย่างเดียว: ไม่พบหน้า และไม่อ่านผู้ติดต่อเลย", boardOnly.out === "NOT_FOUND" && boardOnly.reads.length === 0, boardOnly);

// ═══ 3. ป๊อปอัป "เพิ่มการเชื่อม": รันคอมโพเนนต์จริง (AddLinkPanel) กับ hook/ตัวค้นจำลอง แล้วอ่านข้อความบนจอทีละจังหวะ ═══
const src = readFileSync("src/components/kanban/CardLinks.tsx", "utf8");
const panel = src.slice(src.indexOf("function AddLinkPanel("), src.indexOf("export default CardLinks"));
const js = ts.transpileModule(panel, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.React, jsxFactory: "h", jsxFragmentFactory: "null" } }).outputText;
type El = { type: unknown; props: Record<string, any>; kids: unknown[] };
const NOT_FOUND = "ไม่พบผู้ติดต่อ";
function mount() {
  const cells: any[] = []; let at = 0;
  const useState = (init: unknown) => { const i = at++; if (!(i in cells)) cells[i] = typeof init === "function" ? init() : init; return [cells[i], (v: unknown) => { cells[i] = typeof v === "function" ? v(cells[i]) : v; }]; };
  const useRef = (init: unknown) => { const i = at++; return (cells[i] ??= { current: init }); };
  const calls: { q: string; resolve: (v: unknown) => void; reject: (e: unknown) => void }[] = [];
  const search = ({ q }: { q: string }) => new Promise((resolve, reject) => calls.push({ q, resolve, reject }));
  const h = (type: unknown, props: Record<string, unknown> | null, ...kids: unknown[]): El => ({ type, props: props ?? {}, kids });
  const Panel = new Function("h", "useState", "useRef", "useEffect", "KanbanIcon", "searchPartyForLinkAction", "addCardLinkAction", `${js}\nreturn AddLinkPanel;`)(h, useState, useRef, () => {}, "icon", search, () => new Promise(() => {}));
  const nodes = (): El[] => { at = 0; const out: El[] = []; const walk = (n: unknown): void => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === "object") { out.push(n as El); walk((n as El).kids); } }; walk(Panel({ systemId: "s", cardId: "c", onDone() {}, onCancel() {}, onToast() {} })); return out; };
  const text = (e: El): string => e.kids.flat(9).map((k) => (typeof k === "string" ? k : k && typeof k === "object" ? text(k as El) : "")).join("");
  const by = (id: string) => nodes().find((e) => e.props["data-testid"] === id);
  nodes().find((e) => e.type === "button" && text(e) === "ผู้ติดต่อ")!.props.onClick();
  return { calls, type: (value: string) => by("card-link-party-search")!.props.onChange({ target: { value } }), screen: () => nodes().filter((e) => e.type === "span" || e.type === "button").map(text).join("|"), error: () => { const e = by("card-link-search-error"); return e ? text(e) : null; } };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
process.on("unhandledRejection", () => {}); // โค้ดเก่าไม่มี .catch — ให้ข้อสอบรายงานเป็นข้อแดงแทนการล้มทั้งชุด
const DENY = "คุณไม่มีสิทธิ์ดูรายชื่อ (ทดสอบ)";
{
  const p = mount(); p.type("สม");
  chk("PPG-3.1", "กำลังรอคำตอบแรก: ไม่ขึ้น “ไม่พบ…”", p.calls.length === 1 && !p.screen().includes(NOT_FOUND), p.screen());
  p.calls[0]!.resolve({ ok: false, message: DENY }); await tick();
  chk("PPG-3.2", "ไม่มีสิทธิ์: ขึ้นข้อความของเซิร์ฟเวอร์ ไม่ขึ้น “ไม่พบ…”", p.error() === DENY && !p.screen().includes(NOT_FOUND), p.screen());
  p.type("สมช");
  chk("PPG-3.3", "ไม่มีสิทธิ์แล้วพิมพ์ต่อ: ระหว่างรอก็ไม่ขึ้น “ไม่พบ…”", !p.screen().includes(NOT_FOUND), p.screen());
}
{
  const p = mount(); p.type("สม"); p.calls[0]!.reject(new Error("raw db error")); await tick();
  chk("PPG-3.4", "คำสั่ง throw/เน็ตหลุด: ขึ้นข้อความกลาง ไม่ขึ้น “ไม่พบ…” ไม่มีข้อความดิบ", p.error() === "ค้นหาไม่สำเร็จ ลองอีกครั้ง" && !p.screen().includes(NOT_FOUND) && !p.screen().includes("raw"), p.screen());
  p.type("สมช"); p.calls[1]!.resolve({ ok: true, results: [{ id: "1", name: "สมชาย" }] }); await tick();
  chk("PPG-3.5", "ค้นใหม่แล้วพบ: ขึ้นรายชื่อ ข้อความล้มหาย", p.screen().includes("สมชาย") && p.error() === null && !p.screen().includes(NOT_FOUND), p.screen());
  p.type("สมชx");
  p.calls[2]!.resolve({ ok: true, results: [] }); await tick();
  chk("PPG-3.6", "มีสิทธิ์แต่ไม่พบ: ขึ้น “ไม่พบ…” หลังได้คำตอบ", p.screen().includes(NOT_FOUND) && p.error() === null && !p.screen().includes("สมชาย"), p.screen());
  p.type("สมชxy");
  chk("PPG-3.7", "ไม่พบแล้วพิมพ์ต่อ: ระหว่างรอคำค้นใหม่ไม่ขึ้น “ไม่พบ…”", !p.screen().includes(NOT_FOUND), p.screen());
}
{
  const p = mount(); p.type("สม"); p.type("ส"); p.calls[0]!.resolve({ ok: true, results: [{ id: "1", name: "สมชาย" }] }); await tick();
  chk("PPG-3.8", "ลบคำค้นระหว่างรอ: ผลเก่าไม่โผล่", !p.screen().includes("สมชาย"), p.screen());
  p.type("กก"); p.type("กกก"); p.calls[2]!.resolve({ ok: true, results: [{ id: "2", name: "ผลใหม่" }] }); await tick(); p.calls[1]!.reject(new Error("late")); await tick();
  chk("PPG-3.9", "คำตอบเก่าที่มาช้าไม่ทับผลใหม่", p.screen().includes("ผลใหม่") && p.error() === null, p.screen());
}
// ข้อความล้มของตัวค้น: เรียกฟังก์ชันจริง
const { partySearchFailure } = (await import("@/lib/modules/kanban/links" as string)) as { partySearchFailure?: (e: unknown) => string };
const { KanbanForbiddenError, KanbanNotFoundError } = (await import("@/lib/modules/kanban/access" as string)) as Record<string, new (m: string) => Error>;
const { ForbiddenError } = (await import("@/lib/core/rbac" as string)) as { ForbiddenError: new (q: { module: string; action: string }) => Error };
const said = (e: unknown) => partySearchFailure?.(e);
const raws: unknown[] = [new Error('relation "x" does not exist'), new TypeError("fetch failed"), new KanbanNotFoundError!("ดิบ"), Object.assign(new Error("ดิบ"), { name: "KanbanForbiddenError" }), "ข้อความดิบ", { message: "ดิบ" }, null, undefined];
chk("PPG-3.10", "ความผิดพลาดอื่นทุกแบบ (รวมข้อความดิบของฐานข้อมูล) = ข้อความกลาง", raws.every((e) => said(e) === "ค้นหาไม่สำเร็จ ลองอีกครั้ง"), raws.map(said));
chk("PPG-3.11", "ไม่มีสิทธิ์ดูผู้ติดต่อ = ข้อความสิทธิ์นั้น · ไม่มีสิทธิ์แก้การ์ด = ข้อความคนอ่าน ไม่มีชื่อคีย์", said(new KanbanForbiddenError!(DENY)) === DENY && said(new ForbiddenError({ module: "kanban", action: "kanban.card.update" })) === "คุณไม่มีสิทธิ์แก้ไขการ์ด — ขอสิทธิ์จากเจ้าของร้าน", said(new ForbiddenError({ module: "kanban", action: "kanban.card.update" })));
// action ผูก session เรียกตรงไม่ได้ ⇒ อ่านซอร์ส: ตรวจสิทธิ์อยู่ใน try และ message ออกได้แค่ทางฟังก์ชันนี้ (นอกจาก "ข้อมูลไม่ครบ")
const act = code("src/lib/modules/kanban/actions.ts").split("export async function searchPartyForLinkAction")[1]?.split("\n}\n")[0] ?? "";
const messages = [...act.split("requireTenant()")[1]?.matchAll(/message:\s*([^}]+?)\s*\}/g) ?? []].map((m) => m[1]);
chk("PPG-3.12", "action ตรวจสิทธิ์แก้การ์ดใน try และส่งข้อความล้มผ่าน partySearchFailure ทางเดียว", /try\s*\{\s*assertKanbanCan\(/.test(act) && JSON.stringify(messages) === JSON.stringify(['"ข้อมูลไม่ครบ"', "partySearchFailure(e)"]), messages);

console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.filter((c) => c.ok).length, findings: cks.filter((c) => !c.ok).map((c) => ({ id: c.id, severity: c.sev })) })}`);
process.exit(cks.every((c) => c.ok) ? 0 : 1);
