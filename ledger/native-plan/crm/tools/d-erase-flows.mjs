// ฉากของ D-E5 ลบข้อมูลส่วนบุคคลของลูกค้าแบบรอ 7 วัน (ข้อมูลจำลองล้วน) — SCENES=d-erase ผ่าน shoot-crm-c5.mjs · ภาพ d-erase-shots/e5-* · ภาพคู่ b-pair-d-erase-*.png
//   เซิร์ฟเวอร์จำลองตามสัญญา D-E3E4-notes.md + R1–R4 (ข้อความผิดพลาดคัดจาก erase-wait.ts · http-errors.ts · app-gateway.ts ของเซิร์ฟเวอร์จริง): คำขอเก็บเป็นสถานะ · ช่องแปลกปลอม = 422 · ไม่มีสิทธิ์ = 403 · รุ่นเก่า = ไม่มีช่องใหม่และคำสั่งใหม่ตอบ 404
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { C, CR, CU, N, TAB, NEW } from "./b-flows.mjs";

/** ร่างที่เจ้าของอนุมัติอยู่ที่สาขาเอกสารของ CRM (ยังไม่ได้รวมเข้าสาขานี้) */
const MINE = join(dirname(fileURLToPath(import.meta.url)), "../mockups/d-erase");
export const MOCK_DIR = existsSync(MINE) ? MINE : "/root/projects/shark-native-crm/ledger/native-plan/crm/mockups/d-erase";

const NOW = "2025-01-01T09:00:00+07:00", iso = (x) => new Date(x).toISOString();
const DATES = { requestedAt: iso("2025-01-01T09:00:00+07:00"), cancelUntil: "2025-01-08", eraseOn: "2025-01-09", eraseAfter: iso("2025-01-09T00:00:00+07:00") };
const REQ = (o = {}) => ({ requestId: "q1", state: "WAITING", ...DATES, overdue: false, memberLinked: false, memberWillErase: false, memberEraseNeedsApproval: false, requestedById: "u1", requestedByName: "ธนา", ...o });
const MEMBER = { customerId: "cm1", systemId: "mem1", memberCode: "M-00421", name: "คุณมานพ ศรีสุข", tierName: "Gold", tierColor: "AMBER", points: 1250, status: "ACTIVE", phoneMasked: "081-xxx-5678" };

/** ข้อความจริงของเซิร์ฟเวอร์ [ไทย, อังกฤษ] */
const EN_CONFLICT = "The record is not in a state that allows this operation.";
const SAYS = {
  erased: ["ผู้ติดต่อนี้ถูกลบข้อมูลส่วนบุคคลไปแล้ว", EN_CONFLICT], tooLate: ["ข้อมูลของผู้ติดต่อนี้ถูกลบไปแล้ว จึงยกเลิกไม่ได้", EN_CONFLICT], none: ["ผู้ติดต่อนี้ไม่มีคำขอลบที่รออยู่ (อาจมีคนยกเลิกไปแล้ว) — รีเฟรชหน้าเพื่อดูสถานะล่าสุด", EN_CONFLICT],
  merged: ["ผู้ติดต่อนี้ถูกรวมเข้ากับอีกคนแล้ว — ขอลบที่ผู้ติดต่อที่เก็บไว้แทน (ระบบลบข้อมูลของทั้งสองคนพร้อมกัน)", "The request was understood but a value cannot be accepted."],
  denied: ["บัญชีของคุณยังไม่มีสิทธิ์ทำรายการนี้ — ขอสิทธิ์จากเจ้าของร้าน", "Your account does not have the permission required for this operation."],
};
/** w.e = { can: มีสิทธิ์ลบ · member: สิทธิ์ลบสมาชิก · approval · old: เซิร์ฟเวอร์รุ่นก่อน · req: { รหัสลูกค้า: คำขอ } · erased: { รหัสลูกค้า: เวลา } } */
const world = (o = {}) => NEW((w, b) => {
  w.e = { can: true, member: true, approval: false, old: false, req: {}, erased: {}, viol: [], asked: 0, cancelled: 0, ...structuredClone(o) };
  b.can.contact.eraseRequest = b.can.contact.eraseCancel = w.e.can;
  if (o.linked) { b.member = MEMBER; b.linked = true; }
});
const answer = ({ w, m, r, q, b, Err, prior }) => {
  const E = w.e, no = () => new Err(403, "scope_missing", SAYS.denied[0]);
  const bad = (k) => { E.viol.push(`${m} ${r} ${k}`); return new Err(422, "validation", `ช่อง ${k} ไม่ถูกต้อง`); };
  const row = (id) => ({ ...E.req[id], contactId: id, canCancel: true });
  const view = (id) => (E.can ? row(id) : { ...row(id), requestId: null, requestedById: null, requestedByName: null, memberLinked: null, memberWillErase: null, memberEraseNeedsApproval: null, canCancel: false });
  let x;
  if (r === "/contacts/privacy/erase-requests") {
    if (E.old) return new Err(404, "not_found", "ไม่พบ"); if (!E.can) return no();
    const items = Object.keys(E.req).map((id) => ({ ...row(id), contactName: E.names?.[id] ?? w.b.people.find((p) => p.id === id)?.name }));
    const at = Number(q.get("cursor") ?? 0), take = E.page ?? 50; return { items: items.slice(at, at + take), nextCursor: at + take < items.length ? String(at + take) : null };
  }
  if ((x = /^\/contacts\/([^/]+)\/privacy\/(erase-request|erase-cancel)$/.exec(r)) && m === "POST") {
    const id = x[1], ask = x[2] === "erase-request", want = ask ? ["confirm", "reason"] : ["reason"];
    if (E.old) return new Err(404, "not_found", "ไม่พบ"); if (!E.can) return no();
    for (const k of Object.keys(b)) if (!want.includes(k)) return bad(k);
    if (ask && b.confirm !== true) return bad("confirm"); if (b.reason.trim().length < 5 || b.reason.length > 500) return bad("reason");
    if (E.erased[id]) return new Err(409, "state_conflict", SAYS[ask ? "erased" : "tooLate"][0]);
    if (ask) { E.asked++; const already = !!E.req[id]; E.req[id] ??= REQ({ memberLinked: !!w.b.member, memberWillErase: !!w.b.member && E.member, memberEraseNeedsApproval: !!w.b.member && E.member && E.approval }); return { ...row(id), already }; }
    if (!E.req[id]) return new Err(409, "state_conflict", SAYS.none[0]);
    E.cancelled++; delete E.req[id]; return { requestId: "q1", contactId: id, cancelled: true };
  }
  if (m === "GET" && r === "/activities" && q.get("contactId") && q.get("status") === "pending") return { items: [{ id: "k9", type: "CALL", title: "โทรนัดวันเดินทาง", dueAt: iso("2025-01-01T15:00:00+07:00"), startAt: null, doneAt: null, contactId: q.get("contactId") }], nextCursor: null, viewerCan: { ...w.b.can.acts } };
  const a = prior();
  if (E.old || a instanceof Err || m !== "GET") { if (E.old && a?.viewerCan) { delete a.viewerCan.eraseRequest; delete a.viewerCan.eraseCancel; } return a; }
  if (r === "/contacts") return { ...a, items: a.items.map((p) => ({ ...p, awaitingErase: !!E.req[p.id] })) };
  if ((x = /^\/contacts\/([^/]+)$/.exec(r)) && a?.contact) {
    const id = x[1], gone = E.erased[id], open = !gone && E.req[id];
    return { ...a, ...(gone ? { contact: { ...a.contact, name: "ผู้ติดต่อที่ลบแล้ว", phone: null, email: null, archivedAt: gone } } : {}), erased: !!gone, erasedAt: gone ?? null, erasure: open ? view(id) : null,
      erasePreview: E.can && !gone && !open ? { cancelUntil: DATES.cancelUntil, eraseOn: DATES.eraseOn, memberLinked: !!w.b.member, memberWillErase: !!w.b.member && E.member, memberEraseNeedsApproval: !!w.b.member && E.member && E.approval } : null };
  }
  return a;
};

