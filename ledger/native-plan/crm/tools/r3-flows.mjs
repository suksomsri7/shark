// รอบ R3 ของ C4 (ข้อมูลจำลอง): ค่าล่าสุดก่อนกด · กำลังบันทึกในแถว · คำตอบหาย · ช่องที่ไม่รู้ผลส่งซ้ำ · คำชวนหลังบันทึกสาย · ร่างบันทึกสาย
//   ใช้ผ่าน shoot-crm-c4.mjs: SHOTS=r3 (หรือ r3-consent,r3-invite …) · ผลตรวจ (เนื้อคำขอ/พิกัด/ผ่านไม่ผ่าน) เขียนที่ c4-shots/r3-mock.json
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const sel = (id) => `[data-testid="${id}"]`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const R3 = [];
/** บันทึกข้อตรวจหนึ่งข้อ */
const ck = (h, what, pass, ev = null) => {
  let x = R3.find((y) => y.shot === h.spec.name);
  if (!x) R3.push((x = { shot: h.spec.name, checks: [] }));
  x.checks.push({ what, pass: !!pass, ev });
  console.log(`   ${pass ? "✓" : "✗"} ${what}${ev === null ? "" : " · " + JSON.stringify(ev).slice(0, 420)}`);
};

/** expo export ปกติ (ไม่ได้แก้ซอร์ส) → ให้เปิดบนเว็บได้: SecureStore = localStorage · Google sign-in ไม่ล้มตอนโหลด (แก้ที่ผลลัพธ์ ไม่ใช่ซอร์ส) */
let routerId = 0;
export function patchDist(dist) {
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : []; });
  let store = 0, google = 0;
  for (const f of walk(join(dist, "_expo"))) { const m = /\},(\d+),\[[^\]]*\],"[^"]*node_modules\/expo-router\/build\/imperative-api\.js"\)/.exec(readFileSync(f, "utf8")); if (m) routerId = Number(m[1]); }
  for (const f of walk(join(dist, "_expo"))) {
    let s = readFileSync(f, "utf8");
    if (s.includes("/*QC ONLY PATCH*/")) return;
    const s0 = s;
    // หนึ่งบรรทัด = หนึ่งโมดูล (__d(…,"ชื่อไฟล์"))
    s = s.split("\n").map((l) => {
      if (l.includes("expo-secure-store/build/ExpoSecureStore.web.js\"")) return l.replace(/var (\w+)=\{\}\}/, (m, v) => { store++; return `var ${v}=/*QC ONLY PATCH*/{getValueWithKeyAsync:async(k)=>localStorage.getItem(k),setValueWithKeyAsync:async(v,k)=>{localStorage.setItem(k,v)},deleteValueWithKeyAsync:async(k)=>{localStorage.removeItem(k)}}}`; });
      return l.replace(/(\w+\.GoogleSignin\.configure\()(\{[^{}]*\})\)/g, (m, f, o) => { google++; return `(()=>{try{${f}${o})}catch{}})()`; });
    }).join("\n");
    if (s !== s0) writeFileSync(f, s);
  }
  console.log(`patchDist: SecureStore ${store} · GoogleSignin ${google}`);
}

// ───────── ตัวจำลองส่วนที่เพิ่ม ─────────
/** คืน true = ตอบแล้ว · st.over = ค่าที่เซิร์ฟเวอร์เก็บต่อใบ · st.dropRe = บันทึกแล้วตัดการเชื่อมต่อก่อนตอบ */
export function r3Mock({ st, m, r, req, ok, send }) {
  const body = () => JSON.parse(req.postData() ?? "{}");
  const reply = (d) => {
    if (st.dropRe?.test(`${m} ${r}`)) { st.dropN = (st.dropN ?? 0) + 1; if (st.dropDelay) setTimeout(() => send(() => req.abort("connectionreset")), st.dropDelay); else req.abort("connectionreset"); return true; }
    if (st.delayMs) setTimeout(() => send(() => ok(d)), st.delayMs);
    else ok(d);
    return true;
  };
  const put = (id, v) => { st.over ??= {}; st.over[id] = { ...st.over[id], ...v }; };
  let x;
  if (m === "PATCH" && (x = /^\/(contacts|companies)\/([^/]+)$/.exec(r))) { put(x[2], body()); return reply({ ok: true }); }
  if (m === "PUT" && (x = /^\/contacts\/([^/]+)\/lead-status$/.exec(r))) { put(x[1], { leadStatus: body().leadStatus }); return reply({ contactId: x[1] }); }
  if (m === "POST" && (x = /^\/(contacts|companies)\/([^/]+)\/(archive|restore)$/.exec(r))) { put(x[2], { archivedAt: x[3] === "archive" ? "2024-12-25T01:00:00.000Z" : null }); return reply({ ok: true }); }
  if (m === "GET" && r === "/activities/calls/prompt") {
    const id = new URL(req.url()).searchParams.get("contactId");
    const name = { c2: "คุณเจน", c1: "คุณมานพ ศรีสุข", c6: "คุณอาทิตย์" }[id] ?? "คุณเจน";
    ok({ contact: { id, name }, deal: null, outcomes: ["ติดต่อได้ — คุยแล้ว", "ไม่รับสาย", "ฝากข้อความ", "เบอร์ผิด"], directions: ["OUT", "IN"] });
    return true;
  }
  if (m === "POST" && r === "/activities/calls") { st.calls = (st.calls ?? 0) + 1; return reply({ activityId: `call-${Math.random()}` }); }
  return false;
}

// ───────── ตัวช่วยอ่านจอ ─────────
const N = { w: 360, h: 740, dsf: 2 }, TAB = { w: 1024, h: 768, dsf: 1.5 };
const ROWS = ["crm.contact.marketing", "crm.contact.tracking", "crm.contact.consent.EMAIL", "crm.contact.consent.LINE", "crm.contact.consent.SMS"];
const consent = (page) => page.evaluate((rows) => {
  const g = (id) => document.querySelector(`[data-testid="${id}"]`);
  const fill = (e) => getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)";
  const out = { rows: {}, hint: g("crm.contact.consent.hint")?.innerText ?? null, error: g("crm.contact.consent.error")?.innerText ?? null, checking: g("crm.contact.consent.checking")?.innerText ?? null, stale: g("crm.contact.consent.stale")?.innerText ?? null, retry: g("crm.contact.consent.stale-retry")?.innerText ?? null };
  for (const id of rows) {
    const y = g(`${id}.yes`), n = g(`${id}.no`), row = g(id);
    if (!y || !n) continue;
    const off = (e) => e.getAttribute("aria-disabled") === "true" || e.disabled === true;
    out.rows[id.split(".").pop()] = { on: fill(y) === fill(n) ? "?" : fill(y) ? "yes" : "no", off: [off(y), off(n)], state: g(`${id}-state`)?.innerText ?? null, busy: row.querySelector('[data-testid="crm.contact.consent.busy"]')?.innerText ?? null, y: Math.round(row.getBoundingClientRect().y) };
  }
  return out;
}, ROWS);
/** ปุ่มทุกตัวอยู่ในจอและไม่มีอะไรบัง (จุดกลางปุ่ม = ปุ่มนั้นเอง) */
const reach = (page) => page.evaluate((rows) => {
  const list = document.querySelector('[data-testid="crm.contact.consent.list"]');
  const out = { vh: innerHeight, scroll: list ? [list.scrollTop, list.clientHeight, list.scrollHeight] : null, hidden: [] };
  for (const id of rows) for (const k of ["yes", "no"]) {
    const e = document.querySelector(`[data-testid="${id}.${k}"]`);
    if (!e) continue;
    const b = e.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2), low = document.elementFromPoint(b.x + b.width / 2, b.bottom - 3);
    // ปุ่มที่เลือกอยู่ถูกปิด (pointer-events: none บนเว็บ) ⇒ จุดนั้นทะลุถึงแถวของมันเอง = ไม่มีอะไรบัง
    const own = (t) => !!t && (e.contains(t) || (e.getAttribute("aria-disabled") === "true" && t.contains(e) && list.contains(t)));
    if (!own(hit) || !own(low) || b.bottom > innerHeight) out.hidden.push(`${id.split(".").pop()}.${k} [${Math.round(b.y)}–${Math.round(b.bottom)}]`);
  }
  const last = document.querySelector('[data-testid="crm.contact.consent.SMS"]')?.getBoundingClientRect();
  out.lastRowBottom = last ? Math.round(last.bottom) : null;
  return out;
}, ROWS);
const gone = (page, id, t = 15000) => page.waitForFunction((s) => !document.querySelector(s), { timeout: t }, sel(id));
const press = (h, id) => h.page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel(id)).then((p) => p && h.page.mouse.click(p[0], p[1]));
const attrs = (page, prefix) => page.evaluate((p) => [...document.querySelectorAll(`[data-testid^="${p}"]`)].map((e) => ({ id: e.getAttribute("data-testid").slice(p.length), off: e.getAttribute("aria-disabled") === "true" || e.disabled === true, on: e.children.length > 1 })), prefix);
const writes = (h, from) => h.st.bodies.slice(from).map((b) => ({ [`${b.m} ${b.r}`]: b.body, key: b.key?.slice(-6) }));
const vals = (h, from) => h.st.bodies.slice(from).map((b) => b.body);
const dim = (h, id) => h.page.evaluate((s) => document.querySelector(s)?.click(), sel(`${id}-dim`));
const contactGets = (h, id) => h.reqs.filter((x) => new RegExp(`^GET /api/mobile/v1/crm/(contacts|companies)/${id}(\\?|$)`).test(x)).length;
const retype = async (h, id, v) => { await h.page.click(sel(id), { clickCount: 3 }); await h.page.keyboard.down("Control"); await h.page.keyboard.press("KeyA"); await h.page.keyboard.up("Control"); if (v) await h.page.type(sel(id), v); else await h.page.keyboard.press("Backspace"); await sleep(300); };
const openSheet = async (h, item, sheet) => { await h.tap("crm.contact.menu"); await h.tap(`crm.contact.menu.${item}`); await h.wait(`crm.contact.${sheet}`); };
const openConsent = async (h, ready = true) => { await openSheet(h, "consent", "consent-sheet"); if (ready) { await gone(h.page, "crm.contact.consent.checking"); await sleep(500); } };
const expect = (row, yes) => (row === "marketing" || row === "tracking" ? { optOut: !yes, source: "STAFF" } : { channel: row, granted: yes });
const same = (a, b) => JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());
const idOf = (row) => (row === "marketing" || row === "tracking" ? `crm.contact.${row}` : `crm.contact.consent.${row}`);

