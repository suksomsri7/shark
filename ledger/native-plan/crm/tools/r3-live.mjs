// ฉาก R3 กับเซิร์ฟเวอร์จริงบนฐาน QC (ใช้ผ่าน live-crm-c4.mjs): LIVE_TMP=/tmp/crm-c4-r3 LIVE_LOG=live-log-r3.json node … r3-setup,r3-consent,…
//   ข้อมูลทดสอบสร้างด้วยคำสั่งจริง ชื่อขึ้นต้น "C4R3ทดสอบ" · รหัสอยู่ใน <LIVE_TMP>/r3.json
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const sel = (id) => `[data-testid="${id}"]`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const eq = (a, b) => JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());

export default ({ open, direct, created, saveCreated, OUT, TMP, log, route, me }) => {
  const IDS = join(TMP, "r3.json");
  const ids = () => JSON.parse(readFileSync(IDS, "utf8"));
  const start = async (scene, role, o, path, ready) => {
    const x = await open(scene, role, o);
    const { page, S } = x;
    S.keepBody = true; S.checks = [];
    const ck = (what, pass, ev = null) => { S.checks.push({ what, pass: !!pass, ev }); console.log(`   ${pass ? "✓" : "✗"} ${what}${ev === null ? "" : " · " + JSON.stringify(ev).slice(0, 380)}`); };
    await page.goto(route(path), { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
    await page.waitForSelector(sel(ready), { timeout: 40000 }); await sleep(1500);
    const h = {
      ...x, ck,
      wait: (id, t = 25000) => page.waitForSelector(sel(id), { timeout: t }),
      gone: (id, t = 25000) => page.waitForFunction((s) => !document.querySelector(s), { timeout: t }, sel(id)),
      has: async (id) => !!(await page.$(sel(id))),
      text: (id) => page.evaluate((s) => document.querySelector(s)?.innerText ?? null, sel(id)),
      tap: async (id) => { await page.waitForSelector(sel(id), { timeout: 25000 }); await page.click(sel(id)); await sleep(700); },
      type: async (id, v) => { await page.waitForSelector(sel(id)); await page.click(sel(id), { clickCount: 3 }); await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.type(sel(id), v); await sleep(300); },
      off: (id) => page.$eval(sel(id), (e) => e.getAttribute("aria-disabled") === "true" || e.disabled === true),
      press: async (id) => { const p = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; if (e.getBoundingClientRect().bottom > innerHeight - 8 || e.getBoundingClientRect().top < 260) e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return b && [b.x + b.width / 2, b.y + b.height / 2]; }, sel(id)); if (p) await page.mouse.click(...p); },
      shot: async (n) => { await sleep(350); await page.screenshot({ path: join(OUT, `r3-live-${n}.png`) }); },
      writes: (from) => S.reqs.slice(from).filter((r) => r.m !== "GET").map((r) => ({ r: `${r.m} ${r.p.replace(/^v1\/crm/, "").replace(/[a-z0-9]{20,}/g, "<id>")}`, st: r.status, ...(r.code ? { code: r.code } : {}), body: r.raw })),
      settle: async (from, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms && !S.reqs.slice(from).some((r) => r.m !== "GET")) await sleep(150); await sleep(900); }, // รอคำขอเขียนตอบจริง
      end: () => page.close(),
    };
    return h;
  };
  const c360 = async (id, role = "owner") => (await direct(role, "GET", `/contacts/${id}`)).body?.data;
  const consentOf = async (id) => { const c = (await c360(id)).consent; return { marketing: c.optOut ? "no" : "yes", tracking: c.trackingOptOut ? "no" : "yes", ...Object.fromEntries(c.channels.map((x) => [x.channel, x.granted === true ? "yes" : x.granted === false ? "no" : "?"])) }; };
  const idOf = (row) => (row === "marketing" || row === "tracking" ? `crm.contact.${row}` : `crm.contact.consent.${row}`);
  const expect = (row, yes) => (row === "marketing" || row === "tracking" ? { optOut: !yes, source: "STAFF" } : { channel: row, granted: yes });
  const rows = (page) => page.evaluate(() => {
    const out = {}; const fill = (e) => getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)";
    for (const y of document.querySelectorAll('[data-testid$=".yes"]')) { const id = y.getAttribute("data-testid").slice(0, -4); if (!/^crm\.contact\.(marketing|tracking|consent\.\w+)$/.test(id)) continue; const n = document.querySelector(`[data-testid="${id}.no"]`), row = document.querySelector(`[data-testid="${id}"]`); out[id.split(".").pop()] = { on: fill(y) === fill(n) ? "?" : fill(y) ? "yes" : "no", state: document.querySelector(`[data-testid="${id}-state"]`)?.innerText ?? null, busy: !!row.querySelector('[data-testid="crm.contact.consent.busy"]'), y: Math.round(row.getBoundingClientRect().y), bottom: Math.round(row.getBoundingClientRect().bottom) }; }
    return out;
  });
  const sheet = async (h, item, s, p = "crm.contact") => { await h.tap(`${p}.menu`); await h.tap(`${p}.menu.${item}`); await h.wait(`${p}.${s}`); };
  const consentSheet = async (h) => { await sheet(h, "consent", "consent-sheet"); await h.gone("crm.contact.consent.checking"); await sleep(500); };
  const callForm = async (h) => { await h.wait("crm.call.outcome.0", 40000); await sleep(600); await h.tap("crm.call.outcome.0"); await h.type("crm.call.note", "C4R3ทดสอบ โน้ตสาย"); };
  const lead = async (id) => (await c360(id)).contact.leadStatus;

  const invite = (name, { who = "owner", key = "a", o = {}, what }) => async () => {
    const id = ids()[key];
    const before = await lead(id);
    const h = await start(name, who, o, `/crm/n/c/${id}?demoCall=1`, "crm.call.sheet");
    await callForm(h);
    const n0 = h.S.reqs.length;
    if (what === "unsure") h.rules.push({ re: /^POST \/activities\/calls/, drop: true });
    await h.tap("crm.call.save");
    if (["other", "unsure", "staff"].includes(what)) {
      await h.settle(n0); await sleep(3500);
      h.ck(`สถานะก่อน=${before} · ไม่ชวน`, !(await h.has("crm.call.invite")));
      if (what === "unsure") h.ck("ไม่รู้ผล: แผ่นยังอยู่ + ข้อความ", await h.has("crm.call.sheet"), await h.text("crm.call.error"));
      else h.ck("บันทึกสำเร็จ แผ่นปิด", !(await h.has("crm.call.sheet")));
      const w = h.writes(n0);
      h.ck("ไม่มีคำขอเปลี่ยนสถานะ · สถานะบนเซิร์ฟเวอร์เท่าเดิม", !w.some((x) => /lead-status/.test(x.r)) && (await lead(id)) === before, w);
      await h.shot(name.slice(3));
      if (what === "unsure") { // เน็ตกลับ กดบันทึกซ้ำ = รหัสเดิม แถวเดียว แล้วจึงชวน
        h.rules.length = 0; await h.tap("crm.call.save"); await sleep(4000);
        const calls = (await direct("owner", "GET", `/activities?contactId=${id}&take=50`)).body.data.items.filter((a) => a.type === "CALL");
        h.ck("กดบันทึกซ้ำหลังเน็ตกลับ: สายบนเซิร์ฟเวอร์แถวเดียว · แล้วชวน", calls.length === 1 && (await h.has("crm.call.invite")), { สาย: calls.length });
      }
      return h.end();
    }
    await h.wait("crm.call.invite.yes"); await sleep(900);
    h.ck("เห็นคำชวน · สถานะยังไม่เปลี่ยนเอง", (await lead(id)) === "NEW", (await h.text("crm.call.invite")).split("\n").filter(Boolean));
    await h.shot(name.slice(3));
    const n1 = h.S.reqs.length;
    if (what === "no") {
      await h.tap("crm.call.invite.no"); await sleep(2500);
      h.ck("ไม่ใช่ตอนนี้: แผ่นปิด · ไม่มีคำขอเขียน · เซิร์ฟเวอร์ยัง NEW", !(await h.has("crm.call.sheet")) && h.writes(n1).length === 0 && (await lead(id)) === "NEW", h.writes(n1));
      return h.end();
    }
    if (what === "fail") {
      h.rules.push({ re: /lead-status/, status: 422 });
      await h.tap("crm.call.invite.yes"); await h.wait("crm.call.invite.error"); await sleep(500);
      const all = await h.text("crm.call.invite");
      h.ck("(แทรก 422) ข้อความใต้หัว “บันทึกสายแล้ว” แผ่นยังอยู่ · เซิร์ฟเวอร์ยัง NEW", /บันทึกสายแล้ว/.test(all) && (await lead(id)) === "NEW", all.split("\n").filter(Boolean));
      await h.shot(`${name.slice(3)}-error`);
      h.rules.length = 0;
    }
    const n2 = h.S.reqs.length;
    await h.tap("crm.call.invite.yes"); await h.gone("crm.call.sheet"); await sleep(1500);
    h.ck("เปลี่ยน: คำขอเดียว CONTACTED 200 · เซิร์ฟเวอร์ = CONTACTED", h.writes(n2).length === 1 && eq(h.writes(n2)[0].body, { leadStatus: "CONTACTED" }) && h.writes(n2)[0].st === 200 && (await lead(id)) === "CONTACTED", h.writes(n2));
    await h.shot(`${name.slice(3)}-done`);
    await h.end();
  };

  return {
    async "r3-setup"() {
      const S = (log.scenes["r3-setup"] = { reqs: [], console: [], pageErrors: [], steps: [], checks: [] });
      const o = existsSync(IDS) ? ids() : {};
      const ph = () => "089" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0");
      for (const [k, last, owner] of [["a", "ชวน ก", "owner"], ["b", "ชวน ข", "owner"], ["c", "ชวน ค", "owner"], ["d", "ยินยอม", "owner"], ["e", "แก้ไข", "owner"], ["f", "ผูกสมาชิก", "owner"], ["g", "ชวน ง", "owner"], ["i", "ชวน จ", "owner"], ["j", "ชวน ฉ", "owner"], ["k", "ชวน ช", "owner"], ["s", "พนักงาน", "thana"]]) {
        if (o[k]) continue;
        const r = await direct("owner", "POST", "/contacts", { firstName: "C4R3ทดสอบ", lastName: last, phone: ph(), jobTitle: "ผู้จัดการ", ownerUserId: me(owner) });
        if (r.status !== 200 || !r.body.data.created) { console.log("สร้างไม่ได้", k, r.status, r.body?.error?.code); continue; }
        o[k] = r.body.data.contactId; created.contacts.push(o[k]); saveCreated(); writeFileSync(IDS, JSON.stringify(o));
      }
      if (!o.co) { const r = await direct("owner", "POST", "/companies", { name: "C4R3ทดสอบ บริษัท", industry: "บริษัททัวร์", phone: "076123456" }); if (r.status === 200) { o.co = r.body.data.companyId; created.companies.push(o.co); saveCreated(); writeFileSync(IDS, JSON.stringify(o)); } else console.log("company", r.status, r.body?.error); }
      const q = await direct("owner", "PUT", `/contacts/${o.c}/lead-status`, { leadStatus: "QUALIFIED" });
      S.checks.push({ what: "สร้างข้อมูลทดสอบ", pass: Object.keys(o).length === 12 && q.status === 200, ev: Object.keys(o).length });
      console.log("   สร้างแล้ว", Object.keys(o).length, "· สถานะ", await lead(o.a), await lead(o.c));
    },
    async "r3-consent"() {
      const id = ids().d;
      const h = await start("r3-consent", "owner", {}, `/crm/n/c/${id}`, "crm.contact.name");
      h.rules.push({ re: new RegExp(`^GET /contacts/${id}`), wait: true });
      await sheet(h, "consent", "consent-sheet"); await sleep(900);
      const n0 = h.S.reqs.length, btn = ["marketing", "tracking", "EMAIL", "LINE", "SMS"].flatMap((r) => [`${idOf(r)}.yes`, `${idOf(r)}.no`]);
      const off = []; for (const b of btn) if (await h.has(b)) off.push(await h.off(b));
      for (const b of btn) if (await h.has(b)) await h.press(b);
      await sleep(600);
      h.ck("ระหว่างโหลด: ข้อความ · ทุกปุ่มปิด · กดแล้วไม่ส่ง", (await h.has("crm.contact.consent.checking")) && off.length >= 4 && off.every(Boolean) && h.writes(n0).length === 0, { ปุ่ม: off.length });
      await h.shot("consent-checking");
      h.rules.length = 0; h.release(); await h.gone("crm.contact.consent.checking"); await sleep(500);
      const s0 = await rows(h.page), v0 = await consentOf(id);
      h.ck("เปิดเสร็จ: จอ = เซิร์ฟเวอร์", Object.keys(s0).every((k) => s0[k].on === v0[k]), { จอ: Object.fromEntries(Object.entries(s0).map(([k, r]) => [k, r.on])), เซิร์ฟเวอร์: v0, คำ: s0.marketing.state });
      await h.shot("consent-open");
      const table = []; let busyIn = 0, n = 0;
      for (const row of Object.keys(s0)) {
        const cur = (await rows(h.page))[row].on;
        for (const v of cur === "yes" ? ["no", "yes"] : ["yes", "no"]) {
          const at = h.S.reqs.length; await h.press(`${idOf(row)}.${v}`); await sleep(60);
          const r1 = await rows(h.page); n++; if (r1[row].busy && Object.values(r1).filter((x) => x.busy).length === 1) busyIn++;
          if (row === "LINE" && v === "yes") await h.page.screenshot({ path: join(OUT, "r3-live-consent-saving.png") });
          await h.settle(at);
          const w = h.writes(at), scr = (await rows(h.page))[row].on, srv = (await consentOf(id))[row];
          table.push({ แถว: row, กด: v, ส่ง: w.map((x) => x.body), สถานะ: w.map((x) => x.st), จอ: scr, เซิร์ฟเวอร์: srv, ตรง: w.length === 1 && eq(w[0].body, expect(row, v === "yes")) && scr === v && srv === v });
        }
      }
      h.ck("ทุกแถวสองทิศ: ส่ง = กด = จอ = เซิร์ฟเวอร์จริง", table.length === Object.keys(s0).length * 2 && table.every((x) => x.ตรง), table);
      h.ck("“กำลังบันทึก” อยู่ในแถวที่กด", busyIn === n, `${busyIn}/${n}`);
      // คำตอบหาย (เซิร์ฟเวอร์จริงบันทึกแล้ว) → กดซ้ำ
      for (const row of ["LINE", "marketing"]) {
        const v = (await rows(h.page))[row].on === "yes" ? "no" : "yes"; // ด้านตรงข้ามของค่าปัจจุบัน
        const at = h.S.reqs.length;
        h.rules.push({ re: /^PUT \/contacts/, drop: true }, { re: new RegExp(`^GET /contacts/${id}`), wait: true });
        await h.press(`${idOf(row)}.${v}`); await sleep(5000);
        const err = await h.text("crm.contact.consent.error"), scr = (await rows(h.page))[row].on;
        if (row === "LINE") await h.shot("consent-lost");
        h.rules.splice(0, 1);
        await h.press(`${idOf(row)}.${v}`); await sleep(3500);
        const w = h.writes(at);
        h.ck(`คำตอบหาย ${row}.${v} แล้วกดซ้ำ: ทุกคำขอเป็นค่าที่กด`, w.length >= 2 && w.every((x) => eq(x.body, expect(row, v === "yes"))) && (await consentOf(id))[row] === v, { คำขอ: w, จอระหว่างไม่รู้: scr, ข้อความ: err, เซิร์ฟเวอร์: (await consentOf(id))[row] });
        h.rules.length = 0; h.release(); await sleep(2500);
        h.ck(`จบ ${row}: จอ = เซิร์ฟเวอร์ · ข้อความหาย`, (await rows(h.page))[row].on === v && !(await h.has("crm.contact.consent.error")));
      }
      await h.shot("consent-end");
      await h.end();
    },
    async "r3-consent-looks"() {
      const id = ids().d;
      for (const [n, o] of [["dark", { dark: true }], ["en", { lang: "en" }], ["tablet", { size: { width: 1024, height: 768, deviceScaleFactor: 1.5 } }]]) {
        const h = await start(`r3-consent-${n}`, "owner", o, `/crm/n/c/${id}`, "crm.contact.name");
        await consentSheet(h); const r = await rows(h.page), v = await consentOf(id);
        h.ck(`${n}: จอ = เซิร์ฟเวอร์`, Object.keys(r).every((k) => r[k].on === v[k]), Object.values(r).map((x) => x.state));
        await h.shot(`consent-${n}`); await h.end();
      }
    },
    async "r3-consent-member"() {
      const id = ids().f;
      const h = await start("r3-consent-member", "owner", { size: { width: 360, height: 740, deviceScaleFactor: 2 } }, `/crm/n/c/${id}`, "crm.contact.name");
      await consentSheet(h);
      const r = await rows(h.page), hint = await h.text("crm.contact.consent.hint"), linked = (await c360(id)).consent.memberLinked;
      h.ck("ผูกสมาชิกจริง · 360×740: เห็นสามช่องทางแรกโดยไม่เลื่อน", linked && Object.values(r).filter((x) => x.bottom <= 740).length >= 5, { คำอธิบาย: hint, แถว: Object.fromEntries(Object.entries(r).map(([k, x]) => [k, [x.y, x.bottom, x.on]])) });
      await h.shot("consent-member-360");
      await h.page.mouse.move(180, 600); for (let i = 0; i < 6; i++) { await h.page.mouse.wheel({ deltaY: 200 }); await sleep(150); }
      const e = await h.page.evaluate(() => { const l = document.querySelector('[data-testid="crm.contact.consent.list"]'); const ys = [...l.querySelectorAll('[data-testid$=".yes"],[data-testid$=".no"]')].filter((x) => x.getBoundingClientRect().top >= l.getBoundingClientRect().top).map((x) => { const b = x.getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.bottom - 3); return { id: x.getAttribute("data-testid").split(".").slice(-2).join("."), bottom: Math.round(b.bottom), hit: !!t && (x.contains(t) || (x.getAttribute("aria-disabled") === "true" && t.contains(x) && l.contains(t))) }; }); return { scroll: [Math.round(l.scrollTop), l.clientHeight, l.scrollHeight], last: ys.slice(-2), blocked: ys.filter((x) => !x.hit) }; });
      h.ck("ผูกสมาชิก 360×740: เลื่อนถึงสุดแล้วแถวสุดท้ายพ้นขอบ ไม่ถูกบัง", e.blocked.length === 0 && e.last.every((x) => x.bottom <= 740) && Math.abs(e.scroll[0] + e.scroll[1] - e.scroll[2]) <= 1, e);
      await h.shot("consent-member-360-scrolled");
      for (const [row, v] of [["LINE", "yes"], ["marketing", "no"], ["marketing", "yes"]]) {
        const at = h.S.reqs.length; await h.press(`${idOf(row)}.${v}`); await h.settle(at); await sleep(1500);
        const w = h.writes(at), s = await rows(h.page), srv = await consentOf(id);
        h.ck(`ผูกสมาชิก กด ${row}.${v}: ส่งค่าที่กด · จอทั้งแผ่น = เซิร์ฟเวอร์`, w.length === 1 && eq(w[0].body, expect(row, v === "yes")) && Object.keys(s).every((k) => s[k].on === srv[k]), { ส่ง: w, จอ: Object.fromEntries(Object.entries(s).map(([k, x]) => [k, x.on])), เซิร์ฟเวอร์: srv, ข้อความ: await h.text("crm.contact.consent.error") });
      }
      await h.shot("consent-member-360-end"); await h.end();
    },
    async "r3-edit"() {
      for (const [p, path, id, f, a, b, ready] of [["crm.contact", "contacts", ids().e, "jobTitle", "ผู้จัดการ", "หัวหน้าทีม", "crm.contact.name"], ["crm.company", "companies", ids().co, "industry", "บริษัททัวร์", "ท่องเที่ยว", "crm.company.name"]]) {
        const h = await start(`r3-edit-${path}`, "owner", {}, `/crm/n/${path === "contacts" ? "c" : "co"}/${id}`, ready);
        const srv = async () => { const d = (await direct("owner", "GET", `/${path}/${id}`)).body.data; return (d.contact ?? d.company)[f]; };
        h.ck("ค่าตั้งต้นบนเซิร์ฟเวอร์", (await srv()) === a, await srv());
        await sheet(h, "edit", "edit-sheet", p); await sleep(500);
        const at = h.S.reqs.length;
        h.rules.push({ re: new RegExp(`^PATCH /${path}`), drop: true });
        await h.type(`${p}.edit.${f}`, b); await h.tap(`${p}.edit.save`); await sleep(5000);
        h.ck("คำตอบหาย: ส่งช่องเดียว · เซิร์ฟเวอร์จริงบันทึกแล้ว · แผ่นบอกไม่รู้ผล", h.writes(at).every((x) => eq(x.body, { [f]: b })) && (await srv()) === b && !!(await h.text(`${p}.edit.error`)), { คำขอ: h.writes(at), ข้อความ: await h.text(`${p}.edit.error`) });
        await h.shot(`edit-${path}-lost`);
        h.rules.length = 0; const at2 = h.S.reqs.length;
        await h.type(`${p}.edit.${f}`, a); await h.tap(`${p}.edit.save`); await h.settle(at2); await sleep(1200);
        h.ck("พิมพ์ค่าเดิมกลับ บันทึก: ส่งช่องนั้นช่องเดียว · เซิร์ฟเวอร์กลับเป็นค่าเดิม · แผ่นปิด", h.writes(at2).length === 1 && eq(h.writes(at2)[0].body, { [f]: a }) && (await srv()) === a && !(await h.has(`${p}.edit-sheet`)), h.writes(at2));
        await h.end();
      }
    },
    async "r3-status"() {
      const id = ids().e;
      const h = await start("r3-status", "owner", {}, `/crm/n/c/${id}`, "crm.contact.name");
      const P = "crm.contact.status", on = () => h.page.evaluate((p) => [...document.querySelectorAll(`[data-testid^="${p}."]`)].filter((e) => /^[A-Z]+$/.test(e.getAttribute("data-testid").slice(p.length + 1)) && e.children.length > 1).map((e) => e.getAttribute("data-testid").slice(p.length + 1)), P);
      const was = await lead(id);
      await direct("owner", "PUT", `/contacts/${id}/lead-status`, { leadStatus: was === "QUALIFIED" ? "CONTACTED" : "QUALIFIED" });
      const now = await lead(id);
      h.rules.push({ re: new RegExp(`^GET /contacts/${id}`), wait: true });
      await sheet(h, "status", "status-sheet"); await sleep(800);
      const a = await on(), allOff = await h.off(`${P}.NEW`) && await h.off(`${P}.CONTACTED`);
      h.ck("เปิดแผ่น: กำลังตรวจ ปุ่มปิด", (await h.has(`${P}.checking`)) && allOff, { จอถืออยู่: a, เซิร์ฟเวอร์: now });
      await h.shot("status-checking");
      h.rules.length = 0; h.release(); await h.gone(`${P}.checking`); await sleep(500);
      h.ck("โหลดเสร็จ: ตัวเลือก = ค่าจริงบนเซิร์ฟเวอร์ (คนอื่นเปลี่ยนระหว่างจอค้าง)", (await on())[0] === now && a[0] === was, { ก่อน: a, หลัง: await on() });
      await h.shot("status-fresh"); await h.end();
    },
    async "r3-archive"() {
      for (const [p, path, id, ready] of [["crm.contact", "contacts", ids().e, "crm.contact.name"], ["crm.company", "companies", ids().co, "crm.company.name"]]) {
        const h = await start(`r3-archive-${path}`, "owner", {}, `/crm/n/${path === "contacts" ? "c" : "co"}/${id}`, ready);
        const S = `${p}.archive`, arch = async () => { const d = (await direct("owner", "GET", `/${path}/${id}`)).body.data; return !!(d.contact ?? d.company).archivedAt; };
        for (const item of ["archive", "restore"]) {
          h.rules.push({ re: new RegExp(`^GET /${path}/${id}`), wait: true });
          await sheet(h, item, "archive-sheet", p); await h.type(`${S}.reason`, "C4R3ทดสอบ เหตุผล");
          const locked = (await h.has(`${S}.checking`)) && (await h.off(`${S}.save`));
          h.rules.length = 0; h.release(); await h.gone(`${S}.checking`); await sleep(400);
          h.ck(`${item}: ปุ่มปิดจนรู้ค่าล่าสุด แล้วเปิด`, locked && !(await h.off(`${S}.save`)));
          await h.shot(`${item}-${path}`);
          const at = h.S.reqs.length; await h.tap(`${S}.save`); await h.settle(at); await sleep(1200);
          h.ck(`${item}: เซิร์ฟเวอร์เปลี่ยน แผ่นปิด`, (await arch()) === (item === "archive") && !(await h.has(`${p}.archive-sheet`)) && (await h.has(`${p}.archived`)) === (item === "archive"), h.writes(at));
        }
        await direct("owner", "POST", `/${path}/${id}/archive`, { confirm: true, reason: "C4R3ทดสอบ คนอื่นเก็บ" });
        const at = h.S.reqs.length; await sheet(h, "archive", "archive-sheet", p).catch(() => {}); await sleep(3000);
        h.ck("คนอื่นเก็บไปแล้ว: เปิดแผ่น = จอแสดงค่าจริง แผ่นปิดเอง ไม่ส่งซ้ำ", (await arch()) && (await h.has(`${p}.archived`)) && !(await h.has(`${p}.archive-sheet`)) && h.writes(at).length === 0);
        await h.shot(`already-${path}`);
        await direct("owner", "POST", `/${path}/${id}/restore`, { confirm: true, reason: "C4R3ทดสอบ คืนค่า" });
        await h.end();
      }
    },
    "r3-invite-yes": invite("r3-invite-yes", { key: "a", what: "yes" }),
    "r3-invite-no": invite("r3-invite-no", { key: "b", what: "no", o: { dark: true } }),
    "r3-invite-other": invite("r3-invite-other", { key: "c", what: "other" }),
    "r3-invite-unsure": invite("r3-invite-unsure", { key: "g", what: "unsure" }),
    "r3-invite-fail": invite("r3-invite-fail", { key: "i", what: "fail" }),
    "r3-invite-en": invite("r3-invite-en", { key: "j", what: "yes", o: { lang: "en" } }),
    "r3-invite-tablet": invite("r3-invite-tablet", { key: "k", what: "yes", o: { size: { width: 1024, height: 768, deviceScaleFactor: 1.5 } } }),
    "r3-invite-staff": invite("r3-invite-staff", { who: "thana", key: "s", what: "staff" }),
  };
};