const EN = { lang: "en" }, DARK_EN = { dark: true, lang: "en" }, S360 = { size: N }, TAB2 = { ...TAB, dsf: 2 };
const B = "crm.contact.erase", ASK = `${B}-sheet`, CAN = `${B}-cancel`, CSH = `${CAN}-sheet`, ROWS = "crm.erase-wait.row.";
const WHY = "ลูกค้าแจ้งขอลบข้อมูลทางอีเมล", WHYNOT = "ลูกค้าโทรมาขอยกเลิกคำขอลบ";

/** เนื้อหาสำคัญของจอนี้ ต้อง ≥ 16 (4ก ข้อ 5) · นอกนั้น (คำใบ้ ป้าย บรรทัดรองของแถว) ใช้เกณฑ์เดิมของ CRM = 14 */
const CONTENT = [`${B}.title`, `${B}.sub`, `${B}.member`, `${B}.reach`, `${B}.lead`, `${B}.dates`, `${B}.member-note`, `${CAN}.lead`, `${CAN}.member`, `${B}.agree`, "crm.contact.erased.when"], NAMES = "crm.erase-wait.name.";
/** ข้อความที่ถูกตัด (… หรือเกินจำนวนบรรทัด) หรือล้นกล่องของ `root` · เป้าแตะเล็กกว่า 44 · ตัวหนังสือเล็กสุด */
const measure = (h, root) => h.page.evaluate((id, CONTENT, NAMES) => {
  const R = document.querySelector(`[data-testid="${id}"]`); if (!R) return null;
  const box = R.getBoundingClientRect(), seen = (e) => e.getClientRects().length > 0;
  const texts = [...R.querySelectorAll("div,span")].filter((e) => seen(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !/^[-]$|^.$/u.test(e.textContent));
  const cut = texts.filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth || (getComputedStyle(e).webkitLineClamp !== "none" && e.scrollHeight > e.clientHeight + 10 /* สระ/วรรณยุกต์ไทยล้นกล่องบรรทัดเดียวได้ไม่กี่จุด ไม่ใช่การตัด */) || e.getBoundingClientRect().right > box.right + 1).map((e) => e.textContent);
  const small = [...R.querySelectorAll('[role="button"],[role="checkbox"]')].filter((e) => seen(e) && e.tabIndex >= 0).map((e) => [e.getAttribute("data-testid"), Math.round(e.getBoundingClientRect().height)]).filter(([, k]) => k < 44);
  const body = texts.filter((e) => CONTENT.some((k) => e.closest(`[data-testid="${k}"]`)) || e.closest(`[data-testid^="${NAMES}"]`)).map((e) => parseFloat(getComputedStyle(e).fontSize));
  return { cut, small, body: body.length ? Math.min(...body) : null, min: Math.min(...texts.map((e) => parseFloat(getComputedStyle(e).fontSize))), wide: document.documentElement.scrollWidth > innerWidth };
}, root, CONTENT, NAMES);
/** กล่องที่ต้องมีเนื้อหาสำคัญให้วัดเสมอ (วัดไม่เจอ = ตัววัดพัง ไม่ใช่ผ่าน) */
const CONTENT_ROOTS = [B, ASK, CSH, "crm.contact.erased", "crm.erase-wait.list"];
const neat = async (h, root, what = root) => { const v = await measure(h, root); h.ck(`${what}: ข้อความไม่ถูกตัด · เป้าแตะ ≥ 44 · เนื้อหา ≥ 16 · ตัวหนังสืออื่น ≥ 14 · จอไม่ล้น`, v && v.cut.length === 0 && v.small.length === 0 && v.min >= 14 && (v.body === null ? !CONTENT_ROOTS.includes(root) : v.body >= 16) && !v.wide, v); };
const bar = async (h) => ({ title: await h.text(`${B}.title`), sub: await h.text(`${B}.sub`), member: await h.text(`${B}.member`), reach: await h.text(`${B}.reach`), cancel: await h.has(`${B}.cancel`) });
const openMenu = async (h) => { await h.tap("crm.contact.menu"); await h.wait("crm.contact.menu-sheet"); return (await h.ids("crm.contact.menu.")).map((x) => x.slice("crm.contact.menu.".length)); };
const openAsk = async (h) => { await openMenu(h); await h.tap("crm.contact.menu.erase"); await h.wait(ASK); await h.gone(`${B}.checking`); await h.sleep(400); };
const fill = async (h, why = WHY) => { await h.type(`${B}.reason`, why); await h.tap(`${B}.agree`, 300); await h.page.evaluate(() => document.activeElement?.blur()); };
const openCancel = async (h) => { await h.tap(`${B}.cancel`); await h.wait(CSH); await h.sleep(300); };
const legal = (h) => h.ck("ไม่มีช่องที่เซิร์ฟเวอร์ไม่รับ", h.w.e.viol.length === 0, h.w.e.viol);
const scene = (name, o, run) => ({ name: `e5-${name}`, route: C(), ready: CR, now: NOW, answer, setup: world(o.w), run, ...o });