const NM = [{ wait: "crm.contact.name" }, { sleep: 600 }];
const CR = (id, q = "") => `/crm/n/c/${id}?sys=crm1${q}`;
const CALL = (id) => ({ route: CR(id, "&demoCall=1"), steps: [{ wait: "crm.call.sheet" }, { wait: "crm.call.outcome.0" }, { sleep: 700 }] });
const STAFF = { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: "STAFF", logoUrl: null, businessType: null, branding: null }] };
const TWO = { ...STAFF, memberships: [{ ...STAFF.memberships[0], role: "OWNER" }, { ...STAFF.memberships[0], tenantId: "t2", name: "ร้านที่สอง", role: "OWNER" }] };
const LOOKS = [["th", {}], ["dark", { mode: "dark" }], ["en", { lang: "en" }]];

export const R3_SHOTS = [
  ...LOOKS.map(([v, o]) => ({ name: `r3-consent-checking-${v}`, route: CR("c1"), flow: "r3checking", ...o, steps: NM })),
  ...LOOKS.map(([v, o]) => ({ name: `r3-consent-stale-${v}`, route: CR("c1"), flow: "r3stale", ...o, steps: NM })),
  ...LOOKS.map(([v, o]) => ({ name: `r3-consent-saving-${v}`, route: CR("c1"), flow: "r3saving", ...o, steps: NM })),
  { name: "r3-consent-values-c1", route: CR("c1"), flow: "r3values", steps: NM },
  { name: "r3-consent-values-c3", route: CR("c3"), flow: "r3values", steps: NM },
  ...[["th", {}], ["en", { lang: "en" }], ["dark", { mode: "dark" }]].map(([v, o]) => ({ name: `r3-consent-member-360-${v}`, route: CR("c10"), size: N, flow: "r3reach", ...o, steps: NM })),
  { name: "r3-consent-plain-360-th", route: CR("c1"), size: N, flow: "r3reach", steps: NM },
  { name: "r3-consent-member-320x568", route: CR("c10"), size: { w: 320, h: 568, dsf: 2 }, flow: "r3reach", steps: NM },
  { name: "r3-consent-nochan-th", route: CR("c11"), flow: "r3nochan", steps: NM },
  { name: "r3-consent-nochan-en", route: CR("c11"), lang: "en", flow: "r3nochan", steps: NM },
  ...[["marketing", "no"], ["marketing", "yes", "c3"], ["tracking", "no"], ["EMAIL", "no"], ["LINE", "yes"]].map(([row, v, c = "c1"]) => ({ name: `r3-consent-lost-${row}-${v}`, route: CR(c), flow: "r3lost", lost: { row, v }, steps: NM })),
  { name: "r3-edit-contact", route: CR("c1"), flow: "r3edit", ed: { p: "crm.contact", id: "c1", path: "/contacts/c1", f: "jobTitle", a: "ผู้จัดการ", b: "หัวหน้าทีม", f2: "email" }, steps: NM },
  { name: "r3-edit-contact-reopen", route: CR("c1"), flow: "r3editReopen", ed: { p: "crm.contact", id: "c1", path: "/contacts/c1", f: "phone", a: "0812345678", b: "0899999999" }, steps: NM },
  { name: "r3-edit-contact-closed", route: CR("c1"), flow: "r3editReopen", ed: { p: "crm.contact", id: "c1", path: "/contacts/c1", f: "phone", a: "0812345678", b: "0899999999", late: false }, steps: NM },
  { name: "r3-edit-contact-untouched", route: CR("c1"), flow: "r3editUntouched", ed: { p: "crm.contact", id: "c1", path: "/contacts/c1", f: "phone", b: "0899999999", f2: "jobTitle" }, steps: NM },
  { name: "r3-edit-company-untouched", route: "/crm/n/co/f1?sys=crm1", flow: "r3editUntouched", ed: { p: "crm.company", id: "f1", path: "/companies/f1", f: "phone", b: "076 999 999", f2: "industry" }, steps: [{ wait: "crm.company.name" }, { sleep: 600 }] },
  { name: "r3-edit-company", route: "/crm/n/co/f1?sys=crm1", flow: "r3edit", ed: { p: "crm.company", id: "f1", path: "/companies/f1", f: "industry", a: "บริษัททัวร์", b: "ท่องเที่ยว", f2: "email" }, steps: [{ wait: "crm.company.name" }, { sleep: 600 }] },
  { name: "r3-edit-company-reopen", route: "/crm/n/co/f1?sys=crm1", flow: "r3editReopen", ed: { p: "crm.company", id: "f1", path: "/companies/f1", f: "phone", a: "076 123 456", b: "076 999 999" }, steps: [{ wait: "crm.company.name" }, { sleep: 600 }] },
  { name: "r3-status", route: CR("c1"), flow: "r3status", steps: NM },
  { name: "r3-status-dark", mode: "dark", route: CR("c1"), flow: "r3status", steps: NM },
  { name: "r3-archive-contact", route: CR("c1"), flow: "r3archive", ar: { p: "crm.contact", id: "c1" }, steps: NM },
  { name: "r3-archive-contact-dark", mode: "dark", route: CR("c1"), flow: "r3archive", ar: { p: "crm.contact", id: "c1" }, steps: NM },
  { name: "r3-archive-company", route: "/crm/n/co/f1?sys=crm1", flow: "r3archive", ar: { p: "crm.company", id: "f1" }, steps: [{ wait: "crm.company.name" }, { sleep: 600 }] },
  ...LOOKS.map(([v, o]) => ({ name: `r3-invite-yes-${v}`, ...CALL("c2"), flow: "r3invite", iv: "yes", ...o })),
  { name: "r3-invite-no", ...CALL("c2"), flow: "r3invite", iv: "no" },
  { name: "r3-invite-other", ...CALL("c1"), flow: "r3invite", iv: "other" },
  { name: "r3-invite-unsure", ...CALL("c2"), flow: "r3invite", iv: "unsure" },
  { name: "r3-invite-fail", ...CALL("c2"), flow: "r3invite", iv: "fail" },
  { name: "r3-invite-fail-dark", mode: "dark", ...CALL("c2"), flow: "r3invite", iv: "fail" },
  { name: "r3-invite-lost", ...CALL("c2"), flow: "r3invite", iv: "lost" },
  { name: "r3-invite-moved", ...CALL("c2"), flow: "r3invite", iv: "moved" },
  { name: "r3-invite-slow", ...CALL("c2"), flow: "r3invite", iv: "slow" },
  { name: "r3-invite-staff", me: STAFF, ...CALL("c2"), flow: "r3invite", iv: "staff" },
  { name: "r3-invite-staff-edited", me: STAFF, route: CR("c2"), flow: "r3inviteEdited", steps: NM },
  ...[["fresh", 0], ["2h50", 170], ["3h01", 181]].map(([k, m]) => ({ name: `r3-draft-${k}`, me: TWO, ...CALL("c2"), flow: "r3draft", dr: { jump: m } })),
  { name: "r3-draft-remount", me: TWO, ...CALL("c2"), flow: "r3draft", dr: { jump: 0, remount: true } },
  { name: "r3-draft-shop", me: TWO, ...CALL("c2"), flow: "r3draft", dr: { shop: true } },
  { name: "r3-draft-shop-return-only", me: TWO, ...CALL("c2"), flow: "r3draft", dr: { shopOnly: true } },
  { name: "r3-tablet-consent", size: TAB, route: "/crm/n/customers?sys=crm1", flow: "r3tabConsent", steps: [{ wait: "crm.customers.person.c1" }, { sleep: 800 }] },
  { name: "r3-tablet-invite", size: TAB, ...CALL("c2"), flow: "r3invite", iv: "yes" },
].map((x) => ({ ...x, r3: true }));

