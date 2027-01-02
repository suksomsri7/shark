// ภาพ + พฤติกรรมของจอ CRM ชุด C5 ส่วน ก (ข้อมูลจำลอง) บน Expo web — ต่อยอดจาก shoot-crm-c4.mjs/r3-flows.mjs (patchDist ตัวเดียวกัน)
//   ใช้: ISO_MEM=6G bash scripts/iso.sh env QC_DIST=<สำเนาของ apps/mobile/dist จาก export-web.sh> [SHOTS=search,quote] node ledger/native-plan/crm/tools/shoot-crm-c5.mjs
//   เซิร์ฟเวอร์จำลองมีสถานะ: ดีล/รายการ/เอกสารเปลี่ยนตามคำสั่งที่รับ · จำคำตอบตาม Idempotency-Key · ยอดรวมบวก `skew` เพื่อพิสูจน์ว่าจอไม่คิดยอดเอง
//   ผลตรวจ (เนื้อคำขอ · ผ่าน/ไม่ผ่าน) → c5-shots/c5-mock.json · ภาพคู่ "แบบ|จอจริง" → c5-shots/pair-*.png
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { patchDist } from "./r3-flows.mjs";
import { SCENES as C5 } from "./c5-flows.mjs";
import { SCENES as R1 } from "./r1-flows.mjs";
import { SCENES as R2 } from "./r2-flows.mjs";
import { SCENES as M } from "./m-flows.mjs";
import { SCENES as B0, answerB } from "./b-flows.mjs";
import { SCENES as BR1 } from "./br1-flows.mjs"; // SCENES=br1 = ฉากรอบแก้ R1 ของ C5 ส่วน ข (ผู้ทดสอบ)
import { SCENES as BR2 } from "./br2-flows.mjs"; // SCENES=br2 = ฉากรอบแก้ R2
import { SCENES as C6 } from "./c6-flows.mjs"; // SCENES=c6 = ฉากของ C6 เก็บงานฝั่งจอ
import { SCENES as C13 } from "./c13-flows.mjs"; // SCENES=c13 = แถวสมาชิกบนจอลูกค้า
import { SCENES as DE, MOCK_DIR as DE_MOCK } from "./d-erase-flows.mjs"; // SCENES=d-erase = ลบข้อมูลส่วนบุคคลแบบรอ 7 วัน
const B = process.env.SCENES === "d-erase" ? DE : process.env.SCENES === "c13" ? C13 : process.env.SCENES === "c6" ? C6 : process.env.SCENES === "br2" ? BR2 : process.env.SCENES === "br1" ? BR1 : B0; // SCENES=b = C5 ส่วน ข · โลกที่มี w.b ตอบด้วย answerB (รุ่นใหม่/รุ่นเก่าแบบเข้มงวด)
const ISB = ["b", "br1", "br2", "c6", "c13", "d-erase"].includes(process.env.SCENES);
// SCENES=r1 = ฉากรอบ R1 เท่านั้น · SCENES=all = ทั้งสองชุด · ปริยาย = ชุด C5 เดิม
const SCENES = ISB ? B : process.env.SCENES === "m" ? M : process.env.SCENES === "r2" ? R2 : process.env.SCENES === "r1" ? R1 : process.env.SCENES === "all" ? [...C5, ...R1] : process.env.SCENES === "all2" ? [...C5, ...R1, ...R2] : C5;

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.QC_OUT ?? join(HERE, process.env.SCENES === "d-erase" ? "../d-erase-shots" : process.env.SCENES === "c13" ? "../c13-shots" : process.env.SCENES === "c6" ? "../c6-shots" : ISB ? "../c5b-shots" : "../c5-shots"));
const MOCK = process.env.SCENES === "d-erase" ? DE_MOCK : join(HERE, "../mockups/png");
const DIST = resolve(process.env.QC_DIST ?? "/tmp/crm-c5/dist");
const PORT = Number(process.env.QC_PORT ?? 4796);
const NOW = "2024-12-25T09:00:00+07:00"; // ปฏิทิน 2024 ตามแบบ
mkdirSync(OUT, { recursive: true });
patchDist(DIST);

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2" };
const server = await new Promise((ok) => {
  const s = createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://x");
    let f = join(DIST, decodeURIComponent(u.pathname));
    if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) f = join(DIST, "index.html");
    res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
    res.end(readFileSync(f));
  });
  s.listen(PORT, "127.0.0.1", () => ok(s));
});
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (s) => new Date(s).toISOString();
const clone = (x) => JSON.parse(JSON.stringify(x));