// ═════════ หน้าตาตามร่าง ═════════
const pair = (mock, shot) => ({ mock: [[mock, shot]] });
const sheet = (name, w, want, o = {}) => scene(name, { w, ...o }, async (h) => {
  await openAsk(h); h.ck("ยังไม่กรอก: ปุ่มขอลบกดไม่ได้", (await h.off(`${B}.go`)) === true);
  const note = await h.text(`${B}.member-note`); h.ck(`เรื่องสมาชิก: ${want ?? "ไม่พูดถึง"}`, want ? want.test(note ?? "") : note === null, note);
  const more = await h.text(`${B}.member-note.more`), lead = await h.text("crm.contact.erase.form"), kills = !!w.linked && w.member !== false; h.ck(kills ? "ลบสมาชิกด้วย: บอกว่าระบบอื่นของร้านถูกลบตามทันที และไม่พูดว่าเฉพาะในระบบนี้" : "ไม่ลบสมาชิก: พูดว่าในระบบนี้ ไม่พูดถึงระบบอื่น", kills ? /ระบบอื่นของร้านจะถูกลบตามทันที|other systems are erased right away/.test(more ?? "") && !/ในระบบนี้|in this system/.test(lead) : more === null && /ในระบบนี้|in this system/.test(lead) && !/ระบบอื่น|other systems/.test(lead), more);
  if (o.filled) await fill(h); await h.shot(); await neat(h, ASK, "แผ่นขอลบ");
  const s = await h.seen(`${B}.go`); h.ck("ปุ่มขอลบอยู่ในจอ", s?.clear, s); if (o.filled) h.ck("กรอกครบ: ปุ่มกดได้", (await h.off(`${B}.go`)) === false);
});
const wait = (name, w, want, o = {}) => scene(name, { w, ...o }, async (h) => {
  await h.wait(B); await h.shot(); const v = await bar(h); await neat(h, B, "แถบแดง");
  h.ck(`แถบ: ${want.title}`, v.title === want.title && v.sub === want.sub && (want.member ? want.member.test(v.member ?? "") : v.member === null) && v.cancel === (want.cancel ?? true), v);
  h.ck(want.reach ? "บอกว่าระบบอื่นของร้านถูกลบตามทันที" : "ไม่พูดถึงระบบอื่น", want.reach ? /^เมื่อสมาชิกถูกลบ ลูกค้าที่ผูกกับสมาชิกคนนั้นในระบบอื่นของร้านจะถูกลบตามทันที$|^Once a member is erased, customers linked to them in the shop's other systems are erased right away\.$/.test(v.reach ?? "") : v.reach === null, v.reach);
  if (o.size === N) { const k = await h.page.evaluate((s) => document.querySelector(`[data-testid="${s}"]`).getBoundingClientRect().height / innerHeight, B); h.ck("จอ 360: แถบไม่เกิน 45% ของจอ", k <= 0.45, `${(k * 100).toFixed(1)}%`); }
  h.ck("จดโน้ต/โทร และเมนู ⋯ ยังอยู่", (await h.has("crm.contact.note")) && (await h.has("crm.contact.call")) && (await h.has("crm.contact.menu")));
  if (v.cancel) { const s = await h.seen(`${B}.cancel`); h.ck("ปุ่มยกเลิกเห็นเต็มโดยไม่ต้องเลื่อน", s?.clear, s); }
});
const ON = { title: "จะถูกลบเช้ามืดวันที่ 9 ม.ค.", sub: "ยกเลิกได้ถึงสิ้นวันที่ 8 ม.ค." }, ON_EN = { title: "Will be erased early on 9 Jan", sub: "Cancel by the end of 8 Jan" };
const FAIL = { title: "ลบไม่สำเร็จ ทีมงานได้รับแจ้งแล้ว", sub: "ระบบจะไม่ลองเองอีก ให้ยกเลิกแล้วขอใหม่" }, FAIL_EN = { title: "Could not erase. Our team has been told.", sub: "It will not be tried again. Cancel this request, then ask again." };
const one = (o) => ({ req: { c1: REQ(o) } });
const TOO = { memberLinked: true, memberWillErase: true }, KEPT = { memberLinked: true }, ASKS = { memberLinked: true, memberWillErase: true, memberEraseNeedsApproval: true };
/** แถบ (R4): พูดเฉพาะสมาชิกที่ผูกไว้ตั้งแต่ตอนขอ ไม่เหมารวม */
const BOUND = /^ข้อมูลสมาชิกจะถูกลบด้วย ไม่รวมคนที่ผูกเพิ่มหลังขอ$/, BOUND_EN = /^Their member data is erased too, except members linked after the request\.$/, BOUND_ASK = /^ถ้าร้านอนุมัติ ข้อมูลสมาชิกจะถูกลบด้วย ไม่รวมคนที่ผูกเพิ่มหลังขอ$/, BOUND_ASK_EN = /^If the shop approves, their member data is erased too, except members linked after the request\.$/;
const THREE = { req: { c1: REQ(), c4: REQ({ state: "FAILED" }), c2: REQ({ overdue: true, eraseOn: "2025-01-07", cancelUntil: "2025-01-06" }) }, names: { c4: "คุณวิทยา" } };
const toMenu = async (h) => { await h.tap("crm.customers.menu"); await h.wait("crm.deals.menu-sheet"); await h.sleep(900); };
const toList = async (h) => { await toMenu(h); await h.tap("crm.menu.erase-wait"); await h.wait("crm.erase-wait.list"); await h.sleep(500); };
const CUST = { route: CU, ready: "crm.customers.person.c1" };
const list = (name, o = {}) => scene(name, { w: THREE, ...CUST, ...o }, async (h) => {
  await toMenu(h); if (!o.size && !o.lang) await h.shot("e5-system-menu"); h.ck("เมนูมีแถวรอลบพร้อมจำนวน", /3/.test((await h.text("crm.menu.erase-wait")) ?? ""), await h.text("crm.menu.erase-wait"));
  await h.tap("crm.menu.erase-wait"); await h.wait("crm.erase-wait.list"); await h.sleep(500); await h.shot(); const v = await h.rows(ROWS); await neat(h, "crm.erase-wait.list", "รายการรอลบ");
  const en = o.lang === "en"; h.ck("สามแถวตามสถานะ", (en ? [/Erases early on 9 Jan \| Waiting/, /team has been told \| Failed/, /Was due 7 Jan\. Will try again \| Overdue/] : [/ลบเช้ามืดวันที่ 9 ม\.ค\. \| รอ/, /ทีมงานได้รับแจ้งแล้ว \| ลบไม่สำเร็จ/, /ครบกำหนด 7 ม\.ค\. ระบบจะลองอีกครั้ง \| เลยกำหนด/]).every((re, i) => re.test(v[i]?.[1] ?? "")), v);
});
const looks = [
  scene("menu", { w: {}, ...pair("d-erase-menu", "e5-menu") }, async (h) => { const v = await openMenu(h); await h.shot(); h.ck("แถวเดิมครบ + ลบข้อมูลส่วนบุคคลท้ายสุด", v.join() === "edit,new-deal,status,tags,owner,consent,archive,erase", v); await neat(h, "crm.contact.menu-sheet", "เมนู"); }),
  ...[["360", S360], ["360-en", { ...S360, ...EN }]].map(([k, o]) => scene(`menu-${k}`, { w: {}, ...o }, async (h) => { await openMenu(h); await h.shot(); await neat(h, "crm.contact.menu-sheet", "เมนู"); const s = await h.seen("crm.contact.menu.erase"); h.ck("แถวลบอยู่ในจอ", s?.clear, s); })),
  sheet("sheet", {}, null, pair("d-erase-sheet", "e5-sheet")), sheet("sheet-member", { linked: true }, /ข้อมูลสมาชิกจะถูกลบด้วย/, { filled: true, ...pair("d-erase-sheet-member", "e5-sheet-member") }), sheet("sheet-member-noright", { linked: true, member: false }, /จะไม่ถูกลบ ต้องให้เจ้าของร้าน/, { filled: true, ...pair("d-erase-sheet-member-noright", "e5-sheet-member-noright") }),
  sheet("sheet-member-approval", { linked: true, approval: true }, /ต้องผ่านการอนุมัติของร้านก่อน/, { filled: true }), sheet("sheet-en-dark", {}, null, { ...DARK_EN, ...pair("d-erase-sheet-en-dark", "e5-sheet-en-dark") }),
  ...[["360", {}, /จะไม่ถูกลบ/], ["360-en", EN, /will not be erased/]].map(([k, o, re]) => sheet(`sheet-${k}`, { linked: true, member: false }, re, { ...S360, ...o, filled: true })), sheet("sheet-360-member", { linked: true }, /จะถูกลบด้วย/, { ...S360, filled: true }), sheet("sheet-360-member-en", { linked: true }, /erased too/, { ...S360, ...EN, filled: true }), sheet("sheet-360-approval-en", { linked: true, approval: true }, /approve that part first/, { ...S360, ...EN }), sheet("sheet-tablet", { linked: true }, /จะถูกลบด้วย/, { size: TAB2, filled: true }),
  wait("waiting", one(), ON, pair("d-erase-waiting", "e5-waiting")), wait("waiting-en-dark", one(), ON_EN, { ...DARK_EN, ...pair("d-erase-waiting-en-dark", "e5-waiting-en-dark") }), wait("waiting-dark", one(), ON, { dark: true }), wait("waiting-360", one(), ON, S360), wait("waiting-360-en", one(), ON_EN, { ...S360, ...EN }),
  wait("failed", one({ state: "FAILED" }), FAIL, pair("d-erase-failed", "e5-failed")), wait("failed-360", one({ state: "FAILED" }), FAIL, S360), wait("failed-360-en", one({ state: "FAILED" }), FAIL_EN, { ...S360, ...EN }),
  wait("overdue", one({ overdue: true, eraseOn: "2025-01-07", cancelUntil: "2025-01-06" }), { title: "เลยกำหนดลบแล้ว ระบบจะลองอีกครั้ง", sub: "ยังยกเลิกการลบได้" }, { now: "2025-01-10T09:00:00+07:00" }),
  wait("erasing", one({ state: "ERASING" }), { title: "กำลังลบข้อมูล", sub: "ยังกดยกเลิกได้ แต่อาจไม่ทัน" }),
  wait("past-day", one(), { title: "ครบกำหนดวันที่ 9 ม.ค. แล้ว ยังไม่ได้ลบ", sub: "ระบบจะลบในรอบเช้ามืด ตอนนี้ยังยกเลิกได้" }, { now: "2025-01-10T09:00:00+07:00" }), wait("past-day-360-en", one(), { title: "Was due on 9 Jan, not erased yet", sub: "It will be erased early in the morning. You can still cancel." }, { now: "2025-01-10T09:00:00+07:00", ...S360, ...EN }),
  wait("member-kept", one(KEPT), { ...ON, member: /^ข้อมูลสมาชิกจะไม่ถูกลบตามคำขอนี้/ }), wait("member-kept-360-en", one(KEPT), { ...ON_EN, member: /does not erase their member data/ }, { ...S360, ...EN }), wait("member-approval", one(ASKS), { ...ON, member: BOUND_ASK, reach: true }), wait("member-approval-360-en", one(ASKS), { ...ON_EN, member: BOUND_ASK_EN, reach: true }, { ...S360, ...EN }), wait("member-too", one(TOO), { ...ON, member: BOUND, reach: true }), wait("member-too-360", one(TOO), { ...ON, member: BOUND, reach: true }, S360), wait("member-too-dark", one(TOO), { ...ON, member: BOUND, reach: true }, { dark: true }), wait("member-approval-360", one(ASKS), { ...ON, member: BOUND_ASK, reach: true }, S360), wait("member-too-360-en", one(TOO), { ...ON_EN, member: BOUND_EN, reach: true }, { ...S360, ...EN }), wait("member-too-failed", one({ ...TOO, state: "FAILED" }), FAIL),
  wait("no-right-erasing", { can: false, ...one({ state: "ERASING" }) }, { title: "กำลังลบข้อมูล", sub: "เปิดจอนี้อีกครั้งภายหลังเพื่อดูผล", cancel: false }), wait("no-right-erasing-360-en", { can: false, ...one({ state: "ERASING" }) }, { title: "Erasing the data now", sub: "Open this screen again later to see the result", cancel: false }, { ...S360, ...EN }),
  wait("no-right", { can: false, ...one(KEPT) }, { title: ON.title, sub: "ผู้จัดการยกเลิกได้ถึงสิ้นวันที่ 8 ม.ค.", cancel: false }), wait("no-right-360-en", { can: false, ...one() }, { title: ON_EN.title, sub: "Your manager can cancel until the end of 8 Jan", cancel: false }, { ...S360, ...EN }), wait("no-right-failed", { can: false, ...one({ state: "FAILED" }) }, { title: FAIL.title, sub: "ระบบจะไม่ลองเองอีก ให้ผู้จัดการยกเลิกแล้วขอใหม่", cancel: false }),
  ...[["cancel-sheet", pair("d-erase-cancel-sheet", "e5-cancel-sheet")], ["cancel-sheet-360", S360], ["cancel-sheet-360-en", { ...S360, ...EN }], ["cancel-sheet-dark-en", DARK_EN], ["cancel-sheet-member", { mem: TOO }], ["cancel-sheet-member-360", { mem: TOO, ...S360 }], ["cancel-sheet-member-360-en", { mem: KEPT, ...S360, ...EN }]].map(([k, o]) => scene(k, { w: one(o.mem), ...o }, async (h) => {
    await openCancel(h); h.ck("ยังไม่มีเหตุผล: กดไม่ได้", (await h.off(`${CAN}.go`)) === true); await h.type(`${CAN}.reason`, "สั้น"); h.ck("สั้นไป: บอกเหตุ", /5/.test(await h.text(`${CAN}.hint`)) && (await h.off(`${CAN}.go`)) === true);
    await h.type(`${CAN}.reason`, WHYNOT); await h.page.evaluate(() => document.activeElement?.blur()); await h.shot(); await neat(h, CSH, "แผ่นยกเลิก"); const lead = await h.text("crm.contact.erase-cancel.form"); h.ck("บอกแค่ว่ายกเลิกคำขอนี้ ไม่สัญญาว่าข้อมูลอยู่ต่อแน่นอน", /ตามคำขอนี้|by this request/.test(lead) && !/อยู่ต่อ|data stays/.test(lead), lead); const m = await h.text(`${CAN}.member`); h.ck(o.mem ? "ผูกสมาชิก: บอกว่าถ้าสมาชิกถูกลบจากที่อื่น ข้อมูลถูกลบตาม" : "ไม่ผูกสมาชิก: ไม่พูดเรื่องสมาชิก", o.mem ? /ถ้าสมาชิกถูกลบจากที่อื่น ข้อมูลที่ผูกกับสมาชิกจะถูกลบตาม|If the member is erased somewhere else/.test(m ?? "") : m === null, m); const g = await h.seen(`${CAN}.go`); h.ck("ปุ่มยกเลิกอยู่ในจอ", g?.clear, g); h.ck("พอ: กดได้", (await h.off(`${CAN}.go`)) === false);
  })),
  scene("list-badge", { w: one(), ...CUST, ...pair("d-erase-list-badge", "e5-list-badge") }, async (h) => { await h.shot(); const t = await h.text("crm.customers.person.c1"); h.ck("ป้ายรอลบแทนป้ายสถานะ · ปุ่มโทรยังอยู่", /รอลบ$/.test(t) && !/มีโอกาส/.test(t) && (await h.has("crm.customers.call.c1")), t); h.ck("คนที่ไม่รอลบ: ป้ายเดิม", /ใหม่$/.test(await h.text("crm.customers.person.c2")), await h.text("crm.customers.person.c2")); await neat(h, "crm.customers.person.c1", "แถว"); }),
  scene("list-badge-360-en", { w: one(), ...CUST, ...S360, ...EN }, async (h) => { await h.shot(); const v = await measure(h, "crm.customers.erasing.c1"); h.ck("ป้ายไม่ถูกตัด", v?.cut.length === 0, v); h.ck("ป้ายไม่กำกวม", (await h.text("crm.customers.erasing.c1")) === "Erase | pending"); const n = await h.page.evaluate(() => { const e = [...document.querySelectorAll('[data-testid="crm.customers.person.c1"] div')].find((x) => x.childNodes.length === 1 && x.textContent === "คุณมานพ ศรีสุข"); return e && [e.scrollWidth, e.clientWidth]; }); h.ck("ชื่อลูกค้าเห็นครบ ไม่ถูกตัด", n && n[0] <= n[1], n); await neat(h, "crm.customers.person.c1", "แถว"); }),
  scene("list-badge-en", { w: one(), ...CUST, ...EN }, async (h) => { await h.shot(); await neat(h, "crm.customers.person.c1", "แถว"); }), scene("list-badge-tablet-en", { w: one(), ...CUST, ...EN, size: TAB2 }, async (h) => { await h.shot(); h.ck("จอกว้าง: ป้ายบรรทัดเดียว", (await h.text("crm.customers.erasing.c1")) === "Erase pending"); }),
  ...[["th", "คุณมานพ ศรีสุข อันดามัน ทัวร์ รอลบข้อมูล", "คุณเจน ลูกค้าทั่วไป"], ["en", "คุณมานพ ศรีสุข อันดามัน ทัวร์ Waiting to be erased", "คุณเจน General customer"]].map(([lang, want, plain]) => scene(`badge-label-${lang}`, { w: one(), ...CUST, lang }, async (h) => { const v = await h.page.evaluate(() => ["person.c1", "erasing.c1", "person.c2"].map((k) => document.querySelector(`[data-testid="crm.customers.${k}"]`)?.getAttribute("aria-label") ?? null)); h.ck("แถวรอลบ: คำอ่านรวมสถานะ ป้ายไม่อ่านซ้ำ · แถวอื่นคำอ่านเดิม", JSON.stringify(v) === JSON.stringify([want, null, plain]), v); })),
  list("wait-list", pair("d-erase-wait-list", "e5-wait-list")), list("wait-list-360", S360), list("wait-list-360-en", { ...S360, ...EN }), list("wait-list-dark-en", DARK_EN), list("wait-list-tablet", { size: TAB2 }),
  ...[["erased", pair("d-erase-erased", "e5-erased")], ["erased-360-en", { ...S360, ...EN }]].map(([k, o]) => scene(k, { w: { erased: { c1: iso("2025-01-09T03:40:00+07:00") } }, now: "2025-01-10T09:00:00+07:00", ...o }, async (h) => { await h.wait("crm.contact.erased"); await h.shot(); const t = await h.text("crm.contact.erased"); h.ck("บอกวันที่ลบ ไม่มีเมนู โน้ต โทร", (o.lang ? /erased on 9 Jan/ : /เมื่อวันที่ 9 ม\.ค\./).test(t) && !(await h.has("crm.contact.menu")) && !(await h.has("crm.contact.note")) && !(await h.has("crm.contact.call")) && !(await h.has("crm.contact.phone")), t); await neat(h, "crm.contact.erased", "ลบแล้ว"); })),
  ...[["waiting-tablet", pair("d-erase-waiting-tablet", "e5-waiting-tablet")], ["waiting-tablet-dark-en", DARK_EN]].map(([k, o]) => scene(k, { w: one(), ...CUST, size: TAB2, ...o }, async (h) => { await h.tap("crm.customers.person.c1", 1500); await h.wait(B); await h.sleep(600); await h.shot(); await neat(h, B, "แถบในแผง"); h.ck("แผงเลื่อนจากขวา ไม่เปลี่ยนหน้า · ปุ่ม + ซ่อน", h.url().startsWith("/crm/n/customers") && (await h.has("crm.panel")) && !(await h.has("crm.customers.add")), h.url()); })),
  // ตัววัด "ถูกตัด" จับได้จริง
  scene("control-cut", { w: { ...one(), names: { c1: "ชื่อลูกค้าที่ยาวมากจนเกินสองบรรทัดแน่นอน ".repeat(4) } }, ...CUST, ...S360 }, async (h) => { await toList(h); const v = await measure(h, "crm.erase-wait.list"); h.ck("ตัวควบคุม: ชื่อยาวเกินสองบรรทัดต้องวัดได้ว่าถูกตัด", v.cut.length === 1, v); }),
  scene("control-fit", { w: one(), ...CUST, ...S360 }, async (h) => { await toList(h); const v = await measure(h, "crm.erase-wait.list"); h.ck("ตัวควบคุม: ชื่อปกติต้องไม่ถูกนับว่าถูกตัด", v.cut.length === 0, v); }),
];

// ═════════ ทำจริง ═════════
/** ตัดไอคอน (อักษรส่วนตัวของฟอนต์) และตัวคั่นหัวท้ายออก เหลือข้อความ */
const bare = (x) => x?.replace(/[\uE000-\uF8FF]/g, "").replace(/^[\s|]+|[\s|]+$/g, "") ?? null;
const toast = async (h) => bare((await h.text("crm.contact.toast")) ?? (await h.text("crm.contact.error")));
const acts = [
  scene("flow", { w: {}, ...pair("d-erase-cancelled", "e5-cancelled") }, async (h) => {
    await openAsk(h); await fill(h); await h.tap(`${B}.go`, 1200); h.ck("ขอแล้ว: แผ่นปิด แถบแดงขึ้น บอกผล", !(await h.has(ASK)) && (await bar(h)).title === ON.title && /ขอลบข้อมูลแล้ว/.test(await toast(h)), [await bar(h), await toast(h)]); await h.shot("e5-asked");
    h.ck("เนื้อคำขอ = confirm + reason + รหัสกันซ้ำ", JSON.stringify(h.st.bodies[0].body) === JSON.stringify({ confirm: true, reason: WHY }) && !!h.st.bodies[0].key, h.sent());
    h.ck("มีคำขออยู่: เมนูไม่มีแถวลบ", !(await openMenu(h)).includes("erase")); await h.page.evaluate(() => document.querySelector('[data-testid="crm.contact.menu-sheet-dim"]').click()); await h.sleep(500);
    await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); await h.tap(`${CAN}.go`, 1200); await h.shot("e5-cancelled"); h.ck("ยกเลิกแล้ว: แถบหาย บอกผล", !(await h.has(B)) && /ยกเลิกการลบแล้ว/.test(await toast(h)), await toast(h));
    h.ck("เนื้อคำขอยกเลิก = reason อย่างเดียว · คนละรหัส", JSON.stringify(h.st.bodies[1].body) === JSON.stringify({ reason: WHYNOT }) && h.st.bodies[1].key !== h.st.bodies[0].key, h.sent()); legal(h);
    await openAsk(h); await fill(h); await h.tap(`${B}.go`, 1200); h.ck("ขอใหม่ด้วยเหตุผลเดิมได้คำขอใหม่", (await h.has(B)) && h.w.e.asked === 2 && h.st.bodies[2].key !== h.st.bodies[0].key, h.sent());
  }),
  ...["ask", "cancel"].map((k) => scene(`double-${k}`, { w: k === "ask" ? {} : one(), rules: [{ re: /erase-(request|cancel)$/, how: "delay", ms: 1500 }] }, async (h) => {
    const go = k === "ask" ? `${B}.go` : `${CAN}.go`; if (k === "ask") { await openAsk(h); await fill(h); } else { await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); }
    await h.page.evaluate((s) => { const e = document.querySelector(`[data-testid="${s}"]`); e.click(); e.click(); e.click(); }, go); await h.sleep(300); const busy = await h.text(go); await h.poke(go, 3); await h.sleep(2600);
    h.ck("แตะรัว = คำขอเดียว · ระหว่างส่งปุ่มบอกว่ากำลังทำ", h.st.bodies.length === 1 && /กำลัง/.test(busy), [busy, h.sent()]); h.ck("แผ่นปิด", !(await h.has(ASK)) && !(await h.has(CSH)));
  })),
  scene("slow-cancel", { w: one(), rules: [{ re: /erase-cancel$/, how: "delay", ms: 20000 }] }, async (h) => {
    await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); await h.tap(`${CAN}.go`, 4000); await h.shot(); h.ck("นานเกิน 3 วินาที: บอกว่ายังตรวจอยู่", /กำลังตรวจให้ อาจใช้เวลาสักพัก/.test((await h.text(`${CAN}.slow`)) ?? "") && (await h.off(`${CAN}.go`)) === true, await h.text(`${CAN}.slow`)); await neat(h, CSH, "แผ่นยกเลิก (ช้า)");
    await h.sleep(13000); h.ck("เลย 15 วินาที (เพดานของคำสั่งอื่น) ยังรออยู่ ไม่ส่งซ้ำ ไม่มีข้อผิดพลาด", (await h.has(CSH)) && h.st.bodies.length === 1 && !(await h.has(`${CAN}.error`)), h.sent()); await h.sleep(5000); h.ck("ได้ผลแล้วปิดเอง", !(await h.has(CSH)) && !(await h.has(B)) && h.st.bodies.length === 1);
  }),
  scene("lost-ask", { w: {}, rules: [{ re: /erase-request$/, how: "lost", n: 1 }] }, async (h) => { await openAsk(h); await fill(h); await h.tap(`${B}.go`, 2500); h.ck("คำตอบหาย: ส่งซ้ำด้วยรหัสเดิม ได้คำขอเดียว", h.w.e.asked === 1 && h.st.bodies.length === 2 && h.st.bodies[0].key === h.st.bodies[1].key && (await h.has(B)), h.sent()); }),
  scene("offline-ask", { w: {}, rules: [{ re: /erase-request$/, how: "never" }] }, async (h) => { await openAsk(h); await fill(h); await h.tap(`${B}.go`, 2500); await h.shot(); h.ck("ไปไม่ถึง: ข้อความในแผ่น สิ่งที่พิมพ์ยังอยู่", /ยังไม่รู้ผล ยังไม่ต้องกดซ้ำ .*เปิดจอลูกค้าอีกครั้งเพื่อดูสถานะล่าสุด/.test((await h.text(`${B}.error`)) ?? "") && (await h.val(`${B}.reason`)) === WHY && h.w.e.asked === 0, await h.text(`${B}.error`)); }),
  ...[["ask", 403, "scope_missing", "denied", /คุณยังไม่มีสิทธิ์/], ["ask", 422, "validation", "merged", /ถูกรวมเข้ากับอีกคนแล้ว/], ["ask", 409, "state_conflict", "erased", /^ผู้ติดต่อนี้ถูกลบข้อมูลส่วนบุคคลไปแล้ว$/], ["cancel", 403, "scope_missing", "denied", /คุณยังไม่มีสิทธิ์/], ["cancel", 409, "state_conflict", "none", /^ผู้ติดต่อนี้ไม่มีคำขอลบที่รออยู่/],
    ["ask", 403, "scope_missing", "denied", /^You do not have permission/, EN], ["ask", 422, "validation", "merged", /merged into another customer, open the customer that was kept/, EN], ["ask", 409, "state_conflict", "erased", /status has changed\. Close this and check/, EN], ["cancel", 409, "state_conflict", "none", /status has changed\. Close this and check/, EN]].map(([k, status, code, say, re, o = {}]) => [k, status, code, ...SAYS[say], re, o]).map(([k, status, code, th, en, re, o]) => scene(`${k}-${status}${o.lang ? "-360-en" : ""}`, { ...o, ...(o.lang ? S360 : {}), w: k === "ask" ? {} : one(), rules: [{ re: /erase-(request|cancel)$/, how: "err", status, code, th, en }] }, async (h) => {
    const P = k === "ask" ? B : CAN; if (k === "ask") { await openAsk(h); await fill(h); } else { await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); } await h.tap(`${P}.go`, 1500); await h.shot(); const t = await h.text(`${P}.error`);
    h.ck(`${status}: บอกในแผ่น แผ่นยังเปิด กดใหม่ได้ ไม่มีกล่องของเครื่อง`, re.test(t ?? "") && (await h.off(`${P}.go`)) === false, t); await neat(h, k === "ask" ? ASK : CSH, "แผ่น");
  })),
  scene("ask-404", { w: {} }, async (h) => { await openAsk(h); await fill(h); h.w.b.hidden.add("c1"); h.st.rules.push({ re: /erase-request$/, how: "err", status: 404, code: "not_found", th: "ไม่พบผู้ติดต่อ" }); await h.tap(`${B}.go`, 2500); await h.shot(); const t = await h.body(); h.ck("404: มองไม่เห็นลูกค้าแล้ว ปิดจอและบอก", !h.url().includes("/c/c1") && /คุณเปิดดูไม่ได้/.test(t), h.url()); }),
  scene("cancel-none", { w: one() }, async (h) => { await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); h.w.e.req = {}; await h.tap(`${CAN}.go`, 1800); h.ck("คนอื่นยกเลิกไปก่อน: แผ่นปิด แถบหาย บอกว่าไม่มีคำขอแล้ว", !(await h.has(CSH)) && !(await h.has(B)) && /ไม่มีคำขอลบค้างอยู่แล้ว/.test(await toast(h)), await toast(h)); }),
  scene("cancel-too-late", { w: one() }, async (h) => { await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); h.w.e.erased = { c1: iso("2025-01-01T08:00:00+07:00") }; await h.tap(`${CAN}.go`, 1800); await h.shot(); h.ck("ลบไปแล้ว: จอลบแล้ว + บอกว่ายกเลิกไม่ได้", !(await h.has(CSH)) && (await h.has("crm.contact.erased")) && /ยกเลิกไม่ได้/.test((await toast(h)) ?? ""), await toast(h)); }),
  scene("already", { w: { linked: true } }, async (h) => { await openAsk(h); await fill(h); h.w.e.req.c1 = REQ(KEPT); await h.tap(`${B}.go`, 1500); await h.shot(); const v = await bar(h); h.ck("มีคำขออยู่ก่อนที่ไม่ลบสมาชิก แต่คนนี้ลบได้ → บอกทางแก้", /มีคำขอลบของลูกค้าคนนี้อยู่แล้ว/.test(await toast(h)) && /ยกเลิกคำขอเดิมแล้วขอใหม่/.test(v.member ?? ""), [v, await toast(h)]); await neat(h, B, "แถบ"); }),
  scene("already-360-en", { w: { linked: true }, ...S360, ...EN }, async (h) => { await openAsk(h); await fill(h); h.w.e.req.c1 = REQ(KEPT); await h.tap(`${B}.go`, 1500); await h.shot(); await neat(h, B, "แถบ"); }),
  // ── R1 ──
  scene("lost-twice", { w: {}, rules: [{ re: /erase-request$/, how: "lost", n: 2 }] }, async (h) => { await openAsk(h); await fill(h); await h.tap(`${B}.go`, 3500); await h.shot(); h.ck("คำตอบหายสองครั้ง แต่คำขอของเราเข้าแล้ว: บอกว่าขอแล้ว ไม่บอกว่ามีอยู่ก่อน", h.w.e.asked === 1 && !(await h.has(ASK)) && (await h.has(B)) && (await toast(h)) === "ขอลบข้อมูลแล้ว", [await toast(h), h.sent()]); }),
  scene("lost-other", { w: {}, rules: [{ re: /erase-request$/, how: "never", n: 2 }] }, async (h) => { await openAsk(h); await fill(h); h.w.e.req.c1 = REQ({ requestedById: "u3", requestedByName: "ปุ๊ก" }); await h.tap(`${B}.go`, 3500); h.ck("ของเราไปไม่ถึง แต่คนอื่นขอไว้: คำกลาง", h.w.e.asked === 0 && !(await h.has(ASK)) && /^มีคำขอลบของลูกค้าคนนี้อยู่แล้ว$/.test(await toast(h)), await toast(h)); }),
  scene("resent-cancel", { w: one(), rules: [{ re: /erase-cancel$/, how: "never", n: 1 }, { re: /erase-cancel$/, how: "err", status: 409, code: "idempotency_in_progress", th: "คำสั่งเดียวกันนี้กำลังทำงานอยู่ — กรุณารอสักครู่แล้วเรียกซ้ำด้วยค่าเดิม", en: "An identical request is still in progress. Retry with the same key in a moment.", n: 5 }] }, async (h) => {
    await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); await h.tap(`${CAN}.go`, 12000); h.ck("ส่งซ้ำแล้วเซิร์ฟเวอร์ยังทำอยู่: เลย 6 วินาทีแล้วยังรอ ไม่บอกว่าไม่รู้ผล", (await h.has(CSH)) && !(await h.has(`${CAN}.error`)) && /อาจใช้เวลาสักพัก/.test((await h.text(`${CAN}.slow`)) ?? ""), h.sent().length); await h.sleep(11000);
    h.ck("ได้ผลแล้วปิดเอง · รหัสเดียวทุกครั้ง · ยกเลิกครั้งเดียว", !(await h.has(CSH)) && !(await h.has(B)) && h.w.e.cancelled === 1 && new Set(h.st.bodies.map((x) => x.key)).size === 1 && /ยกเลิกการลบแล้ว/.test(await toast(h)), h.sent().length);
  }),
  scene("offline-late", { w: one(), rules: [{ re: /erase-cancel$/, how: "never", ms: 1200 }] }, async (h) => { await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); await h.tap(`${CAN}.go`, 300); await h.page.evaluate((s) => document.querySelector(`[data-testid="${s}-dim"]`).click(), CSH); await h.sleep(3500); await h.shot(); const v = await toast(h); h.ck("ปิดแผ่นไปก่อน แล้วไม่รู้ผล: ให้เปิดจอลูกค้าดูสถานะ ไม่ชวนกดซ้ำ", /ยังไม่รู้ผล เปิดจอลูกค้าคนนี้อีกครั้งเพื่อดูสถานะล่าสุด$/.test(v ?? ""), v); }),
  scene("already-failed", { w: {} }, async (h) => { await openAsk(h); await fill(h); h.w.e.req.c1 = REQ({ state: "FAILED", requestedById: "u3" }); await h.tap(`${B}.go`, 1500); await h.shot(); const v = await bar(h); h.ck("คำขอเดิมล้ม: คำกลาง + แถบบอกให้ยกเลิกแล้วขอใหม่ ไม่มีวันลบ", /^มีคำขอลบของลูกค้าคนนี้อยู่แล้ว$/.test(await toast(h)) && v.title === FAIL.title && v.sub === FAIL.sub && v.cancel, [v, await toast(h)]); }),
  // ผู้ผูกสมาชิกเพิ่มระหว่างรอ: เซิร์ฟเวอร์ตอบ memberWillErase = true เพราะคนเดิมยังโดน แต่คนที่เพิ่มมาไม่โดน
  ...[["", {}], ["-360-en", { ...S360, ...EN }]].map(([k, o]) => scene(`member-joined${k}`, { w: { linked: true }, ...o }, async (h) => {
    await openAsk(h); const note = bare(await h.text(`${B}.member-note`)); h.ck("แผ่นขอลบครั้งแรก: ทุกคนที่ผูกอยู่ (คำเดิม)", o.lang ? /^Their member data will be erased too/.test(note) : /^ข้อมูลสมาชิกจะถูกลบด้วย/.test(note), note); await fill(h);
    h.w.e.req.c1 = REQ({ ...TOO, requestedById: "u3" }); await h.tap(`${B}.go`, 1500); await h.shot(); const v = await bar(h); h.ck("แถบของคำขอเดิม: เฉพาะสมาชิกที่ผูกไว้ตั้งแต่ตอนขอ ไม่เหมารวม", (o.lang ? BOUND_EN : BOUND).test(v.member ?? "") && !!v.reach, v); await neat(h, B, "แถบ");
  })),
  scene("revoked-ask", { w: {} }, async (h) => {
    await openAsk(h); await fill(h); h.w.e.can = false; await h.tap(`${B}.go`, 1500); await h.shot(); h.ck("สิทธิ์ถูกถอนกลางแผ่น: บอกในแผ่น ไม่มีคำขอ สิ่งที่พิมพ์ยังอยู่", /คุณยังไม่มีสิทธิ์/.test((await h.text(`${B}.error`)) ?? "") && h.w.e.asked === 0 && (await h.val(`${B}.reason`)) === WHY, await h.text(`${B}.error`));
    await h.page.evaluate((s) => document.querySelector(`[data-testid="${s}-dim"]`).click(), ASK); await h.sleep(600); await openMenu(h); await h.tap("crm.contact.menu.erase", 1500); h.ck("เปิดแผ่นใหม่: รู้สิทธิ์ล่าสุด ปิดเองพร้อมบอก", !(await h.has(ASK)) && /ขอลบลูกค้าคนนี้ไม่ได้แล้ว/.test(await toast(h)), await toast(h));
  }),
  scene("revoked-cancel", { w: one() }, async (h) => { await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); h.w.e.can = false; await h.tap(`${CAN}.go`, 1500); h.ck("สิทธิ์ถูกถอนกลางแผ่นยกเลิก: บอกในแผ่น คำขอยังอยู่", /คุณยังไม่มีสิทธิ์/.test((await h.text(`${CAN}.error`)) ?? "") && h.w.e.cancelled === 0 && !!h.w.e.req.c1, await h.text(`${CAN}.error`)); }),
  scene("ask-too-late", { w: {} }, async (h) => { await openAsk(h); await fill(h); h.w.e.erased = { c1: iso("2025-01-01T08:00:00+07:00") }; await h.tap(`${B}.go`, 1800); h.ck("409 จริง (ลบไปแล้ว): แผ่นปิด เห็นจอลบแล้ว", !(await h.has(ASK)) && (await h.has("crm.contact.erased")), h.sent()); }),
  scene("no-right-menu", { w: { can: false } }, async (h) => { const v = await openMenu(h); h.ck("ไม่มีสิทธิ์ลบ: ไม่มีแถวลบ", !v.includes("erase"), v); }),
  scene("archived", { w: {}, route: C("c3") }, async (h) => { const v = await openMenu(h); h.ck("เก็บเข้าคลังแล้ว: กู้คืน + ลบข้อมูล", v.join() === "restore,erase", v); }),
  scene("late-close", { w: one(), rules: [{ re: /erase-cancel$/, how: "delay", ms: 2000 }] }, async (h) => { await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); await h.tap(`${CAN}.go`, 300); await h.page.evaluate((s) => document.querySelector(`[data-testid="${s}-dim"]`).click(), CSH); await h.sleep(2600); h.ck("ปิดแผ่นไปก่อน: ยังบอกผลที่จอ", /ยกเลิกคำขอลบ “คุณมานพ ศรีสุข” แล้ว/.test(await toast(h)) && !(await h.has(B)), await toast(h)); }),
  // ── R2 ──
  ...[["", {}, /^“คุณมานพ ศรีสุข” มีคำขอลบอยู่แล้ว$/], ["-360-en", { ...S360, ...EN }, /^“คุณมานพ ศรีสุข” already has an erasure request$/]].map(([k, o, re]) => scene(`late-other${k}`, { w: {}, ...o, rules: [{ re: /erase-request$/, how: "delay", ms: 2000 }] }, async (h) => { await openAsk(h); await fill(h); h.w.e.req.c1 = REQ({ requestedById: "u3", requestedByName: "ปุ๊ก" }); await h.tap(`${B}.go`, 300); await h.page.evaluate((s) => document.querySelector(`[data-testid="${s}-dim"]`).click(), ASK); await h.sleep(2800); await h.shot(); h.ck("ปิดแผ่นก่อนรู้ผล แล้วเป็นคำขอของคนอื่น: ไม่บอกว่าขอแล้ว", re.test(await toast(h)) && (await h.has(B)), await toast(h)); })),
  scene("late-ask", { w: {}, rules: [{ re: /erase-request$/, how: "delay", ms: 2000 }] }, async (h) => { await openAsk(h); await fill(h); await h.tap(`${B}.go`, 300); await h.page.evaluate((s) => document.querySelector(`[data-testid="${s}-dim"]`).click(), ASK); await h.sleep(2800); h.ck("ปิดแผ่นก่อนรู้ผล แล้วเป็นคำขอของเรา: บอกว่าขอแล้ว", (await toast(h)) === "ขอลบข้อมูล “คุณมานพ ศรีสุข” แล้ว", await toast(h)); }),
  // ค้างคำสั่งไว้ (ยังไม่ทำ) → ออกจากจอ → เปิดคนเดิมใหม่ → ปล่อย
  // ok = ค้างไว้แล้วตอบสำเร็จ · unsure = คำตอบไม่กลับมาทั้งสองครั้ง แต่ที่เซิร์ฟเวอร์ยกเลิกไปแล้ว
  ...[["ok", { how: "hold", n: 1 }, /ยกเลิกคำขอลบ “คุณมานพ ศรีสุข” แล้ว/], ["unsure", { how: "never", ms: 5000 }, /ยังไม่รู้ผล เปิดจอลูกค้าคนนี้อีกครั้งเพื่อดูสถานะล่าสุด$/]].map(([k, rule, re]) => scene(`reopen-cancel-${k}`, { w: one(), ...CUST, rules: [{ re: /erase-cancel$/, ...rule }] }, async (h) => {
    await h.tap("crm.customers.person.c1", 1500); await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); await h.tap(`${CAN}.go`, 400); await h.page.evaluate((s) => document.querySelector(`[data-testid="${s}-dim"]`).click(), CSH); await h.sleep(600); await h.tap("crm.contact.back", 1200); await h.tap("crm.customers.person.c1", 1500);
    const gets = () => h.gets(/^\/contacts\/c1$/).length, n = gets(); h.ck("เปิดคนเดิมใหม่ก่อนรู้ผล: ยังรอลบ", await h.has(B)); if (k === "ok") h.release(); else delete h.w.e.req.c1;
    await h.sleep(k === "ok" ? 1500 : 9000); await h.shot(); h.ck("คำสั่งจบ: แถบในจอใหม่ตรงของจริง พร้อมข้อความ · ถามใหม่ครั้งเดียว", !(await h.has(B)) && re.test(await toast(h)) && gets() === n + 1, [await toast(h), gets() - n]);
  })),
];