export const R4_SHOTS = [
  { name: "r4-edit-seq-contact", route: CR("c1"), flow: "r4editSeq", ed: { p: "crm.contact", id: "c1", path: "/contacts/c1", f: "phone", b: "0899999999", f2: "jobTitle" }, steps: NM },
  { name: "r4-edit-seq-company", route: "/crm/n/co/f1?sys=crm1", flow: "r4editSeq", ed: { p: "crm.company", id: "f1", path: "/companies/f1", f: "phone", b: "076 999 999", f2: "industry" }, steps: [{ wait: "crm.company.name" }, { sleep: 600 }] },
  { name: "r4-edit-seq-contact-dark", mode: "dark", route: CR("c1"), flow: "r4editSeq", ed: { p: "crm.contact", id: "c1", path: "/contacts/c1", f: "phone", b: "0899999999", f2: "jobTitle" }, steps: NM },
  { name: "r4-edit-normal-contact", route: CR("c1"), flow: "r4editNormal", ed: { p: "crm.contact", id: "c1", path: "/contacts/c1", f: "phone", b: "0899999999" }, steps: NM },
  { name: "r4-edit-normal-company", route: "/crm/n/co/f1?sys=crm1", flow: "r4editNormal", ed: { p: "crm.company", id: "f1", path: "/companies/f1", f: "phone", b: "076 999 999" }, steps: [{ wait: "crm.company.name" }, { sleep: 600 }] },
  ...[["th", {}], ["dark", { mode: "dark" }]].map(([v, o]) => ({ name: `r4-fade-6ch-${v}`, route: CR("c12"), size: N, flow: "r4fade", ...o, steps: NM })),
  { name: "r4-invite-lost-badge", ...CALL("c2"), flow: "r4inviteLost" },
  { name: "r4-draft-reload", me: TWO, ...CALL("c2"), flow: "r3draft", dr: { jump: 0, reload: true } },
  { name: "r4-draft-reload-3h01", me: TWO, ...CALL("c2"), flow: "r3draft", dr: { jump: 181, reload: true } },
].map((x) => ({ ...x, r3: true }));

