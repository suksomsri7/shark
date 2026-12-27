// ข้อสอบตรรกะของใบ K7f: แก้/ลบความเห็น · แนบ/ลบไฟล์ — `useCard` จริงด้วย React จริง วิ่งกับประตูแอป/คำสั่ง/บริการตัวจริงบนฐานในหน่วยความจำ (kanban-shelf-server.mjs)
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7f-logic.mjs   → รุ่น production (worktree นี้)
//   รุ่นถัดไป: SERVER_ROOT=/root/projects/shark-native-kanban TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json · K5_SRC=<สำเนาที่ใส่บั๊กจงใจ> (ต้องแดง)
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { memoryDb, shelfSeed, shelfServer, useDb } from "./kanban-shelf-server.mjs";
import { reactHost, settle } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SERVER = resolve(process.env.SERVER_ROOT ?? ROOT);
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const MOBILE = join(HERE, "..");
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
Object.assign(process.env, { SHARK_BUNNY_ZONE: "test", SHARK_BUNNY_KEY: "test", SHARK_BUNNY_CDN: "https://shark-in-th.b-cdn.net" }); // ค่าทดสอบ — การ PUT ถูกดักข้างล่าง ไม่ออกเน็ต
const S = await shelfServer(SERVER);
const server = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { ALLOWED_UPLOAD_TYPES } = await server("storage/service.ts");
const { KANBAN_LIMITS } = await server("modules/kanban/limits.ts");
const { bytesMatchDeclaredType } = await server("modules/kanban/attachments.ts");
const NEXT = !!S.ops.find((o) => o.id === "boards.archivedList");
globalThis.__api = { items: [{ code: "KANBAN", href: "/app/sys/s1", label: "บอร์ดงาน" }] };
globalThis.__me = { user: { id: "u3", name: "ปุ๊ก" }, tenants: [] };
const H = await reactHost({ build, src: SRC, mobile: MOBILE, files: ["useCard", "cardStore", "files", "richtext", "drafts", "gate", "bus", "bar", "strings", "wire", "filePick", "photoBytes"].filter((f) => existsSync(join(SRC, `${f}.ts`))), auth: "export const useAuth = () => globalThis.__me;" });
const F = H.M;

// ───────── ไฟล์ในเครื่อง (ตัวแทนของ XMLHttpRequest/FileReader) ─────────
const disk = new Map();
let reads = 0;
const bytes = (...p) => new Uint8Array(Buffer.concat(p.map((x) => (typeof x === "string" ? Buffer.from(x, "latin1") : Buffer.from(x)))));
const be32 = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const chunk = (type, d = []) => bytes(be32(d.length), type, d, [0, 0, 0, 0]);
/** โครง PNG ครบ ยาว n ไบต์ (เนื้อภาพเป็นศูนย์) */
const PNG = (n = 100) => bytes([0x89], "PNG\r\n\x1a\n", chunk("IHDR", new Uint8Array(13)), chunk("IDAT", new Uint8Array(Math.max(0, n - 57))), chunk("IEND"));
const PDF = (n = 40) => { const b = new Uint8Array(n); b.set([0x25, 0x50, 0x44, 0x46]); return b; };
globalThis.XMLHttpRequest = class { open(_, u) { this.u = u; } send() { reads++; setTimeout(() => { const b = disk.get(this.u); if (!b) return this.onerror(); this.response = new Blob([b]); this.onload(); }, 0); } };
globalThis.FileReader = class { readAsDataURL(b) { void b.arrayBuffer().then((x) => { this.result = `data:application/octet-stream;base64,${Buffer.from(x).toString("base64")}`; this.onload(); }); } };
const pick = (name, type = "image/png", bytes = PNG(), size = bytes.length) => { const uri = `file:///cache/${name}`; disk.set(uri, bytes); return { uri, name, type, size }; };

// ───────── ประตู ─────────
const net = { asked: [], cut: null, hold: null, puts: 0, urls: [] };
let db;
globalThis.fetch = async (url, o = {}) => {
  if (String(url).startsWith("https://sg.storage.bunnycdn.com/")) { net.puts++; return { ok: true, status: 201 }; }
  const u = new URL(url);
  if (u.host !== "x") throw new Error(`ออกเน็ต: ${url}`);
  net.urls.push(String(url));
  const q = { method: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"], sys: o.headers["X-Shark-System"] };
  net.asked.push(q);
  const how = net.cut?.(q);
  if (how === "off") throw new TypeError("fetch failed");
  let a;
  if (how && how !== "lost") a = { status: how.status, json: how.json === undefined ? { error: how.error } : how.json };
  else a = await S.call(q);
  if (net.hold) await net.hold(q);
  if (how === "lost") throw new TypeError("fetch failed");
  return { ok: a.status < 400, status: a.status, headers: new Headers(), json: async () => { if (a.json === null) throw new Error("ไม่ใช่ JSON"); return a.json; } };
};
const E500 = { status: 500, error: { code: "internal", message_th: "ระบบขัดข้อง ลองใหม่", message_en: "Something went wrong" } };
const E403 = (code = "scope_missing") => ({ status: 403, error: { code, message_th: "ยังไม่มีสิทธิ์", message_en: "No permission" } });
const NOOP = { status: 404, error: { code: "not_found", message_th: "ไม่พบปลายทางนี้", message_en: "No operation matches this path." } };
const gate = (match) => { let go; const p = new Promise((ok) => (go = ok)); net.hold = async (q) => { if (match(q)) await p; }; return async () => { net.hold = null; go(); await settle(60); }; };
const isWrite = (q) => q.method !== "GET";
const writes = () => net.asked.filter(isWrite).map((q) => `${q.method} ${q.path}`);

// ───────── ข้อมูล ─────────
const at = (s) => new Date(`${s}+07:00`);
/** u6 = ผู้ดู (เคยเป็นผู้แก้ไข มีความเห็นค้าง) · u7 = ผู้แก้ไขที่ไม่มีสิทธิ์ความเห็น/แนบ/แก้การ์ด · การ์ด m1 บนบอร์ด b2 = ใบสะท้อนของ k1 */
function seed() {
  const s = shelfSeed();
  const staff = s.membership.find((m) => m.userId === "u3").permissions;
  for (const [id, name, perms, role] of [["u6", "นิด", staff, "VIEWER"], ["u7", "เอก", { "kanban.board.read": true }, "EDITOR"]]) {
    s.user.push({ id, name, email: `${id}@example.com` });
    s.membership.push({ id: `m-${id}`, tenantId: "t", userId: id, role: "STAFF", unitAccess: ["*"], permissions: perms, acceptedAt: at("2026-01-01T00:00:00"), user: { id } });
    s.kanbanBoardMember.push({ id: `b1${id}`, boardId: "b1", userId: id, role, tenantId: "t", createdAt: at("2026-01-01T09:00:00") });
  }
  s.membership.forEach((m) => (m.acceptedAt ??= at("2026-01-01T00:00:00")));
  s.kanbanBoardMember.push({ id: "b2u3", boardId: "b2", userId: "u3", role: "EDITOR", tenantId: "t", createdAt: at("2026-01-01T09:00:00") });
  s.kanbanCard.push({ ...s.kanbanCard[0], id: "m1", cardNo: 9, boardId: "b2", columnId: "c4", mirrorOfId: "k1", position: "a9", sortOrder: 9 });
  const say = (id, authorUserId, body, o = {}) => ({ id, tenantId: "t", cardId: "k1", authorUserId, body, mentions: [], aiGenerated: false, automationRuleId: null, editedAt: null, deletedAt: null, createdAt: at(`2026-12-24T09:0${id.slice(1)}:00`), ...o });
  s.kanbanComment = [say("c1", "u3", "ถังเปล่ามี 14 ใบ @[สมชาย](u2) ช่วยเช็กด้วย"), say("c2", "u2", "ได้ครับ"), say("c3", "u3", "สรุปงานให้แล้ว", { aiGenerated: true }), say("c4", "u3", "การ์ดเลยกำหนด", { automationRuleId: "r1" }), say("c5", "u6", "รับทราบ"), say("c6", "u7", "โอเค")];
  const file = (id, name, contentType, uploadedById) => ({ id, tenantId: "t", cardId: "k1", fileId: `a-${id}`, name, contentType, bytes: 1_258_291, uploadedById, deletedAt: null, createdAt: at("2026-12-24T08:00:00") });
  s.kanbanAttachment = [file("f1", "ถังที่ต้องเติม.jpg", "image/jpeg", "u1"), file("f2", "ใบตรวจแรงดัน.pdf", "application/pdf", "u3"), file("f3", "ไม่รู้ใคร.txt", "text/plain", null)];
  s.fileAsset = s.kanbanAttachment.map((a) => ({ id: a.fileId, tenantId: "t", cdnUrl: `https://shark-in-th.b-cdn.net/t/t/attachment/${a.id}.bin` }));
  return s;
}

// ───────── ตัวช่วย ─────────
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (got, want, what) => { const a = canon(got), b = canon(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
const has = (s, part, what) => { if (!String(s ?? "").includes(part)) throw new Error(`${what}: "${s}" ไม่มี "${part}"`); };
const results = [], open = [];
let turn = 0;
/** ข้อความที่พิมพ์ค้างจำต่อ "คน:ร้าน/การ์ด" ⇒ ข้อสอบแต่ละข้อใช้คนละร้าน (เซิร์ฟเวอร์จำลองใช้ร้าน t เสมอ) */
let shop = "t0";
async function test(name, fn, when = true) {
  if (!when) return;
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  let t;
  shop = `t${++turn}`; reads = 0;
  db = memoryDb(seed()); useDb(db); globalThis.__who = "u3"; globalThis.__me = { user: { id: "u3", name: "ปุ๊ก" }, tenants: [] };
  Object.assign(net, { asked: [], cut: null, hold: null, puts: 0, urls: [] }); F.resetGate();
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), 20000); })]);
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false }); console.log(`FAIL  ${name} — ${e.message}`); if (process.env.DEBUG7) console.log(e.stack); } finally { clearTimeout(t); net.hold = null; for (const s of open.splice(0)) await s.unmount(); }
}
const as = (who, name = who) => { globalThis.__who = who; globalThis.__me = { user: { id: who, name }, tenants: [] }; };
async function card(cardId = "k1", cap = 200) {
  const r = await H.mount(F.useCard, { cardId, sys: "s1", tenantId: shop }, cap); open.push(r); await settle(60);
  if (r.error) throw r.error; if (!r.value.data) throw new Error(`เปิดการ์ดไม่ได้: ${r.value.error?.text}`);
  return { r, get v() { return r.value; }, get d() { return r.value.data; }, get c() { return r.value.data.card.comments; }, get f() { return r.value.data.card.files; }, one: (id) => r.value.data.card.comments.find((x) => x.id === id), unmount: () => { open.splice(open.indexOf(r), 1); return r.unmount(); } };
}
/** รอจนไม่มีไฟล์กำลังส่ง (ไฟล์ใหญ่บนเครื่องที่งานแน่นใช้เวลาไม่แน่นอน) */
const idle = async (k) => { await settle(30); for (let i = 0; i < 300 && k.d.uploads.some((u) => u.busy); i++) await settle(30); await settle(30); };
const inDb = (id) => db.T.kanbanComment.find((x) => x.id === id);
const fileDb = (id) => db.T.kanbanAttachment.find((x) => x.id === id);