// ═════════ เมนูและรายการรอลบ ═════════
const noRow = (name, w, o = {}) => scene(`menu-hidden-${name}`, { w, ...CUST, ...o }, async (h) => { await h.tap(o.menu ?? "crm.customers.menu"); await h.wait("crm.deals.menu-sheet"); await h.sleep(900); h.ck(`${name}: ไม่มีแถวรอลบ แถวเดิมครบ`, !(await h.has("crm.menu.erase-wait")) && (await h.has("crm.menu.web.settings")) && (await h.has("crm.menu.calendar")), await h.ids("crm.menu.")); });
const shutMenu = async (h) => { await h.page.evaluate(() => document.querySelector('[data-testid="crm.deals.menu-sheet-dim"]').click()); await h.sleep(600); };
const lists = [
  scene("menu-offline", { w: THREE, ...CUST }, async (h) => { await toMenu(h); h.ck("รู้จำนวนแล้ว", await h.has("crm.menu.erase-wait")); await shutMenu(h); const rule = { re: /erase-requests/, how: "never" }; h.st.rules.push(rule); await toMenu(h); h.ck("เน็ตหลุด: แถวยังอยู่พร้อมจำนวนล่าสุด", /3/.test((await h.text("crm.menu.erase-wait")) ?? ""), await h.text("crm.menu.erase-wait")); await shutMenu(h); rule.n = 0; h.w.e.can = false; await toMenu(h); h.ck("ไม่มีสิทธิ์แล้ว (403): แถวหาย", !(await h.has("crm.menu.erase-wait"))); }),
  noRow("empty", {}), noRow("no-right", { can: false, ...one() }), noRow("old-server", { old: true }), noRow("other-tab", one(), { route: "/crm/n/deals?sys=crm1", ready: "crm.deals.menu", menu: "crm.deals.menu" }),
  scene("list-open-phone", { w: THREE, ...CUST }, async (h) => { await toList(h); await h.tap(`${ROWS}c1`, 1500); h.ck("แตะแถว = จอลูกค้า", h.url().startsWith("/crm/n/c/c1") && (await h.has(B)), h.url()); await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); await h.tap(`${CAN}.go`, 1200); await h.tap("crm.contact.back", 1500); const v = (await h.rows(ROWS)).map((x) => x[0]); h.ck("ย้อนกลับถึงรายการ คนที่ยกเลิกแล้วหายไป", h.url().startsWith("/crm/n/customers") && v.join() === "c4,c2", v); await h.tap("crm.erase-wait.back", 800); h.ck("ย้อนอีกครั้ง = แท็บลูกค้า เมนูปิดแล้ว ป้ายกลับเป็นเดิม", !(await h.has("crm.erase-wait")) && !(await h.has("crm.deals.menu-sheet")) && /มีโอกาส$/.test(await h.text("crm.customers.person.c1")), await h.text("crm.customers.person.c1")); }),
  scene("list-open-tablet", { w: THREE, ...CUST, size: TAB2 }, async (h) => { await toList(h); await h.tap(`${ROWS}c1`, 1500); await h.shot(); h.ck("แท็บเล็ต: แผงจากขวา ไม่เปลี่ยนหน้า", h.url().startsWith("/crm/n/customers") && (await h.has(B)) && (await h.has("crm.panel")), h.url()); await openCancel(h); await h.type(`${CAN}.reason`, WHYNOT); await h.tap(`${CAN}.go`, 1500); const s = await h.seen("crm.contact.toast"); h.ck("ผลบอกในแผงที่เห็นอยู่ (ไม่ใช่จอข้างใต้)", s?.clear && /ยกเลิกการลบแล้ว/.test(await toast(h)), s); h.ck("รายการข้างหลังอัปเดต", (await h.rows(ROWS)).map((x) => x[0]).join() === "c4,c2", (await h.rows(ROWS)).map((x) => x[0])); }),
  scene("list-empties", { w: one(), ...CUST }, async (h) => { await toList(h); h.w.e.req = {}; await h.tap(`${ROWS}c1`, 1200); await h.tap("crm.contact.back", 1500); await h.shot(); h.ck("ไม่เหลือใคร: จอว่างบอกเหตุ", /ไม่มีลูกค้าที่รอลบ/.test((await h.text("crm.erase-wait.empty")) ?? "")); }),
  scene("list-pages", { w: { req: Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`x${i}`, REQ()])), names: Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`x${i}`, `ลูกค้าคนที่ ${i + 1}`])), page: 15 }, ...CUST }, async (h) => { await toMenu(h); h.ck("มีมากกว่าหนึ่งหน้า: จำนวนมี +", /15\+/.test(await h.text("crm.menu.erase-wait"))); await h.tap("crm.menu.erase-wait"); await h.wait("crm.erase-wait.list"); await h.page.evaluate(() => { const e = document.querySelector('[data-testid="crm.erase-wait.list"]'); e.scrollTop = e.scrollHeight; }); await h.sleep(1500); h.ck("เลื่อนถึงท้าย = หน้าถัดไป ไม่ซ้ำ", h.gets(/erase-requests.*cursor=15/).length === 1, h.gets(/erase-requests/).map((x) => x.q)); }),
  scene("list-fail", { w: one(), ...CUST }, async (h) => { await toMenu(h); h.st.rules.push({ re: /erase-requests/, how: "err", status: 500, n: 1 }); await h.tap("crm.menu.erase-wait", 1200); await h.shot(); h.ck("โหลดไม่ได้: บอก + ลองใหม่", await h.has("crm.erase-wait.load-error-retry")); await h.tap("crm.erase-wait.load-error-retry", 1200); h.ck("ลองใหม่แล้วขึ้น", await h.has(`${ROWS}c1`)); }),
  // รายการลูกค้าเดิม (ไม่รอลบ): ป้ายต้องเหมือนเดิมทุกตัว ทั้งเซิร์ฟเวอร์ใหม่และรุ่นเก่า
  ...[["new", {}], ["old", { old: true }]].map(([k, w]) => scene(`list-unchanged-${k}`, { w, ...CUST }, async (h) => { await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived", 1500); await h.shot(); const v = await h.rows("crm.customers.person."); h.ck("ป้ายเดิม: สถานะ / เก็บเข้าคลังแล้ว · ไม่มีรอลบ", /มีโอกาส$/.test(v.find((x) => x[0] === "c1")?.[1]) && /ใหม่$/.test(v.find((x) => x[0] === "c2")?.[1]) && /เก็บเข้าคลังแล้ว$/.test(v.find((x) => x[0] === "c3")?.[1]) && !v.some((x) => /รอลบ/.test(x[1])), v.map((x) => x.slice(0, 2))); })),
  scene("old-server", { w: { old: true, linked: true } }, async (h) => { await h.shot(); const v = await openMenu(h); h.ck("เซิร์ฟเวอร์รุ่นเก่า: จอและเมนูเดิมทุกแถว", v.join() === "edit,new-deal,status,tags,owner,consent,archive" && !(await h.has(B)), v); h.ck("ไม่เรียกคำสั่งใหม่", h.gets(/erase/).length === 0 && h.st.bodies.length === 0); }),
];
export const SCENES = [...looks, ...acts, ...lists];