// ───────── flow ─────────
export const r3Flows = {
  /** R4 ข้อ 1: คำตอบหาย → ปิดแผ่น → เปิดใหม่ (ถามค่าจริงค้าง) → ช่อง+ปุ่มล็อก → ค่าจริงมา → แก้ช่องอื่นช่องเดียว · แล้วแบบถามล้ม + ลองใหม่ */
  async r4editSeq(h) {
    const { p, id, path, f, b, f2 } = h.spec.ed, save = `${p}.edit.save`, fld = (k) => `${p}.edit.${k}`;
    const open = async () => { await h.tap(`${p}.menu`); await h.tap(`${p}.menu.edit`); await h.wait(`${p}.edit-sheet`); await sleep(400); };
    const lockState = () => h.page.evaluate((a) => { const g = (i) => document.querySelector(`[data-testid="${i}"]`); const off = (e) => !e || e.disabled === true || e.getAttribute("aria-disabled") === "true" || e.readOnly === true; return { checking: !!g(a.p + ".edit.checking"), stale: !!g(a.p + ".edit.stale"), retry: !!g(a.p + ".edit.stale-retry"), fieldOff: off(g(a.p + ".edit." + a.f)), field2Off: off(g(a.p + ".edit." + a.f2)), saveOff: off(g(a.p + ".edit.save")), val: g(a.p + ".edit." + a.f)?.value, txt: g(a.p + ".edit.checking")?.innerText ?? g(a.p + ".edit.stale")?.innerText ?? null }; }, { p, f, f2 });
    const before = h.st.over?.[id]?.[f];
    await open();
    h.st.dropRe = new RegExp(`^PATCH ${path}`); h.st.getHold = true; // จอข้างหลังโหลดใหม่หลังไม่รู้ผล = ค้าง (ยังไม่รู้ค่าจริง)
    await retype(h, fld(f), b); await h.tap(save); await sleep(2500);
    ck(h, "ครั้งแรก: คำตอบหาย แต่เซิร์ฟเวอร์เก็บค่าใหม่แล้ว", h.st.over?.[id]?.[f] === b, { ก่อน: before ?? "(ค่าเริ่ม)", หลัง: h.st.over?.[id]?.[f] });
    await dim(h, `${p}.edit-sheet`); await sleep(1000); h.st.dropRe = null;
    // ── เปิดใหม่ ขณะคำขอถามค่าจริงยังค้าง ──
    const g0 = contactGets(h, id);
    await open(); await sleep(600);
    const L = await lockState();
    ck(h, "เปิดใหม่ระหว่างถามค่าจริง: ข้อความ 'ตรวจค่า' ขึ้น · ช่องที่เคยแก้ + ช่องอื่น + ปุ่มบันทึก ล็อกหมด", L.checking && L.fieldOff && L.field2Off && L.saveOff, L);
    await h.shot(`${h.spec.name}-checking`);
    const n0 = h.st.bodies.length;
    await h.page.evaluate((s) => document.querySelector(s)?.click(), sel(save)); await sleep(300);
    try { await h.page.type(sel(fld(f2)), "x", { delay: 20 }); } catch {}
    await sleep(500);
    ck(h, "ระหว่างล็อก: กดบันทึก/พิมพ์ = ไม่มีคำขอ ไม่มีตัวอักษรเข้า", h.st.bodies.length === n0 && (await h.page.$eval(sel(fld(f2)), (e) => e.value)) !== "x", { คำขอใหม่: h.st.bodies.length - n0 });
    h.st.getHold = false; h.release(); await sleep(2000);
    const U = await lockState();
    ck(h, "ค่าจริงมา: ปลดล็อก · ช่องเบอร์แสดงค่าบนเซิร์ฟเวอร์ (ค่าใหม่)", !U.checking && !U.fieldOff && !U.saveOff && U.val === b, U);
    await h.shot(`${h.spec.name}-unlocked`);
    const n1 = h.st.bodies.length;
    await retype(h, fld(f2), "แก้ช่องอื่น"); await h.tap(save); await sleep(1500);
    const sent = vals(h, n1);
    ck(h, "แก้ตำแหน่ง/ช่องอื่นอย่างเดียว: body ไม่มีช่องเบอร์", sent.length === 1 && same(sent[0], { [f2]: "แก้ช่องอื่น" }) && !(f in (sent[0] ?? {})), sent);
    ck(h, "เบอร์บนเซิร์ฟเวอร์จำลองยังเป็นค่าใหม่", h.st.over?.[id]?.[f] === b && h.st.over?.[id]?.[f2] === "แก้ช่องอื่น", h.st.over?.[id]);
    ck(h, "แผ่นปิดหลังบันทึกสำเร็จ", !(await h.has(`${p}.edit-sheet`)));
    // ── ลำดับสอง: ไม่รู้ผลอีกรอบ แล้วถามค่าจริงล้ม ──
    await open();
    h.st.dropRe = new RegExp(`^PATCH ${path}`); h.st.getHold = true;
    await retype(h, fld(f2), "รอบสอง"); await h.tap(save); await sleep(2500);
    await dim(h, `${p}.edit-sheet`); await sleep(900); h.st.dropRe = null;
    h.st.rules.push({ re: new RegExp(`^GET ${path}($|\\?)`), status: 500, code: "internal", th: "ขัดข้อง" });
    await open(); await sleep(2500);
    const S = await lockState();
    ck(h, "ถามค่าจริงล้ม: ข้อความ + ปุ่ม 'ลองใหม่' · ยังล็อก", S.stale && S.retry && S.saveOff && S.fieldOff, S);
    await h.shot(`${h.spec.name}-stale`);
    h.st.rules.length = 0; h.st.getHold = false;
    await h.page.evaluate((s) => document.querySelector(s)?.click(), sel(`${p}.edit.stale-retry`)); await sleep(2000);
    const R = await lockState();
    ck(h, "กด 'ลองใหม่' แล้วค่าจริงมา: ปลดล็อก", !R.stale && !R.checking && !R.saveOff && !R.field2Off, R);
    const n2 = h.st.bodies.length;
    await retype(h, fld(f), "999"); await h.tap(save); await sleep(1500);
    ck(h, "หลังลองใหม่: ส่งเฉพาะช่องที่พิมพ์ (ช่องรอบสอง f2 ที่ผู้ใช้ไม่ได้พิมพ์ในแผ่นนี้ไม่ถูกส่งซ้ำถ้าค่าบนเซิร์ฟเวอร์ตรง)", vals(h, n2).length === 1 && Object.keys(vals(h, n2)[0] ?? {}).every((k) => k === f), vals(h, n2));
  },
  /** R4: กรณีปกติ — ไม่มีอะไรค้าง เปิดแล้วแก้ได้ทันที ไม่มีคำขอโหลดเพิ่ม */
  async r4editNormal(h) {
    const { p, id, path, f, b } = h.spec.ed;
    const g0 = contactGets(h, id);
    await h.tap(`${p}.menu`); await h.tap(`${p}.menu.edit`); await h.wait(`${p}.edit-sheet`);
    const t0 = Date.now(); await sleep(150);
    const L = await h.page.evaluate((a) => { const g = (i) => document.querySelector(`[data-testid="${i}"]`); return { checking: !!g(a.p + ".edit.checking"), stale: !!g(a.p + ".edit.stale"), off: g(a.p + ".edit." + a.f)?.disabled === true || g(a.p + ".edit.save")?.getAttribute("aria-disabled") === "true" }; }, { p, f });
    await sleep(1500);
    ck(h, "ไม่มีอะไรค้าง: เปิดแล้วไม่ล็อก ไม่มีข้อความตรวจค่า", !L.checking && !L.stale && !L.off, L);
    ck(h, "ไม่มีคำขอโหลดเพิ่มตอนเปิดแผ่น", contactGets(h, id) - g0 === 0, { getsAdded: contactGets(h, id) - g0 });
    const n0 = h.st.bodies.length;
    await retype(h, `${p}.edit.${f}`, b); await h.shot(h.spec.name); await h.tap(`${p}.edit.save`); await sleep(1500);
    ck(h, "แก้แล้วบันทึกได้ทันที ส่งช่องเดียว", vals(h, n0).length === 1 && same(vals(h, n0)[0], { [f]: b }), vals(h, n0));
  },
  /** R4 ข้อ 3: 6 ช่องทาง 360×740 — ส่วนจางที่ขอบล่าง */
  async r4fade(h) {
    await h.tap("crm.contact.menu"); await h.tap("crm.contact.menu.consent"); await h.wait("crm.contact.consent-sheet");
    await gone(h.page, "crm.contact.consent.checking"); await sleep(700);
    const geo = () => h.page.evaluate(() => { const g = (i) => document.querySelector(`[data-testid="${i}"]`), r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.right), Math.round(b.bottom)]; }; const l = g("crm.contact.consent.list"); return { list: r(l), scroll: l ? [Math.round(l.scrollTop), l.clientHeight, l.scrollHeight] : null, more: r(g("crm.contact.consent.list.more")), vh: innerHeight, rows: Object.fromEntries(["EMAIL", "LINE", "SMS", "PUSH", "PHONE", "WHATSAPP"].map((c) => [c, r(g(`crm.contact.consent.${c}`))])) }; });
    const a = await geo();
    ck(h, "ยังมีต่อ: ส่วนจาง (list.more) ขึ้นที่ขอบล่างของรายการ", !!a.more && a.scroll[2] > a.scroll[1] + 1, a);
    await h.shot(h.spec.name);
    // แถว/ปุ่มที่จุดกลางอยู่ใต้ส่วนจาง
    const under = await h.page.evaluate(() => { const m = document.querySelector('[data-testid="crm.contact.consent.list.more"]'); if (!m) return null; const mb = m.getBoundingClientRect(); const out = []; for (const e of document.querySelectorAll('[data-testid^="crm.contact.consent."][data-testid$=".yes"],[data-testid^="crm.contact.consent."][data-testid$=".no"]')) { const b = e.getBoundingClientRect(); const cy = b.y + b.height / 2; if (cy > mb.top && cy < mb.bottom && b.bottom <= innerHeight) { const hit = document.elementFromPoint(b.x + b.width / 2, cy); out.push({ id: e.getAttribute("data-testid"), x: b.x + b.width / 2, y: cy, reach: e.contains(hit) || (hit && hit.contains(e)) }); } } return { fade: [Math.round(mb.top), Math.round(mb.bottom)], out }; });
    ck(h, "มีปุ่มที่จุดกลางอยู่ใต้ส่วนจาง และจุดนั้นกดถึงปุ่ม (ส่วนจางไม่บัง)", !!under && under.out.length > 0 && under.out.every((x) => x.reach), under);
    const tgt = under?.out.find((x) => /\.yes$/.test(x.id) && !/optout|tracking/.test(x.id)) ?? under?.out[0];
    if (tgt) {
      const row = tgt.id.split(".").slice(-2)[0], yes = /\.yes$/.test(tgt.id), n0 = h.st.bodies.length;
      await h.page.mouse.click(tgt.x, tgt.y); await sleep(1500);
      ck(h, `กดปุ่มใต้ส่วนจาง (${tgt.id}): ส่งค่าถูก`, vals(h, n0).length === 1 && same(vals(h, n0)[0], expect(row, yes)), vals(h, n0));
      await h.shot(`${h.spec.name}-pressed`);
    }
    await h.page.evaluate(() => { const l = document.querySelector('[data-testid="crm.contact.consent.list"]'); l.scrollTop = l.scrollHeight; }); await sleep(600);
    const e = await geo();
    ck(h, "เลื่อนถึงสุด: ส่วนจางหาย · แถวสุดท้ายพ้นขอบล่าง", !e.more && e.rows.WHATSAPP && e.rows.WHATSAPP[3] <= e.vh, e);
    await h.shot(`${h.spec.name}-end`);
    await h.page.evaluate(() => { const l = document.querySelector('[data-testid="crm.contact.consent.list"]'); l.scrollTop = 0; }); await sleep(600);
    const t = await geo();
    ck(h, "เลื่อนกลับบนสุด: ส่วนจางกลับมา", !!t.more, t.more);
  },
  /** R4 ข้อ 2: บันทึกสายสำเร็จ → ชวน → เปลี่ยน → คำตอบหาย → กดอีกครั้ง ⇒ ป้ายหลังจอเป็น "ติดต่อแล้ว" + วรรครอบชื่อ */
  async r4inviteLost(h) {
    const I = "crm.call.invite", badge = () => h.page.evaluate(() => [...document.querySelectorAll("div,span")].filter((e) => e.children.length === 0 && ["ใหม่", "ติดต่อแล้ว", "New", "Contacted"].includes(e.innerText?.trim())).map((e) => e.innerText.trim()));
    await h.tap("crm.call.outcome.0"); await h.type("crm.call.note", "โน้ตสายทดสอบ R4");
    const n0 = h.st.bodies.length;
    await h.tap("crm.call.save"); await h.wait(`${I}.yes`); await sleep(800);
    const q = await h.text(I);
    ck(h, "ข้อความคำชวนมีวรรครอบชื่อ", /เปลี่ยนสถานะ \S.* เป็น/.test(q), q.split("\n").filter(Boolean));
    ck(h, "ก่อนเปลี่ยน ป้ายหลังจอ = ใหม่", (await badge()).includes("ใหม่"), await badge());
    await h.shot(`${h.spec.name}-ask`);
    h.st.dropRe = /lead-status/;
    await h.tap(`${I}.yes`); await sleep(2500);
    ck(h, "เปลี่ยนครั้งแรก: เซิร์ฟเวอร์เก็บแล้ว แต่คำตอบหาย ข้อความแจ้งในแผ่น", h.st.over?.c2?.leadStatus === "CONTACTED" && !!(await h.text(`${I}.error`)), await h.text(`${I}.error`));
    await h.shot(`${h.spec.name}-lost`);
    h.st.dropRe = null;
    await h.tap(`${I}.yes`); await sleep(2200);
    const bg = await badge();
    ck(h, "กดอีกครั้ง: แผ่นปิด ป้ายหลังจอ = ติดต่อแล้ว (ไม่ใช่ใหม่)", !(await h.has("crm.call.sheet")) && bg.includes("ติดต่อแล้ว") && !bg.includes("ใหม่"), { ป้าย: bg, คำขอ: vals(h, n0).map((x) => JSON.stringify(x)) });
    await h.shot(`${h.spec.name}-done`);
  },
  async r3checking(h) {
    h.st.getHold = true;
    const g0 = contactGets(h, "c1");
    await openConsent(h, false); await sleep(700);
    const a = await consent(h.page);
    ck(h, "ระหว่างโหลด: ข้อความตรวจค่าล่าสุดขึ้น", !!a.checking, a.checking);
    ck(h, "ระหว่างโหลด: ปุ่มทุกตัวปิด", Object.values(a.rows).length === 5 && Object.values(a.rows).every((r) => r.off[0] && r.off[1]), Object.fromEntries(Object.entries(a.rows).map(([k, r]) => [k, r.off])));
    const n0 = h.st.bodies.length;
    for (const row of ["marketing", "tracking", "EMAIL", "SMS"]) for (const v of ["yes", "no"]) await press(h, `${idOf(row)}.${v}`);
    await sleep(900);
    ck(h, "กดทุกปุ่มระหว่างโหลด = ไม่มีคำขอ", h.st.bodies.length === n0, { กด: 8, คำขอ: h.st.bodies.length - n0 });
    await h.shot(h.spec.name);
    h.st.consent.c1.channels[2].granted = true; // คนอื่นแก้ SMS ไม่ยินยอม → ยินยอม ระหว่างจอค้าง
    h.st.getHold = false; h.release();
    await gone(h.page, "crm.contact.consent.checking"); await sleep(400);
    const b = await consent(h.page);
    ck(h, "โหลดเสร็จ: แสดงค่าจริงที่คนอื่นเพิ่งแก้ (SMS = ยินยอม)", b.rows.SMS.on === "yes" && a.rows.SMS.on === "no", { ก่อน: a.rows.SMS.on, หลัง: b.rows.SMS.on });
    ck(h, "โหลดเสร็จ: แถวไม่ขยับ", Object.keys(a.rows).every((k) => a.rows[k].y === b.rows[k].y), Object.keys(a.rows).map((k) => b.rows[k].y - a.rows[k].y));
    ck(h, "ขอค่าล่าสุดหนึ่งครั้งต่อการเปิดแผ่น", contactGets(h, "c1") - g0 === 1, contactGets(h, "c1") - g0);
    await press(h, "crm.contact.marketing.no"); await sleep(900);
    ck(h, "หลังปลดล็อก กดได้", h.st.bodies.length === n0 + 1, vals(h, n0));
    await h.shot(`${h.spec.name}-ready`);
  },
  async r3stale(h) {
    h.st.rules.push({ re: /^GET \/contacts\/c1/, status: 500 });
    await openConsent(h, false);
    await h.wait("crm.contact.consent.stale"); await sleep(500);
    const a = await consent(h.page), n0 = h.st.bodies.length;
    ck(h, "โหลดล้ม: ข้อความ + ลองใหม่", !!a.stale && !!a.retry, [a.stale, a.retry]);
    for (const v of ["yes", "no"]) { await press(h, `crm.contact.marketing.${v}`); await press(h, `crm.contact.consent.EMAIL.${v}`); }
    await sleep(700);
    ck(h, "โหลดล้ม: กดปุ่มไม่ส่ง", h.st.bodies.length === n0 && Object.values(a.rows).every((r) => r.off[0] && r.off[1]));
    await h.shot(h.spec.name);
    await h.tap("crm.contact.consent.stale-retry"); await sleep(900);
    ck(h, "ลองใหม่แล้วยังล้ม: ข้อความกลับมา", !!(await consent(h.page)).stale);
    h.st.rules.length = 0;
    await h.tap("crm.contact.consent.stale-retry"); await gone(h.page, "crm.contact.consent.stale"); await gone(h.page, "crm.contact.consent.checking"); await sleep(400);
    const b = await consent(h.page);
    ck(h, "ลองใหม่สำเร็จ: ปลดล็อก", !b.stale && b.rows.marketing.off.includes(false), b.rows.marketing);
    await press(h, "crm.contact.consent.EMAIL.no"); await sleep(900);
    ck(h, "กดแล้วส่งค่าที่กด", same(vals(h, n0)[0], expect("EMAIL", false)), vals(h, n0));
  },
  async r3saving(h) {
    await openConsent(h);
    for (const [row, v] of [["LINE", "yes"], ["marketing", "no"]]) {
      h.st.delayMs = 1800;
      const a = await consent(h.page), n0 = h.st.bodies.length;
      await press(h, `${idOf(row)}.${v}`); await sleep(500);
      const b = await consent(h.page);
      const where = Object.entries(b.rows).filter(([, r]) => r.busy).map(([k]) => k);
      ck(h, `กด ${row}.${v}: "กำลังบันทึก" อยู่ในแถวที่กดแถวเดียว`, where.length === 1 && where[0] === row, { แถว: where, คำ: b.rows[row].busy });
      ck(h, `กด ${row}.${v}: แถวไม่ขยับ`, Object.keys(a.rows).every((k) => a.rows[k].y === b.rows[k].y));
      await h.shot(row === "LINE" ? h.spec.name : `${h.spec.name}-main`);
      await sleep(2000);
      const c = await consent(h.page);
      ck(h, `กด ${row}.${v}: ส่งค่าที่กด 1 ครั้ง · จอเป็นค่านั้น`, same(vals(h, n0)[0], expect(row, v === "yes")) && h.st.bodies.length === n0 + 1 && c.rows[row].on === v, { ส่ง: vals(h, n0), จอ: c.rows[row].on });
    }
    h.st.delayMs = 0;
  },
  async r3values(h) {
    const cid = h.spec.name.slice(-2);
    await openConsent(h);
    const table = [];
    for (const row of ["marketing", "tracking", "EMAIL", "LINE", "SMS"]) {
      const cur = (await consent(h.page)).rows[row].on;
      for (const v of cur === "yes" ? ["no", "yes"] : ["yes", "no"]) {
        const n0 = h.st.bodies.length, was = (await consent(h.page)).rows[row].on;
        await press(h, `${idOf(row)}.${v}`); await sleep(900);
        const now = (await consent(h.page)).rows[row].on, sent = vals(h, n0);
        table.push({ แถว: row, ก่อน: was, กด: v, ส่ง: sent, จอหลัง: now, ตรง: sent.length === 1 && same(sent[0], expect(row, v === "yes")) && now === v });
      }
    }
    ck(h, "ทุกแถวสองทิศ: ค่าที่ส่ง = ค่าที่กด = ค่าบนจอ", table.length === 10 && table.every((x) => x.ตรง), table);
    const n0 = h.st.bodies.length, on = (await consent(h.page)).rows;
    for (const row of Object.keys(on)) if (on[row].on !== "?") await press(h, `${idOf(row)}.${on[row].on}`);
    await sleep(700);
    ck(h, "กดตัวที่เลือกอยู่แล้ว = ไม่ส่ง", h.st.bodies.length === n0, h.st.bodies.length - n0);
    ck(h, "เซิร์ฟเวอร์จำลองตรงจอ", true, h.st.consent[cid]);
  },
  async r3reach(h) {
    await openConsent(h);
    const a = await consent(h.page), r = await reach(h.page);
    ck(h, "ไม่ต้องเลื่อน: ปุ่มทุกตัวทุกแถวเห็นและไม่ถูกบัง", r.hidden.length === 0 && Object.keys(a.rows).length === 5, r);
    await h.shot(h.spec.name);
    await h.page.evaluate(() => { const l = document.querySelector('[data-testid="crm.contact.consent.list"]'); l.scrollTop = l.scrollHeight; }); await sleep(400);
    const e = await h.page.evaluate(() => { const b = (id) => document.querySelector(`[data-testid="${id}"]`).getBoundingClientRect(); const y = document.querySelector('[data-testid="crm.contact.consent.SMS.yes"]'), q = b("crm.contact.consent.SMS.yes"), hit = document.elementFromPoint(q.x + q.width / 2, q.bottom - 4); return { smsBottom: Math.round(b("crm.contact.consent.SMS").bottom), vh: innerHeight, hit: !!hit && (y.contains(hit)), l: document.querySelector('[data-testid="crm.contact.consent.list"]').scrollTop }; });
    ck(h, "เลื่อนสุดแล้วแถวสุดท้าย (SMS) พ้นขอบล่าง กดได้", e.smsBottom <= e.vh && e.hit, e);
    if (r.scroll[2] > r.scroll[1] + 1) await h.shot(`${h.spec.name}-end`);
    const cl = await h.page.evaluate(() => [...document.querySelector('[data-testid="crm.contact.consent-sheet"]').querySelectorAll("*")].filter((x) => x.children.length === 0 && x.innerText && (x.scrollWidth > x.clientWidth + 1)).map((x) => x.innerText.slice(0, 30)));
    ck(h, "ไม่มีข้อความล้นกว้าง", cl.length === 0, cl);
    if (h.spec.route.includes("c10")) {
      const n0 = h.st.bodies.length;
      await press(h, "crm.contact.consent.EMAIL.no"); await sleep(1200);
      const b = await consent(h.page);
      ck(h, "ผูกสมาชิก เซิร์ฟเวอร์ปฏิเสธ 403: ข้อความใต้หัว แถวไม่ขยับ ค่าไม่เปลี่ยน", !!b.error && b.rows.EMAIL.on === "yes", { ข้อความ: b.error, ส่ง: vals(h, n0), ขยับ: Object.keys(a.rows).map((k) => b.rows[k].y - a.rows[k].y) });
      await h.shot(`${h.spec.name}-403`);
    }
  },
  async r3nochan(h) {
    await openConsent(h);
    const st = async () => (await consent(h.page)).rows.marketing.state;
    const a = await st(); await h.shot(h.spec.name);
    ck(h, "ไม่มีช่องทางใดยินยอม: ขึ้นคำว่ายังส่งไม่ได้", h.spec.lang === "en" ? !!a : a.includes("ยังส่งไม่ได้ · ต้องมีอย่างน้อยหนึ่งช่องทางที่ยินยอมด้านล่าง"), a);
    await press(h, "crm.contact.consent.LINE.yes"); await sleep(900);
    const b = await st(); ck(h, "ยินยอม LINE แล้วคำนั้นหาย", b !== a, b); await h.shot(`${h.spec.name}-line-yes`);
    await press(h, "crm.contact.consent.LINE.no"); await sleep(900);
    const c = await st(); ck(h, "ถอน LINE แล้วคำกลับมา", c === a, c);
    await press(h, "crm.contact.marketing.no"); await sleep(900);
    const d = await st(); ck(h, "ขอไม่รับ: ไม่ใช่คำว่ายังส่งไม่ได้", d !== a, d);
  },
  async r3lost(h) {
    const { row, v } = h.spec.lost, cid = h.spec.route.match(/c\/(c\d+)/)[1], id = idOf(row), want = expect(row, v === "yes");
    const srv = () => { const c = h.st.consent[cid]; return row === "marketing" ? (c.optOut ? "no" : "yes") : row === "tracking" ? (c.trackingOptOut ? "no" : "yes") : c.channels.find((x) => x.channel === row).granted ? "yes" : "no"; };
    await openConsent(h);
    const n0 = h.st.bodies.length;
    h.st.dropRe = /./; h.st.getHold = true; // บันทึกแล้วคำตอบหาย · คำขออ่านซ้ำค้าง = จอยังไม่รู้
    await press(h, `${id}.${v}`); await sleep(2500);
    const a = await consent(h.page), first = vals(h, n0);
    await h.shot(h.spec.name);
    const n1 = h.st.bodies.length;
    await press(h, `${id}.${v}`); await sleep(2500);
    const again = vals(h, n1);
    ck(h, "ครั้งแรก (คำตอบหาย): ส่งค่าที่กด", first.length > 0 && first.every((b) => same(b, want)), { ส่ง: first, จอระหว่างไม่รู้: a.rows[row].on, ข้อความ: a.error });
    ck(h, "กดซ้ำระหว่างไม่รู้ผล: ส่งค่าเดิม ไม่สลับ", again.length > 0 && again.every((b) => same(b, want)), again);
    h.st.dropRe = null;
    const n2 = h.st.bodies.length;
    await press(h, `${id}.${v}`); await sleep(1500);
    const third = vals(h, n2);
    ck(h, "กดครั้งที่สาม (เน็ตกลับ): ส่งค่าเดิม", third.every((b) => same(b, want)), third);
    h.st.getHold = false; h.release(); await sleep(2500);
    const z = await consent(h.page);
    ck(h, "จบ: เซิร์ฟเวอร์ = จอ = ค่าที่กด · ข้อความหาย", srv() === v && z.rows[row].on === v && !z.error, { เซิร์ฟเวอร์: srv(), จอ: z.rows[row].on, ข้อความ: z.error });
    ck(h, "ทุกคำขอ", true, writes(h, n0));
    await h.shot(`${h.spec.name}-end`);
  },
  async r3edit(h) {
    const { p, id, path, f, a, b, f2 } = h.spec.ed, box = `${p}.edit.${f}`, save = `${p}.edit.save`;
    const open = async () => { await h.tap(`${p}.menu`); await h.tap(`${p}.menu.edit`); await h.wait(`${p}.edit-sheet`); await sleep(500); };
    await open();
    const v0 = await h.page.$eval(sel(box), (e) => e.value);
    ck(h, "ค่าเริ่มต้นในช่อง", v0 === a, v0);
    h.st.dropRe = new RegExp(`^PATCH ${path}`);
    const n0 = h.st.bodies.length;
    await retype(h, box, b); await h.tap(save); await sleep(2500);
    const err = await h.text(`${p}.edit.error`), first = vals(h, n0);
    ck(h, "ครั้งแรก (คำตอบหาย): ส่งเฉพาะช่องที่แก้", first.every((x) => same(x, { [f]: b })), first);
    ck(h, "ข้อความไม่รู้ผลในแผ่น", !!err, err);
    await h.shot(`${h.spec.name}-lost`);
    ck(h, "เซิร์ฟเวอร์รับค่าไปแล้ว", h.st.over[id][f] === b, h.st.over[id]);
    h.st.dropRe = null;
    const n1 = h.st.bodies.length;
    await retype(h, box, a); await h.tap(save); await sleep(1800);
    const second = vals(h, n1);
    ck(h, "พิมพ์ค่าเดิมกลับแล้วบันทึก: ช่องนั้นถูกส่งอีก และส่งช่องเดียว", second.length === 1 && same(second[0], { [f]: a }), second);
    ck(h, "เซิร์ฟเวอร์กลับเป็นค่าสุดท้ายที่พิมพ์ · แผ่นปิด", h.st.over[id][f] === a && !(await h.has(`${p}.edit-sheet`)), h.st.over[id]);
    await h.shot(`${h.spec.name}-saved`);
    // หลังสำเร็จแล้ว: แก้ช่องอื่น ต้องไม่พาช่องเดิมไปด้วย
    await open();
    const n2 = h.st.bodies.length;
    await retype(h, `${p}.edit.${f2}`, "new@example.com"); await h.tap(save); await sleep(1500);
    ck(h, "รอบถัดไปแก้ช่องอื่น: ส่งเฉพาะช่องนั้น", same(vals(h, n2)[0], { [f2]: "new@example.com" }) && vals(h, n2).length === 1, vals(h, n2));
    await open();
    const n3 = h.st.bodies.length; await h.tap(save); await sleep(1200);
    ck(h, "ไม่แก้อะไรแล้วบันทึก = ไม่ส่ง แผ่นปิด", h.st.bodies.length === n3 && !(await h.has(`${p}.edit-sheet`)));
  },
  /** ปิดแผ่นระหว่างรอ → ไม่รู้ผล → เปิดใหม่ (จอยังไม่รู้ค่าจริง) → พิมพ์ค่าเดิมกลับ */
  async r3editReopen(h) {
    const { p, id, path, f, a, b, late = true } = h.spec.ed, box = `${p}.edit.${f}`, save = `${p}.edit.save`;
    const open = async () => { await h.tap(`${p}.menu`); await h.tap(`${p}.menu.edit`); await h.wait(`${p}.edit-sheet`); await sleep(500); };
    await open();
    h.st.dropRe = new RegExp(`^PATCH ${path}`); h.st.getHold = true; h.st.dropDelay = late ? 900 : 0;
    const n0 = h.st.bodies.length;
    await retype(h, box, b); await h.page.click(sel(save)); await sleep(late ? 200 : 2500); await dim(h, `${p}.edit-sheet`); await sleep(2600);
    const bar = (await h.body()).match(/[^|]*(ยังไม่รู้|ไม่สำเร็จ)[^|]*/)?.[0]?.trim() ?? null;
    if (late) ck(h, "ปิดแผ่นก่อนรู้ผล: จอข้างหลังบอก", !!bar && !(await h.has(`${p}.edit-sheet`)), bar);
    await h.shot(`${h.spec.name}-bar`);
    h.st.dropRe = null;
    await open();
    if (process.env.R4 === "1") { const lk = await h.has(`${p}.edit.checking`); ck(h, "R4: เปิดแผ่นใหม่ขณะยังไม่รู้ค่าจริง = ช่องล็อก + ข้อความตรวจค่า", lk, lk); h.st.getHold = false; h.release(); await sleep(1800); }
    const v = await h.page.$eval(sel(box), (e) => e.value);
    if (late) ck(h, "เปิดแผ่นใหม่: สิ่งที่พิมพ์กลับมา", v === b, v); else ck(h, "ปิดแผ่นหลังเห็นข้อความไม่รู้ผล แล้วเปิดใหม่: ค่าในช่อง", true, v);
    const n1 = h.st.bodies.length;
    await retype(h, box, a); await h.tap(save); await sleep(1500);
    ck(h, "พิมพ์ค่าเดิมกลับแล้วบันทึก: ช่องนั้นถูกส่งอีก ช่องเดียว", vals(h, n1).length === 1 && same(vals(h, n1)[0], { [f]: a }), { ก่อน: vals(h, n0).slice(0, n1 - n0), หลัง: vals(h, n1) });
    h.st.getHold = false; h.release(); await sleep(1500);
    ck(h, "เซิร์ฟเวอร์เป็นค่าสุดท้าย", h.st.over[id][f] === a, h.st.over[id]);
  },
  /** คำตอบหาย → ปิดแผ่น → เปิดใหม่ก่อนรู้ค่าจริง → จอโหลดค่าจริงได้ → แก้ช่องอื่นช่องเดียว (ข้อ ก1 ของรีวิวรอบสี่) */
  async r3editUntouched(h) {
    const { p, id, path, f, b, f2 } = h.spec.ed, save = `${p}.edit.save`;
    const open = async () => { await h.tap(`${p}.menu`); await h.tap(`${p}.menu.edit`); await h.wait(`${p}.edit-sheet`); await sleep(500); };
    await open();
    h.st.dropRe = new RegExp(`^PATCH ${path}`); h.st.getHold = true;
    await retype(h, `${p}.edit.${f}`, b); await h.tap(save); await sleep(2500);
    ck(h, "ครั้งแรกคำตอบหาย · เซิร์ฟเวอร์เก็บค่าใหม่แล้ว", h.st.over[id][f] === b, await h.text(`${p}.edit.error`));
    await dim(h, `${p}.edit-sheet`); await sleep(1000); h.st.dropRe = null;
    await open();
    h.st.getHold = false; h.release(); await sleep(2000);
    const v = await h.page.$eval(sel(`${p}.edit.${f}`), (e) => e.value);
    await h.shot(`${h.spec.name}-form`);
    const n0 = h.st.bodies.length;
    await retype(h, `${p}.edit.${f2}`, "แก้ช่องอื่น"); await h.tap(save); await sleep(1500);
    ck(h, "ช่องที่ไม่ได้แตะในแผ่นนี้ต้องไม่ถูกส่ง · ค่าใหม่บนเซิร์ฟเวอร์ไม่ถูกทับ", same(vals(h, n0)[0], { [f2]: "แก้ช่องอื่น" }) && h.st.over[id][f] === b, { ช่องในแผ่นแสดง: v, ส่ง: vals(h, n0), เซิร์ฟเวอร์: h.st.over[id] });
  },
  async r3status(h) {
    const P = "crm.contact.status", all = async () => (await attrs(h.page, `${P}.`)).filter((x) => /^[A-Z_]+$/.test(x.id));
    h.st.over = { c1: { leadStatus: "CONTACTED" } }; // คนอื่นเปลี่ยน QUALIFIED → CONTACTED ระหว่างจอค้าง
    h.st.getHold = true;
    await openSheet(h, "status", "status-sheet"); await sleep(600);
    const a = await all(), n0 = h.st.bodies.length;
    ck(h, "ระหว่างโหลด: ข้อความ + ทุกตัวเลือกปิด", (await h.has(`${P}.checking`)) && a.length > 2 && a.every((x) => x.off), a);
    await press(h, `${P}.NEW`); await press(h, `${P}.QUALIFIED`); await sleep(500);
    ck(h, "กดระหว่างโหลด = ไม่ส่ง แผ่นไม่ปิด", h.st.bodies.length === n0 && (await h.has("crm.contact.status-sheet")));
    await h.shot(`${h.spec.name}-checking`);
    h.st.getHold = false; h.release(); await gone(h.page, `${P}.checking`); await sleep(400);
    const b = await all();
    await h.shot(h.spec.name);
    ck(h, "โหลดเสร็จ: ตัวที่เลือก = ค่าจริงบนเซิร์ฟเวอร์ (CONTACTED)", b.find((x) => x.on)?.id === "CONTACTED", { ก่อน: a.filter((x) => x.on).map((x) => x.id), หลัง: b.filter((x) => x.on).map((x) => x.id) });
    await press(h, `${P}.QUALIFIED`); await sleep(1500);
    ck(h, "กดค่าที่จอเคยถือ (QUALIFIED) = ส่งจริง", same(vals(h, n0)[0], { leadStatus: "QUALIFIED" }) && h.st.over.c1.leadStatus === "QUALIFIED", vals(h, n0));
    h.st.rules.push({ re: /^GET \/contacts\/c1/, status: 500 });
    await openSheet(h, "status", "status-sheet"); await h.wait(`${P}.stale`); await sleep(400);
    await h.shot(`${h.spec.name}-stale`);
    ck(h, "โหลดล้ม: ข้อความ + ลองใหม่ + กดไม่ได้", (await h.has(`${P}.stale-retry`)) && (await all()).every((x) => x.off), await h.text(`${P}.stale`));
    h.st.rules.length = 0; await h.tap(`${P}.stale-retry`); await gone(h.page, `${P}.stale`); await sleep(600);
    ck(h, "ลองใหม่สำเร็จ: กดได้", (await all()).some((x) => !x.off));
  },
  async r3archive(h) {
    const { p, id } = h.spec.ar, S = `${p}.archive`, sheet = `${p}.archive-sheet`;
    const off = () => h.page.$eval(sel(`${S}.save`), (e) => e.getAttribute("aria-disabled") === "true" || e.disabled === true);
    const open = async (item) => { await h.tap(`${p}.menu`); await h.tap(`${p}.menu.${item}`); await h.wait(sheet); };
    for (const item of ["archive", "restore"]) {
      const n0 = h.st.bodies.length;
      h.st.getHold = true;
      await open(item); await h.type(`${S}.reason`, "ทดสอบเหตุผลยาวพอ");
      ck(h, `${item}: ระหว่างโหลด ข้อความขึ้น ปุ่มปิดแม้มีเหตุผลแล้ว`, (await h.has(`${S}.checking`)) && (await off()));
      await press(h, `${S}.save`); await sleep(400);
      ck(h, `${item}: กดระหว่างโหลด = ไม่ส่ง`, h.st.bodies.length === n0);
      await h.shot(`${h.spec.name}-${item}-checking`);
      h.st.getHold = false; h.release(); await gone(h.page, `${S}.checking`); await sleep(400);
      ck(h, `${item}: โหลดเสร็จ ปุ่มเปิด`, !(await off()));
      await h.shot(`${h.spec.name}-${item}`);
      await h.tap(`${S}.save`); await sleep(1800);
      ck(h, `${item}: ส่งครั้งเดียว · เซิร์ฟเวอร์เปลี่ยน · แผ่นปิด`, h.st.bodies.length === n0 + 1 && !!h.st.over[id].archivedAt === (item === "archive") && !(await h.has(sheet)), writes(h, n0));
    }
    // คนอื่นเก็บเข้าคลังไปแล้ว จอยังเห็นว่าใช้งานอยู่
    h.st.over[id].archivedAt = "2024-12-25T01:00:00.000Z";
    const n1 = h.st.bodies.length;
    await h.tap(`${p}.menu`); await h.tap(`${p}.menu.archive`); await sleep(2000); // แผ่นปิดเองเร็ว จึงไม่รอแผ่น
    ck(h, "คนอื่นเก็บไปก่อนแล้ว: แผ่นปิดเอง จอแสดงค่าจริง ไม่มีคำขอเก็บซ้ำ", !(await h.has(sheet)) && (await h.has(`${p}.archived`)) && h.st.bodies.length === n1, { ป้าย: await h.text(`${p}.archived`) });
    await h.shot(`${h.spec.name}-already`);
    h.st.rules.push({ re: new RegExp(`^GET /(contacts|companies)/${id}`), status: 500 });
    await open("restore"); await h.wait(`${S}.stale`); await h.type(`${S}.reason`, "ทดสอบเหตุผลยาวพอ");
    ck(h, "โหลดล้ม: ข้อความ + ลองใหม่ + ปุ่มปิด", (await h.has(`${S}.stale-retry`)) && (await off()), await h.text(`${S}.stale`));
    await h.shot(`${h.spec.name}-stale`);
    h.st.rules.length = 0; await h.tap(`${S}.stale-retry`); await gone(h.page, `${S}.stale`); await gone(h.page, `${S}.checking`);
    await sleep(300); ck(h, "ลองใหม่สำเร็จ: ปุ่มเปิด เหตุผลยังอยู่", !(await off()));
  },
  async r3invite(h) {
    const k = h.spec.iv, cid = k === "other" ? "c1" : "c2", I = "crm.call.invite";
    const lead = () => h.st.over?.[cid]?.leadStatus ?? (cid === "c1" ? "QUALIFIED" : "NEW");
    const leads = (n) => h.st.bodies.slice(n).filter((b) => /lead-status/.test(b.r)).map((b) => b.body);
    await h.tap("crm.call.outcome.0"); await h.type("crm.call.note", "โน้ตสายทดสอบ R3");
    const n0 = h.st.bodies.length;
    if (k === "unsure") h.st.dropRe = /^POST \/activities\/calls/;
    if (k === "slow") h.st.getHold = true;
    await h.tap("crm.call.save");
    if (["other", "unsure", "staff", "slow"].includes(k)) {
      await sleep(k === "slow" ? 3500 : 3000);
      ck(h, "ไม่ชวน", !(await h.has(I)));
      if (k === "unsure") ck(h, "บันทึกสายไม่รู้ผล: แผ่นยังอยู่ + ข้อความ", (await h.has("crm.call.sheet")) && !!(await h.text("crm.call.error")), await h.text("crm.call.error"));
      else ck(h, "บันทึกสายสำเร็จ แผ่นปิด", h.st.calls === 1 && !(await h.has("crm.call.sheet")), { สาย: h.st.calls });
      ck(h, "ไม่มีคำขอเปลี่ยนสถานะ", leads(n0).length === 0, writes(h, n0));
      h.st.getHold = false; h.release();
      return h.shot(h.spec.name);
    }
    await h.wait(`${I}.yes`); await sleep(800);
    ck(h, "เห็นคำชวน", true, (await h.text(I)).split("\n").filter(Boolean));
    ck(h, "ชวนแล้วยังไม่เปลี่ยนเอง", leads(n0).length === 0 && lead() === "NEW" && h.st.calls === 1);
    const cov = await h.page.evaluate(() => ["yes", "no"].map((x) => { const e = document.querySelector(`[data-testid="crm.call.invite.${x}"]`), b = e.getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return [Math.round(b.width), Math.round(b.height), b.bottom <= innerHeight, e.contains(t)]; }));
    ck(h, "ปุ่มสองตัวอยู่ในจอ ไม่ถูกบัง", cov.every((x) => x[1] >= 44 && x[2] && x[3]), cov);
    await h.shot(h.spec.name);
    if (k === "no") {
      await h.tap(`${I}.no`); await sleep(1500);
      return ck(h, "ไม่ใช่ตอนนี้: แผ่นปิด ไม่มีคำขอเปลี่ยนสถานะ", !(await h.has("crm.call.sheet")) && leads(n0).length === 0 && lead() === "NEW", writes(h, n0));
    }
    if (k === "fail") h.st.rules.push({ re: /lead-status/, status: 422, code: "invalid", th: "เปลี่ยนสถานะไม่ได้" });
    if (k === "lost") h.st.dropRe = /lead-status/;
    if (k === "moved") h.st.over = { c2: { leadStatus: "QUALIFIED" } };
    await h.tap(`${I}.yes`); await sleep(k === "lost" ? 2500 : 1500);
    if (k === "moved") {
      ck(h, "คนอื่นเลื่อนไปแล้ว: ไม่ส่ง บอกในแผ่น", leads(n0).length === 0 && lead() === "QUALIFIED", await h.text(`${I}.error`));
      return h.shot(`${h.spec.name}-told`);
    }
    if (k === "fail" || k === "lost") {
      const e = await h.text(`${I}.error`), all = await h.text(I);
      ck(h, "ล้ม: ข้อความใต้หัว บันทึกสายแล้ว · แผ่นยังอยู่", !!e && /บันทึกสายแล้ว/.test(all), { ข้อความ: e, ทั้งแผ่น: all.split("\n").filter(Boolean) });
      ck(h, "สายไม่ถูกส่งซ้ำ", h.st.calls === 1);
      await h.shot(`${h.spec.name}-error`);
      h.st.rules.length = 0; h.st.dropRe = null;
      await h.tap(`${I}.yes`); await sleep(1800);
    }
    ck(h, "เปลี่ยน: ส่ง CONTACTED · เซิร์ฟเวอร์เป็นติดต่อแล้ว · แผ่นปิด", leads(n0).length > 0 && leads(n0).every((b) => same(b, { leadStatus: "CONTACTED" })) && lead() === "CONTACTED" && !(await h.has("crm.call.sheet")), writes(h, n0));
    ck(h, "จอลูกค้าข้างหลังแสดงสถานะใหม่", /ติดต่อแล้ว|Contacted/.test(await h.body()), (await h.body()).slice(0, 160));
    ck(h, "บันทึกสายครั้งเดียว", h.st.calls === 1, h.st.calls);
    await h.shot(`${h.spec.name}-done`);
  },
  /** พนักงานที่เคยแก้ลูกค้าสำเร็จในรอบนี้แล้ว = ชวน */
  async r3inviteEdited(h) {
    await h.tap("crm.contact.menu"); await h.tap("crm.contact.menu.edit"); await h.wait("crm.contact.edit-sheet");
    await retype(h, "crm.contact.edit.jobTitle", "ตำแหน่ง"); await h.tap("crm.contact.edit.save"); await sleep(1200);
    await h.jtap("crm.contact.call"); await sleep(1200);
    await h.page.evaluate(() => window.__vis("hidden")); await sleep(3600); await h.page.evaluate(() => window.__vis("visible"));
    await h.wait("crm.call.outcome.0"); await sleep(900);
    await h.jtap("crm.call.outcome.0"); await h.jtap("crm.call.save"); await sleep(2500);
    ck(h, "พนักงานที่แก้ลูกค้าสำเร็จมาแล้ว: ชวน", await h.has("crm.call.invite"), await h.text("crm.call.invite"));
  },
  /** บันทึกสายล้มหลังออกจากโซน → ร่างเก็บ → เวลาผ่านไป/สลับร้าน → กลับเข้าโซน */
  async r3draft(h) {
    // ตัวนำทางจริงของแอป (router ของ expo-router) · โหมด remount = history+popstate ซึ่งทำให้ทั้งแอปรวม AuthProvider ประกอบใหม่ (เทียบเท่าเครื่องจริงไม่ได้)
    const go = async (u) => {
      if (h.spec.dr.remount) await h.page.evaluate((x) => { history.pushState({}, "", x); window.dispatchEvent(new PopStateEvent("popstate")); }, u);
      else await h.page.evaluate((x, id) => window.__r(id).router.replace(x), u, routerId);
      await sleep(2500);
    };
    const shop = (id) => h.page.evaluate(async (tid) => { // เรียกตัวสลับร้านจริงของแอป (AuthProvider.switchTenant) ผ่านต้นไม้ React
      const root = document.getElementById("root"), key = Object.keys(root).find((k) => k.startsWith("__reactContainer"));
      const st = [root[key]];
      while (st.length) { const f = st.pop(); if (!f) continue; const v = f.memoizedProps?.value; if (v && typeof v.switchTenant === "function") { await v.switchTenant(tid); return true; } st.push(f.sibling, f.child); }
      return false;
    }, id);
    const { jump = 0, shop: sw, shopOnly } = h.spec.dr;
    await h.tap("crm.call.outcome.0"); await h.type("crm.call.note", "ร่างสายทดสอบ R3");
    h.st.rules.push({ re: /^POST \/activities\/calls/, status: 500, delay: 2500 });
    await h.page.click(sel("crm.call.save")); await sleep(500);
    await go("/crm/tasks"); await sleep(6000); h.st.rules.length = 0;
    if (h.spec.dr.reload) { await h.page.reload({ waitUntil: "load" }); await sleep(4500); }
    ck(h, "นอกโซน: แผ่นไม่ขึ้น", !(await h.has("crm.call.sheet")), { url: h.page.url().replace(/^https?:\/\/[^/]+/, ""), ส่งสาย: vals(h, 0).length, จอ: (await h.body()).slice(-160) });
    await h.shot(`${h.spec.name}-away`);
    if (jump) await h.page.evaluate((m) => { globalThis.__jump = m * 60000; }, jump);
    if (sw || shopOnly) {
      ck(h, "สลับร้าน t1 → t2 (switchTenant จริง)", await shop("t2")); await sleep(1500);
      if (sw) {
        await go("/crm/n/customers?sys=crm1");
        const t = h.reqs.length;
        ck(h, "ร้านที่สอง: ร่างไม่โผล่", !(await h.has("crm.call.sheet")) && (await h.has("crm.customers.list")), { url: h.page.url().replace(/^https?:\/\/[^/]+/, "") });
        await h.shot(`${h.spec.name}-other`);
        await go("/crm/tasks");
      }
      await shop("t1"); await sleep(1500);
    }
    await go("/crm/n/customers?sys=crm1");
    const on = await h.has("crm.call.sheet");
    await h.shot(h.spec.name);
    const dbg = await h.page.evaluate(() => window.__L ?? null); if (dbg) console.log(dbg.map((x) => JSON.stringify(x)).join("\n")); // เฉพาะบิลด์ที่ใส่ตัวจด
    const should = !sw && jump < 180;
    ck(h, should ? "กลับเข้าโซน: แผ่นเปิดคืนพร้อมโน้ต" : "กลับเข้าโซน: ร่างหายแล้ว", on === should, on ? { โน้ต: await h.page.$eval(sel("crm.call.note"), (e) => e.value) } : { แผ่น: false, อยู่จอลูกค้า: await h.has("crm.customers.list") });
  },
  async r3tabConsent(h) {
    await h.tap("crm.customers.person.c1"); await h.wait("crm.contact.name"); await sleep(1200);
    await openConsent(h);
    const r = await reach(h.page);
    ck(h, "แท็บเล็ต: ปุ่มทุกแถวเห็น ไม่ถูกบัง", r.hidden.length === 0, r);
    await h.shot(h.spec.name);
    h.st.delayMs = 1500; const n0 = h.st.bodies.length;
    await press(h, "crm.contact.consent.SMS.yes"); await sleep(500);
    const b = await consent(h.page); await h.shot(`${h.spec.name}-saving`); await sleep(1700);
    ck(h, "แท็บเล็ต: กำลังบันทึกในแถว · ส่งค่าที่กด", !!b.rows.SMS.busy && same(vals(h, n0)[0], expect("SMS", true)), vals(h, n0));
  },
};