// ───────── โลกจำลองต่อหนึ่งหน้า ─────────
const STAGES = [["s1", "ลูกค้าใหม่", "OPEN"], ["s2", "เสนอราคา", "OPEN"], ["s3", "ต่อรอง", "OPEN"], ["s4", "ชนะ", "WON"], ["s5", "แพ้", "LOST"]].map(([id, name, kind]) => ({ id, name, kind }));
const ST2 = [["q1", "นัดสำรวจ", "OPEN"], ["q2", "ชนะ", "WON"]].map(([id, name, kind]) => ({ id, name, kind }));
const PIPES = [{ id: "p1", name: "ขายทริป", isDefault: true, archivedAt: null, stages: STAGES.map((s, i) => ({ ...s, sortOrder: i })) }, { id: "p2", name: "งานองค์กร", isDefault: false, archivedAt: null, stages: ST2.map((s, i) => ({ ...s, sortOrder: i })) }, { id: "p3", name: "สายงานเก่า", isDefault: false, archivedAt: "2024-01-01T00:00:00Z", stages: ST2.map((s, i) => ({ ...s, sortOrder: i })) }];
const OWNERS = [{ id: "u1", name: "ธนา", me: true }, { id: "u3", name: "ปุ๊ก", me: false }];
const line = (id, name, qty, unit, o = {}) => ({ id, productId: null, name, qty, unitPriceSatang: unit, discountBp: 0, vatRateBp: null, note: null, ...o });
const LINES = () => [line("l1", "ทริปดำน้ำ 2 ไดฟ์", 12, 650000), line("l2", "เช่าอุปกรณ์ครบชุด", 12, 100000), line("l3", "รถรับส่ง", 2, 300000)];
export const QUOTE = { id: "doc-q", docType: "QUOTATION", docNo: "QT-2569-0142", status: "AWAITING_ACCEPT", grandTotal: 10272000 };
export const INV = { id: "doc-i", docType: "INVOICE", docNo: "IV-2569-0077", status: "AWAITING_PAYMENT", grandTotal: 10272000 };
const act = (id, type, title, at, o = {}) => ({ id, type, title, body: null, direction: null, outcome: null, ownerName: "ธนา", dueAt: null, startAt: null, doneAt: null, createdAt: T(at), contactId: "c1", contactName: "คุณมานพ ศรีสุข", companyName: null, dealId: "d1", dealTitle: "ทริปดำน้ำกรุ๊ป 12 คน", ...o });
const ACTS = () => [
  act("t1", "CALL", "โทรออก", "2024-12-25T08:12:00+07:00", { direction: "OUT", outcome: "รับสาย", body: "ลูกค้าขอราคารวมที่พัก 1 คืน จะยืนยันจำนวนคนบ่ายนี้", doneAt: T("2024-12-25T08:12:00+07:00") }),
  act("t2", "NOTE", "ส่งใบเสนอราคาทางไลน์แล้ว", "2024-12-24T16:40:00+07:00", { body: "ส่งใบเสนอราคาทางไลน์แล้ว" }),
  act("t3", "NOTE", "บันทึกยาว", "2024-12-19T10:00:00+07:00", { ownerName: "ปุ๊ก", body: Array.from({ length: 12 }, (_, i) => `บรรทัดที่ ${i + 1} รายละเอียดทริปที่คุยกับลูกค้า`).join("\n") }),
];
function world(o = {}) {
  const deal = (id, title, value, stageId, x = {}) => ({ id, title, valueSatang: value, stageId, pipelineId: "p1", expectedCloseAt: "2024-12-30", nextStep: null, ownerUserId: "u1", forecastCategory: "BEST_CASE", discountBp: 0, hasPendingLines: false, quotationDocId: null, invoiceDocId: null, lines: [], docs: [], contactId: "c1", contactName: "คุณมานพ ศรีสุข", company: "อันดามัน ทัวร์", history: [], ...x });
  const w = {
    deals: {
      d1: deal("d1", "ทริปดำน้ำกรุ๊ป 12 คน", 9600000, "s2", { lines: LINES(), history: [{ id: "h1", fromStageName: null, toStageName: "ลูกค้าใหม่", byName: "ธนา", enteredAt: T("2024-12-10T09:00:00+07:00") }, { id: "h2", fromStageName: "ลูกค้าใหม่", toStageName: "เสนอราคา", byName: "ธนา", enteredAt: T("2024-12-20T09:00:00+07:00") }] }),
      n1: deal("n1", "ทริปบริษัทประจำปี", 6000000, "s1", { history: [{ id: "h3", fromStageName: null, toStageName: "ลูกค้าใหม่", byName: "ธนา", enteredAt: T("2024-12-12T09:00:00+07:00") }] }),
      z1: deal("z1", "ดีลเปล่า", 0, "s1"),
      w1: deal("w1", "ทริปปิดแล้ว", 5000000, "s4"),
      x1: deal("x1", "ทริปที่แพ้", 4000000, "s5", { lostReason: "ราคาสูงไป" }),
    },
    acts: ACTS(), skew: 0, keys: new Map(), seq: 0,
  };
  o.setup?.(w);
  return w;
}
const compute = (w, d) => {
  const rows = d.lines.map((x) => ({ ...x, amountSatang: Math.round((x.qty * x.unitPriceSatang * (10000 - x.discountBp)) / 10000) }));
  const sub = rows.reduce((n, x) => n + x.amountSatang, 0), disc = Math.round((sub * d.discountBp) / 10000);
  return { rows, sub, disc, total: rows.length ? sub - disc + w.skew : d.valueSatang };
};
const viewDeal = (w, d) => {
  const m = compute(w, d);
  const stages = PIPES.find((p) => p.id === d.pipelineId).stages;
  return { deal: { ...d, valueSatang: m.total, lines: undefined, docs: undefined, history: undefined }, pipeline: { id: d.pipelineId, name: PIPES.find((p) => p.id === d.pipelineId).name }, stages, lines: m.rows, subtotalSatang: m.sub, discountSatang: m.disc, docs: d.docs, quotationDiffers: !!d.differs, history: d.history, timeline: [...w.acts.filter((a) => a.dealId === d.id).slice(0, 30).map(() => ({ kind: "ACTIVITY" })), ...d.history.map(() => ({ kind: "STAGE" }))], company: d.company ? { name: d.company } : null, contact: { id: d.contactId, name: d.contactName }, owner: d.ownerUserId ? { name: OWNERS.find((o) => o.id === d.ownerUserId)?.name } : null, lostReason: d.lostReason ? { label: d.lostReason } : null };
};
const person = (id, name, o = {}) => ({ id, name, firstName: name, lastName: null, phone: o.phone ?? "0812345678", email: "manop@andaman.co", jobTitle: null, companyId: "f1", companyName: o.co ?? "อันดามัน ทัวร์", leadStatus: "QUALIFIED", ownerUserId: "u1", ownerName: "ธนา", tags: [], sourceKind: null, archivedAt: null, createdAt: T("2024-12-01T09:00:00+07:00"), marketingOptOut: false, trackingOptOut: false });
const PEOPLE = [person("c1", "คุณมานพ ศรีสุข"), person("c2", "คุณเจน", { co: null, phone: "0899990000" })];
const FIRMS = [{ id: "f1", name: "อันดามัน ทัวร์", industry: "บริษัททัวร์", openDealCount: 2, archivedAt: null, ownerUserId: "u1" }, { id: "f2", name: "มานพ การค้า", industry: null, openDealCount: 0, archivedAt: null, ownerUserId: "u1" }];

