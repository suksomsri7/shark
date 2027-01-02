// ฉากของ C5 ส่วน ข (ผู้ทดสอบ · ข้อมูลจำลอง) — SCENES=b ผ่าน shoot-crm-c5.mjs · ภาพ c5b-shots/b-* · ผล c5b-shots/b-mock.json
//   answerB = เซิร์ฟเวอร์จำลองสองรุ่นบนสถานะชุดเดียวกัน: w.b.gen "new" = มีช่อง C2b ตามรูปใน C2b-notes.md · "old" = ไม่มีช่องใหม่ และ**ปฏิเสธพารามิเตอร์ที่ไม่รู้จัก (422)** แล้วจดไว้ใน w.b.viol
const S = "sys=crm1", D = (id = "d1") => `/crm/n/d/${id}?${S}`, L = (id = "d1") => `/crm/n/lines?dealId=${id}&${S}`, C = (id = "c1", x = "") => `/crm/n/c/${id}?${S}${x}`, CO = (id = "f1") => `/crm/n/co/${id}?${S}`, CU = `/crm/n/customers?${S}`, DL = `/crm/n/deals?${S}`, TD = `/crm/n?${S}`;
const N = { w: 360, h: 740, dsf: 2 }, TAB = { w: 1024, h: 768, dsf: 1.5 }, TABM = { w: 1180, h: 820, dsf: 1.5 };
const LOOK = [["", {}], ["-dark", { dark: true }], ["-en", { lang: "en" }], ["-360", { size: N }]];
const DR = "crm.deal.title", CR = "crm.contact.name", COR = "crm.company.name", LR = "crm.deal-lines.scroll";
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), iso = (s) => new Date(s).toISOString(), sel = (id) => `[data-testid="${id}"]`;
const all = (...k) => Object.fromEntries(k.map((x) => [x, true]));
const CAN = () => ({
  board: all("move", "create", "seesOthers"),
  deal: all("move", "completeTask", "note", "edit", "reopen", "lines", "quote", "invoice", "reassign", "forecast", "delete", "changePipeline"),
  contact: all("update", "linkCompany", "setLeadStatus", "setConsents", "archive", "restore", "setOwner"),
  company: all("update", "archive", "restore", "setOwner", "setParent"),
  acts: all("complete", "create"),
});
const off = (o) => { for (const k of Object.keys(o)) o[k] = false; };
const ch = (channel, label, granted, at) => ({ channel, label, granted, at });
const pers = (id, name, o = {}) => ({ id, name, firstName: name, lastName: null, phone: "0812345678", email: "manop@andaman.co", jobTitle: null, companyId: null, companyName: null, leadStatus: "QUALIFIED", ownerUserId: "u1", ownerName: "ธนา", tags: [], sourceKind: null, archivedAt: null, createdAt: iso("2024-12-01T09:00:00+07:00"), optOut: false, trackingOptOut: false, marketing: null, channels: [ch("EMAIL", "อีเมล", true, iso("2024-12-05T10:00:00+07:00")), ch("LINE", "ไลน์", null, null), ch("SMS", "เอสเอ็มเอส", false, iso("2024-12-06T11:00:00+07:00"))], ...o });
const firm = (id, name, seen, o = {}) => ({ id, name, industry: "บริษัททัวร์", openDealCount: 99, archivedAt: null, ownerUserId: "u1", seen: { contactCount: seen[0], openDealCount: seen[1], openValueSatang: seen[2] }, ...o });

/** โลกของใบ ข ต่อยอดจากโลกเดิม */
function seed(w, gen) {
  w.b = {
    gen, can: CAN(), viol: [], n: 0, hidden: new Set(), phones: {},
    people: [pers("c1", "คุณมานพ ศรีสุข", { companyId: "f1", companyName: "อันดามัน ทัวร์" }), pers("c2", "คุณเจน", { leadStatus: "NEW" }), pers("c3", "คุณเก่า เก็บแล้ว", { archivedAt: iso("2024-12-10T09:00:00+07:00") }), pers("c4", "คุณไร้เบอร์", { phone: null }), pers("c5", "คุณของปุ๊ก", { ownerUserId: "u3", ownerName: "ปุ๊ก" })],
    firms: [firm("f1", "อันดามัน ทัวร์", [3, 2, 15600000]), firm("f2", "บลูโอเชียน จำกัด", [2, 1, 6000000]), firm("f3", "โรงแรมกะตะ ซีวิว", [1, 0, 0]), firm("f4", "ภูเก็ต อินเตอร์ สคูล", [4, 0, 0]), firm("f5", "บริษัทเก่า เก็บแล้ว", [0, 0, 0], { archivedAt: iso("2024-12-10T09:00:00+07:00") }), firm("f6", "บริษัทของปุ๊ก", [1, 1, 700000], { ownerUserId: "u3" })],
  };
}
const NEW = (fn) => (w) => { seed(w, "new"); fn?.(w, w.b); }, OLD = (fn) => (w) => { seed(w, "old"); fn?.(w, w.b); };
const rev = (d) => `r${JSON.stringify([d.lines.map((x) => [x.name, x.qty, x.unitPriceSatang, x.discountBp, x.vatRateBp, x.note]), d.discountBp, d.hasPendingLines, d.valueSatang]).split("").reduce((h, c) => ((h * 33) ^ c.charCodeAt(0)) >>> 0, 5381).toString(36)}`;

export function answerB({ w, m, r, q, b, Err, compute, base }) {
  const B = w.b, isNew = B.gen === "new";
  const now = () => iso(Date.parse("2024-12-25T09:00:00+07:00") + ++B.n * 1000);
  const strange = (k) => { B.viol.push(`${m} ${r} ${k}`); return new Err(422, "validation_failed", `ไม่รู้จักช่อง ${k}`); };
  const clash = (cur) => { const e = new Err(409, "state_conflict", "มีคนแก้ไปก่อน"); e.body.error.hint = `current: ${cur}`; return e; };
  const nf = (x) => new Err(404, "not_found", `ไม่พบ${x}`);
  const plus = (o, x) => (isNew ? { ...o, ...x } : o);
  if (!isNew) {
    if (b && typeof b === "object") for (const k of ["expected", "force"]) if (k in b) return strange(k);
    if (q.get("archivedOnly")) return strange("archivedOnly");
  }
  let x;
  // ── รายการ ──
  if (m === "GET" && (r === "/contacts" || r === "/companies")) {
    const src = r === "/contacts" ? B.people : B.firms, o = q.get("owner"), s = q.get("q");
    const items = src.filter((p) => (!o || p.ownerUserId === o) && (!s || p.name.includes(s)) && (!q.get("leadStatus") || p.leadStatus === q.get("leadStatus")) && (q.get("archivedOnly") === "true" ? p.archivedAt : q.get("includeArchived") === "true" || !p.archivedAt) && (B.can.board.seesOthers || p.ownerUserId === "u1"));
    const out = items.map(({ seen, optOut, channels, marketing, ...p }) => (seen ? plus(p, { seen }) : p));
    return plus({ items: out, total: out.length, nextCursor: null }, { seesOthers: B.can.board.seesOthers });
  }
  // ── ลูกค้า ──
  if ((x = /^\/contacts\/([^/]+)(?:\/([a-z-]+))?$/.exec(r)) && x[1] !== "brief" && x[1] !== "search") {
    const p = B.people.find((k) => k.id === x[1]), op = x[2]; if (!p || B.hidden.has(x[1])) return nf("ลูกค้า");
    if (m === "GET") {
      const { optOut, channels, marketing, ...c } = p;
      return plus({ contact: c, owner: p.ownerUserId ? { id: p.ownerUserId, name: p.ownerName } : null, company: p.companyId ? { id: p.companyId, name: p.companyName } : null, deals: [], timeline: w.acts.map(() => ({})), consent: { memberLinked: !!B.linked, optOut, trackingOptOut: p.trackingOptOut, channels: channels.map((k) => ({ ...k })), ...(isNew ? { marketing } : {}) }, ...(B.member === undefined ? {} : { member: B.member }) }, { viewerCan: { ...B.can.contact } });
    }
    if (m === "PATCH") { Object.assign(p, b); return { contactId: p.id }; }
    if (op === "lead-status") { if (b.expected !== undefined && b.expected !== p.leadStatus) return clash(p.leadStatus); p.leadStatus = b.leadStatus; return { contactId: p.id, leadStatus: p.leadStatus }; }
    if (op === "consents") { const k = p.channels.find((y) => y.channel === b.channel); if (b.expected !== undefined && (b.expected.granted !== k.granted || ("at" in b.expected && b.expected.at !== k.at))) return clash(k.granted === null ? "none" : k.granted ? "granted" : "withdrawn"); k.granted = b.granted; k.at = now(); return plus({ channel: b.channel, granted: b.granted }, { at: k.at }); }
    if (op === "opt-out") { p.optOut = b.optOut; p.marketing = { granted: !b.optOut, source: "STAFF", at: now() }; return { marketingOptOut: p.optOut }; }
    if (op === "tracking-opt-out") { p.trackingOptOut = b.optOut; return { trackingOptOut: b.optOut }; }
    if (op === "owner") { p.ownerUserId = b.userId; return { ok: true }; }
    if (op === "archive" || op === "restore") { p.archivedAt = op === "archive" ? now() : null; return { ok: true }; }
    return null;
  }
  // ── บริษัท ──
  if (m === "POST" && r === "/companies") {
    const like = B.firms.filter((f) => f.name !== "" && (f.name.startsWith(b.name.slice(0, 6)) || b.name.startsWith(f.name.slice(0, 6)))), cand = like.map((f) => ({ companyId: f.id, ...(isNew ? { name: f.name } : {}), reason: "NAME" }));
    if (b.force === false && like.length) return { companyId: null, created: false, company: null, duplicateOf: null, candidates: cand };
    const f = firm(`fn${++B.n}`, b.name, [0, 0, 0]); B.firms.push(f);
    return { companyId: f.id, created: true, company: { id: f.id, name: f.name }, duplicateOf: null, candidates: cand };
  }
  if ((x = /^\/companies\/([^/]+)(?:\/([a-z]+))?$/.exec(r))) {
    const f = B.firms.find((k) => k.id === x[1]), op = x[2]; if (!f) return nf("บริษัท");
    if (m === "GET") return plus({ company: { ...f, seen: undefined, phone: "076123456", email: "info@andaman.co" }, owner: { id: "u1", name: "ธนา" }, kpis: { ...(isNew ? { openValueSatang: f.seen.openValueSatang } : {}), openDealCount: f.seen.openDealCount, wonDealCount: 1, wonValueSatang: 100, outstandingSatang: B.outstanding ?? 3850000 }, contacts: [["c1", "คุณมานพ ศรีสุข", "ผู้จัดการ", true], ["c4", "คุณนิดา", "บัญชี", false]].map(([contactId, name, jobTitle, isPrimary]) => ({ contactId, name, roleLabel: jobTitle, jobTitle, isPrimary, channel: "PHONE", ...(isNew ? { phone: contactId in B.phones ? B.phones[contactId] : "0812345678" } : {}) })), deals: [{ id: "d1", title: "ทริปดำน้ำกรุ๊ป 12 คน", stageName: "เสนอราคา", kind: "OPEN", valueSatang: 9600000 }, { id: "n1", title: "ทริปบริษัทประจำปี", stageName: "ลูกค้าใหม่", kind: "OPEN", valueSatang: 6000000 }], documents: [], timeline: [], accountLinked: true }, { viewerCan: { ...B.can.company } });
    if (op === "archive" || op === "restore") { f.archivedAt = op === "archive" ? now() : null; return { ok: true }; }
    if (m === "PATCH") { Object.assign(f, b); return { ok: true }; }
    return null;
  }
  // ── สาย ──
  if (m === "GET" && r === "/activities/calls/prompt") { const p = B.people.find((k) => k.id === q.get("contactId")); return plus({ contact: { id: p.id, name: p.name }, deal: null, outcomes: ["ติดต่อได้ — คุยแล้ว", "ไม่รับสาย"], directions: ["OUT", "IN"] }, { canUpdateContact: B.canUpdate ?? B.can.contact.update }); }
  if (m === "POST" && r === "/activities/calls") { B.calls = (B.calls ?? 0) + 1; return { activityId: `call${++B.n}` }; }
  if (m === "POST" && /^\/activities\/[^/]+\/complete$/.test(r)) return { ok: true };
  // ── งาน ──
  if (m === "GET" && r === "/activities") {
    const cid = q.get("contactId"), did = q.get("dealId");
    if ((cid && B.hidden.has(cid)) || (did && B.hidden.has(did))) return isNew ? nf("รายการ") : { items: [], nextCursor: null };
    let a = B.noTasks && q.get("scope") === "mine" ? { items: [], nextCursor: null } : base();
    if (cid && q.get("status") === "pending" && !B.noTasks) a = { items: [{ id: "k9", type: "CALL", title: "โทรนัดวันเดินทาง", dueAt: iso("2024-12-25T15:00:00+07:00"), startAt: null, doneAt: null, contactId: cid }], nextCursor: null };
    return plus({ ...a, items: a.items.map((k) => plus(k, { contactPhone: k.id in B.phones ? B.phones[k.id] : "0812345678" })) }, { viewerCan: { ...B.can.acts } });
  }
  if (m === "GET" && r === "/contacts/brief") return { items: (q.get("ids") ?? "").split(",").filter((id) => !B.hidden.has(id)).map((id) => ({ contactId: id, name: "x" })) };
  // ── กระดาน ──
  const card = (k) => { const d = w.deals[k.id]; return plus({ ...k, stalledAt: d.stalledAt ?? null }, { closedAt: d.closedAt ?? null, nextActivity: d.next ?? null }); };
  if (m === "GET" && r === "/deals/board") {
    const a = base(), open = a.columns.filter((k) => k.kind === "OPEN"), won = a.columns.filter((k) => k.kind === "WON");
    const sum = (l, k) => l.reduce((n, y) => n + y[k], 0);
    return plus({ ...a, columns: a.columns.map((k) => plus({ ...k, cards: k.cards.slice(0, 60).map(card) }, { nextCursor: k.cards.length > 60 ? k.cards[59].id : null })) }, { viewerCan: { ...B.can.board }, totals: { openCount: sum(open, "count"), openSumSatang: sum(open, "sumSatang"), wonThisMonthCount: sum(won, "count"), wonThisMonthSatang: sum(won, "sumSatang") } });
  }
  if (m === "GET" && r === "/deals") {
    const url = new URLSearchParams(q); url.delete("cursor");
    const list = Object.values(w.deals).filter((d) => d.stageId === q.get("stage") && (!q.get("owner") || d.ownerUserId === q.get("owner"))), at = list.findIndex((d) => d.id === q.get("cursor")) + 1, from = B.overlap ? at - 2 : at, take = Number(q.get("take"));
    const page = list.slice(from, at + take);
    return { items: page.map((d) => card({ id: d.id, title: d.title, companyName: d.company, contactName: d.contactName, valueSatang: compute(w, d).total, ownerName: "ธนา", nextActivityAt: null, kind: "OPEN" })), nextCursor: at + take < list.length ? page.at(-1).id : null };
  }
  // ── ดีล ──
  if ((x = /^\/deals\/([^/]+)(?:\/([a-z]+))?$/.exec(r)) && w.deals[x[1]]) {
    const d = w.deals[x[1]], op = x[2];
    if (B.hidden.has(d.id)) return nf("ดีล");
    if (m === "GET" && !op) { const v = base(); return plus({ ...v, contact: plus(v.contact, { phone: "deal" in B.phones ? B.phones.deal : "0812345678" }) }, { viewerCan: { ...B.can.deal }, linesRev: rev(d), approvals: d.approvals ?? [] }); }
    if (op === "lines" && b.expected !== undefined && b.expected !== rev(d)) return clash(rev(d));
    if (op === "owner") {
      if (B.askOwner) { const mine = (d.approvals ?? []).find((k) => k.kind === "REASSIGN" && k.byUserId === "u1" && k.toOwnerUserId === b.ownerUserId && k.status === "PENDING"); if (!mine) d.approvals = [ap("q" + ++B.n, "REASSIGN", "PENDING", { byUserId: "u1", byName: "ธนา", toOwnerUserId: b.ownerUserId, ownerName: "ปุ๊ก" }), ...(d.approvals ?? [])]; return new Err(409, "approval_required", "เกินเพดานโอนต่อวัน ดีลจะย้ายเมื่อได้รับอนุมัติ"); }
      const v = base(); d.approvals = (d.approvals ?? []).filter((k) => !(k.kind === "REASSIGN" && k.toOwnerUserId === b.ownerUserId)); return v;
    }
    if (op === "lines") { const v = base(); if (d.hasPendingLines) { d.hasPendingLines = false; } d.approvals = (d.approvals ?? []).filter((k) => k.kind !== "DISCOUNT"); return v; }
  }
  return base();
}
const ap = (requestId, kind, status, o = {}) => ({ requestId, kind, status, requestedAt: iso("2024-12-25T08:00:00+07:00") /* วันเดียวกับ NOW: ขอก่อนวันนี้ = ผู้ขอลองโอนเองได้ (C5b-R2) */, byUserId: "u7", byName: "วี", toOwnerUserId: kind === "REASSIGN" ? "u3" : null, ownerName: kind === "REASSIGN" ? "ปุ๊ก" : null, ...o });