// ───────── สัญญา ─────────
await test("สัญญา: 5 คำสั่งเปิดในประตูแอปทั้งสองรุ่น · ไม่มีคำสั่งกู้ความเห็น/ไฟล์ (⇒ ต้องถามก่อนลบ) · ชนิดที่แอปยอมส่ง = ชนิดที่เซิร์ฟเวอร์รับจริงพอดี · เพดานแอปไม่เกินเซิร์ฟเวอร์", async () => {
  for (const id of ["comments.update", "comments.delete", "attachments.create", "attachments.delete", "attachments.list"]) if (!S.access.open[id]) throw new Error(`${id} ปิด`);
  eq(S.ops.filter((o) => /^(comments|attachments)\.(restore|undo|undelete)/.test(o.id)).map((o) => o.id), [], "คำสั่งกู้");
  const HEAD = { "image/webp": "RIFF0000WEBP", "image/gif": "GIF89a", "image/heic": "0000ftypheic", "image/heif": "0000ftypmif1", "audio/wav": "RIFF0000WAVE", "audio/x-wav": "RIFF0000WAVE", "audio/ogg": "OggS", "audio/mp4": "0000ftyp", "audio/x-m4a": "0000ftyp", "audio/mpeg": "ID3", "audio/aac": "ADIF", "application/pdf": "%PDF", "text/plain": "x" };
  const RAW = { "image/png": PNG(), "image/jpeg": [0xff, 0xd8, 0xff], "application/msword": [0xd0, 0xcf, 0x11, 0xe0], "audio/webm": [0x1a, 0x45, 0xdf, 0xa3] };
  const real = Object.keys(ALLOWED_UPLOAD_TYPES).filter((t) => bytesMatchDeclaredType(t, RAW[t] ? new Uint8Array(RAW[t]) : HEAD[t] ? new Uint8Array(Buffer.from(HEAD[t])) : new Uint8Array([0x50, 0x4b, 3, 4])));
  const mine = real.filter((t) => !/hei[cf]$/.test(t)); eq(Object.keys(F.FILE_TYPES).sort(), mine.sort(), "ชนิด (ไม่มี HEIC โดยตั้งใจ)"); for (const t of mine) eq(F.FILE_TYPES[t], ALLOWED_UPLOAD_TYPES[t], `นามสกุล ${t}`);
  eq([F.FILES_PER_CARD, F.FILE_MAX_BYTES <= KANBAN_LIMITS.attachmentMaxBytes], [KANBAN_LIMITS.attachmentsPerCard, true], "เพดาน");
  if (Math.ceil(F.FILE_MAX_BYTES / 3) * 4 + 1000 > 4.5 * 1024 * 1024) throw new Error("คำขอเกินเพดานของโฮสต์");
});
await test("ชนิด/ชื่อ/ขนาดของไฟล์ที่เลือก: เครื่องไม่บอก = ดูนามสกุล · บอกชัดว่าเป็นอย่างอื่น = เชื่อเครื่อง · รูปที่แปลงแล้วได้นามสกุลใหม่ · ชื่อยาวถูกตัดแต่คงนามสกุล", async () => {
  eq([["image/jpg", "a.jpg"], ["", "ใบเสร็จ.PDF"], ["application/octet-stream", "a.xlsx"], ["application/zip", "a.docx"], ["application/x-msdownload", "a.png"], ["video/mp4", "a.mp4"], ["text/csv", "a.csv"], [undefined, "ไม่มีนามสกุล"], ["image/svg+xml", "a.svg"], ["audio/x-wav; codecs=1", "a.wav"], ["audio/mp4a-latm", "a.m4a"]].map(([m, n]) => F.typeOf(m, n)), ["image/jpeg", "application/pdf", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/x-msdownload", "video/mp4", "text/csv", "", "image/svg+xml", "audio/x-wav", "audio/mp4"], "ชนิด");
  eq([F.nameOf("IMG_1.HEIC", "image/jpeg", "x"), F.nameOf(null, "image/jpeg", "รูปถ่าย 27-12 14.05.jpg"), F.nameOf("a.jpeg", "image/jpeg", "x"), F.nameOf("  ", "application/pdf", "ไฟล์")], ["IMG_1.jpg", "รูปถ่าย 27-12 14.05.jpg", "a.jpeg", "ไฟล์.pdf"], "ชื่อ");
  const long = F.nameOf(`${"ก".repeat(300)}.pdf`, "application/pdf", "x"); eq([long.length, long.endsWith(".pdf")], [200, true], "ยาว");
  eq([F.sizeText(10), F.sizeText(1_258_291), F.sizeText(3 * 1024 * 1024)], ["1 KB", "1.2 MB", "3 MB"], "ขนาด");
});
await test("ที่อยู่ไฟล์: เปิด/โหลดได้เฉพาะ https ของเรา · โดเมนหลอก ผู้ใช้ปน พอร์ต สคริปต์ = ไม่", async () => {
  for (const u of ["https://shark-in-th.b-cdn.net/t/a.png", "https://shark.in.th/x", "https://app.shark.in.th/x", "https://lekha.plus/a?b=1"]) if (!F.ourFile(u)) throw new Error(`ควรเปิดได้ ${u}`);
  for (const u of ["http://shark.in.th/x", "https://shark.in.th.evil.com/x", "https://evilshark.in.th/x", "https://evil.shark-in-th.b-cdn.net/x", "https://other.b-cdn.net/x", "https://shark.in.th@evil.com/x", "https://shark.in.th:8443/x", "https://evil.com/https://shark.in.th/", "https://evil.com\\@shark.in.th/x", "javascript:alert(1)", "private://t/a", "", null, undefined, "https://shark.in.th/a b"]) if (F.ourFile(u)) throw new Error(`ห้ามเปิด ${u}`);
});
await test("ช่องแก้: เห็น @ชื่อ ไม่เห็นรหัสคน · ส่งกลับเป็นการเรียกคนเดิม · ลบชื่อ = ไม่เรียก · ชื่อที่เป็นส่วนหนึ่งของอีกชื่อไม่สลับกัน · ไม่ได้แก้ = ข้อความเดิมทุกตัว", async () => {
  const b = "@[สม](u9) กับ @[สมชาย](u2) ช่วยดู (ด่วน) @[A.B (x)](u8)"; const e = F.commentToEdit(b);
  eq(e, "@สม กับ @สมชาย ช่วยดู (ด่วน) @A.B (x)", "ช่อง"); eq(F.commentFromEdit(e, b), b, "ไปกลับ");
  eq(F.commentFromEdit("@สมชาย พอแล้ว", b), "@[สมชาย](u2) พอแล้ว", "ลบคน"); eq(F.commentFromEdit("ไม่มีใคร @ใครสักคน", "เดิม"), "ไม่มีใคร @ใครสักคน", "ไม่มีคนเดิม");
});

// ───────── สิทธิ์ × ปุ่ม ─────────
/** ที่เซิร์ฟเวอร์ยอมจริง ถามบนฐานใหม่ทุกครั้ง */
async function real(who, q) { const keep = db; const d = memoryDb(seed()); useDb(d); const w = globalThis.__who; globalThis.__who = who; const a = await S.call({ key: `k${Math.random()}`, ...q }); globalThis.__who = w; useDb(keep); return a.status < 400; }
for (const who of ["u1", "u2", "u3", "u4", "u6", "u7"]) await test(`ตารางสิทธิ์ ${who}: ทุกปุ่มที่แสดง เซิร์ฟเวอร์ยอมจริง · ที่ยอมแต่ไม่แสดง มีเฉพาะที่ตั้งใจ (แก้ข้อความของผู้ช่วย/กฎ)`, async () => {
  as(who); let k = await card(); const wrong = [];
  // รุ่น production ไม่บอกสิทธิ์มากับการ์ด: คนที่ไม่มีสิทธิ์เห็นปุ่มจนกว่าจะถูกปฏิเสธครั้งแรก (แล้วซ่อน — ข้อถัดไป)
  const blind = !NEXT && who === "u7";
  for (const x of k.c) {
    const [e, d] = [await real(who, { method: "PATCH", path: `/comments/${x.id}`, body: { body: "แก้แล้ว" } }), await real(who, { method: "DELETE", path: `/comments/${x.id}` })];
    const own = x.by === "person" || !e;
    if (!blind && ((x.may.edit && !e) || (!x.may.edit && e && own))) wrong.push(`แก้ ${x.id} จอ ${x.may.edit} เซิร์ฟเวอร์ ${e}`);
    if (!blind && x.may.drop !== d) wrong.push(`ลบ ${x.id} จอ ${x.may.drop} เซิร์ฟเวอร์ ${d}`);
  }
  const up = await real(who, { method: "POST", path: "/cards/k1/attachments", body: { filename: "a.png", contentType: "image/png", dataBase64: Buffer.from(PNG()).toString("base64") } }), gone = await real(who, { method: "DELETE", path: "/attachments/f1" });
  if (!blind) eq([k.d.can.attach, k.d.can.dropFile], [up, gone], "ไฟล์");
  eq(wrong, [], "ความเห็น");
  const want = { u1: [[], ["c1", "c2", "c3", "c4", "c5", "c6"]], u2: [["c2"], ["c1", "c2", "c3", "c4", "c5", "c6"]], u3: [["c1"], ["c1", "c3", "c4"]], u4: [[], ["c1", "c2", "c3", "c4", "c5", "c6"]], u6: [[], ["c5"]], u7: blind ? [["c6"], ["c6"]] : [[], []] }[who];
  eq([k.c.filter((x) => x.may.edit).map((x) => x.id), k.c.filter((x) => x.may.drop).map((x) => x.id)], want, "ตาราง");
});
await test("การ์ดสะท้อน: ไม่มีปุ่มแก้/ลบความเห็นและลบไฟล์ (เซิร์ฟเวอร์ตรวจที่บอร์ดต้นฉบับซึ่งคำตอบไม่บอก) · แนบไฟล์ผ่านใบสะท้อนได้ · ชื่อแสดงตามที่ส่งมา", async () => {
  const k = await card("m1"); eq([k.c.length, k.c.some((x) => x.may.edit || x.may.drop), k.d.can.dropFile], [6, false, false], "ปุ่ม");
  k.v.dropComment("c1"); k.d && k.v.store.dropFile("f1"); await settle(60); eq(writes(), [], "สั่งตรง ๆ ก็ไม่ส่ง");
  k.v.attach([pick("m.png")]); await settle(80); eq([k.f.length, fileDb(k.f.at(-1).id).cardId], [4, "k1"], "ลงที่ต้นฉบับ");
});
await test("สิ่งที่แสดงต่อไฟล์: ขนาด คน เวลา ปก · ไม่รู้คนแนบ = ไม่มีชื่อ (ไม่ใช่ขีด) · แก้ไขแล้ว มาจาก editedAt ของเซิร์ฟเวอร์", async () => {
  db.T.kanbanCard.find((c) => c.id === "k1").coverFileId = "a-f1"; inDb("c2").editedAt = at("2026-12-24T10:00:00"); db.T.user.find((u) => u.id === "u1").name = null;
  const k = await card(); eq(k.f.map((f) => [f.id, f.bytes, f.by, f.cover, f.image]), [["f1", 1258291, "พนักงานที่ยังไม่ตั้งชื่อ", true, true], ["f2", 1258291, "ปุ๊ก", false, false], ["f3", 1258291, "", false, false]].map((x) => (NEXT && x[0] === "f1" ? [x[0], x[1], k.f[0].by, x[3], x[4]] : x)), "ไฟล์");
  if (JSON.stringify(k.d).includes("@example.com")) throw new Error("อีเมลหลุด"); has(k.f[0].by, "ยังไม่ตั้งชื่อ", "คำแทน"); eq([!!k.one("c2").edited, !!k.one("c1").edited], [true, false], "แก้ไขแล้ว");
});

// ───────── แก้ความเห็น ─────────
const startEdit = async (k, id, text) => { k.v.editComment(id); await settle(); if (text !== undefined) k.v.setComment(text); };
await test("แก้: ช่องพิมพ์เดิมถือข้อความของข้อนั้น · ร่างที่พิมพ์ค้างไม่หาย · ขึ้นจอทันที ปุ่มหายระหว่างรอ · สำเร็จ = ข้อความเซิร์ฟเวอร์ + แก้ไขแล้ว · คนที่ถูกเรียกยังถูกเรียก", async () => {
  const k = await card(); k.v.setComment("ร่างใหม่"); await startEdit(k, "c1"); eq([k.v.editing, k.v.comment()], ["c1", "ถังเปล่ามี 14 ใบ @สมชาย ช่วยเช็กด้วย"], "เริ่ม");
  k.v.setComment("ถังเปล่ามี 15 ใบ @สมชาย ช่วยเช็กด้วย  "); const go = gate(isWrite); void k.v.send(); await settle();
  eq([k.one("c1").body, k.one("c1").busy, k.one("c1").may, k.v.editing, k.v.comment()], ["ถังเปล่ามี 15 ใบ @[สมชาย](u2) ช่วยเช็กด้วย", true, { edit: false, drop: false }, null, "ร่างใหม่"], "ระหว่างรอ");
  k.v.editComment("c1"); k.v.dropComment("c1"); await settle(); eq([k.v.editing, writes().length], [null, 1], "ระหว่างรอทำซ้ำไม่ได้"); await go();
  eq([writes(), net.asked.find(isWrite).body, inDb("c1").body, k.one("c1").busy ?? null, k.one("c1").edited, k.one("c1").may.edit], [["PATCH /comments/c1"], { body: "ถังเปล่ามี 15 ใบ @[สมชาย](u2) ช่วยเช็กด้วย" }, "ถังเปล่ามี 15 ใบ @[สมชาย](u2) ช่วยเช็กด้วย", null, true, true], "สำเร็จ"); eq(inDb("c1").mentions, ["u2"], "คนที่ถูกเรียก");
});
await test("แก้: ไม่เปลี่ยน = ไม่ส่ง · ว่าง = ไม่ส่งและยังอยู่ในโหมดแก้ · ยกเลิก = ร่างเดิมกลับมา · กดส่งรัว = คำสั่งเดียว", async () => {
  const k = await card(); k.v.setComment("ร่าง"); await startEdit(k, "c1"); void k.v.send(); await settle(); eq([writes(), k.v.editing, k.v.comment()], [[], null, "ร่าง"], "ไม่เปลี่ยน");
  await startEdit(k, "c1", "   "); void k.v.send(); await settle(); eq([writes(), k.v.editing], [[], "c1"], "ว่าง"); k.v.cancelEdit(); await settle(); eq([k.v.editing, k.v.comment()], [null, "ร่าง"], "ยกเลิก");
  k.v.setComment(""); await startEdit(k, "c1", "ใหม่"); void k.v.send(); void k.v.send(); void k.v.send(); await settle(60); eq([writes(), inDb("c1").body], [["PATCH /comments/c1"], "ใหม่"], "รัว");
});
await test("แก้ล้ม (500): ข้อความบนจอกลับเป็นของเดิม · กลับเข้าโหมดแก้พร้อมที่พิมพ์ · แถบบอกเหตุ · ส่งใหม่ = คีย์ใหม่ (เซิร์ฟเวอร์จำผลล้ม)", async () => {
  const k = await card(); await startEdit(k, "c1", "แก้รอบแรก"); net.cut = (q) => (isWrite(q) ? E500 : null); void k.v.send(); await settle(80);
  has(k.one("c1").body, "14 ใบ", "เดิม"); eq([k.v.editing, k.v.comment(), k.v.bar.bad, k.one("c1").edited ?? null], ["c1", "แก้รอบแรก", true, null], "โหมดแก้"); has(k.v.bar.text, "ระบบขัดข้อง", "แถบ");
  net.cut = null; void k.v.send(); await settle(80); const keys = net.asked.filter(isWrite).map((q) => q.key); eq([keys.length, keys[0] === keys[1], inDb("c1").body, k.v.editing], [2, false, "แก้รอบแรก", null], "ครั้งสอง");
});
await test("แก้แล้วคำตอบหาย: ส่งซ้ำคีย์เดิม · ยังไม่รู้ผล = ส่งใหม่ด้วยคีย์เดิม · แต่ถ้าพิมพ์เปลี่ยน = คีย์ใหม่ (คีย์เดิมคนละเนื้อ เซิร์ฟเวอร์ปฏิเสธ)", async () => {
  const k = await card(); await startEdit(k, "c1", "A"); net.cut = (q) => (isWrite(q) ? "off" : null); void k.v.send(); await settle(80); eq([k.v.editing, k.v.comment()], ["c1", "A"], "ล้ม"); net.cut = null; void k.v.send(); await settle(80);
  let ks = net.asked.filter(isWrite).map((q) => q.key); eq([ks.length, new Set(ks).size, inDb("c1").body], [3, 1, "A"], "คีย์เดิม");
  await startEdit(k, "c1", "B"); net.cut = (q) => (isWrite(q) ? "lost" : null); void k.v.send(); await settle(80); net.cut = null; k.v.setComment("C"); void k.v.send(); await settle(80); ks = net.asked.filter(isWrite).map((q) => q.key).slice(3); eq([ks.length, ks[0] === ks[1], ks[1] === ks[2], inDb("c1").body], [3, true, false, "C"], "เปลี่ยนข้อความ");
});
await test("แก้ข้อหนึ่งล้มขณะเริ่มแก้อีกข้อ: ไม่ทับกัน · ข้อความของข้อแรกพักไว้ มีป้ายบอก และเปิดแก้ต่อได้", async () => {
  db.T.kanbanComment.push({ ...inDb("c1"), id: "c7", body: "ข้อสอง", createdAt: at("2026-12-24T09:20:00") }); const k = await card(); await startEdit(k, "c1", "แก้หนึ่ง"); const go = gate(isWrite); net.cut = (q) => (isWrite(q) ? E500 : null); void k.v.send(); await settle(); await startEdit(k, "c7", "แก้สอง"); await go();
  eq([k.v.editing, k.v.comment(), k.v.keptEdit("c1"), k.v.keptEdit("c7")], ["c7", "แก้สอง", true, false], "พัก"); await startEdit(k, "c1"); eq([k.v.comment(), k.v.keptEdit("c7")], ["แก้หนึ่ง", true], "กลับไปแก้");
});
await test("แก้ข้อที่มีคนลบไปแล้ว (404): แถวหายจากจอ ข้อความสั้น ข้อความที่พิมพ์ย้ายไปช่องเขียน ไม่ต่อท้ายด้วยข้อผิดพลาดอื่น", async () => {
  const k = await card(); await startEdit(k, "c1", "แก้ช้าไป"); inDb("c1").deletedAt = new Date(); void k.v.send(); await settle(80);
  eq([k.one("c1") ?? null, k.v.editing, k.v.comment()], [null, null, "แก้ช้าไป"], "จอ"); has(k.v.bar.text, "ถูกลบไปแล้ว", "แถบ");
  // รู้ก่อนส่งแล้วว่าหาย (โหลดใหม่มาแล้ว)
  await startEdit(k, "c3"); db.T.kanbanComment.push({ ...inDb("c1"), id: "c8", deletedAt: null }); await k.v.reload(); await settle(); await startEdit(k, "c8", "อีกที"); inDb("c8").deletedAt = new Date(); await k.v.reload(); await settle(); const n = writes().length; void k.v.send(); await settle(60); eq([writes().length, k.v.editing], [n, null], "ไม่ส่ง"); has(k.v.comment(), "อีกที", "ข้อความ");
});
await test("ผลโหลดเก่าที่อ่านก่อนแก้ ไม่ทับข้อความใหม่", async () => {
  const k = await card(); const go = gate((q) => q.method === "GET" && q.path === "/cards/k1"); void k.v.reload(); await settle(); await startEdit(k, "c1", "ใหม่กว่า"); net.hold = net.hold; void k.v.send(); await settle(60); await go(); await settle(80); eq([k.one("c1").body, inDb("c1").body], ["ใหม่กว่า", "ใหม่กว่า"], "ข้อความ");
});

// ───────── ลบความเห็น ─────────
await test("ลบ: หายทันที ส่งครั้งเดียวแม้กดรัว · สำเร็จมีแถบที่ไม่มีปุ่มย้อนกลับ · เซิร์ฟเวอร์ลบจริง", async () => {
  const k = await card(); const go = gate(isWrite); k.v.dropComment("c1"); k.v.dropComment("c1"); await settle(); eq([k.one("c1") ?? null, k.v.bar, writes()], [null, null, ["DELETE /comments/c1"]], "ระหว่างรอไม่บอกว่าลบแล้ว"); await go();
  eq([k.v.bar.text, k.v.bar.undo ?? null, F.barButtons(k.v.bar, true), !!inDb("c1").deletedAt, writes().length], ["ลบความเห็นแล้ว", null, { act: null, close: true }, true, 1], "แถบ");
});
await test("ลบล้ม: แถวกลับมาที่เดิม แถบบอกเหตุ · ลบอีกครั้งได้ (คีย์ใหม่) · ลบข้อที่คนอื่นลบไปแล้วจริง ๆ = เซิร์ฟเวอร์ตอบสำเร็จ · 404 = เอาออกเงียบ ๆ พร้อมข้อความสั้น", async () => {
  const k = await card(); const order = k.c.map((x) => x.id); net.cut = (q) => (isWrite(q) ? E500 : null); k.v.dropComment("c1"); await settle(80); eq([k.c.map((x) => x.id), k.v.bar.bad], [order, true], "กลับ"); net.cut = null; k.v.dropComment("c1"); await settle(80); eq(k.one("c1") ?? null, null, "ครั้งสอง");
  inDb("c3").deletedAt = new Date(); k.v.dropComment("c3"); await settle(80); eq([k.one("c3") ?? null, !!k.v.bar.bad], [null, false], "ลบซ้ำ");
  net.cut = (q) => (isWrite(q) ? { status: 404, error: { code: "not_found", message_th: "ไม่พบความเห็นนี้", message_en: "The requested resource was not found." } } : null); db.T.kanbanComment = db.T.kanbanComment.filter((x) => x.id !== "c4"); k.v.dropComment("c4"); await settle(80); eq([k.one("c4") ?? null, k.v.bar.text], [null, "ความเห็นนี้ถูกลบไปก่อนแล้ว"], "404");
});
await test("ถูกปฏิเสธรายข้อ (403 ไม่ใช่สิทธิ์รายข้อ): ปิดปุ่มของข้อนั้นข้อเดียว การ์ดยังแก้ได้ · ขาดสิทธิ์ความเห็น (scope_missing) = ปุ่มและช่องพิมพ์หายทุกข้อ", async () => {
  let k = await card(); net.cut = (q) => (isWrite(q) ? E403("forbidden") : null); k.v.dropComment("c1"); await settle(80); eq([k.one("c1").may, k.one("c3").may.drop, k.d.can.edit, k.d.can.comment], [{ edit: false, drop: false }, true, true, true], "รายข้อ");
  net.cut = (q) => (isWrite(q) ? E403() : null); k.v.dropComment("c3"); await settle(80); eq([k.c.some((x) => x.may.edit || x.may.drop), k.d.can.comment, k.d.can.edit], [false, false, true], "ทั้งกลุ่ม"); has(k.v.bar.text, "ยังไม่มีสิทธิ์", "แถบ");
});
await test("รุ่น production คนที่ไม่มีสิทธิ์ (u7): กดแล้วถูกปฏิเสธจริง → ปุ่มหาย ไม่พัง", async () => {
  as("u7"); const k = await card(); k.v.dropComment("c6"); await settle(80); eq([!!k.one("c6"), k.one("c6").may.drop, k.d.can.comment], [true, false, false], "จอ"); k.v.attach([pick("a.png")]); await settle(80); eq([k.d.can.attach, k.d.uploads.length, k.d.uploads[0]?.busy], [false, 1, false], "แนบ");
}, !NEXT);
await test("เซิร์ฟเวอร์ไม่มีคำสั่ง: ซ่อนทางนั้นทางเดียว แล้วบอก · ไม่ถือว่า 'ถูกลบไปแล้ว'", async () => {
  const k = await card(); net.cut = (q) => (isWrite(q) ? NOOP : null); k.v.dropComment("c1"); await settle(80); eq([!!k.one("c1"), k.one("c1").may], [true, { edit: true, drop: false }], "ลบ"); has(k.v.bar.text, "เปิดแบบเว็บ", "แถบ"); k.v.attach([pick("a.png")]); await settle(80); eq([k.d.can.attach, k.d.can.edit], [false, true], "แนบ");
});

// ───────── ไฟล์ ─────────
await test("แนบ: แถวกำลังอัปโหลดขึ้นทันที → แทนด้วยรายการจริงจากเซิร์ฟเวอร์ · เนื้อคำขอตรงสัญญา · ไม่ขวางการติ๊ก/ความเห็นระหว่างส่ง", async () => {
  const k = await card(); const go = gate((q) => q.path === "/cards/k1/attachments"); k.v.attach([pick("ใบเสร็จ.pdf", "application/pdf", PDF(2000))]); await settle(60);
  eq([k.d.uploads.map((u) => [u.file.name, u.busy]), k.f.length], [[["ใบเสร็จ.pdf", true]], 3], "กำลังส่ง"); k.v.setComment("ระหว่างนั้น"); void k.v.send(); await settle(60); eq([k.c.at(-1).body, k.c.at(-1).id.startsWith("tmp-"), k.d.uploads.length], ["ระหว่างนั้น", false, 1], "ความเห็นถึงเซิร์ฟเวอร์ก่อนไฟล์เสร็จ"); await go();
  const q = net.asked.find((x) => x.path === "/cards/k1/attachments"); eq([q.method, Object.keys(q.body).sort(), q.body.filename, q.body.contentType, Buffer.from(q.body.dataBase64, "base64").length, !!q.key], ["POST", ["contentType", "dataBase64", "filename"], "ใบเสร็จ.pdf", "application/pdf", 2000, true], "คำขอ");
  const f = k.f.at(-1); eq([k.d.uploads, k.f.length, f.name, f.bytes, f.by, fileDb(f.id).name, net.puts], [[], 4, "ใบเสร็จ.pdf", 2000, "ปุ๊ก", "ใบเสร็จ.pdf", 1], "จริง"); if (!F.ourFile(f.url)) throw new Error("ที่อยู่");
});
await test("ใหญ่เกิน · ชนิดไม่รับ · เกินจำนวน = ไม่ถึงเซิร์ฟเวอร์และไม่อ่านไฟล์ บอกเหตุเป็นภาษาคน · ไฟล์ที่ผ่านในชุดเดียวกันยังส่ง", async () => {
  const k = await card(); k.v.attach([pick("วิดีโอ.mp4", "video/mp4"), pick("ใหญ่.png", "image/png", PNG(), F.FILE_MAX_BYTES + 1), pick("ดี.png")]); await settle(80);
  eq([writes(), reads, k.f.length, k.d.uploads.length], [["POST /cards/k1/attachments"], 1, 4, 0], "ส่งเฉพาะที่ผ่าน"); has(k.v.bar.text, "วิดีโอ.mp4", "ชื่อ"); has(k.v.bar.text, "แนบได้เฉพาะรูป", "เหตุ"); has(k.v.bar.text, "อีก 1 ไฟล์", "จำนวน");
  k.v.attach([pick("ใหญ่.png", "image/png", PNG(), F.FILE_MAX_BYTES + 1)]); await settle(); has(k.v.bar.text, "3 MB", "ขนาด");
  for (let i = 0; i < 16; i++) db.T.kanbanAttachment.push({ ...fileDb("f1"), id: `z${i}` }); await k.v.reload(); await settle(); eq([k.f.length, k.v.store.room()], [20, 0], "เต็ม"); const n = writes().length; k.v.attach([pick("เกิน.png")]); await settle(60); eq(writes().length, n, "ไม่ส่ง"); has(k.v.bar.text, "20 ไฟล์", "เหตุ");
});
await test("เครื่องไม่บอกขนาด (0): ตรวจตอนอ่านจริง — ใหญ่เกิน/ว่าง ไม่ถูกส่ง แถวแดงบอกเหตุ ไม่มีลองอีกครั้ง · อ่านไฟล์ไม่ได้ = ลองใหม่ได้", async () => {
  const k = await card(); k.v.attach([pick("b.png", "image/png", PNG(F.FILE_MAX_BYTES + 1), 0), pick("e.txt", "text/plain", new Uint8Array(0), 0), { ...pick("g.png"), uri: "file:///หาย" }]); await idle(k);
  eq([writes(), k.d.uploads.map((u) => [u.busy, u.error.why, F.canRetry(u.error)])], [[], [[false, "big", false], [false, "empty", false], [false, "gone", true]]], "แถว"); eq(F.canRetry({ status: 413 }), false, "โฮสต์ตัด");
});
await test("อัปโหลดล้ม: แถวแดงอยู่ต่อ · ลองอีกครั้งใช้ไฟล์เดิม ไม่ต้องเลือกใหม่ · รู้ว่าล้ม = คีย์ใหม่ · ไม่รู้ผล = คีย์เดิม ไม่ได้ไฟล์ซ้ำ · กดรัวส่งครั้งเดียว · กากบาทเอาออก", async () => {
  const k = await card(); const one = pick("ลอง.png"); net.cut = (q) => (isWrite(q) ? E500 : null); k.v.attach([one]); await settle(80); const u = k.d.uploads[0]; eq([k.d.uploads.length, u.busy, u.file, k.f.length], [1, false, one, 3], "ล้ม"); has(k.v.bar.text, "ลอง.png", "แถบเมื่อไม่ได้อยู่จอไฟล์");
  net.cut = (q) => (isWrite(q) ? "lost" : null); k.v.store.retryFile(u.id); k.v.store.retryFile(u.id); await settle(120); const keys = () => net.asked.filter(isWrite).map((q) => q.key); eq([keys().length, keys()[0] === keys()[1], keys()[1] === keys()[2]], [3, false, true], "คีย์");
  net.cut = null; k.v.store.retryFile(u.id); await settle(120); eq([k.d.uploads, k.f.filter((f) => f.name === "ลอง.png").length, db.T.kanbanAttachment.filter((a) => a.name === "ลอง.png").length, keys().at(-1) === keys()[1]], [[], 1, 1, true], "ไฟล์เดียว");
  net.cut = (q) => (isWrite(q) ? { status: 413, json: null } : null); k.v.attach([pick("โฮสต์ตัด.png")]); await settle(80); eq(k.d.uploads[0].error.status, 413, "413"); k.v.store.forgetFile(k.d.uploads[0].id); await settle(); eq(k.d.uploads, [], "เอาออก");
});
await test("อยู่จอไฟล์แล้วล้ม = ไม่ขึ้นแถบซ้ำกับแถวแดง", async () => {
  const k = await card(); k.v.setPane("files"); await settle(); net.cut = (q) => (isWrite(q) ? E500 : null); k.v.attach([pick("a.png")]); await settle(80); eq([k.v.bar, k.d.uploads.length], [null, 1], "แถบ");
});
await test("ออกจากจอระหว่างอัปโหลด: ส่งต่อจนจบ ไม่พัง · กลับมาเปิดระหว่างนั้นเห็นแถวเดิม แล้วกลายเป็นไฟล์จริงบนจอใหม่ · ล้มหลังออก = จออื่นได้ยิน เปิดการ์ดแล้วลองใหม่ได้", async () => {
  let k = await card(); let go = gate((q) => q.path === "/cards/k1/attachments"); k.v.attach([pick("ออก.png")]); await settle(60); const renders = k.r.renders; await k.unmount(); k = await card(); eq(k.d.uploads.map((u) => [u.file.name, u.busy]), [["ออก.png", true]], "จอใหม่เห็น"); await go(); eq([k.d.uploads, k.f.at(-1).name, writes().length], [[], "ออก.png", 1], "สำเร็จบนจอใหม่"); void renders;
  const heard = []; const off = F.onLate(`u3:${shop}`, null, (l) => heard.push(...l)); go = gate((q) => q.path === "/cards/k1/attachments"); net.cut = (q) => (isWrite(q) ? E500 : null); k.v.attach([pick("ล้ม.png")]); await settle(60); await k.unmount(); await go(); off(); eq(heard.map((x) => x.cardId), ["k1"], "จออื่น"); net.cut = null; k = await card(); eq(k.d.uploads.map((u) => u.busy), [false], "ยังอยู่"); k.v.store.retryFile(k.d.uploads[0].id); await settle(80); eq([k.d.uploads, k.f.at(-1).name], [[], "ล้ม.png"], "ลองใหม่");
});
await test("ผลโหลดที่อ่านก่อนไฟล์ขึ้น ไม่ทำให้ไฟล์ที่เพิ่งแนบหาย · โหลดเจอไฟล์ก่อนได้คำตอบ = ไม่ซ้ำสองแถว", async () => {
  let k = await card(); let go = gate((q) => q.method === "GET" && q.path === "/cards/k1"); void k.v.reload(); await settle(); k.v.attach([pick("ก.png")]); await settle(80); eq(k.f.length, 4, "ก่อน"); await go(); await settle(80); eq(k.f.map((f) => f.name).filter((n) => n === "ก.png").length, 1, "ไม่หาย");
  go = gate((q) => q.path === "/cards/k1/attachments"); k.v.attach([pick("ข.png")]); await settle(80); await k.v.reload(); await settle(60); eq([k.f.filter((f) => f.name === "ข.png").length, k.d.uploads.length], [1, 1], "โหลดมาก่อน"); await go(); eq([k.f.filter((f) => f.name === "ข.png").length, k.d.uploads.length], [1, 0], "ไม่ซ้ำ");
});
await test("ส่งหลายไฟล์: ทีละไฟล์ตามลำดับ · ไฟล์กลางล้ม ไฟล์ถัดไปยังไป", async () => {
  const k = await card(); let inAir = 0, most = 0; net.hold = async (q) => { if (isWrite(q)) { most = Math.max(most, ++inAir); await settle(5); inAir--; } }; net.cut = (q) => (q.body?.filename === "2.png" ? E500 : null); k.v.attach([pick("1.png"), pick("2.png"), pick("3.png")]); await settle(300); eq([most, k.f.slice(3).map((f) => f.name), k.d.uploads.map((u) => u.file.name)], [1, ["1.png", "3.png"], ["2.png"]], "ลำดับ");
});
await test("ลบไฟล์: หายทันที แถบไม่มีปุ่มย้อน · ล้มแล้วกลับ · คนอื่นลบไปแล้ว = ข้อความสั้น · จำนวนบนการ์ดตรง · แผ่นของไฟล์ที่หายปิดเอง", async () => {
  const k = await card(); k.v.openSheet("file", "f1"); await settle(); eq([k.v.sheet, k.v.target], ["file", "f1"], "แผ่น"); k.v.openSheet(null); k.v.store.dropFile("f1"); await settle(80); eq([k.f.map((f) => f.id), k.v.bar.text, k.v.bar.undo ?? null, !!fileDb("f1").deletedAt], [["f2", "f3"], "ลบไฟล์แล้ว", null, true], "ลบ");
  net.cut = (q) => (isWrite(q) ? E500 : null); k.v.store.dropFile("f2"); await settle(80); eq([k.f.map((f) => f.id), k.v.bar.bad], [["f2", "f3"], true], "กลับ"); net.cut = null;
  k.v.openSheet("file", "f3"); await settle(); fileDb("f3").deletedAt = new Date(); await k.v.reload(); await settle(); eq([k.v.sheet, k.f.length], [null, 1], "แผ่นปิด"); db.T.kanbanAttachment = []; k.v.store.dropFile("f2"); await settle(80); eq([k.f, k.v.bar.text], [[], "ไฟล์นี้ถูกลบไปก่อนแล้ว"], "404");
});
await test("แผ่นความเห็นปิดเองเมื่อข้อนั้นหายหรือทำอะไรไม่ได้แล้ว · แผ่นแนบต้องมีสิทธิ์แนบ", async () => {
  const k = await card(); k.v.openSheet("comment", "c1"); await settle(); eq(k.v.sheet, "comment", "เปิด"); inDb("c1").deletedAt = new Date(); await k.v.reload(); await settle(); eq(k.v.sheet, null, "หาย");
  eq([F.sheetOk(k.d, "comment", "c2"), F.sheetOk(k.d, "comment", "c3"), F.sheetOk(k.d, "attach", null), F.sheetOk({ ...k.d, can: { ...k.d.can, attach: false } }, "attach", null)], [false, true, true, false], "กติกา");
});

// ───────── R1: ค่าที่ตัวเลือกของเครื่องคืนจริง · ไบต์จริง · พิกัดในรูป ─────────
const TMP = mkdtempSync(join(tmpdir(), "k7f-img-"));
const im = (...a) => execFileSync("convert", a, { maxBuffer: 1 << 28 });
const file = (name, b) => { const p = join(TMP, name); writeFileSync(p, b); return p; };
const pixels = (b, ext, ...ops) => im(file(`p.${ext}`, b), ...ops, "-depth", "8", "rgba:-");
const JPEG = new Uint8Array(im("-size", "64x40", "gradient:red-blue", "-quality", "70", "-strip", "jpg:-"));
const PROG = new Uint8Array(im("-size", "64x40", "plasma:red-blue", "-interlace", "JPEG", "-define", "jpeg:restart-interval=4", "-quality", "70", "-strip", "jpg:-"));
/** ส่วน EXIF จริง: Orientation + ยี่ห้อ + พิกัด 7°53'12" N (ii = ลำดับไบต์แบบ Intel) */
function exif(turn = 1, ii = true) {
  const n16 = (n) => (ii ? [n & 255, n >> 8] : [n >> 8, n & 255]), n32 = (n) => (ii ? be32(n).reverse() : be32(n)), e = (tag, type, n, v) => [...n16(tag), ...n16(type), ...n32(n), ...v];
  const gps = 8 + 2 + 36 + 4, lat = gps + 2 + 24 + 4;
  const t = bytes(ii ? "II" : "MM", n16(42), n32(8), n16(3), e(0x010f, 2, 4, [83, 69, 67, 0]), e(0x0112, 3, 1, [...n16(turn), 0, 0]), e(0x8825, 4, 1, n32(gps)), n32(0), n16(2), e(1, 2, 2, [78, 0, 0, 0]), e(2, 5, 3, n32(lat)), n32(0), n32(7), n32(1), n32(53), n32(1), n32(12), n32(1));
  return bytes("Exif\0\0", t);
}
const app = (m, d) => bytes([0xff, m], [(d.length + 2) >> 8, (d.length + 2) & 255], d);
/** ไฟล์แบบกล้องมือถือ: EXIF+GPS · XMP · IPTC · หมายเหตุ · ภาพซ้อนที่มี EXIF ของตัวเอง + วิดีโอต่อท้าย */
const camera = (turn = 1, ii = true, base = JPEG) => bytes(base.subarray(0, 2), app(0xe1, exif(turn, ii)), app(0xe1, bytes("http://ns.adobe.com/xap/1.0/\0", "<x exif:GPSLatitude='7,53N'/>")), app(0xed, bytes("Photoshop 3.0\0", "Phuket")), app(0xfe, bytes("GPS 7.88")), app(0xe2, bytes("MPF\0", new Uint8Array(20))), app(0xe2, bytes("ICC_PROFILE\0\x01\x01", new Uint8Array(30))), base.subarray(2), base.subarray(0, 2), app(0xe1, exif(1)), base.subarray(2), "SEFT mp4 GPSLatitude");
const LEAK = /Exif\0\0II|GPS|Phuket|SEC\0|7,53N|MPF|adobe\.com\/xap/;
const latin = (b) => Buffer.from(b).toString("latin1");
const sent = () => net.asked.filter((q) => q.path === "/cards/k1/attachments").map((q) => ({ name: q.body.filename, type: q.body.contentType, b: new Uint8Array(Buffer.from(q.body.dataBase64, "base64")) }));
/** ตัวเลือกรูปคืนของจริงตามโค้ด native 57.0.7: ชนิดและขนาดเป็นของต้นฉบับ ไฟล์ที่ uri เป็นไฟล์ที่เขียนใหม่แล้ว */
let asked = [];
const picker = (assets, granted = true) => { asked = []; globalThis.__pick = async (n, o) => { asked.push([n, o]); return n.startsWith("perm") ? { granted } : { canceled: !assets, assets: assets?.map((a) => { const uri = `file:///data/cache/ImagePicker/${a.fileName ?? "x"}`; disk.set(uri, a.b); const { b, ...rest } = a; return { uri, ...rest }; }) ?? null }; }; };
const heicBytes = bytes([0, 0, 0, 24], "ftypheic", new Uint8Array(200));
await test("Android: คลังรูป/กล้องคืนขนาดและชนิดของต้นฉบับ แต่ไฟล์เป็น JPEG ที่บีบแล้ว ⇒ แนบสำเร็จทุกใบ ชนิด+นามสกุลตามไบต์จริง", async () => {
  picker([{ fileName: "20261227_101500.heic", mimeType: "image/heic", fileSize: 4_800_000, b: camera() }, { fileName: "s.webp", mimeType: "image/webp", fileSize: 5_000_000, b: JPEG }, { fileName: "g.gif", mimeType: "image/gif", fileSize: 900, b: JPEG }, { fileName: "IMG_1.jpg", mimeType: "image/jpeg", fileSize: 8_000_000, b: JPEG }, { fileName: "p.png", mimeType: "image/png", fileSize: 6_000_000, b: PNG(500) }, { fileName: "b.bmp", mimeType: "image/bmp", fileSize: 6_000_000, b: JPEG }]);
  const k = await card(); const r = await F.pickFiles("library", 20, "รูปถ่าย"); k.v.attach(r.files); await idle(k);
  eq([k.d.uploads.map((u) => u.error?.detail ?? u.error?.why), k.v.bar, k.f.length], [[], null, 9], "แนบครบ"); eq(sent().map((x) => [x.name, x.type]), [["20261227_101500.jpg", "image/jpeg"], ["s.jpg", "image/jpeg"], ["g.jpg", "image/jpeg"], ["IMG_1.jpg", "image/jpeg"], ["p.png", "image/png"], ["b.jpg", "image/jpeg"]], "ชนิด");
  picker([{ fileName: "8f3a-uuid.jpeg", mimeType: "image/jpeg", fileSize: 9_000_000, b: camera(6) }]); const c = await F.pickFiles("camera", 1, "รูปถ่าย"); k.v.attach(c.files); await settle(120); if (!/^รูปถ่าย \d\d-\d\d \d\d\.\d\d\.jpg$/.test(sent().at(-1).name)) throw new Error(sent().at(-1).name); eq(k.f.length, 10, "กล้อง");
});
await test("ขนาดวัดจากไบต์ที่จะส่งจริง: ตัวเลือกบอกเล็กแต่จริงเกิน 3 MB = ไม่ส่ง · เกินเพราะวิดีโอที่กล้องต่อท้าย = ตัดแล้วส่งได้", async () => {
  const big = bytes(JPEG.subarray(0, 2), app(0xfe, new Uint8Array(10)), JPEG.subarray(2, -2), new Uint8Array(F.FILE_MAX_BYTES), [0xff, 0xd9]); const k = await card();
  picker([{ fileName: "big.jpg", mimeType: "image/jpeg", fileSize: 1000, b: big }, { fileName: "motion.jpg", mimeType: "image/jpeg", fileSize: 1000, b: bytes(JPEG, new Uint8Array(4_000_000)) }]); k.v.attach((await F.pickFiles("library", 20, "x")).files); await idle(k); eq([k.d.uploads.map((u) => [u.file.name, u.error.why, F.canRetry(u.error)]), sent().map((x) => [x.name, x.b.length === JPEG.length])], [[["big.jpg", "big", false]], [["motion.jpg", true]]], "ผล");
});
await test("iPhone: ขอรูปแบบที่ระบบแปลงเป็น JPEG ให้ · ถ้ายังได้ HEIC ดิบ (มีพิกัดที่ตัดไม่ได้) = ไม่ส่ง บอกเหตุ ไม่มีลองอีกครั้ง · ไม่ให้สิทธิ์/ยกเลิก/เปิดไม่ได้ แยกกัน", async () => {
  picker([{ fileName: "IMG_0001.HEIC", mimeType: "image/heic", fileSize: 2_000_000, b: heicBytes }]); const k = await card(); const r = await F.pickFiles("library", 5, "x"); eq([asked[1][1].preferredAssetRepresentationMode, asked[1][1].exif, asked[1][1].quality < 1, asked[1][1].selectionLimit], ["compatible", false, true, 5], "ตัวเลือก");
  k.v.attach(r.files); await settle(120); eq([sent().length, k.d.uploads.map((u) => [u.error.why, F.canRetry(u.error)])], [0, [["heic", false]]], "HEIC"); picker([], false); eq([await F.pickFiles("camera", 1, "x"), await F.pickFiles("library", 1, "x")], [{ no: "denied" }, { no: "denied" }], "สิทธิ์"); picker(null); eq(await F.pickFiles("library", 1, "x"), { files: [] }, "ยกเลิก"); globalThis.__pick = async (n) => { if (n.startsWith("perm")) return { granted: true }; throw new Error("ไม่มีกล้อง"); }; eq(await F.pickFiles("camera", 1, "x"), { no: "broken" }, "เปิดไม่ได้");
});
await test("เลือกไฟล์: JPEG ที่มีพิกัดถูกตัดเหมือนกัน แม้ตั้งนามสกุลอื่น · HEIC ไม่รับ · PDF ปลอม = ไม่ส่ง · เอกสารส่งไบต์เดิมทุกตัว · ขนาดที่ตัวเลือกไฟล์บอกใช้คัดก่อนอ่าน", async () => {
  const doc = async (name, mimeType, b, size = b.length) => { const uri = `file:///cache/DocumentPicker/${name}`; disk.set(uri, b); globalThis.__pick = async () => ({ canceled: false, assets: [{ uri, name, mimeType, size }] }); return (await F.pickFiles("file", 5, "x")).files; };
  const k = await card(); k.v.attach(await doc("สแกน.pdf", "application/pdf", camera())); await settle(120); eq([sent()[0].name, sent()[0].type, LEAK.test(latin(sent()[0].b))], ["สแกน.jpg", "image/jpeg", false], "JPEG ปลอมชื่อ"); const pdf = bytes("%PDF-1.4 GPS ในเอกสาร", new Uint8Array(300)); k.v.attach(await doc("a.pdf", "application/pdf", pdf)); await settle(120); eq(Buffer.from(sent()[1].b).equals(Buffer.from(pdf)), true, "PDF เดิม");
  const n = sent().length; k.v.attach(await doc("x.heic", "image/heic", heicBytes)); await settle(80); has(k.v.bar.text, "HEIC", "เหตุ"); k.v.attach(await doc("y.pdf", "application/pdf", bytes("ไม่ใช่", new Uint8Array(100)))); k.v.attach(await doc("z.txt", "text/plain", heicBytes)); await settle(120); eq([sent().length, k.d.uploads.map((u) => u.error.why)], [n, ["type", "heic"]], "ไม่ส่ง"); reads = 0; k.v.attach(await doc("ใหญ่.pdf", "application/pdf", pdf, F.FILE_MAX_BYTES + 1)); await settle(60); eq(reads, 0, "คัดก่อนอ่าน");
});
await test("พิกัดในรูป: ไฟล์แบบกล้องมี GPS จริง (อ่านด้วยโปรแกรมอื่นเจอ) → หลังตัดไม่เหลือ GPS/ยี่ห้อ/XMP/IPTC/ภาพซ้อน/ของต่อท้าย · ภาพเหมือนเดิมทุกจุด · โปรไฟล์สีอยู่", async () => {
  for (const [what, base] of [["ธรรมดา", JPEG], ["โปรเกรสซีฟ+restart", PROG]]) for (const ii of [true, false]) {
    const raw = camera(1, ii, base); has(execFileSync("identify", ["-format", "%[EXIF:GPSLatitude]", `${file("g.jpg", raw)}[0]`], { stdio: ["ignore", "pipe", "ignore"] }).toString(), "7/1", "ตัวอย่างมีพิกัด"); if (!LEAK.test(latin(raw))) throw new Error("ตัวจับไม่ทำงาน");
    const out = F.cleanJpeg(raw); eq([LEAK.test(latin(out)), latin(out).includes("ICC_PROFILE"), execFileSync("identify", ["-format", "%[EXIF:*]", file("o.jpg", out)]).toString()], [false, true, ""], what); eq(pixels(out, "jpg", "+profile", "*").equals(pixels(base, "jpg")), true, `ภาพ ${what}`); eq(Buffer.from(F.cleanJpeg(out)).equals(Buffer.from(out)), true, "ทำซ้ำได้เท่าเดิม");
  }
});
await test("ทิศภาพ: ตัดแล้วเหลือแท็กเดียวคือ Orientation ค่าเดิม ⇒ รูปไม่ตะแคง (หมุนตามแท็กแล้วได้ภาพเดียวกัน) ทั้งแบบ Intel และ Motorola", async () => {
  for (const turn of [2, 3, 6, 8]) for (const ii of [true, false]) { const raw = camera(turn, ii), out = F.cleanJpeg(raw); eq([execFileSync("identify", ["-format", "%[EXIF:*]", file("o.jpg", out)]).toString().trim(), LEAK.test(latin(out).replace("Exif\0\0MM", ""))], [`exif:Orientation=${turn}`, false], `ทิศ ${turn}`); eq(pixels(out, "jpg", "-auto-orient", "+profile", "*").equals(pixels(bytes(JPEG.subarray(0, 2), app(0xe1, exif(turn)), JPEG.subarray(2)), "jpg", "-auto-orient")), true, `หมุน ${turn}`); }
});
await test("PNG/WebP: ตัด eXIf ข้อความแฝง XMP และของต่อท้าย ภาพเหมือนเดิม · ไฟล์เสียหรือขาดท่อน = ไม่ส่ง (ไม่ปล่อยของที่ตัดไม่ได้)", async () => {
  const png = new Uint8Array(im("-size", "20x20", "gradient:red-blue", "-strip", "png:-")), dirty = bytes(png.subarray(0, 33), chunk("eXIf", exif().subarray(6)), chunk("iTXt", bytes("XML:com.adobe.xmp\0GPS")), chunk("tEXt", bytes("Comment\0Phuket")), png.subarray(33), "GPS"); const p = F.cleanPng(dirty); eq([LEAK.test(latin(p)), pixels(p, "png").equals(pixels(png, "png"))], [false, true], "PNG");
  const vp8 = new Uint8Array(im("-size", "20x20", "gradient:red-blue", "-strip", "webp:-")), le = (n) => be32(n).reverse(), part = (t, d) => bytes(t, le(d.length), d, d.length % 2 ? [0] : []), body = bytes("WEBP", part("VP8X", [0x0c, 0, 0, 0, 19, 0, 0, 19, 0, 0]), vp8.subarray(12), part("EXIF", exif()), part("XMP ", bytes("<GPS/>"))), webp = bytes("RIFF", le(body.length), body), w = F.cleanWebp(webp); eq([LEAK.test(latin(w)), w[20], pixels(w, "webp").equals(pixels(vp8, "webp"))], [false, 0, true], "WebP");
  eq([F.cleanJpeg(bytes([0xff, 0xd8, 0xff], new Uint8Array(50))), F.cleanJpeg(camera().subarray(0, 60)), F.cleanPng(png.subarray(0, 60)), F.cleanWebp(webp.subarray(0, 25))], [null, null, null, null], "เสีย"); const k = await card(); k.v.attach([pick("เสีย.jpg", "image/jpeg", bytes([0xff, 0xd8, 0xff], new Uint8Array(50)), 0)]); await settle(80); eq([sent().length, k.d.uploads[0].error.why], [0, "broken"], "ไม่ส่ง"); k.v.attach([pick("w.webp", "image/webp", webp, 0), pick("d.png", "image/png", dirty, 0)]); await idle(k); eq(sent().map((x) => [x.type, LEAK.test(latin(x.b))]), [["image/webp", false], ["image/png", false]], "ผ่านทางแนบจริง"); for (const n of [0, 1, 2, 3, 100, 8191, 8192, 8193]) { const b = Uint8Array.from({ length: n }, (_, i) => (i * 7) & 255); const s = F.toBase64(b); eq([s, Buffer.from(F.fromBase64(s)).equals(Buffer.from(b))], [Buffer.from(b).toString("base64"), true], `base64 ${n}`); }
});
await test("เซิร์ฟเวอร์ตรวจเนื้อแล้วไม่รับ (422 จริง) = แถวแดงบอกเหตุ ไม่มีลองอีกครั้ง · 500 เน็ต 403 ยังลองได้", async () => {
  const k = await card(); k.v.attach([pick("ปลอม.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes("ไม่ใช่ zip", new Uint8Array(50)))]); await settle(120); const e = k.d.uploads[0].error; eq([sent().length, e.status, F.canRetry(e)], [1, 422, false], "422"); has(e.detail, "ไม่ตรงกับชนิด", "คำของเซิร์ฟเวอร์"); eq([400, 413, 415, 500, 503, 409, 403].map((status) => F.canRetry({ status })), [false, false, false, true, true, true, true], "ตาราง");
});
await test("สลับบัญชีขณะคิวค้าง: ไฟล์ที่เหลือไม่ถูกส่งในชื่อคนใหม่ · กลับมาเป็นคนเดิมแล้วลองใหม่ได้", async () => {
  const k = await card(); const go = gate((q) => q.path === "/cards/k1/attachments"); k.v.attach([pick("1.png"), pick("2.png")]); await settle(60); globalThis.__token = "ของคนอื่น"; try { await go(); await settle(80); eq([sent().map((x) => x.name), k.d.uploads.map((u) => [u.file.name, u.error?.why, F.canRetry(u.error)])], [["1.png"], [["2.png", "left", true]]], "หยุด"); } finally { delete globalThis.__token; } k.v.store.retryFile(k.d.uploads[0].id); await settle(80); eq([sent().map((x) => x.name), k.d.uploads], [["1.png", "2.png"], []], "ลองใหม่");
});
await test("ความเห็นที่เพิ่งส่ง: แก้ได้ ลบได้ทันทีโดยไม่ต้องโหลดใหม่ · ไฟล์ที่เพิ่งแนบ: ลบได้ทันที", async () => {
  const k = await card(); k.v.setComment("พิมพ์ผิด"); void k.v.send(); await settle(80); const id = k.c.at(-1).id; eq([k.c.at(-1).may, id.startsWith("tmp-")], [{ edit: true, drop: true }, false], "ปุ่ม"); const gets = net.asked.filter((q) => q.method === "GET").length; await startEdit(k, id, "พิมพ์ถูก"); void k.v.send(); await settle(80); eq([inDb(id).body, k.c.at(-1).body, k.c.at(-1).may.edit], ["พิมพ์ถูก", "พิมพ์ถูก", true], "แก้"); k.v.dropComment(id); await settle(80); eq([!!inDb(id).deletedAt, net.asked.filter((q) => q.method === "GET").length], [true, gets], "ลบ ไม่โหลดใหม่");
  k.v.attach([pick("n.png")]); await settle(80); const f = k.f.at(-1); k.v.store.dropFile(f.id); await settle(80); eq([k.f.length, !!fileDb(f.id).deletedAt], [3, true], "ไฟล์");
});
await test("แก้ความเห็นที่เรียกคน: ไม่แก้ = ไม่ส่ง แม้ชื่อซ้ำ · ชื่อซ้ำคนละคนคงคนเดิมตามลำดับ · ไม่แน่ใจ = ไม่เรียก · ชื่อที่ขึ้นต้นเหมือนไม่ถูกกลืน · ภาษาไทยเขียนติดกันได้", async () => {
  const two = "@[สมชาย](u2) กับ @[สมชาย](u5) ช่วยที"; const ed = (text, body) => F.commentFromEdit(text, body);
  eq([ed(F.commentToEdit(two), two), ed("@สมชาย กับ @สมชาย ช่วยทีนะ", two), ed("ด่วน @สมชาย กับ @สมชาย", two)], [two, "@[สมชาย](u2) กับ @[สมชาย](u5) ช่วยทีนะ", "ด่วน @[สมชาย](u2) กับ @[สมชาย](u5)"], "ซ้ำ"); eq([ed("@สมชาย ช่วยที", two), ed("@สมชาย @สมชาย @สมชาย", two)], ["@สมชาย ช่วยที", "@สมชาย @สมชาย @สมชาย"], "ไม่แน่ใจ");
  eq([ed("@สม และ @สมหญิง", "@[สม](u9)"), ed("@สมหญิง", "@[สม](u9)"), ed("@สม ไปที่ @สมหญิง", "@[สม](u9) ไป")], ["@[สม](u9) และ @สมหญิง", "@สมหญิง", "@[สม](u9) ไปที่ @สมหญิง"], "ขึ้นต้นเหมือน"); eq([ed("@สมชายช่วยดูนะ", "@[สมชาย](u2)ช่วยดู"), ed("นะ ฝาก@สมชายช่วยดู", "ฝาก@[สมชาย](u2)ช่วยดู"), ed("@สมชายx", "@[สมชาย](u2)")], ["@[สมชาย](u2)ช่วยดูนะ", "นะ ฝาก@[สมชาย](u2)ช่วยดู", "@สมชายx"], "เขียนติดกัน"); eq(ed("@สมชาย เดิม @สมชาย ใหม่", "@สมชาย เดิม @[สมชาย](u2)"), "@สมชาย เดิม @[สมชาย](u2) ใหม่", "เคยเป็นข้อความธรรมดาก็ธรรมดาต่อ");
  Object.assign(inDb("c1"), { body: two }); const k = await card(); await startEdit(k, "c1"); void k.v.send(); await settle(60); eq([writes(), k.v.editing], [[], null], "กดส่งเฉย ๆ"); await startEdit(k, "c1", "@สมชาย กับ @สมชาย ช่วยทีครับ "); void k.v.send(); await settle(60); eq(inDb("c1").body, "@[สมชาย](u2) กับ @[สมชาย](u5) ช่วยทีครับ", "ลงฐาน");
});
await test("ยาวเกินหลังแปลงชื่อกลับ: บอกก่อนส่งว่าเกินกี่ตัว ยังอยู่ในโหมดแก้ ไม่ยิงเซิร์ฟเวอร์ · พอดีเพดาน = ส่งได้จริง", async () => {
  const k = await card(); const tail = " @สมชาย"; await startEdit(k, "c1", "ก".repeat(5000 - tail.length) + tail); void k.v.send(); await settle(60); eq([writes(), k.v.editing], [[], "c1"], "ไม่ส่ง"); has(k.v.bar.text, "6 ตัวอักษร", "เกิน"); k.v.setComment("ก".repeat(5000 - tail.length - 6) + tail); void k.v.send(); await settle(60); eq([inDb("c1").body.length, k.v.editing], [KANBAN_LIMITS.commentMaxChars, null], "พอดี");
});
await test("ค้างแก้ไว้แล้วปิดการ์ด: เปิดใหม่ไม่อยู่ในโหมดแก้ (แป้นพิมพ์ไม่เด้ง) · ข้อความพักที่แถว กดแก้ไขแล้วทำต่อได้ · ยังไม่ได้เปลี่ยน = ไม่มีป้าย", async () => {
  let k = await card(); await startEdit(k, "c1", "ค้างไว้"); await k.unmount(); k = await card(); eq([k.v.editing, k.v.comment(), k.v.keptEdit("c1")], [null, "", true], "เปิดใหม่"); await startEdit(k, "c1"); eq(k.v.comment(), "ค้างไว้", "ทำต่อ"); k.v.cancelEdit(); await settle(); await startEdit(k, "c1"); await k.unmount(); k = await card(); eq([k.v.editing, k.v.keptEdit("c1")], [null, false], "ไม่ได้เปลี่ยน");
});

// ───────── R2 ─────────
await test("เตรียมรูปไม่ทำจอค้าง: ไฟล์ 3 MB แบบปิด JIT ช่วงบล็อกยาวสุด < 50 ms · คืนเธรดจริงระหว่างทาง · แอปใช้ทางนี้ · ผลเหมือนทำรวดเดียว", async () => {
  if (/\bready\(/.test(readFileSync(join(SRC, "files.ts"), "utf8"))) throw new Error("แอปยังทำรวดเดียว");
  const js = join(TMP, "p.cjs"); await build({ entryPoints: [join(SRC, "photoBytes.ts")], bundle: true, format: "cjs", platform: "node", outfile: js, logLevel: "error" });
  const noise = Uint8Array.from({ length: 3 * 1048576 }, (_, i) => ((i * 7919) >> 3) & 127); const raw = camera(6, true, bytes(JPEG.subarray(0, -2), noise, [0xff, 0xd9]));
  const code = `const P=require(${JSON.stringify(js)}),b=require("fs").readFileSync(${JSON.stringify(file("3mb.jpg", raw))}).toString("base64");(async()=>{const best=[];for(let k=0;k<4;k++){let from=performance.now(),worst=0,n=0;const r=await P.readyInTurns(b,"image/jpeg",1e9,async()=>{worst=Math.max(worst,performance.now()-from);n++;await new Promise(setImmediate);from=performance.now();});worst=Math.max(worst,performance.now()-from);best.push([worst,n]);if(!k&&r.b64!==P.ready(b,"image/jpeg").b64)throw new Error("ผลไม่ตรง");}best.sort((x,y)=>x[0]-y[0]);console.log(JSON.stringify(best[0]));})()`;
  const [worst, turns] = JSON.parse(execFileSync(process.execPath, ["--jitless", "-e", code], { stdio: ["ignore", "pipe", "ignore"] }).toString()); if (worst >= 50 || turns < 10) throw new Error(`ยาวสุด ${worst.toFixed(1)} ms · ${turns} ช่วง`); console.log(`      ช่วงบล็อกยาวสุด ${worst.toFixed(1)} ms · ${turns} ช่วง`);
});
await test("ผลตัดเหมือนฉบับ R1 (d063e0c83) ทุกไบต์: ทุกแบบของไฟล์กล้อง ไฟล์เสีย ไฟล์ขาดท่อน และไฟล์ที่ถูกเปลี่ยนไบต์สุ่ม 3,000 แบบ", async () => {
  const src = join(TMP, "r1.ts"), js = join(TMP, "r1.cjs"); writeFileSync(src, execFileSync("git", ["-C", ROOT, "show", "d063e0c83:apps/mobile/src/features/kanban/photoBytes.ts"])); await build({ entryPoints: [src], bundle: true, format: "cjs", platform: "node", outfile: js, logLevel: "error" }); const old = createRequire(js)(js);
  const png = bytes(PNG(300).subarray(0, 33), chunk("eXIf", exif().subarray(6)), chunk("tEXt", bytes("a\0GPS")), PNG(300).subarray(33), "GPS"), vp8 = new Uint8Array(im("-size", "20x20", "gradient:red-blue", "-strip", "webp:-")), le = (n) => be32(n).reverse(), body = bytes("WEBP", "VP8X", le(10), [0x0c, 0, 0, 0, 19, 0, 0, 19, 0, 0], vp8.subarray(12), "EXIF", le(4), "GPS "), webp = bytes("RIFF", le(body.length), body), flag = bytes("RIFF", le(body.length - 12), body.subarray(0, -12)); /* ธงบอกว่ามี EXIF แต่ไม่มีก้อน: ยาวเท่าเดิมแต่ธงถูกแก้ */
  const all = [1, 2, 6, 8].flatMap((t) => [camera(t), camera(t, false, PROG)]).concat([JPEG, PROG, png, PNG(300), webp, flag, vp8, PDF(100), heicBytes, new Uint8Array(0), bytes([0xff, 0xd8, 0xff], new Uint8Array(20)), bytes([0xff, 0xd8], new Uint8Array(5000).fill(255))]); let seed = 7; const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n; const base = all.length;
  for (let i = 0; i < 3000; i++) { const b = new Uint8Array(all[rnd(base)]); for (let k = 0; k < 1 + rnd(5) && b.length; k++) b[rnd(b.length)] = rnd(3) ? rnd(256) : 255; all.push(rnd(4) ? b : b.slice(0, rnd(b.length + 1))); }
  let same = 0; for (const b of all) { const s = Buffer.from(b).toString("base64"); eq(F.ready(s, "image/jpeg"), old.ready(s, "image/jpeg"), `ไฟล์ ${same}`); same++; } for (const b of all.slice(0, base)) { const s = Buffer.from(b).toString("base64"); eq(await F.readyInTurns(s, "image/jpeg"), old.ready(s, "image/jpeg"), "แบบเป็นช่วง"); }
});
await test("หลายรูป: แถวกำลังอัปโหลดขึ้นครบก่อนเริ่มเตรียม · เตรียมทีละรูป (ไม่อ่านรูปถัดไปก่อนรูปแรกส่งเสร็จ)", async () => {
  const k = await card(); const go = gate((q) => q.path === "/cards/k1/attachments"); reads = 0; k.v.attach([pick("1.png"), pick("2.png"), pick("3.png")]); eq([k.v.store.data.uploads.map((u) => u.busy), reads], [[true, true, true], 0], "แถวก่อนงาน"); await settle(80); eq(reads, 1, "ทีละรูป"); await go(); await idle(k); eq([reads, k.f.length], [3, 6], "ครบ");
});
await test("คำตอบหาย → ออกจากระบบ/ไฟล์ในเครื่องหาย ก่อนส่งซ้ำ → กลับมาลองใหม่: คีย์เดิม ได้ไฟล์เดียว", async () => {
  for (const why of ["left", "gone"]) { const k = await card(); const one = pick(`${why}.png`), b = disk.get(one.uri); net.cut = (q) => { if (!isWrite(q)) return null; if (why === "left") globalThis.__token = "คนอื่น"; else disk.delete(one.uri); return "lost"; }; try { k.v.attach([one]); await idle(k); } finally { delete globalThis.__token; disk.set(one.uri, b); net.cut = null; } eq(k.d.uploads.map((u) => u.error?.why), [why], "ล้ม"); k.v.store.retryFile(k.d.uploads[0].id); await idle(k); eq([db.T.kanbanAttachment.filter((a) => a.name === `${why}.png`).length, k.f.filter((f) => f.name === `${why}.png`).length, k.d.uploads.length], [1, 1, 0], `${why} ไฟล์เดียว`); await k.unmount(); }
});
await test("@ชื่อ กรณีขอบ: ไม่แน่ใจ = ข้อความธรรมดา · ส่วนที่ไม่ถูกแตะเหมือนเดิมเป๊ะ · ฟัซ 20,000 แบบไม่เรียกคนใหม่และไม่เปลี่ยนที่เห็น", async () => {
  const two = "@[สมชาย](u2) กับ @[สมชาย](u5)"; const T = [
    ["@John Smith ช่วยดู", "@[John](u1) ช่วยดู", "@John Smith ช่วยดู"], ["@John Smith", "@[John](u1)", "@John Smith"], ["@John please look", "@[John](u1)", "@[John](u1) please look"], ["@John Sent ok", "@[John](u1) Sent", "@[John](u1) Sent ok"], ["ฝาก @สมชาย ช่วยดูพรุ่งนี้", "ฝาก @[สมชาย](u2)", "ฝาก @[สมชาย](u2) ช่วยดูพรุ่งนี้"],
    ["@สมชาย และ @สมชาย ครับ", "@[สม](u9)ชาย และ @[สมชาย](u2)", "@[สม](u9)ชาย และ @[สมชาย](u2) ครับ"], ["ด่วน @สมชาย และ @สมชาย ครับ", "@[สม](u9)ชาย และ @[สมชาย](u2)", "ด่วน @สมชาย และ @สมชาย ครับ"],
    ["กับ @สมชาย และ @สมชาย", two, "กับ @สมชาย และ @สมชาย"], ["กับ @สมชาย", two, "กับ @[สมชาย](u5)"], ["@สมชาย กับ", two, "@[สมชาย](u2) กับ"], ["@สมชาย", two, "@สมชาย"], ["ด่วน @สมชาย กับ @สมชาย นะ", two, "ด่วน @[สมชาย](u2) กับ @[สมชาย](u5) นะ"], ["@สมชาย กับ @สมชาย และ @สมชาย", two, "@สมชาย กับ @สมชาย และ @สมชาย"],
    ["ฝาก @A.B (x) 🐠 ด้วยนะ", "ฝาก @[A.B (x) 🐠](u1) ด้วย", "ฝาก @[A.B (x) 🐠](u1) ด้วยนะ"], ["@สมชายๆ เร็ว", "@[สมชาย](u2)ๆ", "@[สมชาย](u2)ๆ เร็ว"], ["“@สมชาย” (@สม) เร็วนะ", "“@[สมชาย](u2)” (@[สม](u9)) เร็ว", "“@[สมชาย](u2)” (@[สม](u9)) เร็วนะ"], ["@ข แล้ว @ก", "@[ก](u1) แล้ว @[ข](u2)", "@[ข](u2) แล้ว @[ก](u1)"]];
  const bad = T.filter(([text, body, want]) => F.commentFromEdit(text, body) !== want).map(([text, body, want]) => `${body} ▸ ${text} ได้ ${F.commentFromEdit(text, body)} ควร ${want}`); eq(bad, [], "ตาราง");
  let s = 3; const r = (n) => (s = (s * 1103515245 + 12345) & 0x7fffffff) % n; const P = [["สม", "u1"], ["สมชาย", "u2"], ["สมชาย", "u3"], ["A B", "u4"], ["A", "u5"]], ids = (x) => [...x.matchAll(/\]\((u\d)\)/g)].map((m) => m[1]); for (let i = 0; i < 20000; i++) { let b = ""; for (let k = 0, n = 1 + r(4); k < n; k++) { const p = P[r(5)]; b += ["", " ", "ชาย", " B "][r(4)] + `@[${p[0]}](${p[1]})` + ["", " ", "ๆ", "ช่วย"][r(4)]; } const o = F.commentToEdit(b), at = r(o.length + 1), t = o.slice(0, at) + ["x", "ชาย", " ", "@สมชาย ", "@A "][r(5)] + o.slice(at + (r(3) ? 0 : r(5))); const out = F.commentFromEdit(t, b); if (ids(out).some((x) => !ids(b).includes(x)) || F.commentToEdit(out).trim() !== t.trim()) throw new Error(`${b} ▸ ${t} ▸ ${out}`); }
});
await test("รูปที่ตัดข้อมูลแฝงไม่ได้: ไม่กล่าวว่ารูปเสีย บอกสิ่งที่ทำต่อได้ ทั้งสองภาษา", async () => {
  eq([F.kbTranslate("th", "fileBroken"), F.kbTranslate("en", "fileBroken")], ["แนบรูปนี้ไม่ได้ ลองบันทึกรูปใหม่หรือเลือกไฟล์อื่น", "This photo cannot be attached. Save it again or choose another file"], "คำ"); const k = await card(); k.v.attach([pick("แทรก.jpg", "image/jpeg", bytes(JPEG.subarray(0, 20), [0, 0], JPEG.subarray(20)), 0), pick("ไม่ใช่รูป.jpg", "image/jpeg", new Uint8Array(200), 0), pick("ปลอม.pdf", "application/pdf", new Uint8Array(200), 0)]); await idle(k); eq([sent().length, k.d.uploads.map((u) => u.error.why)], [0, ["broken", "broken", "type"]], "เหตุ");
});

// ───────── R1: ชิ้นจอจริง — ที่อยู่ที่ส่งให้ Image และ Linking ─────────
const ui = await (async () => {
  const dir = mkdtempSync(join(tmpdir(), "k7f-ui-")), real = /^\.\/(CardFiles|itemSheets|boardSheets|files|photoBytes|ui|richtext|strings|due|colors)$/;
  const code = readdirSync(SRC).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(join(SRC, f), "utf8")).join("\n"); const names = (path) => [...new Set([...code.matchAll(/^import \{([^}]*)\} from "([^"]+)";/gm)].filter((m) => m[2] === path).flatMap((m) => m[1].split(",").map((x) => x.trim()).filter((x) => x && !x.startsWith("type ")).map((x) => x.split(" as ")[0])))];
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive || k === "toString" ? () => "#000" : k === "then" ? undefined : any), apply: () => any }); globalThis.__uiAny = any; globalThis.__opened = [];
  await build({ stdin: { contents: 'export { Files } from "./CardFiles.tsx"; export { ItemSheets } from "./itemSheets.tsx";', resolveDir: SRC, loader: "ts" }, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: join(dir, "u.cjs"), logLevel: "error", plugins: [{ name: "ui", setup(b) {
    b.onResolve({ filter: /./ }, (a) => (a.kind === "entry-point" || real.test(a.path) || /\.tsx$/.test(a.path) ? null : { path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: { "react/jsx-runtime": "exports.Fragment='F'; exports.jsx=exports.jsxs=(type,props)=>({type,props});", react: "exports.useEffect=()=>{}; exports.useState=(x)=>[typeof x==='function'?x():x,()=>{}]; exports.useRef=(x)=>({current:x}); exports.useCallback=(f)=>f; exports.useMemo=(f)=>f();", "react-native": `${names("react-native").map((n) => `exports.${n}=${JSON.stringify(n)};`).join("")} exports.StyleSheet={create:(x)=>x,absoluteFill:{}}; exports.Platform={OS:"android"}; exports.Linking={openURL:async(u)=>void __opened.push(u)};`, "@/src/i18n": "exports.useLang=()=>'th'; exports.getLang=()=>'th';", "expo-router": "exports.useFocusEffect=()=>{};", "@/src/components/ui/text": "exports.Text='Text'; exports.TextInput='TextInput';", "@/src/components/ui/page": "exports.useWideScreen=()=>false;", "react-native-safe-area-context": "exports.useSafeAreaInsets=()=>({bottom:0,top:0});", "@/src/lib/cal-date": "exports.dayOfIso=exports.dayOfMs=()=>'d'; exports.addDays=()=>''; exports.shortDate=()=>'x y'; exports.hhmm=()=>'1';", "./TopBar": "exports.KbTopBar='TopBar';", "./frame": "exports.OpenWeb='OpenWeb';", "./cardSheets": "exports.H2='H2';", "./api": "exports.kbErrorText=()=>'เหตุ';" }[a.path] ?? names(a.path).map((n) => `exports.${n}=globalThis.__uiAny;`).join("") }));
  } }] });
  const M = createRequire(join(dir, "x.js"))(join(dir, "u.cjs")); rmSync(dir, { recursive: true, force: true });
  const flat = (e) => (e == null || typeof e === "boolean" ? [] : Array.isArray(e) ? e.flatMap(flat) : typeof e !== "object" ? [{ text: String(e) }] : typeof e.type === "function" && e.type !== any ? flat(e.type(e.props)) : [{ type: e.type, ...e.props, style: Object.assign({}, ...[e.props.style].flat(9).filter((x) => x && typeof x === "object")) }, ...flat(e.props.children)]);
  return (c, p) => flat({ type: M[c], props: p });
})();
const OK_URL = "https://shark-in-th.b-cdn.net/t/t/attachment/a.jpg", BAD_URLS = ["https://evil.com/a.jpg", "http://shark.in.th/a.jpg", "https://shark.in.th@evil.com/a"];
const files7 = (l) => l.map((url, i) => ({ id: `f${i}`, name: `f${i}`, image: true, url, by: "", at: "", cover: i === 0, bytes: 5 }));
const ctl7 = (o = {}) => ({ sheet: null, target: null, photo: null, systemId: "s1", openSheet() {}, setPane() {}, showPhoto() {}, store: {}, ...o });
await test("ที่อยู่ที่ส่งให้ Image/Linking จริง: ตรงกับที่เซิร์ฟเวอร์ให้ทุกตัว ไม่มีโทเคน/หัวคำขอ/พารามิเตอร์เพิ่ม · โฮสต์อื่นไม่ถูกโหลดและไม่ถูกเปิด · รูปย่อถอดรหัสแบบย่อ", async () => {
  const list = files7([OK_URL, ...BAD_URLS]); list.push({ ...list[0], id: "d", image: false }, { ...list[1], id: "x", image: false }); const data = { can: { attach: true, dropFile: true }, card: { files: list, comments: [] }, uploads: [], now: 0 }; const shown = []; const l = ui("Files", { ctl: ctl7({ showPhoto: (id) => shown.push(id) }), data, wide: false });
  const imgs = l.filter((x) => x.type === "Image"); eq(imgs.map((x) => [x.source, x.resizeMethod, x.style.width, x.style.height]), [[{ uri: OK_URL }, "resize", 44, 44]], "รูปย่อ"); globalThis.__opened.length = 0; for (const x of l.filter((y) => /^kanban\.files\.open/.test(y.testID ?? ""))) x.onPress(); eq([globalThis.__opened, shown], [[OK_URL], ["f0"]], "เปิด");
  eq(["f0", "f1", "f2", "f3"].map((photo) => ui("ItemSheets", { ctl: ctl7({ photo }), data }).filter((x) => x.type === "Image").map((x) => [x.source, x.resizeMethod])), [[[{ uri: OK_URL }, "resize"]], [], [], []], "เต็มจอ");
});
await test("ปุ่ม + หายเมื่อแผ่นเปิดหรือไม่มีสิทธิ์ · แถวล้ม: เหตุตัวหนังสือ 16 · 422 ไม่มีปุ่มลองอีกครั้ง มีกากบาท", async () => {
  const up = (error) => ({ id: "u", file: { uri: "file:///a", name: "a", type: "image/png", size: 0 }, key: "k", busy: false, error }); const see = (o, can = true, error = { status: 422 }) => ui("Files", { ctl: ctl7(o), data: { can: { attach: can, dropFile: can }, card: { files: [], comments: [] }, uploads: [up(error)], now: 0 }, wide: false }); const ids = (l) => ["add", "retry", "forget"].map((x) => l.some((y) => y.testID === `kanban.files.${x}`));
  eq([ids(see({})), ids(see({ sheet: "attach" })), ids(see({}, false)), ids(see({}, true, { status: 500 }))], [[true, false, true], [false, false, true], [false, false, true], [true, true, true]], "ปุ่ม"); const l = see({}); const why = l.find((x) => x.accessibilityLiveRegion === "polite"); eq(why.style.fontSize >= 16, true, "ขนาด");
});

// ───────── บอร์ดในคลัง · การ์ดในคลัง ─────────
await test("บอร์ดถูกเก็บขณะเปิดการ์ด: แก้/แนบแล้วจอรู้ว่าอยู่ในคลัง ปุ่มหาย ไม่วน · ข้อความและไฟล์ที่ค้างไม่หาย · กู้บอร์ดแล้วส่งต่อได้", async () => {
  const k = await card(); await startEdit(k, "c1", "ค้าง"); const b = db.T.kanbanBoard.find((x) => x.id === "b1"); b.status = "ARCHIVED"; b.archivedAt = new Date(); void k.v.send(); await settle(80); k.v.attach([pick("ค้าง.png")]); await settle(120);
  if (NEXT) { eq([!!k.d.shelved, k.d.can.attach, k.c.some((x) => x.may.edit || x.may.drop), inDb("c1").body.includes("14")], [true, false, false, true], "รู้"); eq([k.v.editing, k.v.comment()], ["c1", "ค้าง"], "ข้อความ"); const n = net.asked.length; await settle(200); eq(net.asked.length, n, "ไม่วน"); b.status = "ACTIVE"; b.archivedAt = null; await k.v.reload(); await settle(60); void k.v.send(); await settle(80); eq(inDb("c1").body, "ค้าง", "ส่งต่อ"); }
  else { await k.v.reload(); await settle(); eq([!!k.d.shelved, k.d.can.attach, k.c.some((x) => x.may.edit || x.may.drop)], [true, false, false], "รุ่น production ยังยอมเขียน แต่จออ่านสถานะแล้วปิดปุ่ม"); }
});
await test("การ์ดในคลัง: อ่านได้ ไม่มีปุ่มแก้/ลบ/แนบ", async () => {
  Object.assign(db.T.kanbanCard.find((c) => c.id === "k1"), { status: "ARCHIVED", archivedAt: new Date() }); const k = await card(); eq([k.c.length, k.f.length, k.d.can.attach, k.d.can.dropFile, k.c.some((x) => x.may.edit || x.may.drop)], [6, 3, false, false, false], "จอ");
});

// ───────── ทั้งใบ ─────────
await test("ไม่มีโทเคนหรือเนื้อไฟล์ใน URL ใด · โค้ดของใบนี้ไม่ประกอบโทเคนเข้ากับที่อยู่ · ไม่ดึงไฟล์จากโฮสต์อื่น", async () => {
  const k = await card(); await startEdit(k, "c1", "x"); void k.v.send(); k.v.attach([pick("a.png")]); await settle(100); k.v.store.dropFile("f2"); k.v.dropComment("c3"); await settle(80); if (net.urls.length < 8) throw new Error("ยิงน้อยไป");
  for (const u of net.urls) if (/tok|bearer|base64|access_token/i.test(u)) throw new Error(`หลุด: ${u}`);
  for (const f of ["CardFiles.tsx", "itemSheets.tsx", "filePick.ts", "files.ts"]) { const s = readFileSync(join(SRC, f), "utf8"); if (/getToken|authorization|Bearer|[?&]token=/.test(s)) throw new Error(`${f} แตะโทเคน`); if (/\bAlert\b/.test(s)) throw new Error(`${f} ใช้ Alert`); }
});
await test("วาดไม่วน: เปิดการ์ดที่มีความเห็น/ไฟล์แล้วนิ่ง · แก้หนึ่งครั้งวาดไม่กี่ครั้ง", async () => {
  const k = await card("k1", 60); const n = k.r.renders; await settle(200); eq(k.r.renders, n, "นิ่ง"); await startEdit(k, "c1", "y"); void k.v.send(); await settle(80); if (k.r.renders - n > 12) throw new Error(`วาด ${k.r.renders - n} ครั้ง`);
});
await test("ข้อความใหม่มีครบสองภาษา ตัวแปรตรงกัน และไม่มีคำของ AI เรา", async () => {
  const s = readFileSync(join(SRC, "strings.ts"), "utf8"); const [th, en] = [s.slice(0, s.indexOf("const en")), s.slice(s.indexOf("const en"))]; const get = (x) => new Map([...x.matchAll(/^  (\w+): "((?:[^"\\]|\\.)*)"/gm)].map((m) => [m[1], m[2]])); const [a, b] = [get(th), get(en)];
  for (const k of [...a.keys()].filter((k) => /^(file|comment|attach|upload|from[CLF]|no(Camera|Photos|Files|Way)|pickBroken|toSettings|cannotAttach|photoWord)/.test(k))) { if (!b.get(k)) throw new Error(`ไม่มีอังกฤษ ${k}`); eq((b.get(k).match(/\{\w+\}/g) ?? []).sort(), (a.get(k).match(/\{\w+\}/g) ?? []).sort(), k); if (/shark/i.test(a.get(k) + b.get(k))) throw new Error(k); }
});

rmSync(TMP, { recursive: true, force: true });
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} ผ่าน · เซิร์ฟเวอร์${NEXT ? "รุ่นถัดไป" : "รุ่น production"}`);
process.exit(bad.length ? 1 : 0);