class Err { constructor(status, code, th) { this.status = status; this.body = { error: { code, message_th: th, message_en: `EN: ${code}` } }; } }
const nf = (x) => new Err(404, "not_found", `ไม่พบ${x}`);
/** คำตอบของเซิร์ฟเวอร์จำลอง (เปลี่ยนสถานะโลกด้วย) */
function answer(w, spec, m, r, q, b) {
  let x;
  if (m === "GET" && r === "/search") {
    const s = q.get("q").trim(), hit = (t) => (t ?? "").includes(s);
    if (w.many) return { contacts: Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, name: `คุณมานพ คนที่ ${i + 1}`, companyName: null })), companies: [], deals: [{ id: "d1", title: "ทริปมานพ", stageName: "เสนอราคา", kind: "OPEN", valueSatang: 9600000, contactName: null }] };
    const leak = w.leak ? { phone: "0812345678", email: "manop@andaman.co", matchedOn: "phone" } : {}; // เซิร์ฟเวอร์จริงไม่ส่งช่องนี้ — ใส่เพื่อดูว่าจอเผลอแสดงไหม
    return {
      contacts: PEOPLE.filter((c) => hit(c.name) || (!w.staff && c.phone.includes(s))).map((c) => ({ id: c.id, name: c.name, companyName: c.companyName, leadStatus: c.leadStatus, ownerName: "ธนา", ...leak })),
      companies: FIRMS.filter((c) => hit(c.name) && (c.id === "f1" || w.firm2)).map((c) => ({ id: c.id, name: c.name, industry: c.industry, openDealCount: 99 })),
      deals: Object.values(w.deals).filter((d) => ["d1", "n1"].includes(d.id) && (hit(d.title) || hit(d.contactName))).map((d) => ({ id: d.id, title: d.title, stageName: PIPES[0].stages.find((k) => k.id === d.stageId)?.name ?? "", kind: "OPEN", valueSatang: compute(w, d).total, contactName: "คุณมานพ" })),
    };
  }
  if (m === "GET" && r === "/deals/owners") return { items: OWNERS };
  if (m === "GET" && (r === "/deals/lost-reasons" || r === "/deals/stage-fields")) return { items: [] };
  if (m === "GET" && r === "/pipelines") return { items: w.onePipe ? PIPES.slice(0, 1) : PIPES };
  if (m === "GET" && r === "/deals/board") {
    const all = w.noDeals ? [] : Object.values(w.deals).filter((d) => d.pipelineId === "p1" && (!q.get("owner") || d.ownerUserId === q.get("owner")));
    return { pipeline: { id: "p1", name: "ขายทริป" }, columns: STAGES.map((s) => { const cards = all.filter((d) => d.stageId === s.id); return { stageId: s.id, name: s.name, kind: s.kind, count: cards.length, sumSatang: cards.reduce((n, d) => n + compute(w, d).total, 0), cards: cards.map((d) => ({ id: d.id, title: d.title, companyName: d.company, contactName: d.contactName, valueSatang: compute(w, d).total, ownerName: OWNERS.find((o) => o.id === d.ownerUserId)?.name ?? null, stalledAt: null, nextActivityAt: null, kind: s.kind })) }; }) };
  }
  if ((x = /^\/deals\/([^/]+)(?:\/(stage|owner|pipeline|reopen|lines|quotation|invoice))?$/.exec(r))) {
    const d = w.deals[x[1]], op = x[2];
    if (!d || d.hiddenNow) return nf("ดีล");
    const kind = PIPES.find((p) => p.id === d.pipelineId).stages.find((s) => s.id === d.stageId).kind;
    if (!op && m === "GET") return viewDeal(w, d);
    if (!op && m === "PATCH") { Object.assign(d, b); return { dealId: d.id }; }
    if (!op && m === "DELETE") { delete w.deals[d.id]; return { ok: true }; }
    if (op === "stage") { d.stageId = b.stageId; return { ok: true }; }
    if (op === "owner") { if (w.ownerApproval) return new Err(409, "approval_required", "ส่งขออนุมัติแล้ว"); d.ownerUserId = b.ownerUserId; if (w.loseSight) d.hiddenNow = true; return { ok: true }; }
    if (op === "pipeline") { d.pipelineId = b.pipelineId; d.stageId = PIPES.find((p) => p.id === b.pipelineId).stages[0].id; return { ok: true }; }
    if (op === "reopen") { if (kind === "OPEN") return new Err(409, "conflict", "ดีลเปิดอยู่แล้ว"); d.stageId = b.stageId; d.lostReason = null; return { ok: true }; }
    if (op === "lines") { d.lines = b.lines.map((k) => line(`l${++w.seq}n`, k.name, k.qty, k.unitPriceSatang, { discountBp: k.discountBp ?? 0, vatRateBp: k.vatRateBp ?? null, note: k.note ?? null, productId: k.productId ?? null })); d.discountBp = b.discountBp ?? 0; return { ok: true }; }
    if (op === "quotation" || op === "invoice") {
      const type = op === "quotation" ? "QUOTATION" : "INVOICE", had = d.docs.find((k) => k.docType === type);
      if (had && !w.dupDocs) return { docId: had.id, created: false };
      w.made = (w.made ?? 0) + 1;
      const doc = { id: `made${w.made}`, docType: type, docNo: null, status: "DRAFT", grandTotal: Math.round(compute(w, d).total * 1.07) };
      d.docs.push(doc); if (type === "QUOTATION") d.quotationDocId = doc.id; else d.invoiceDocId = doc.id;
      return { docId: doc.id, created: true };
    }
  }
  if (m === "GET" && r === "/activities" && w.c6notes && q.get("scope") === "mine" && q.get("type") === "NOTE") return { items: w.acts.filter((a) => a.type === "NOTE" && a.dealId === q.get("dealId") && a.ownerName === "ธนา"), nextCursor: null }; // C6: โน้ตของเราเองในดีล (ตามที่แอปถามก่อนส่งซ้ำ)
  if (m === "GET" && r === "/activities") {
    if (q.get("scope") === "mine") return { items: q.get("status") === "overdue" ? [act("o1", "CALL", "โทรตามใบเสนอราคา", "2024-12-20T09:00:00+07:00", { contactName: "คุณศิริพร", dealTitle: "คอร์ส Open Water", dueAt: T("2024-12-23T10:00:00+07:00") })] : [["o2", "CALL", "โทรยืนยันจำนวนคน", "14:00"], ["o3", "TASK", "ส่งใบเสนอราคาเรือเหมาลำ", "16:00"], ["o4", "MEETING", "นัดพบที่ร้าน ดูอุปกรณ์", "17:30"]].map(([id, ty, ti, hm]) => act(id, ty, ti, "2024-12-24T09:00:00+07:00", { dueAt: T(`2024-12-25T${hm}:00+07:00`) })), nextCursor: null };
    if (q.get("status")) return { items: q.get("status") === "pending" && q.get("dealId") === "d1" ? [act("k1", "CALL", "โทรยืนยันจำนวนคน", "2024-12-24T09:00:00+07:00", { dueAt: T("2024-12-25T14:00:00+07:00") })] : [], nextCursor: null };
    const all = w.acts.filter((a) => (q.get("dealId") ? a.dealId === q.get("dealId") : a.contactId === q.get("contactId")) && (!q.get("type") || a.type === q.get("type"))).sort((a, c) => (a.createdAt < c.createdAt ? 1 : -1));
    const take = Number(q.get("take") ?? 30), at = Number(q.get("cursor") ?? 0), from = w.overlap && at ? at - 2 : at; // overlap = หน้าถัดไปมีแถวซ้ำสองแถว (มีของใหม่แทรกระหว่างเลื่อน)
    return { items: all.slice(from, at + take), nextCursor: at + take < all.length ? String(at + take) : null };
  }
  if (m === "POST" && r === "/activities") { w.acts.unshift(act(`new${++w.seq}`, b.type, b.title, NOW, { body: b.body ?? null, dealId: b.dealId ?? null, contactId: b.contactId ?? null })); return { activityId: `new${w.seq}` }; }
  if (m === "GET" && r === "/contacts") return { items: q.get("leadStatus") ? [] : PEOPLE, nextCursor: null };
  // R1: contacts.brief — ตอบเฉพาะลูกค้าที่ผู้ใช้เห็น (w.brief: "sees" ปริยาย · 404/403 = ข้อผิดพลาด · "empty" = ไม่เห็น ตอบรายการว่าง)
  if (m === "GET" && r === "/contacts/brief") { if (w.brief === 404) return nf("ลูกค้า"); if (w.brief === 403) return new Err(403, "scope_missing", "ไม่มีสิทธิ์"); return { items: w.brief === "empty" ? [] : (q.get("ids") ?? "").split(",").filter(Boolean).map((id) => ({ contactId: id, name: "x" })) }; }
  if (m === "GET" && (x = /^\/contacts\/([^/]+)$/.exec(r))) { const c = PEOPLE.find((k) => k.id === x[1]); return c ? { contact: { ...c, phone: w.staff ? "xxxxxxx678" : c.phone, email: w.staff ? "m***@andaman.co" : c.email }, owner: { id: "u1", name: "ธนา" }, company: c.companyName ? { id: "f1", name: c.companyName } : null, deals: [], timeline: w.acts.map(() => ({})), consent: { memberLinked: false, optOut: false, trackingOptOut: false, channels: [] } } : nf("ลูกค้า"); }
  if (m === "GET" && r === "/companies") return { items: FIRMS, total: 2, nextCursor: null };
  if (m === "GET" && (x = /^\/companies\/([^/]+)$/.exec(r))) { const f = FIRMS.find((k) => k.id === x[1]); return f ? { company: { ...f, phone: "076123456", email: "info@andaman.co" }, owner: { id: "u1", name: "ธนา" }, kpis: { openDealCount: 2, wonDealCount: 1, wonValueSatang: 100, outstandingSatang: 0 }, contacts: [], deals: [], documents: [], timeline: [], accountLinked: false } : nf("บริษัท"); }
  return null;
}