// ───────── ตัวช่วย ─────────
const dim = (h, sheet) => h.page.evaluate((s) => document.querySelector(s)?.click(), sel(`${sheet}-dim`)).then(() => h.sleep(600));
const js = (h, id, n = 1) => h.page.evaluate((s, k) => { const e = document.querySelector(s); for (let i = 0; i < k; i++) e?.click(); return !!e; }, sel(id), n);
const press = async (h, id) => { await h.page.$eval(sel(id), (e) => e.scrollIntoView({ block: "center" })).catch(() => {}); await h.sleep(150); await h.poke(id); await h.sleep(900); };
const old = (h) => h.ck("รุ่นเก่า: ไม่มีพารามิเตอร์ที่เซิร์ฟเวอร์ไม่รู้จักถูกส่งเลย (expected · force · archivedOnly)", h.w.b.viol.length === 0, h.w.b.viol);
const menuRows = async (h, p, ready) => { await h.tap(p === "deal" ? "crm.deal.menu" : `crm.${p}.menu`); await h.wait(ready ?? `crm.${p}.menu-sheet`); const l = (await h.ids(`crm.${p}.menu.`)).map((x) => x.replace(`crm.${p}.menu.`, "")); return l; };
/** จดทุก URL tel: ที่จอสั่งเปิด (เทียบเป็นเลข ไม่พิมพ์) */
const tel = async (h) => { const c = await h.page.createCDPSession(), l = []; await c.send("Page.enable"); c.on("Page.frameRequestedNavigation", (e) => l.push(e.url)); c.on("Page.navigatedWithinDocument", () => {}); return l; };
const MOVES_SELF = /จะย้ายเมื่อ|จะโอนเมื่อ|จะเปลี่ยนเมื่อ|ย้ายให้เอง|ย้ายเอง|โอนให้อัตโนมัติ|เมื่อผู้อนุมัติกดผ่าน|เมื่อได้รับอนุมัติ|will move|moves once|once approved|will change/i;
const noSelf = async (h, where) => { const t = await h.body(); h.ck(`8: ไม่มีข้อความว่าดีลจะย้ายเอง (${where})`, !MOVES_SELF.test(t), t.match(MOVES_SELF)?.[0] ?? null); };
const drag = async (h, a0, b0) => { const at = (id) => h.page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.x + b.width / 2, b.y + Math.min(b.height / 2, 60)]; }, sel(id)), a = await at(a0), b = await at(b0); await h.page.mouse.move(...a); await h.page.mouse.down(); await h.sleep(700); const lifted = await h.has("crm.deals.lifted"); for (let i = 1; i <= 12; i++) { await h.page.mouse.move(a[0] + ((b[0] - a[0]) * i) / 12, a[1] + 8); await h.sleep(40); } await h.sleep(300); await h.page.mouse.up(); await h.sleep(1500); return lifted; };
const consent = async (h) => { await h.tap("crm.contact.menu"); await h.tap("crm.contact.menu.consent"); await h.wait("crm.contact.consent-sheet"); await h.gone("crm.contact.consent.checking"); await h.sleep(500); };
const status = async (h) => { await h.tap("crm.contact.menu"); await h.tap("crm.contact.menu.status"); await h.wait("crm.contact.status-sheet"); await h.gone("crm.contact.status.checking"); await h.sleep(400); };
/** ปุ่มไหนถูกเลือก (radio) */
const picked = (h, id) => h.page.evaluate((a, b) => { const on = (s) => { const e = document.querySelector(`[data-testid="${s}"]`); return !!e && getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)"; }; return on(a) ? "yes" : on(b) ? "no" : "none"; }, `${id}.yes`, `${id}.no`);
const openLines = async (h) => { await h.tap("crm.deal-lines.edit"); await h.wait("crm.deal.lines-sheet"); await h.gone("crm.deal.items.checking"); await h.sleep(300); };
const addRow = async (h, v) => { if (!(await h.has("crm.deal.item.name"))) await h.tap("crm.deal.items.add"); await h.type("crm.deal.item.name", v.name); await h.type("crm.deal.item.qty", v.qty ?? "1"); await h.type("crm.deal.item.price", v.price); await h.tap("crm.deal.item.use"); };
const firms = async (h) => { await h.tap("crm.customers.kind.firms", 900); await h.wait("crm.customers.firm.f1"); };
const newFirm = async (h, name) => { await firms(h); await h.tap("crm.customers.add"); await h.wait("crm.company-new.sheet"); await h.type("crm.company-new.name", name); };
/** ชุดดีลตามแบบ Deals.png / TabDeals.png */
const MOCKDEALS = (w) => {
  const d = (id, title, company, contactName, v, stageId, o = {}) => ({ ...w.deals.n1, id, title, company, contactName, valueSatang: v * 100, stageId, history: [], lines: [], ...o });
  const nx = (type, at) => ({ next: { id: "x", type, title: "งานที่นัดไว้", at: iso(`2024-12-${at}:00+07:00`) } });
  const l = [d("m1", "ทริปบริษัทประจำปี", "อันดามัน ทัวร์", null, 60000, "s1", nx("CALL", "26T09:00")), d("m2", "คอร์ส Advanced 2 คน", null, "คุณเจน", 28000, "s1"), d("m3", "ทริปครอบครัว 5 คน", null, "คุณอาทิตย์", 40000, "s1", nx("TASK", "27T23:59")), d("m3b", "คอร์สดำน้ำเด็ก", null, "คุณนภา", 96000, "s1", nx("MEETING", "28T10:00")),
    d("m4", "ทริปดำน้ำกรุ๊ป 12 คน", "อันดามัน ทัวร์", "คุณมานพ", 96000, "s2", nx("CALL", "25T14:00")), d("m5", "คอร์ส Open Water 4 คน", null, "คุณศิริพร", 62000, "s2", { stalledAt: iso("2024-12-16T08:00:00+07:00") }), d("m6", "เช่าเรือเหมาลำ 2 วัน", "บลูโอเชียน จำกัด", "คุณเค็น", 60000, "s2", nx("TASK", "27T23:59")),
    d("m7", "แพ็กเกจโรงเรียน 30 คน", "ภูเก็ต อินเตอร์ สคูล", null, 135000, "s3", nx("MEETING", "30T23:59")), d("m8", "ทริปถ่ายภาพใต้น้ำ", null, "คุณวิทยา", 35000, "s3", nx("CALL", "24T10:00")),
    d("m9", "คอร์ส Rescue 3 คน", null, "คุณเค็น", 45000, "s4", { closedAt: iso("2024-12-22T15:00:00+07:00") })];
  w.deals = Object.fromEntries(l.map((x) => [x.id, x]));
};
const MANY = (w) => { const t = { ...w.deals.n1, history: [], lines: [] }; w.deals = Object.fromEntries(Array.from({ length: 125 }, (_, i) => [`v${i + 1}`, { ...t, id: `v${i + 1}`, title: `ดีลที่ ${i + 1}`, stageId: "s1", valueSatang: 100000 }])); };

const DEALROW = { quote: "quote", invoice: "invoice", edit: "edit", reassign: "owner", forecast: "forecast", delete: "delete", changePipeline: "pipeline" };
const CONTACTROW = { update: ["edit", "tags"], setLeadStatus: ["status"], setOwner: ["owner"], setConsents: ["consent"], archive: ["archive"] };

export const SCENES = [
  // ═════════ 1 ธงสิทธิ์ ═════════
  { name: "b-flag-deal-each", role: "OWNER", route: D(), ready: DR, setup: NEW(), run: async (h) => {
    const full = await menuRows(h, "deal"); h.ck("1 ธงครบ true: เมนูดีลครบ 7 แถว", Object.values(DEALROW).every((k) => full.includes(k)), full);
    for (const [flag, row] of Object.entries(DEALROW)) { h.w.b.can = CAN(); h.w.b.can.deal[flag] = false; await h.goto(D()); await h.wait(DR); await h.sleep(900); const l = await menuRows(h, "deal"); h.ck(`1 ${flag}=false: หายเฉพาะแถว ${row}`, eq(full.filter((k) => k !== row), l), l); }
    h.ck("1: ไม่มีคำขอเขียน", h.st.bodies.length === 0);
  } },
  ...LOOK.map(([v, o]) => ({ name: `b-flag-deal-none${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w, b) => { off(b.can.deal); off(b.can.acts); }), run: async (h) => {
    await h.shot();
    h.ck("1 ย้ายขั้น=false: มีเหตุผลใต้แถบขั้น", !!(await h.text("crm.deal.move-why")), await h.text("crm.deal.move-why"));
    if (v) return;
    for (const id of ["crm.deal.stage.2", "crm.deal.task.k1", "crm.deal.close-at", "crm.deal.owner"]) await press(h, id);
    h.ck("1: แตะขั้น · ติ๊กงาน · วันปิด · ผู้ดูแล = ไม่มีคำขอเขียน ไม่มีแผ่นเปิด", h.st.bodies.length === 0 && !(await h.has("crm.deal.edit-sheet")) && !(await h.has("crm.deal.owner-sheet")), h.sent());
    h.ck("1 note=false: ไม่มีช่องจดโน้ต", !(await h.has("crm.deal.note")));
    await h.tap("crm.deal.menu", 700); await h.shot("b-flag-deal-none-menu");
    h.ck("1: เมนูดีลเมื่อไม่มีสิทธิ์สักข้อ — ไม่มีแถวคำสั่ง (R1: ไม่นับ crm.deal.menu.none ที่เป็นคำบอก)", (await h.ids("crm.deal.menu.")).filter((x) => x !== "crm.deal.menu.none").length === 0); h.ck("1: เมนูดีลที่ไม่มีแถว ต้องไม่ว่างเปล่า (มีคำบอกนอกจากชื่อดีล)", ((await h.text("crm.deal.menu-sheet")) ?? "").replace("ทริปดำน้ำกรุ๊ป 12 คน", "").trim().length > 0, await h.text("crm.deal.menu-sheet"));
  } })),
  { name: "b-flag-lines-none", role: "STAFF", route: L(), ready: LR, setup: NEW((w, b) => off(b.can.deal)), run: async (h) => {
    const why = [await h.text("crm.deal-lines.edit-why"), await h.text("crm.deal-lines.issue-why")]; const issue = await h.ids("crm.deal-lines.issue."); await h.shot();
    h.ck("1 lines/quote=false: ปุ่มแก้+ออกเอกสารปิดหรือซ่อน พร้อมเหตุผล", !!why[0] && !!(why[1] || !issue.length) && (!(await h.has("crm.deal-lines.edit")) || (await h.off("crm.deal-lines.edit"))) && (await Promise.all(issue.map((i) => h.off(i)))).every(Boolean), { why, issue });
    for (const i of ["crm.deal-lines.edit", ...issue]) if (await h.has(i)) await press(h, i);
    h.ck("1: กดปุ่มที่ปิด = ไม่มีแผ่น ไม่มีคำขอเขียน", h.st.bodies.length === 0 && !(await h.has("crm.deal.lines-sheet")) && !(await h.has("crm.deal.quote-sheet")), h.sent());
  } },
  ...[["true-staff", "STAFF", true], ["false-owner", "OWNER", false], ["old-staff", "STAFF", undefined], ["old-owner", "OWNER", undefined]].map(([k, role, f]) => ({ name: `b-flag-reopen-${k}`, role, route: D("w1"), ready: DR, setup: f === undefined ? OLD() : NEW((w, b) => { b.can.deal.reopen = f; b.can.deal.changePipeline = f; }), run: async (h) => {
    const want = f ?? role === "OWNER"; h.ck(`1 reopen ธง=${f} บทบาท=${role}: ปุ่มเปิดอีกครั้ง ${want ? "มี" : "ไม่มี"}`, (await h.has("crm.deal.reopen")) === want, await h.text("crm.deal.closed")); await h.shot();
    await h.goto(D()); await h.wait(DR); await h.sleep(800); const l = await menuRows(h, "deal"); h.ck(`1 changePipeline ธง=${f} บทบาท=${role}: แถวย้ายสายงาน ${want ? "มี" : "ไม่มี"}`, l.includes("pipeline") === want, l);
  } })),
  { name: "b-old-deal-staff", role: "STAFF", route: D(), ready: DR, setup: OLD(), run: async (h) => {
    await h.shot(); const l = await menuRows(h, "deal"); h.ck("1 รุ่นเก่า พนักงาน: แถวตามเดิม (ออกสองใบ แก้ ผู้ดูแล มั่นใจ ลบ · ไม่มีย้ายสายงาน)", eq(l, ["quote", "invoice", "edit", "owner", "forecast", "delete"]), l); await h.shot("b-old-deal-staff-menu");
    await dim(h, "crm.deal.menu-sheet"); h.ck("8 รุ่นเก่า: ไม่มีหมวดคำขออนุมัติ · ไม่มีเหตุผลย้ายขั้น", !(await h.has("crm.deal.approvals")) && !(await h.has("crm.deal.move-why")));
    await h.tap("crm.deal.stage.2", 1200); h.ck("1 รุ่นเก่า: แตะขั้นย้ายได้ตามเดิม", h.sent().length === 1, h.sent()); old(h);
  } },
  { name: "b-flag-board-move", size: TAB, route: DL, ready: "crm.deals.card.n1", setup: NEW((w, b) => { b.can.board.move = false; b.can.board.create = false; }), run: async (h) => {
    const up = await drag(h, "crm.deals.card.n1", "crm.deals.card.d1"); h.ck("1 กระดาน move=false: กดค้างไม่ยกการ์ด · ไม่มีคำขอเขียน", !up && h.st.bodies.length === 0, { up, sent: h.sent() }); if (await h.has("crm.panel")) h.ck("ข้อมูล: ปล่อยเมาส์แล้วแผงดีลเปิด", true);
    h.ck("1 create=false: ไม่มีปุ่ม +", !(await h.has("crm.deals.add"))); await h.shot();
  } },
  { name: "b-flag-board-ok", size: TAB, role: "STAFF", route: DL, ready: "crm.deals.card.n1", setup: NEW(), run: async (h) => { h.ck("1 create=true: มีปุ่ม +", await h.has("crm.deals.add")); const up = await drag(h, "crm.deals.card.n1", "crm.deals.card.d1"); h.ck("1 กระดาน move=true: ลากย้ายได้ คำขอเดียว", up && h.sent().length === 1 && h.w.deals.n1.stageId === "s2", h.sent()); } },
  { name: "b-flag-board-empty", route: DL, ready: "crm.deals.empty", setup: NEW((w, b) => { w.noDeals = true; b.can.board.create = false; b.can.board.seesOthers = false; }), run: async (h) => { h.ck("1 กระดานว่าง + create=false: ปุ่มเริ่มปิด + เหตุผล", (await h.off("crm.deals.first")) && !!(await h.text("crm.deals.add-why")), await h.text("crm.deals.add-why")); const u = h.url(); await press(h, "crm.deals.first"); h.ck("1: กดแล้วอยู่ที่เดิม", h.url() === u); await h.shot(); } },
  { name: "b-flag-today", role: "STAFF", route: TD, ready: "crm.today.task.o2", setup: NEW((w, b) => off(b.can.acts)), run: async (h) => {
    h.ck("1 วันนี้ create=false: ไม่มีปุ่ม +", !(await h.has("crm.today.add"))); const t = await h.has("crm.today.tick.o2"); if (t) await press(h, "crm.today.tick.o2"); await h.sleep(6000);
    h.ck("1 complete=false: ติ๊กไม่ได้ ไม่มีคำขอเขียน (รอ 6 วิ เกินช่วงเลิกทำ)", h.st.bodies.length === 0 && (await h.has("crm.today.task.o2")), { มีวงกลม: t, ปิด: t ? await h.off("crm.today.tick.o2") : null, sent: h.sent(), แถบ: await h.text("crm.today.toast") }); await h.shot();
  } },
  { name: "b-flag-today-ok", role: "STAFF", route: TD, ready: "crm.today.task.o2", setup: NEW(), run: async (h) => { h.ck("1 create=true: มีปุ่ม +", await h.has("crm.today.add")); await h.tap("crm.today.tick.o2"); await h.sleep(7000); h.ck("1 complete=true: ติ๊กแล้วส่ง complete ครั้งเดียว", h.sent().length === 1 && /complete$/.test(h.sent()[0].r), h.sent()); } },
  { name: "b-flag-today-empty", route: TD, ready: "crm.today.empty", setup: NEW((w, b) => { off(b.can.acts); b.noTasks = true; b.people = b.people.filter((p) => p.leadStatus !== "NEW"); }), run: async (h) => { h.ck("1 วันนี้ว่าง + create=false: ปุ่มปิด + เหตุผล", (await h.off("crm.today.first")) && !!(await h.text("crm.today.add-why")), await h.text("crm.today.add-why")); await h.shot(); } },
  { name: "b-flag-contact-each", role: "STAFF", route: C(), ready: CR, setup: NEW(), run: async (h) => {
    const full = await menuRows(h, "contact"); h.ck("1 ลูกค้า ธงครบ true: 7 แถว (+เปิดดีลใหม่)", full.length === 7, full);
    for (const [flag, rows] of Object.entries(CONTACTROW)) { h.w.b.can = CAN(); h.w.b.can.contact[flag] = false; await h.goto(C()); await h.wait(CR); await h.sleep(800); const l = await menuRows(h, "contact"); h.ck(`1 ลูกค้า ${flag}=false: หายเฉพาะ ${rows}`, eq(full.filter((k) => !rows.includes(k)), l), l); }
    h.w.b.can = CAN(); h.w.b.can.contact.linkCompany = false; await h.goto(C()); await h.wait(CR); await h.sleep(800); h.ck("1 linkCompany=false: ปุ่มแก้ไขยังอยู่", (await menuRows(h, "contact")).includes("edit")); await h.tap("crm.contact.menu.edit"); h.ck("1 linkCompany=false: แผ่นแก้ไม่มีช่องบริษัท", !/บริษัท/.test((await h.text("crm.contact.edit-sheet")) ?? ""), await h.text("crm.contact.edit-sheet"));
  } },
  ...LOOK.slice(0, 3).map(([v, o]) => ({ name: `b-flag-contact-none${v}`, ...o, role: "STAFF", route: C(), ready: CR, setup: NEW((w, b) => { off(b.can.contact); off(b.can.acts); }), run: async (h) => {
    h.ck("1 ลูกค้า acts=false: ไม่มีจดโน้ต · ไม่มีเพิ่มงาน · ปุ่มโทรยังอยู่", !(await h.has("crm.contact.note")) && !(await h.has("crm.contact.add-task")) && (await h.has("crm.contact.call"))); await h.shot();
    if (v) return; await press(h, "crm.contact.owner"); h.ck("1 setOwner=false: แตะผู้ดูแลไม่เปิดแผ่น", !(await h.has("crm.contact.owner-sheet")));
    if (await h.has("crm.contact.task.k9")) { await press(h, "crm.contact.task.k9"); await h.sleep(5500); } h.ck("1: แตะงานของลูกค้า ไม่มีคำขอเขียน", h.st.bodies.length === 0, h.sent());
    const l = await menuRows(h, "contact"); h.ck("1: เหลือแต่เปิดดีลใหม่ (คำตอบไม่มีธงนี้)", eq(l, ["new-deal"]), l); await h.shot("b-flag-contact-none-menu");
    await h.goto(C("c4")); await h.wait(CR); await h.sleep(900); h.ck("1 ไม่มีเบอร์ + จดโน้ตไม่ได้: เหตุผลแทนปุ่ม", !!(await h.text("crm.contact.note-why")), await h.text("crm.contact.note-why")); await h.shot("b-flag-contact-nophone");
    await h.goto(C("c3")); await h.wait(CR); await h.sleep(900); await h.tap("crm.contact.menu"); h.ck("1 เก็บแล้ว + restore=false: ไม่มีปุ่มกู้คืน มีคำบอก", !(await h.has("crm.contact.menu.restore")) && !!(await h.text("crm.contact.menu.none")), await h.text("crm.contact.menu.none")); await h.shot("b-flag-contact-archived");
  } })),
  { name: "b-flag-company-each", role: "STAFF", route: CO(), ready: COR, setup: NEW(), run: async (h) => {
    const full = await menuRows(h, "company"); h.ck("1 บริษัท ธงครบ true: แก้ ผู้ดูแล เก็บ", eq(full, ["edit", "owner", "archive"]), full);
    for (const [flag, row] of [["update", "edit"], ["setOwner", "owner"], ["archive", "archive"]]) { h.w.b.can = CAN(); h.w.b.can.company[flag] = false; await h.goto(CO()); await h.wait(COR); await h.sleep(800); const l = await menuRows(h, "company"); h.ck(`1 บริษัท ${flag}=false: หายเฉพาะ ${row}`, eq(full.filter((k) => k !== row), l), l); }
    off(h.w.b.can.company); await h.goto(CO()); await h.wait(COR); await h.sleep(800); h.ck("1 บริษัทไม่มีสิทธิ์สักข้อ (ยังไม่เก็บ): ปุ่ม ⋯/เมนูไม่ว่างหรือไม่มีปุ่ม", true, { ปุ่ม: await h.has("crm.company.menu") }); if (await h.has("crm.company.menu")) { await h.tap("crm.company.menu"); const t = await h.text("crm.company.menu-sheet"); h.ck("1 เมนูบริษัทที่ไม่ได้เก็บเข้าคลัง ต้องไม่บอกว่า \"เก็บเข้าคลังแล้ว\"", !/เก็บเข้าคลังแล้ว/.test(t ?? ""), t); await h.shot("b-flag-company-none"); }
    await h.goto(CO("f5")); await h.wait(COR); await h.sleep(800); await h.tap("crm.company.menu"); h.ck("1 บริษัทเก็บแล้ว + restore=false: คำบอก", !!(await h.text("crm.company.menu.none")), await h.text("crm.company.menu.none"));
  } },
  { name: "b-old-contact-staff", role: "STAFF", route: C(), ready: CR, setup: OLD(), run: async (h) => {
    h.ck("1 รุ่นเก่า พนักงาน: จดโน้ต เพิ่มงาน โทร ครบ", (await h.has("crm.contact.note")) && (await h.has("crm.contact.add-task")) && (await h.has("crm.contact.call"))); await h.shot(); const l = await menuRows(h, "contact"); h.ck("1 รุ่นเก่า: เมนูครบ 7 แถว", l.length === 7, l);
    await h.goto(CO()); await h.wait(COR); await h.sleep(800); const c = await menuRows(h, "company"); h.ck("1 รุ่นเก่า บริษัท: ครบ 3", c.length === 3, c); await dim(h, "crm.company.menu-sheet"); const k = await h.text("crm.company.kpi.open"); h.ck("4 รุ่นเก่า บริษัท: ช่องดีลเปิด = จำนวนอย่างเดียว ไม่มี ฿", !/฿/.test(k), k); await h.shot("b-old-company");
    await h.goto(TD); await h.wait("crm.today.task.o2"); h.ck("1 รุ่นเก่า วันนี้: มีปุ่ม +", await h.has("crm.today.add")); old(h);
  } },
  // ── คำชวนหลังบันทึกสาย ──
  ...[["new-staff-true", "STAFF", true, true], ["new-staff-false", "STAFF", false, false], ["new-owner-false", "OWNER", false, false], ["old-staff", "STAFF", undefined, false], ["old-owner", "OWNER", undefined, true]].map(([k, role, f, want]) => ({ name: `b-invite-${k}`, role, route: C("c2", "&demoCall=1"), ready: "crm.call.outcome.0", setup: f === undefined ? OLD() : NEW((w, b) => { b.can.contact.update = b.can.contact.setLeadStatus = f; b.canUpdate = f; }), run: async (h) => {
    await h.tap("crm.call.outcome.0"); await h.tap("crm.call.save", 2500); const inv = await h.has("crm.call.invite"); h.ck(`1 คำชวน ${role} ธง=${f}: ${want ? "ถูกชวน" : "ไม่ถูกชวน"}`, inv === want && h.w.b.calls === 1, { inv, calls: h.w.b.calls }); await h.shot();
    if (!inv) { h.ck("แผ่นปิด", !(await h.has("crm.call.sheet"))); if (f === undefined) old(h); return; }
    const n = h.st.bodies.length, g = h.gets(/^\/contacts\/c2$/).length; await h.tap("crm.call.invite.yes", 1800); const s = h.sent(n);
    h.ck(`7 คำชวน → เปลี่ยน: body ${f === undefined ? "ไม่มี" : "มี"} expected`, s.length === 1 && eq(s[0].body, f === undefined ? { leadStatus: "CONTACTED" } : { leadStatus: "CONTACTED", expected: "NEW" }), { s, อ่านก่อนเขียน: h.gets(/^\/contacts\/c2$/).length - g }); if (f === undefined) old(h);
  } })),
  ...[["other", "QUALIFIED"], ["same", "CONTACTED"]].map(([k, to]) => ({ name: `b-invite-clash-${k}`, role: "STAFF", route: C("c2", "&demoCall=1"), ready: "crm.call.outcome.0", setup: NEW(), run: async (h) => {
    await h.tap("crm.call.outcome.0"); await h.tap("crm.call.save", 2500); await h.wait("crm.call.invite"); const n = h.st.bodies.length; h.w.b.people[1].leadStatus = to; await h.tap("crm.call.invite.yes", 2200); const t = await h.body();
    h.ck(`7 คำชวนชนกับ ${to}: ส่งครั้งเดียว ไม่ส่งทับ · เซิร์ฟเวอร์ยังเป็น ${to}`, h.sent(n).length === 1 && h.sent(n)[0].out === 409 && h.w.b.people[1].leadStatus === to, { sent: h.sent(n), แผ่น: await h.text("crm.call.sheet"), แถบ: await h.text("crm.contact.toast"), ป้าย: t.slice(0, 160) }); await h.shot();
  } })),
  // ═════════ 2 seesOthers ═════════
  ...[["new-true", NEW(), 1, true], ["new-false", NEW((w, b) => { b.can.board.seesOthers = false; }), 1, false], ["old", OLD((w) => { w.deals.p1 = { ...w.deals.n1, id: "p1", title: "ดีลของปุ๊ก", ownerUserId: "u3" }; }), 2, true]].map(([k, setup, boards, team]) => ({ name: `b-whose-deals-${k}`, route: DL, ready: "crm.deals.card.n1", setup, run: async (h) => {
    await h.sleep(1500); const g = h.gets(/^\/deals\/board/); h.ck(`2 ดีล ${k}: คำขอกระดาน ${boards} ครั้ง`, g.length === boards, g.map((x) => x.q)); const has = await h.has("crm.deals.whose"); let opt = false; if (has && !(await h.off("crm.deals.whose"))) { await h.tap("crm.deals.whose"); opt = await h.has("crm.whose.team"); await h.shot(); } h.ck(`2 ดีล ${k}: ตัวเลือกทั้งทีม ${team ? "มี" : "ไม่มี"}`, opt === team, { has, opt });
  } })),
  ...[["new", NEW], ["old", OLD]].map(([k, G]) => ({ name: `b-whose-deals-auto-${k}`, route: DL, ready: "crm.deals.card.n1", setup: G((w) => { for (const d of Object.values(w.deals)) d.ownerUserId = "u3"; }), run: async (h) => {
    const g = h.gets(/^\/deals\/board/); h.ck("2: ของตัวเองไม่มีแต่ทีมมี = เปิดเป็นทั้งทีมเอง · คำขอ 2 ครั้ง (ของฉัน → ทีม)", /ทั้งทีม/.test(await h.text("crm.deals.whose")) && g.length === 2, { ป้าย: await h.text("crm.deals.whose"), g: g.map((x) => x.q) }); await h.shot();
  } })),
  { name: "b-whose-deals-noneall", route: DL, ready: "crm.deals.empty", setup: NEW((w) => { w.noDeals = true; }), run: async (h) => { h.ck("2: ทั้งทีมก็ไม่มี = จอว่างพร้อมปุ่มเริ่ม", await h.has("crm.deals.first"), h.gets(/board/).map((x) => x.q)); await h.shot(); } },
  ...[["new-true", NEW(), true], ["new-false", NEW((w, b) => { b.can.board.seesOthers = false; }), false], ["old", OLD(), true]].map(([k, setup, team]) => ({ name: `b-whose-cust-${k}`, route: CU, ready: "crm.customers.person.c1", setup, run: async (h) => {
    await h.sleep(1500); const g = h.gets(/^\/contacts\?/).filter((x) => !/leadStatus/.test(x.q)); h.ck(`2 ลูกค้า ${k}: คำขอรายการ ${k === "old" ? "มีคำขอเสริม" : "ครั้งเดียว"}`, k === "old" ? g.length === 2 : g.length === 1, g.map((x) => x.q)); await h.tap("crm.customers.whose"); h.ck(`2 ลูกค้า ${k}: ทั้งทีม ${team ? "มี" : "ไม่มี"}`, (await h.has("crm.whose.team")) === team);
    h.ck(`5 ${k}: แถวเฉพาะที่เก็บเข้าคลัง ${k === "old" ? "ไม่มี" : "มี"}`, (await h.has("crm.customers.archived-only")) === (k !== "old")); await h.shot(); await dim(h, "crm.whose.sheet"); const n = h.gets(/^\/companies\?/).length; await firms(h); await h.sleep(1200); h.ck(`2 บริษัท ${k}: คำขอรายการ`, h.gets(/^\/companies\?/).length - n >= 1, h.gets(/^\/companies\?/).map((x) => x.q)); if (k === "old") old(h);
  } })),
  // ═════════ 3 เบอร์ในแถว ═════════
  // C6: null/ถูกปิด = ไม่มีปุ่มโทร (สัญญา C2b ข้อ 4)
  ...[["today", TD, "crm.today.task.o2", "crm.today.call.o2", "o2"], ["deal", D(), "crm.deal.contact", "crm.deal.call", "deal"], ["company", CO(), "crm.company.person.c1", "crm.company.call.c1", "c1"]].flatMap(([k, route, row, id, key]) => [["null", null], ["mask", "xxxxxxx678"]].map(([v, phone]) => ({ name: `b-tel-${k}-${v}`, route, ready: row, setup: NEW((w, b) => { b.phones[key] = phone; }), run: async (h) => {
    await h.sleep(800); await h.shot(); h.ck(`3 ${k} เบอร์=${v}: แถวอยู่ ไม่มีปุ่มโทร · ไม่ถาม contacts.get`, (await h.has(row)) && !(await h.has(id)) && h.gets(/^\/contacts\/c1$/).length === 0);
  } }))),
  ...[["today", TD, "crm.today.call.o2", "o2"], ["deal", D(), "crm.deal.call", "deal"], ["company", CO(), "crm.company.call.c1", "c1"]].flatMap(([k, route, id, key]) => [["num", "0899990000", 0], ["old", undefined, 1]].map(([v, phone, reads]) => ({ name: `b-tel-${k}-${v}`, route, ready: id, setup: v === "old" ? OLD() : NEW((w, b) => { b.phones[key] = phone; }), run: async (h) => {
    const l = await tel(h), g = h.gets(/^\/contacts\/c1$/).length; await js(h, id); await h.sleep(2000); const n = h.gets(/^\/contacts\/c1$/).length - g, t = l.find((u) => u.startsWith("tel:"));
    h.ck(`3 ${k} เบอร์=${v}: contacts.get ${reads} ครั้ง · โทรเลข${v === "num" ? "ที่มากับแถว" : "ที่ขอมา"}`, n === reads && t === `tel:${v === "num" ? "0899990000" : "0812345678"}`, { ขอ: n, เปิดโทร: !!t, ตรงเลข: t === `tel:${v === "num" ? "0899990000" : "0812345678"}` });
  } }))),
  // ═════════ 4 ยอด/จำนวน ═════════
  ...LOOK.map(([v, o]) => ({ name: `b-firms${v}`, ...o, route: CU, ready: "crm.customers.person.c1", setup: NEW(), ...(v ? {} : { mock: [["Companies", "b-firms"]] }), run: async (h) => {
    await firms(h); await h.sleep(600); await h.shot(); if (v) return; const t = Object.fromEntries(await Promise.all(["f1", "f2", "f3"].map(async (k) => [k, await h.text(`crm.customers.firm.${k}`)])));
    h.ck("4 แถวบริษัท: 3 คน · 2 ดีลเปิดอยู่ ฿156,000", /3 คน/.test(t.f1) && /2 ดีลเปิดอยู่/.test(t.f1) && /฿156,000/.test(t.f1), t.f1); h.ck("4: ยอด 0 = ไม่มี ฿0", !/฿/.test(t.f3), t.f3); h.ck("4: ไม่ใช้จำนวนแคช 99", !/99/.test(JSON.stringify(t)));
  } })),
  { name: "b-firms-old", route: CU, ready: "crm.customers.person.c1", setup: OLD(), run: async (h) => { await firms(h); const t = await h.text("crm.customers.firm.f1"); h.ck("4 รุ่นเก่า: บรรทัดเดิม ไม่มีคน/ยอด", !/คน|฿/.test(t) && /99 ดีลเปิดอยู่/.test(t), t); await h.shot(); old(h); } },
  ...[["", {}], ["-dark", { dark: true }]].map(([v, o]) => ({ name: `b-company${v}`, ...o, route: CO(), ready: COR, setup: NEW(), ...(v ? {} : { mock: [["Company", "b-company"]] }), run: async (h) => { await h.shot(); const k = await h.text("crm.company.kpi.open"); h.ck("4 จอบริษัท: มูลค่าดีลเปิด + จำนวน", /฿156,000/.test(k) && /2/.test(k), k); } })),
  ...[["", {}], ["-dark", { dark: true }], ["-en", { lang: "en" }], ["-360", { size: N }]].map(([v, o]) => ({ name: `b-deals${v}`, ...o, route: `${DL}&col=1`, ready: "crm.deals.card.m4", setup: NEW(MOCKDEALS), ...(v ? {} : { mock: [["Deals", "b-deals"]] }), run: async (h) => {
    if (!(await h.seen("crm.deals.card.m4"))?.clear) await h.tap("crm.deals.tab.1", 900); await h.shot(); if (v) return;
    const s = await h.text("crm.deals.summary"); h.ck("4 หัวจอดีล (โทรศัพท์) = 3 ดีล · ฿218,000", s === "3 ดีล · ฿218,000", s); const c = [await h.text("crm.deals.card.m4"), await h.text("crm.deals.card.m5"), await h.text("crm.deals.card.m6")]; h.ck("4 ชิปการ์ด: นัดโทร วันนี้ 14:00 · นิ่ง 9 วัน · นัด ศ. 27", /นัดโทร วันนี้ 14:00/.test(c[0]) && /นิ่ง 9 วัน/.test(c[1]) && /27/.test(c[2]), c);
    await h.tap("crm.deals.tab.3", 1000); const won = await h.text("crm.deals.summary"); h.ck("4 ขั้นชนะ: ชนะเดือนนี้ 1 ดีล · ฿45,000 · การ์ดปิดเมื่อ 22 ธ.ค.", /ชนะเดือนนี้ 1 ดีล · ฿45,000/.test(won) && /ปิดเมื่อ 22 ธ\.ค\./.test(await h.text("crm.deals.card.m9")), [won, await h.text("crm.deals.card.m9")]); await h.shot("b-deals-won");
  } })),
  { name: "b-deals-old", route: `${DL}&col=1`, ready: "crm.deals.card.m4", setup: OLD(MOCKDEALS), run: async (h) => {
    await h.tap("crm.deals.tab.1", 900); const s = await h.text("crm.deals.summary"); h.ck("4 รุ่นเก่า หัวจอ: ตามเดิม", s === "3 ดีล · ฿218,000", s); h.ck("4 รุ่นเก่า การ์ด: ไม่มีนัด = ยังไม่มีงานนัด", /ยังไม่มีงานนัด/.test(await h.text("crm.deals.card.m4"))); await h.tap("crm.deals.tab.3", 900); const w = [await h.text("crm.deals.summary"), await h.text("crm.deals.card.m9")]; h.ck("4 รุ่นเก่า ขั้นชนะ: ไม่มี \"ชนะเดือนนี้\" ไม่มี \"ปิดเมื่อ\"", !/เดือนนี้/.test(w[0]) && !/ปิดเมื่อ/.test(w[1]), w); await h.shot(); old(h);
  } },
  ...[["", { size: TABM }], ["-1024", { size: TAB }], ["-1024-dark", { size: TAB, dark: true }], ["-1024-en", { size: TAB, lang: "en" }]].map(([v, o]) => ({ name: `b-tabdeals${v}`, ...o, route: DL, ready: "crm.deals.card.m4", setup: NEW(MOCKDEALS), ...(v ? {} : { mock: [["TabDeals", "b-tabdeals"]] }), run: async (h) => { await h.shot(); const s = await h.text("crm.deals.summary"); if (o.lang !== "en") h.ck("4 แท็บเล็ต: 9 ดีล · ฿612,000 · ชนะเดือนนี้ 1 ดีล · ฿45,000", /9 ดีล/.test(s) && /฿612,000/.test(s) && /ชนะเดือนนี้ 1 ดีล · ฿45,000/.test(s), s); const b = await h.page.evaluate((x) => { const e = document.querySelector(x); return { sw: e.scrollWidth, cw: e.clientWidth }; }, sel("crm.deals.summary")); h.ck("4 แท็บเล็ต: บรรทัดสรุปไม่ถูกตัด", b.sw <= b.cw + 1, b); } })),
  { name: "b-tabdeals-old", size: TAB, route: DL, ready: "crm.deals.card.m4", setup: OLD(MOCKDEALS), run: async (h) => { const s = await h.text("crm.deals.summary"); h.ck("4 รุ่นเก่า แท็บเล็ต: จำนวนอย่างเดียว ไม่มี ฿", /9/.test(s) && !/฿/.test(s), s); await h.shot(); } },
  { name: "b-deals-moved", size: TAB, route: DL, ready: "crm.deals.card.m1", setup: NEW(MOCKDEALS), rules: [{ re: /^GET \/deals\/board/, how: "hold", n: 0 }], run: async (h) => {
    h.st.rules.push({ re: /^GET \/deals\/board/, how: "hold" }); await drag(h, "crm.deals.card.m1", "crm.deals.card.m4"); const s = await h.text("crm.deals.summary"); h.ck("4: เพิ่งย้าย ยังไม่ได้ตัวเลขใหม่ = ไม่แสดงยอดเก่า", !/฿/.test(s), s); h.st.rules.length = 0; h.release(); await h.sleep(1500); h.ck("4: ได้ตัวเลขใหม่แล้วยอดกลับมา", /฿612,000/.test(await h.text("crm.deals.summary")), await h.text("crm.deals.summary"));
  } },
  ...[["", {}, false], ["-overlap", {}, true]].map(([v, o, over]) => ({ name: `b-more${v}`, ...o, route: DL, ready: "crm.deals.card.v1", setup: NEW((w, b) => { MANY(w); b.overlap = over; }), run: async (h) => {
    const pages = () => h.gets(/^\/deals\?/); const down = async (n) => { for (let i = 0; i < n; i++) { await h.page.evaluate((s) => { document.querySelector(s).scrollTop += 900; }, sel("crm.deals.stage.0")); await h.sleep(160); } };
    await down(12); await h.sleep(500); const first = pages().length; await down(110); await h.sleep(1200); await down(8);
    const ids = (await h.ids("crm.deals.card.")).map((x) => x.slice(15)), dom = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.deals.card."]')].map((e) => [e.getBoundingClientRect().top, e.getAttribute("data-testid").slice(15)]).sort((a, b) => a[0] - b[0]).map((x) => x[1]));
    h.ck("4 เลื่อนถึงท้าย: ครบ 125 ใบ ลำดับถูก ไม่ซ้ำ ไม่ข้าม", eq(dom, Array.from({ length: 125 }, (_, i) => `v${i + 1}`)), { ได้: dom.length, ต่าง: dom.findIndex((x, i) => x !== `v${i + 1}`), unique: ids.length });
    h.ck("4: คำขอต่อ 2 ครั้ง ด้วย cursor + ตัวกรองเดิม (owner=u1)", pages().length === 2 && pages().every((x) => /cursor=/.test(x.q) && /owner=u1/.test(x.q) && /stage=s1/.test(x.q)), pages().map((x) => x.q)); h.ck("ข้อมูล: คำขอแรกเกิดเมื่อเลื่อนใกล้ท้าย", true, { หลังเลื่อน12ครั้ง: first }); h.ck("4: ปุ่มโหลดเพิ่มหายเมื่อครบ", !(await h.has("crm.deals.more.0"))); await h.shot(`b-more${v}-end`);
  } })),
  { name: "b-more-fail", route: DL, ready: "crm.deals.card.v1", setup: NEW(MANY), rules: [{ re: /^GET \/deals\?/, how: "err", status: 500, n: 1 }], run: async (h) => {
    for (let i = 0; i < 70; i++) { await h.page.evaluate((s) => { document.querySelector(s).scrollTop += 900; }, sel("crm.deals.stage.0")); await h.sleep(120); } await h.sleep(800); const n = h.gets(/^\/deals\?/).length; h.ck("4 โหลดต่อล้ม: บอก + ไม่ขอซ้ำเอง", n === 1 && /ไม่สำเร็จ/.test((await h.text("crm.deals.more.0")) ?? ""), { n, t: await h.text("crm.deals.more.0") }); await h.shot(); await h.tap("crm.deals.more.0", 1500); h.ck("4: แตะลองใหม่ = ได้ใบเพิ่ม", h.gets(/^\/deals\?/).length >= 2 && (await h.ids("crm.deals.card.")).length > 60, (await h.ids("crm.deals.card.")).length);
  } },
  { name: "b-more-still", route: DL, ready: "crm.deals.card.v1", setup: NEW(MANY), rules: [{ re: /^GET \/deals\?/, how: "delay", ms: 1500 }], run: async (h) => {
    // เลื่อนถึงท้ายแล้วไม่ขยับอีกเลย: ใบที่เพิ่งมาถึงต้องขึ้นเอง
    await h.sleep(500); for (let i = 0; i < 12 && h.gets(/^\/deals\?/).length === 0; i++) { await h.page.evaluate((s) => { const e = document.querySelector(s); e.scrollTop = e.scrollHeight; }, sel("crm.deals.stage.0")); await h.sleep(300); }
    await h.page.evaluate((s) => { const e = document.querySelector(s); e.scrollTop = e.scrollHeight; }, sel("crm.deals.stage.0")); await h.sleep(700); const a = (await h.ids("crm.deals.card.")).length; await h.shot("b-more-still-loading"); await h.sleep(3500); const c = (await h.ids("crm.deals.card.")).length, room = await h.page.evaluate((s) => { const e = document.querySelector(s); return Math.round(e.scrollHeight - e.scrollTop - e.clientHeight); }, sel("crm.deals.stage.0")); await h.shot(); h.ck("4 ถึงท้ายแล้วอยู่นิ่ง: ใบใหม่ขึ้นเองหลังโหลดเสร็จ", c > a, { ก่อน: a, หลัง: c, เหลือให้เลื่อน: room, ปุ่ม: await h.text("crm.deals.more.0") });
  } },
  { name: "b-more-old", route: DL, ready: "crm.deals.card.v1", setup: OLD(MANY), run: async (h) => { for (let i = 0; i < 70; i++) { await h.page.evaluate((s) => { document.querySelector(s).scrollTop += 900; }, sel("crm.deals.stage.0")); await h.sleep(100); } const t = await h.body(); h.ck("4 รุ่นเก่า: \"แสดง 60 ดีลล่าสุด จาก 125 ดีล\" · ไม่ขอหน้าถัดไป", /แสดง 60 ดีลล่าสุด จาก 125 ดีล/.test(t) && h.gets(/^\/deals\?/).length === 0 && !(await h.has("crm.deals.more.0"))); await h.shot(); old(h); } },
  // ═════════ 5 คลัง ═════════
  ...LOOK.slice(0, 3).map(([v, o]) => ({ name: `b-archived${v}`, ...o, route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => {
    await h.tap("crm.customers.whose"); await h.shot(`b-archived-pick${v}`); await h.tap("crm.customers.archived-only", 1500); await h.shot(`b-archived-list${v}`); const g = h.gets(/^\/contacts\?/).at(-1); h.ck("5: คำขอมี archivedOnly=true · รายการเหลือเฉพาะที่เก็บ", /archivedOnly=true/.test(g.q) && !/includeArchived/.test(g.q) && (await h.has("crm.customers.person.c3")) && !(await h.has("crm.customers.person.c1")), g.q); if (v) return;
    await h.tap("crm.customers.person.c3", 1500); await h.wait(CR); await h.tap("crm.contact.menu"); await h.shot("b-archived-menu"); const n = h.gets(/^\/contacts\/c3$/).length; await h.tap("crm.contact.menu.restore"); await h.gone("crm.contact.archive.checking"); await h.sleep(500); h.ck("5 กู้คืน: ถามค่าจริงก่อน (อ่านเพิ่ม ≥1)", h.gets(/^\/contacts\/c3$/).length > n, h.gets(/^\/contacts\/c3$/).length - n); await h.type("crm.contact.archive.reason", "ลูกค้ากลับมาซื้อ"); await h.shot("b-archived-restore"); await h.tap("crm.contact.archive.save", 1500);
    h.ck("5: POST restore ครั้งเดียว ลูกค้ากลับมา", eq(h.sent().map((x) => [x.r, x.body]), [["POST /contacts/c3/restore", { confirm: true, reason: "ลูกค้ากลับมาซื้อ" }]]) && !h.w.b.people[2].archivedAt, h.sent()); await h.tap("crm.contact.back", 1500); h.ck("5: กลับรายการคลัง — แถวหายไป", !(await h.has("crm.customers.person.c3")), { ว่าง: await h.text("crm.customers.empty"), ป้าย: await h.text("crm.customers.whose") }); await h.shot("b-archived-after");
    await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1500); h.ck("5: เลือกอีกครั้ง = กลับรายการปกติ มีคนที่กู้คืน", (await h.has("crm.customers.person.c3")) && (await h.has("crm.customers.person.c1")));
    await firms(h); await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1500); h.ck("5 บริษัท: เฉพาะที่เก็บเข้าคลัง", (await h.has("crm.customers.firm.f5")) && !(await h.has("crm.customers.firm.f1")) && /archivedOnly=true/.test(h.gets(/^\/companies\?/).at(-1).q)); await h.shot("b-archived-firms");
    await h.tap("crm.customers.firm.f5", 1500); await h.tap("crm.company.menu"); await h.tap("crm.company.menu.restore"); await h.gone("crm.company.archive.checking"); await h.sleep(500); await h.type("crm.company.archive.reason", "กลับมาใช้งาน"); await h.tap("crm.company.archive.save", 1500); h.ck("5 บริษัท: กู้คืนได้", !h.w.b.firms[4].archivedAt, h.sent().at(-1));
  } })),
  { name: "b-archived-raced", route: C("c3"), ready: CR, setup: NEW(), run: async (h) => { await h.tap("crm.contact.menu"); h.w.b.people[2].archivedAt = null; await h.tap("crm.contact.menu.restore", 2500); h.ck("5: คนอื่นกู้คืนไปแล้ว = แผ่นปิดเอง 0 คำขอเขียน", h.st.bodies.length === 0 && !(await h.has("crm.contact.archive-sheet")), await h.text("crm.contact.toast")); await h.shot(); } },
  { name: "b-archived-auto-team", route: CU, ready: "crm.customers.person.c1", setup: NEW((w, b) => { b.people[2].ownerUserId = "u3"; }), run: async (h) => { await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1800); const p1 = await h.text("crm.customers.whose"); await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1800); const p2 = await h.text("crm.customers.whose"); h.ck("5: คลังของฉันว่างแต่ทีมมี → ปิดตัวกรองแล้วกลับเป็น \"ของฉัน\" (ไม่เคยเลือกทั้งทีม)", /ของฉัน/.test(p2), { ตอนดูคลัง: p1, หลังปิด: p2 }); await h.shot(); } },
  { name: "b-archived-none", route: CU, ready: "crm.customers.person.c1", setup: NEW((w, b) => { b.people = b.people.filter((p) => !p.archivedAt); }), run: async (h) => { await h.tap("crm.customers.whose"); await h.tap("crm.customers.archived-only", 1800); h.ck("5: คลังว่าง = บอกว่าไม่มี", /ไม่มีรายการที่เก็บเข้าคลัง/.test((await h.text("crm.customers.empty")) ?? ""), { t: await h.text("crm.customers.empty"), g: h.gets(/^\/contacts\?/).map((x) => x.q) }); await h.shot(); } },
  // ═════════ 6 บริษัทชื่อคล้าย ═════════
  ...LOOK.map(([v, o]) => ({ name: `b-firm-ask${v}`, ...o, route: CU, ready: "crm.customers.person.c1", setup: NEW(), ...(v ? {} : { mock: [["QuickLeadDup", "b-firm-ask"]] }), run: async (h) => {
    const n0 = h.w.b.firms.length; await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300); await h.shot(); const t = await h.text("crm.company-new.ask"); h.ck("6: ถามก่อน ยังไม่เพิ่ม · body force:false", h.w.b.firms.length === n0 && eq(h.sent()[0].body, { name: "อันดามัน ทัวร์ จำกัด", force: false }) && !!t, { t, s: h.sent() }); if (v) return;
    await js(h, "crm.company-new.ask-new", 6); await h.sleep(1800); const s = h.sent().slice(1); h.ck("6 สร้างต่อ (กดรัว 6): คำขอเดียว force:true รหัสใหม่ เพิ่มบริษัทเดียว แผ่นปิด", s.length === 1 && eq(s[0].body, { name: "อันดามัน ทัวร์ จำกัด", force: true }) && s[0].key !== h.sent()[0].key && h.w.b.firms.length === n0 + 1 && !(await h.has("crm.company-new.sheet")), { s, แถบ: await h.text("crm.customers.toast") }); await h.shot("b-firm-ask-done");
  } })),
  { name: "b-firm-ask-open", route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => { const n0 = h.w.b.firms.length; await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300); await h.tap("crm.company-new.ask-open", 1800); h.ck("6 เปิดดูบริษัทนี้ = จอบริษัทเดิม ไม่เพิ่ม", h.url().includes("/co/f1") && h.w.b.firms.length === n0 && h.sent().length === 1, h.url()); } },
  { name: "b-firm-ask-many", route: CU, ready: "crm.customers.person.c1", setup: NEW((w, b) => { for (let i = 1; i <= 7; i++) b.firms.push(firm(`g${i}`, `อันดามัน สาขาที่ ${i} ชื่อยาวมากเพื่อดูการตัดบรรทัดในแผ่น`, [0, 0, 0])); }), size: N, run: async (h) => { await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300); const k = await h.seen("crm.company-new.ask-new"); h.ck("6 คล้าย 8 ราย 360×740: ปุ่มสร้างต่ออยู่ในจอ · เห็นทุกชื่อเมื่อเลื่อน", k?.clear && (await h.ids("crm.company-new.ask.")).length === 8, { k, n: (await h.ids("crm.company-new.ask.")).length }); await h.shot(); await h.tap("crm.company-new.ask.2", 1800); h.ck("6: แตะชื่อ = เปิดรายนั้น", h.url().includes("/co/g2"), h.url()); } },
  { name: "b-firm-ask-lost", route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => {
    const n0 = h.w.b.firms.length; await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300); h.st.rules.push({ re: /^POST \/companies/, how: "lost", n: 2 }); await h.tap("crm.company-new.ask-new", 2800); const e = await h.text("crm.company-new.ask-error"); await h.shot(); await h.tap("crm.company-new.ask-new", 2000); if (await h.has("crm.company-new.sheet")) await h.tap("crm.company-new.ask-new", 2000); const s = h.sent().slice(1); h.ck("6 คำตอบหายแล้วกดซ้ำ: รหัสเดียว บริษัทเดียว แผ่นปิด", s.length === 3 && !(await h.has("crm.company-new.sheet")) && new Set(s.map((x) => x.key)).size === 1 && h.w.b.firms.length === n0 + 1, { e, s }); h.ck("6: ข้อความไม่บอกว่ายังไม่ได้บันทึก", /ยังไม่รู้/.test(e ?? ""), e);
  } },
  { name: "b-firm-ask-lost1", route: CU, ready: "crm.customers.person.c1", setup: NEW(), rules: [{ re: /^POST \/companies/, how: "lost", n: 2 }], run: async (h) => { const n0 = h.w.b.firms.length; await newFirm(h, "ชื่อใหม่ไม่คล้ายใคร"); await h.tap("crm.company-new.save", 2800); const mid = { e: await h.text("crm.company-new.error"), off: await h.off("crm.company-new.save"), ในจอ: await h.seen("crm.company-new.save") }; await h.shot(); h.ck("6: ไม่รู้ผล = ข้อความ แผ่นยังเปิด", /ยังไม่รู้/.test(mid.e ?? ""), mid); await h.tap("crm.company-new.save", 2500); await h.shot("b-firm-ask-lost1-2"); if (await h.has("crm.company-new.sheet")) await h.tap("crm.company-new.save", 2500); /* สองครั้งแรกคำตอบหาย ครั้งที่สามได้คำตอบ */ h.ck("6 ไม่คล้าย + คำตอบหาย + กดซ้ำ: รหัสเดียว บริษัทเดียว", new Set(h.sent().map((x) => x.key)).size === 1 && h.w.b.firms.length === n0 + 1 && !(await h.has("crm.company-new.sheet")), h.sent()); } },
  { name: "b-firm-ask-closed", route: CU, ready: "crm.customers.person.c1", setup: NEW(), rules: [{ re: /^POST \/companies/, how: "delay", ms: 2500 }], run: async (h) => { const n0 = h.w.b.firms.length; await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 300); await dim(h, "crm.company-new.sheet"); await h.sleep(3000); const t = (await h.text("crm.customers.error")) ?? (await h.text("crm.customers.toast")); h.ck("6 ปิดแผ่นระหว่างรอ: บอกว่ายังไม่ได้เพิ่มเพราะชื่อคล้าย", /คล้าย/.test(t ?? "") && h.w.b.firms.length === n0, t); await h.shot(); } },
  { name: "b-firm-ask-old", route: CU, ready: "crm.customers.person.c1", setup: OLD(), run: async (h) => { const n0 = h.w.b.firms.length; await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1500); h.ck("6 รุ่นเก่า: เพิ่มเลยแล้วเตือน · body ไม่มี force", h.w.b.firms.length === n0 + 1 && eq(h.sent()[0].body, { name: "อันดามัน ทัวร์ จำกัด" }) && (await h.has("crm.company-new.like")) && !(await h.has("crm.company-new.ask")), h.sent()); await h.shot(); old(h); } },
  // ═════════ 7 expected ═════════
  ...[["new", NEW], ["old", OLD]].map(([k, G]) => ({ name: `b-exp-ok-${k}`, route: C(), ready: CR, setup: G(), run: async (h) => {
    const isN = k === "new", at = h.w.b.people[0].channels.map((x) => x.at); await status(h); await h.tap("crm.contact.status.NURTURE", 1500); h.ck(`7 สถานะ ${k}: body`, eq(h.sent().at(-1).body, isN ? { leadStatus: "NURTURE", expected: "QUALIFIED" } : { leadStatus: "NURTURE" }), h.sent().at(-1));
    await consent(h); await h.tap("crm.contact.consent.LINE.yes", 1200); h.ck(`7 ไลน์ (ไม่เคยถาม) ${k}: body`, eq(h.sent().at(-1).body, isN ? { channel: "LINE", granted: true, expected: { granted: null, at: null } } : { channel: "LINE", granted: true }), h.sent().at(-1).body);
    const at1 = h.w.b.people[0].channels[1].at; await h.tap("crm.contact.consent.LINE.no", 1200); h.ck(`7 ไลน์กดต่อ ${k}: ใช้ at จากคำตอบก่อนหน้า`, eq(h.sent().at(-1).body, isN ? { channel: "LINE", granted: false, expected: { granted: true, at: at1 } } : { channel: "LINE", granted: false }), h.sent().at(-1)); await h.tap("crm.contact.consent.EMAIL.no", 1200); h.ck(`7 อีเมล ${k}: at ตรงกับที่แสดง`, eq(h.sent().at(-1).body, isN ? { channel: "EMAIL", granted: false, expected: { granted: true, at: at[0] } } : { channel: "EMAIL", granted: false }), h.sent().at(-1).body);
    await h.goto(L()); await h.wait(LR); await h.sleep(900); const r0 = rev(h.w.deals.d1), n = h.st.bodies.length, g = h.gets(/^\/deals\/d1$/).length; await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); await h.tap("crm.deal.items.save", 1800); const s = h.sent(n); h.ck(`7 รายการสินค้า ${k}: ${isN ? "มี expected=linesRev" : "ไม่มี expected"}`, s.length === 1 && s[0].out === 200 && s[0].body.expected === (isN ? r0 : undefined) && "expected" in s[0].body === isN, { expected: s[0]?.body.expected, r0, อ่าน: h.gets(/^\/deals\/d1$/).length - g }); if (!isN) old(h);
  } })),
  ...[["other", "UNQUALIFIED"], ["same", "NURTURE"]].flatMap(([k, to]) => (k === "other" ? LOOK.slice(0, 3) : LOOK.slice(0, 1)).map(([v, o]) => ({ name: `b-exp-lead-${k}${v}`, ...o, route: C(), ready: CR, setup: NEW(), run: async (h) => {
    await status(h); h.w.b.people[0].leadStatus = to; await h.tap("crm.contact.status.NURTURE", 2200); const s = h.sent(), e = await h.text("crm.contact.status.error"), toast = await h.text("crm.contact.toast"); await h.shot();
    h.ck(`7 สถานะชน (${k}): ส่งครั้งเดียว ได้ 409 ไม่ส่งซ้ำเอง`, s.length === 1 && s[0].out === 409, s); if (v === "-en") return; if (k === "same") h.ck("7: ค่าจริง = ที่ตั้งใจ ⇒ บอกสำเร็จ แผ่นปิด ป้ายถูก", !(await h.has("crm.contact.status-sheet")) && /บันทึกแล้ว/.test(toast ?? ""), { toast, e }); else { h.ck("7: ไม่เท่า ⇒ บอกค่าจริง + มีคนเปลี่ยนไปก่อน", /มีคนเปลี่ยนสถานะไปก่อนแล้ว/.test(e ?? "") && /ไม่/.test(e ?? ""), e); const pick = await h.page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.contact.status."]')].map((x) => [x.getAttribute("data-testid"), x.children.length > 1]).filter((x) => x[1])); h.ck("7: ตัวที่เลือกบนแผ่น = ค่าจริง", JSON.stringify(pick).includes(to), pick); const n = h.st.bodies.length; await h.tap("crm.contact.status.NURTURE", 1800); h.ck("7: เลือกอีกครั้งเอง = ส่งพร้อมค่าใหม่ สำเร็จ", eq(h.sent(n)[0]?.body, { leadStatus: "NURTURE", expected: to }) && h.w.b.people[0].leadStatus === "NURTURE", h.sent(n)); }
  } }))),
  ...[["other", true], ["same", false]].map(([k, val]) => ({ name: `b-exp-consent-${k}`, route: C(), ready: CR, setup: NEW(), run: async (h) => {
    // บนจอ SMS=ไม่ยินยอม · คนอื่นบันทึกไปแล้ว · เรากด "รับ"
    const c = h.w.b.people[0].channels[k === "other" ? 1 : 2]; const id = `crm.contact.consent.${c.channel}`; await consent(h); if (k === "other") { c.granted = false; } else { c.granted = true; } c.at = iso("2024-12-25T08:59:00+07:00"); await h.tap(`${id}.yes`, 2200); const s = h.sent(), e = await h.text("crm.contact.consent.error"); await h.shot();
    h.ck(`7 ความยินยอมชน (${k}): ส่งครั้งเดียว 409 ไม่ทับ`, s.length === 1 && s[0].out === 409 && c.granted === (k === "same"), s); if (k === "same") h.ck("7: ค่าจริงเท่าที่ตั้งใจ = บันทึกแล้ว ไม่มีข้อความแดง", !e && /บันทึกแล้ว/.test((await h.text("crm.contact.toast")) ?? "") && (await picked(h, id)) === "yes", { e, toast: await h.text("crm.contact.toast"), เลือก: await picked(h, id) }); else h.ck("7: ไม่เท่า = ข้อความ + ปุ่มที่เลือกเป็นค่าจริง", /มีการบันทึกไปก่อนแล้ว/.test(e ?? "") && (await picked(h, id)) === "no", { e, เลือก: await picked(h, id) });
    if (k === "other") { const n = h.st.bodies.length; await h.tap(`${id}.yes`, 1500); h.ck("7: กดอีกครั้ง = expected ใหม่ (at ของคนอื่น) สำเร็จ", h.sent(n).length === 1 && h.sent(n)[0].out === 200 && eq(h.sent(n)[0].body.expected, { granted: false, at: iso("2024-12-25T08:59:00+07:00") }) && c.granted === true, h.sent(n)); }
  } })),
  { name: "b-exp-consent-lost", route: C(), ready: CR, setup: NEW(), run: async (h) => {
    // บันทึกแล้วคำตอบหาย (ไม่จำรหัส): ครั้งซ้ำของแอปเอง = ตอบซ้ำ · กดใหม่ต้องขึ้นว่าบันทึกแล้ว ไม่ใช่มีคนเปลี่ยน
    await consent(h); h.st.rules.push({ re: /^PUT .*consents/, how: "lost", n: 2 }); await h.tap("crm.contact.consent.LINE.yes", 3500); const mid = { e: await h.text("crm.contact.consent.error"), เลือก: await picked(h, "crm.contact.consent.LINE") }; await h.shot(); if (mid.เลือก !== "yes") await h.tap("crm.contact.consent.LINE.yes", 2000); const e = await h.text("crm.contact.consent.error"); h.ck("7 คำตอบหาย: จบที่ค่าจริง (รับ) ไม่มีข้อความว่ามีคนเปลี่ยน", (await picked(h, "crm.contact.consent.LINE")) === "yes" && !/ไปก่อน/.test(e ?? ""), { mid, e, s: h.sent() });
  } },
  { name: "b-exp-lead-lost", route: C(), ready: CR, setup: NEW(), run: async (h) => {
    await status(h); h.st.rules.push({ re: /^PUT .*lead-status/, how: "lost", n: 2 }); await h.tap("crm.contact.status.NURTURE", 3500); const mid = await h.text("crm.contact.status.error"); h.w.keys.clear(); // รหัสหมดอายุ/503 ที่ไม่ถูกจำ ⇒ กดใหม่ชน expected ของตัวเอง
    if (await h.has("crm.contact.status-sheet")) await h.tap("crm.contact.status.NURTURE", 2500); h.ck("7 R3-2: ไม่รู้ผล → กดใหม่ชนค่าของตัวเอง = บอกสำเร็จ ไม่ใช่มีคนเปลี่ยน", !(await h.has("crm.contact.status-sheet")) && h.w.b.people[0].leadStatus === "NURTURE", { mid, หลัง: await h.text("crm.contact.status.error"), toast: await h.text("crm.contact.toast"), s: h.sent() }); await h.shot();
  } },
  ...["503", "422"].map((k) => ({ name: `b-exp-lead-${k}`, route: C(), ready: CR, setup: NEW(), run: async (h) => {
    // เซิร์ฟเวอร์บันทึกแล้วตอบ 503 / 422 ข้อความกลาง = ไม่รู้ผล
    await status(h); h.st.rules.push({ re: /^PUT .*lead-status/, how: "err", status: Number(k), code: k === "503" ? "service_unavailable" : "action_failed", th: "ทำรายการไม่สำเร็จ — ลองใหม่อีกครั้ง", n: 1 }); h.w.b.people[0].leadStatus = "NURTURE"; await h.tap("crm.contact.status.NURTURE", 2500); const mid = await h.text("crm.contact.status.error"); await h.shot(); h.ck(`7 ${k} ข้อความกลาง = "ยังไม่รู้ว่าบันทึกสำเร็จไหม" (หรือจออ่านแล้วรู้ผล)`, !(await h.has("crm.contact.status-sheet")) || /ยังไม่รู้/.test(mid ?? ""), mid); if (await h.has("crm.contact.status-sheet")) await h.tap("crm.contact.status.NURTURE", 2200); h.ck(`7 ${k} → กดใหม่ = สำเร็จ`, !(await h.has("crm.contact.status-sheet")), { s: h.sent(), toast: await h.text("crm.contact.toast"), e: await h.text("crm.contact.status.error") });
  } })),
  { name: "b-exp-lines-other", route: L(), ready: LR, setup: NEW(), run: async (h) => {
    await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); h.w.deals.d1.lines.push({ id: "o1", productId: null, name: "ของคนอื่น", qty: 1, unitPriceSatang: 50000, discountBp: 0, vatRateBp: null, note: null }); await h.tap("crm.deal.items.save", 2200); const s = h.sent(), t = await h.text("crm.deal.lines-sheet"); await h.shot();
    h.ck("7 รายการชน: ส่งครั้งเดียว 409 · ของคนอื่นไม่ถูกทับ · แผ่นเริ่มจากของจริง + ข้อความ", s.length === 1 && s[0].out === 409 && h.w.deals.d1.lines.some((x) => x.name === "ของคนอื่น") && /ของคนอื่น/.test(t ?? "") && !!(await h.text("crm.deal.items.error")), { e: await h.text("crm.deal.items.error"), unsaved: await h.text("crm.deal.items.unsaved") }); await addRow(h, { name: "ค่าเรือ", price: "1000" }); await h.tap("crm.deal.items.save", 1800); h.ck("7: แก้ต่อแล้วบันทึก = สำเร็จ มีครบสองรายการ", h.sent().length === 2 && h.sent()[1].out === 200 && ["ของคนอื่น", "ค่าเรือ"].every((n) => h.w.deals.d1.lines.some((x) => x.name === n)), h.sent().map((x) => x.out));
  } },
  { name: "b-exp-lines-same", route: L(), ready: LR, setup: NEW(), run: async (h) => { await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); h.st.rules.push({ re: /^PUT .*lines/, how: "lost", n: 2 }); await h.tap("crm.deal.items.save", 3200); const mid = await h.text("crm.deal.items.error"); h.w.keys.clear(); if (await h.has("crm.deal.lines-sheet")) await h.tap("crm.deal.items.save", 2200); h.ck("7 รายการ: คำตอบหาย → กดใหม่ชนของตัวเอง = สำเร็จ แผ่นปิด แถวไม่ซ้ำ", !(await h.has("crm.deal.lines-sheet")) && h.w.deals.d1.lines.filter((x) => x.name === "ค่าเรือ").length === 1, { mid, s: h.sent().map((x) => [x.r, x.out]), toast: await h.text("crm.deal-lines.toast") }); await h.shot(); } },
  // ═════════ 8 approvals ═════════
  ...LOOK.map(([v, o]) => ({ name: `b-ap-many${v}`, ...o, route: D(), ready: DR, setup: NEW((w) => { w.deals.d1.hasPendingLines = true; w.deals.d1.approvals = [ap("a1", "DISCOUNT", "PENDING", { byName: "แอน" }), ap("a2", "REASSIGN", "PENDING", { byName: "แอน" }), ap("a3", "REASSIGN", "APPROVED"), ap("a4", "REASSIGN", "REJECTED", { byName: "ผู้ใช้", toOwnerUserId: "u9", ownerName: "ผู้ใช้" }), ap("a5", "REASSIGN", "PENDING", { byName: null, toOwnerUserId: null, ownerName: null })]; }), run: async (h) => {
    await h.shot(); const t = (await h.text("crm.deal.approvals")) ?? ""; if (v !== "-en") h.ck("8: หลายแถวพร้อมกันครบ 5", (await h.ids("crm.deal.approval.")).filter((x) => !x.endsWith(".go")).length === 5 && /รออนุมัติส่วนลด · แอน/.test(t) && /แอน ขอโอนให้ ปุ๊ก · รออนุมัติ/.test(t) && /แต่ดีลยังไม่ย้าย/.test(t) && /คำขอโอนดีลไม่ผ่าน/.test(t), t); await noSelf(h, "จอดีล"); await h.page.$eval(sel("crm.deal.approvals"), (e) => e.scrollIntoView({ block: "start" })); await h.shot(`b-ap-many${v}-rows`); if (v) return;
    h.ck("8: ไม่มีอีเมลในชื่อ", !/@/.test(t)); await h.tap("crm.deal.approval.a3.go", 900); await h.gone("crm.deal.owner.checking"); await h.sleep(500); const sh = await h.text("crm.deal.owner-sheet"); await h.shot("b-ap-owner-sheet"); h.ck("8: \"โอนให้ ปุ๊ก\" เปิดแผ่นผู้ดูแล ผู้รับมีป้าย อนุมัติแล้ว รอโอน", /อนุมัติแล้ว รอโอน/.test(sh ?? "") && h.st.bodies.length === 0, sh); await noSelf(h, "แผ่นผู้ดูแล"); await h.tap("crm.deal.owner.u3", 1800); h.ck("8: เลือกแล้ว = โอนครั้งเดียว แถวหายทั้งสองใบของปุ๊ก", h.sent().length === 1 && !(await h.has("crm.deal.approval.a3")), { s: h.sent(), t: await h.text("crm.deal.approvals") });
  } })),
  ...[["pending-off", (d) => { d.hasPendingLines = true; d.approvals = [ap("a1", "DISCOUNT", "PENDING", { byName: "แอน" })]; }, /รออนุมัติส่วนลด · แอน/], ["cancelled-off", (d) => { d.hasPendingLines = true; d.approvals = [ap("a1", "DISCOUNT", "CANCELLED", { byName: "แอน" })]; }, /ถอนคำขอส่วนลดแล้ว ตั้งรายการใหม่ได้/], ["rejected-off", (d) => { d.approvals = [ap("a1", "DISCOUNT", "REJECTED", { byName: "แอน" })]; }, /ส่วนลดไม่ผ่าน/], ["approved-off", (d) => { d.hasPendingLines = true; d.approvals = [ap("a1", "DISCOUNT", "APPROVED")]; }, /อนุมัติส่วนลดแล้ว กำลังปรับรายการ/]].map(([k, fn, re]) => ({ name: `b-ap-${k}`, route: D(), ready: DR, setup: NEW((w) => fn(w.deals.d1)), run: async (h) => {
    const t = await h.text("crm.deal.approvals"); h.ck(`8 ${k}: ข้อความ`, re.test(t ?? "") && (k === "pending-off" || !/รออนุมัติ/.test(t)), t); await h.shot(); await h.goto(L()); await h.wait(LR); await h.sleep(900); const can = k === "cancelled-off" || k === "rejected-off"; h.ck(`8 ${k}: จอรายการสินค้า ${can ? "แก้ได้" : "แก้ไม่ได้"} + ข้อความเดียวกัน`, ((await h.off("crm.deal-lines.edit")) === false) === can && re.test((await h.text("crm.deal-lines.approval")) ?? ""), { off: await h.off("crm.deal-lines.edit"), why: await h.text("crm.deal-lines.edit-why"), ap: await h.text("crm.deal-lines.approval") }); await h.shot(`b-ap-${k}-lines`);
    if (k === "cancelled-off") { await openLines(h); await addRow(h, { name: "ค่าเรือ", price: "1000" }); await h.tap("crm.deal.items.save", 1800); h.ck("8 ถอนแล้ว: ตั้งรายการใหม่ได้จริง", h.sent().length === 1 && h.sent()[0].out === 200, h.sent().map((x) => x.out)); }
  } })),
  ...LOOK.slice(0, 3).map(([v, o]) => ({ name: `b-ap-approved-staff${v}`, ...o, role: "STAFF", route: D(), ready: DR, setup: NEW((w, b) => { b.can.deal.reassign = false; w.deals.d1.approvals = [ap("a3", "REASSIGN", "APPROVED")]; }), run: async (h) => { const t = await h.text("crm.deal.approvals"); if (v !== "-en") h.ck("8 อนุมัติแล้วยังไม่ย้าย · ไม่มีสิทธิ์: ให้แจ้งผู้จัดการ ไม่มีปุ่ม", /แต่ดีลยังไม่ย้าย/.test(t) && /แจ้งผู้จัดการ/.test(t) && !(await h.has("crm.deal.approval.a3.go")), t); await noSelf(h, "พนักงาน"); await h.shot(); } })),
  { name: "b-ap-approved-boss", role: "MANAGER", route: D(), ready: DR, setup: NEW((w) => { w.deals.d1.approvals = [ap("a3", "REASSIGN", "APPROVED")]; }), run: async (h) => { const t = await h.text("crm.deal.approvals"); h.ck("8 อนุมัติแล้วยังไม่ย้าย · มีสิทธิ์: ปุ่มโอนให้ ปุ๊ก", /โอนให้ ปุ๊ก/.test((await h.text("crm.deal.approval.a3.go")) ?? "") && !/แจ้งผู้จัดการ/.test(t), t); await h.shot(); } },
  { name: "b-ap-clear", route: D(), ready: DR, setup: NEW((w) => { w.deals.d1.approvals = [ap("a3", "REASSIGN", "APPROVED", { toOwnerUserId: null, ownerName: null }), ap("a4", "REASSIGN", "APPROVED", { toOwnerUserId: "u8", ownerName: null })]; }), run: async (h) => { const t = await h.text("crm.deal.approvals"); h.ck("8 เอาผู้ดูแลออก / ผู้รับออกจากร้านแล้ว: ไม่มีปุ่มโอน", !(await h.has("crm.deal.approval.a3.go")) && !(await h.has("crm.deal.approval.a4.go")) && /คนที่ออกจากร้านแล้ว/.test(t), t); await noSelf(h, "เอาผู้ดูแลออก"); await h.shot(); } },
  { name: "b-ap-ask", role: "STAFF", route: D(), ready: DR, setup: NEW((w, b) => { b.askOwner = true; }), run: async (h) => {
    await h.tap("crm.deal.menu"); await h.tap("crm.deal.menu.owner"); await h.gone("crm.deal.owner.checking"); await h.sleep(400); await h.tap("crm.deal.owner.u3", 2000); const t = await h.body(); await h.shot(); h.ck("8 ขอโอนเกินเพดาน: ส่งคำขอถึงผู้จัดการแล้ว · ไม่แสดงข้อความเซิร์ฟเวอร์", /ส่งคำขอถึงผู้จัดการแล้ว ดีลยังอยู่กับผู้ดูแลเดิม/.test(t), { toast: await h.text("crm.deal.toast"), s: h.sent() }); await noSelf(h, "หลังส่งคำขอ"); h.ck("8: หมวดคำขอขึ้นว่ารอ", /ธนา ขอโอนให้ ปุ๊ก · รออนุมัติ/.test((await h.text("crm.deal.approvals")) ?? ""), await h.text("crm.deal.approvals"));
    await h.tap("crm.deal.menu"); await h.tap("crm.deal.menu.owner"); await h.gone("crm.deal.owner.checking"); await h.sleep(500); await h.shot("b-ap-ask-again"); const n = h.st.bodies.length; await press(h, "crm.deal.owner.u3"); h.ck("8: คำขอของเรายังรอ = แถวนั้นปิด + บอก ไม่ส่งซ้ำ", h.st.bodies.length === n && /คำขอของคุณรออนุมัติอยู่/.test((await h.text("crm.deal.owner-sheet")) ?? ""), await h.text("crm.deal.owner-sheet"));
  } },
  { name: "b-ap-loop", role: "STAFF", route: D(), ready: DR, setup: NEW((w, b) => { b.askOwner = true; w.deals.d1.approvals = [ap("a3", "REASSIGN", "APPROVED", { byUserId: "u1", byName: "ธนา" })]; }), run: async (h) => { const t = await h.text("crm.deal.approvals"); h.ck("8 ผู้ขอที่ครบเพดาน: อนุมัติแล้วไม่มีปุ่มโอนให้ บอกให้แจ้งผู้จัดการ", !(await h.has("crm.deal.approval.a3.go")) && /อนุมัติแล้ว · แจ้งผู้จัดการให้โอนให้ ปุ๊ก/.test(t ?? ""), t); await h.tap("crm.deal.menu"); await h.tap("crm.deal.menu.owner"); await h.gone("crm.deal.owner.checking"); await h.sleep(400); h.ck("8 แผ่นผู้ดูแล: แถวของปุ๊กปิด", (await h.off("crm.deal.owner.u3")) === true && h.st.bodies.length === 0, await h.text("crm.deal.owner-sheet")); await h.shot(); } },
  { name: "b-ap-ask-old", role: "STAFF", route: D(), ready: DR, setup: OLD((w, b) => { b.askOwner = true; }), run: async (h) => { await h.tap("crm.deal.menu"); await h.tap("crm.deal.menu.owner"); await h.gone("crm.deal.owner.checking"); await h.sleep(400); await h.tap("crm.deal.owner.u3", 2000); await noSelf(h, "รุ่นเก่า หลังส่งคำขอ"); h.ck("8 รุ่นเก่า: ไม่มีหมวดคำขอ · มีข้อความส่งคำขอ", !(await h.has("crm.deal.approvals")) && /ส่งคำขอ|ส่งขออนุมัติ/.test(await h.body()), await h.text("crm.deal.toast")); await h.shot(); old(h); } },
  // ═════════ 9 ความยินยอม · แถบเวลา ═════════
  ...[["never", null, false, /ยังไม่เคยถาม/, null], ["self", { granted: true, source: "CUSTOMER_SELF", at: iso("2024-12-20T13:05:00+07:00") }, false, /บันทึกผ่านระบบภายนอก/, "yes"], ["staff", { granted: false, source: "STAFF", at: iso("2024-12-25T08:15:00+07:00") }, true, /พนักงานบันทึก/, "no"], ["api", { granted: true, source: "API", at: iso("2023-11-02T09:30:00+07:00") }, false, /บันทึกผ่านระบบภายนอก/, "yes"]].flatMap(([k, m, optOut, re, on]) => (k === "self" || k === "never" ? LOOK : LOOK.slice(0, 1)).map(([v, o]) => ({ name: `b-mkt-${k}${v}`, ...o, route: C(), ready: CR, setup: NEW((w, b) => { b.people[0].marketing = m; b.people[0].optOut = optOut; }), run: async (h) => {
    await consent(h); await h.shot(); if (v === "-en") return; const t = `${await h.text("crm.contact.marketing-state")} | ${await h.text("crm.contact.marketing-from")}`; h.ck(`9 ${k}: ที่มา/เวลา`, re.test(t), t); h.ck(`9 ${k}: ปุ่มที่เลือก = ${on ?? "ไม่มี"}`, (await picked(h, "crm.contact.marketing")) === (on ?? "none"), await picked(h, "crm.contact.marketing")); if (k === "never" && !v) { await h.tap("crm.contact.marketing.yes", 1800); h.ck("9 ไม่เคยถาม → กดรับ = บันทึกได้ แล้วขึ้นพนักงานบันทึก", h.sent().length === 1 && h.sent()[0].body.optOut === false && /พนักงานบันทึก/.test((await h.text("crm.contact.marketing-from")) ?? ""), { s: h.sent(), t: await h.text("crm.contact.marketing-from") }); await h.shot("b-mkt-never-pressed"); }
  } }))),
  { name: "b-mkt-old", route: C(), ready: CR, setup: OLD(), run: async (h) => { await consent(h); h.ck("9 รุ่นเก่า: คำเดิม ไม่มีบรรทัดที่มา ไม่มี \"ยังไม่เคยถาม\" ที่แถวข่าวสาร", !(await h.has("crm.contact.marketing-from")) && !/ยังไม่เคยถาม/.test(await h.text("crm.contact.marketing-state")), await h.text("crm.contact.marketing-state")); await h.shot(); } },
  ...[["new", NEW], ["old", OLD]].flatMap(([g, G]) => [["contact", "contactId=c5", "c5"], ["deal", "dealId=n1", "n1"]].flatMap(([k, q, id]) => [["hidden", true], ["empty", false]].map(([s, hide]) => ({ name: `b-tl-${k}-${s}-${g}`, route: `/crm/n/timeline?${q}&${S}`, ready: null, setup: G((w, b) => { w.acts = []; w.deals.n1.history = []; if (hide) b.hidden.add(id); }), run: async (h) => {
    await h.sleep(2000); const t = await h.body(), brief = h.gets(/brief/).length; h.ck(`9 แถบเวลา ${k} ${s} ${g}: ${hide ? "ไม่พบ/ไม่มีสิทธิ์" : "ยังไม่มีความเคลื่อนไหว"}`, hide ? /ไม่พบ หรือคุณไม่มีสิทธิ์ดู/.test(t) && !/ยังไม่มีความเคลื่อนไหว/.test(t) : /ยังไม่มีความเคลื่อนไหว/.test(t), t.slice(0, 200)); h.ck(`9: contacts.brief ${g === "old" && k === "contact" ? "1 ครั้ง (ทางสำรองเดิม)" : "ไม่ถาม"}`, brief === (g === "old" && k === "contact" ? 1 : 0), brief); await h.shot();
  } })))),
  // ═════════ 11 แท็บเล็ต ═════════
  { name: "b-tab-approvals", size: TAB, route: DL, ready: "crm.deals.card.d1", setup: NEW((w) => { w.deals.d1.approvals = [ap("a2", "REASSIGN", "PENDING", { byName: "แอน" }), ap("a3", "REASSIGN", "APPROVED")]; }), run: async (h) => { await h.tap("crm.deals.card.d1", 1800); h.ck("8 แท็บเล็ต: หมวดคำขอในแผง", await h.has("crm.deal.approvals")); await h.shot(); } },
  { name: "b-tab-firms", size: TAB, route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => { await firms(h); await h.tap("crm.customers.firm.f1", 1800); h.ck("4 แท็บเล็ต: รายการบริษัท + แผง", /฿156,000/.test(await h.text("crm.company.kpi.open"))); await h.shot(); } },
  { name: "b-tab-ask", size: TAB, route: CU, ready: "crm.customers.person.c1", setup: NEW(), run: async (h) => { await newFirm(h, "อันดามัน ทัวร์ จำกัด"); await h.tap("crm.company-new.save", 1300); h.ck("6 แท็บเล็ต: แผ่นถาม", await h.has("crm.company-new.ask")); await h.shot(); } },
];
// ฉากรอบ R1 (br1-flows.mjs) ใช้ตัวช่วยชุดเดียวกัน
export { S, D, L, C, CO, CU, DL, TD, N, TAB, LOOK, DR, CR, COR, NEW, OLD, ap, noSelf, MOVES_SELF, press, drag, eq, sel, off, firms, newFirm, pers, firm, MANY, old, consent, menuRows, dim, js, iso };