// ───────── รัน ─────────
const cors = { "access-control-allow-origin": "*", "access-control-expose-headers": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=/tmp/crm-c5/chr-${process.pid}`] });
const only = process.env.SHOTS?.split(",").map((s) => s.trim());
const results = [];
const sel = (id) => `[data-testid="${id}"]`;
try {
  for (const spec of SCENES) {
    if (only && !only.some((p) => spec.name.startsWith(p))) continue;
    const size = spec.size ?? { w: 390, h: 844, dsf: 2 }, dark = !!spec.dark;
    const page = await browser.newPage();
    await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: size.dsf ?? 2 });
    await page.emulateTimezone("Asia/Bangkok");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
    await page.setRequestInterception(true);
    const w = world(spec);
    const st = { w, bodies: [], reqs: [], rules: [], held: [], checks: [], shots: [], unmocked: [], errors: [] };
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host !== "shark.in.th") return void req.continue();
      let ent = null;
      const j = (status, body) => { try { void req.respond({ status, headers: ent?.replay && w.replayHeader ? { ...cors, "Idempotent-Replayed": "true" } : cors, contentType: "application/json", body: JSON.stringify(body) }).catch(() => {}); } catch {} };
      const m = req.method(), p = u.pathname, q = u.searchParams;
      if (m === "OPTIONS") return void req.respond({ status: 204, headers: cors, body: "" });
      if (p === "/api/mobile/me") return j(200, { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: spec.role ?? "OWNER", logoUrl: null, businessType: null, branding: null }] });
      if (p === "/api/mobile/secretary/systems") return j(200, { items: spec.noSystems ? [] : [{ key: "s-crm1", kind: "system", code: "CRM", href: "/app/sys/crm1", label: spec.label ?? "ขายทริปและคอร์ส", badge: 0 }] });
      if (p.startsWith("/api/mobile/v1/member/") && spec.memberApi) { const a = spec.memberApi(m, p.slice("/api/mobile/v1/member".length), req.headers()["x-shark-system"] ?? null, st); return a ? j(200, { data: a }) : j(404, { error: { code: "not_found" } }); } // จอของระบบสมาชิกที่ CRM เปิดไป (C13)
      if (!p.startsWith("/api/mobile/v1/crm")) return j(404, { error: { code: "not_found" } });
      const r = p.slice("/api/mobile/v1/crm".length), key = req.headers()["idempotency-key"] ?? null, line = `${m} ${r}${decodeURIComponent(u.search)}`;
      const b = m === "GET" ? null : JSON.parse(req.postData() ?? "null");
      ent = { m, r, q: u.search, key, body: b, t: Date.now(), out: null };
      st.reqs.push(ent); if (m !== "GET") st.bodies.push(ent);
      // กติกา: { re, how: "never"(ไปไม่ถึง) | "lost"(ทำแล้วคำตอบหาย) | "err" | "hold" | "delay", n: กี่ครั้ง }
      const rule = st.rules.find((z) => z.re.test(line) && (z.n === undefined || z.n > 0));
      if (rule?.n) rule.n--;
      const drop = () => { ent.out = rule.how; const cut = () => { try { void req.abort("connectionreset").catch(() => {}); } catch {} }; if (rule.ms) setTimeout(cut, rule.ms); else cut(); };
      if (rule?.how === "never") return drop();
      if (rule?.how === "err") { ent.out = rule.status; return j(rule.status, { error: { code: rule.code ?? "internal", message_th: rule.th ?? "ขัดข้อง", message_en: rule.en ?? "error" } }); }
      const run = () => {
        if (key && w.keys.has(key)) { ent.replay = true; return w.keys.get(key); }
        const base = () => answer(w, spec, m, r, q, b), prior = () => (w.b ? answerB({ w, m, r, q, b, Err, compute, base }) : base()), a = spec.answer ? spec.answer({ w, m, r, q, b, Err, prior }) : prior(); // spec.answer = ฉากตอบคำสั่งใหม่เอง แล้วส่งต่อของเดิม
        const v = a === null ? { status: 404, body: { error: { code: "not_found" } } } : a instanceof Err ? { status: a.status, body: a.body } : { status: 200, body: { data: a } };
        if (a === null) st.unmocked.push(line);
        if (key && !(w.b && v.body.error?.code === "state_conflict")) w.keys.set(key, v); // state_conflict ไม่ถูกจำ (สัญญา C2b)
        return v;
      };
      if (rule?.how === "hold" && rule.status) return void st.held.push(() => { ent.out = rule.status; j(rule.status, { error: { code: rule.code ?? "internal", message_th: rule.th ?? "ขัดข้อง", message_en: rule.en ?? "error" } }); }); // hold + status = ค้างไว้แล้วตอบข้อผิดพลาดตอนปล่อย (ไม่ทำคำสั่ง)
      if (rule?.how === "hold") { const v = rule.early ? run() : null; return void st.held.push(() => { const k = v ?? run(); ent.out = k.status; j(k.status, clone(k.body)); }); }
      const v = clone(run()); ent.out = v.status;
      if (rule?.how === "lost") return drop();
      if (rule?.how === "delay") return void setTimeout(() => j(v.status, v.body), rule.ms);
      j(v.status, v.body);
    });
    await page.evaluateOnNewDocument((mode, lang, nowIso) => {
      localStorage.clear();
      localStorage.setItem("shark_theme", mode); localStorage.setItem("shark_token", "qc-mock"); localStorage.setItem("shark_tenant", "t1"); localStorage.setItem("shark_lang", lang);
      const RD = Date, delta = RD.parse(nowIso) - RD.now();
      class FD extends RD { constructor(...a) { if (a.length === 0) super(RD.now() + delta); else super(...a); } static now() { return RD.now() + delta; } }
      globalThis.Date = FD;
      window.__opened = []; window.open = (u) => { window.__opened.push(String(u).replace(/\d/g, "#")); return null; };
    }, dark ? "dark" : "light", spec.lang ?? "th", spec.now ?? NOW);
    page.on("pageerror", (e) => st.errors.push("pageerror: " + String(e.message).slice(0, 300)));
    for (const x of spec.rules ?? []) st.rules.push({ ...x });
    const h = {
      page, st, w, sleep, spec,
      ck: (what, pass, ev = null) => { st.checks.push({ what, pass: !!pass, ev }); console.log(`   ${pass ? "✓" : "✗"} ${what}${ev === null ? "" : " · " + JSON.stringify(ev).slice(0, 460)}`); },
      // ม่านเปิดแอป (launch-overlay) คลุมจอช่วงแรก ⇒ รอให้หายก่อนแตะ
      goto: async (route) => { await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 90000 }); await sleep(600); await h.gone("launch-overlay", 30000); },
      wait: (id, t = 20000) => page.waitForSelector(sel(id), { timeout: t }).catch(() => { throw new Error(`ไม่พบ ${id}`); }),
      gone: (id, t = 12000) => page.waitForFunction((s) => !document.querySelector(s), { timeout: t }, sel(id)).then(() => true, () => false),
      has: async (id) => !!(await page.$(sel(id))),
      text: (id) => page.evaluate((s) => document.querySelector(s)?.innerText?.replace(/\n+/g, " | ") ?? null, sel(id)),
      val: (id) => page.$eval(sel(id), (e) => e.value),
      off: (id) => page.evaluate((s) => { const e = document.querySelector(s); return !e ? null : e.getAttribute("aria-disabled") === "true" || e.disabled === true; }, sel(id)),
      tap: async (id, ms = 500) => { await h.wait(id); await page.$eval(sel(id), (e) => e.scrollIntoView({ block: "nearest" })); await page.click(sel(id)); await sleep(ms); },
      /** แตะตรงพิกัดโดยไม่สนว่าปิดอยู่ */
      poke: async (id, n = 1) => { const p = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel(id)); if (p) for (let i = 0; i < n; i++) await page.mouse.click(p[0], p[1]); },
      type: async (id, v, clear = true) => { await h.wait(id); await page.click(sel(id)); if (clear) { await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace"); } if (v) await page.type(sel(id), v); await sleep(250); },
      body: async () => String(await page.evaluate(() => document.body.innerText)).replace(/\n+/g, " | "),
      ids: (p) => page.evaluate((x) => [...new Set([...document.querySelectorAll(`[data-testid^="${x}"]`)].filter((e) => e.getClientRects().length).map((e) => e.getAttribute("data-testid")))], p),
      shot: async (n = spec.name) => { st.shots.push(n); await page.evaluate(() => document.fonts.ready).catch(() => {}); await sleep(450); await page.screenshot({ path: join(OUT, `${n}.png`) }); },
      release: () => st.held.splice(0).forEach((f) => f()),
      /** คำสั่งเขียนตั้งแต่ตำแหน่ง n */
      sent: (n = 0) => st.bodies.slice(n).map((x) => ({ r: `${x.m} ${x.r}`, body: x.body, key: x.key?.slice(-6), out: x.replay ? `${x.out} (ตอบซ้ำ)` : x.out })),
      gets: (re) => st.reqs.filter((x) => x.m === "GET" && re.test(`${x.r}${decodeURIComponent(x.q)}`)),
      url: () => page.url().replace(BASE, ""),
      /** กล่องของแผ่น: ปุ่มหลักอยู่ในจอและไม่ถูกบัง */
      seen: (id) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), k = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { top: Math.round(b.top), bottom: Math.round(b.bottom), vh: innerHeight, right: Math.round(b.right), vw: innerWidth, clear: !!k && (e.contains(k) || k.contains(e)) && b.top >= 0 && b.bottom <= innerHeight }; }, sel(id)),
      rows: (prefix) => page.evaluate((p) => [...document.querySelectorAll(`[data-testid^="${p}"]`)].filter((e) => e.getClientRects().length).map((e) => [e.getAttribute("data-testid").slice(p.length), e.innerText.replace(/\n+/g, " | "), e.getAttribute("aria-disabled") === "true"]), prefix),
    };
    console.log(`== ${spec.name}`);
    try { await h.goto(spec.route); if (spec.ready !== null) await h.wait(spec.ready); await sleep(spec.settle ?? 1500); await spec.run(h); } catch (e) { h.ck("ฉากจบโดยไม่ล้ม", false, String(e.message).slice(0, 260)); await page.screenshot({ path: `/tmp/crm-c5/fail-${spec.name}.png` }).catch(() => {}); }
    if (st.errors.length) h.ck("ไม่มี pageerror", false, st.errors);
    results.push({ scene: spec.name, checks: st.checks, shots: st.shots, writes: st.bodies.map(({ m, r, key, body, out, replay }) => ({ r: `${m} ${r}`, key, body, out, replay })), unmocked: [...new Set(st.unmocked)] });
    if (spec.mock) for (const [mock, shot] of spec.mock) { const a = join(MOCK, `${mock}.png`), b = join(OUT, `${shot}.png`); if (existsSync(a) && existsSync(b)) execFileSync("convert", [a, "-background", "gray50", "-gravity", "east", "-splice", "8x0", b, "+append", join(OUT, `${ISB ? "b-" : ""}pair-${mock}.png`)]); }
    await page.close();
  }
} finally {
  await browser.close(); server.close();
  const f = join(OUT, ISB ? "b-mock.json" : "c5-mock.json"), old = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
  const names = new Set(results.map((x) => x.scene)), all = [...old.filter((x) => !names.has(x.scene)), ...results];
  writeFileSync(f, JSON.stringify(all, null, 1));
  const n = (l) => l.flatMap((x) => x.checks);
  console.log(`รอบนี้ ${results.length} ฉาก · ${n(results).length} ข้อ · ล้ม ${n(results).filter((x) => !x.pass).length} — ทั้งไฟล์ ${all.length} ฉาก · ${n(all).length} ข้อ · ล้ม ${n(all).filter((x) => !x.pass).length}`);
  for (const x of results) for (const c of x.checks) if (!c.pass) console.log(`  ✗ ${x.scene}: ${c.what} ${JSON.stringify(c.ev).slice(0, 300)}`);
}
