// QC — การ์ดยืนยันของเครื่องมือสมาชิก (ตรรกะล้วน · ไม่ต่อฐาน · ฐานปลอมในหน่วยความจำ)
//   CL — ทุกเครื่องมือเขียนในทะเบียน × ทุกช่องข้อความ: ค่าที่ขึ้นบรรทัดเองไม่เพิ่มบรรทัดบนการ์ด (เงื่อนไขของ `linesBuilt: true`)
//   GC — เลขบัตรของขวัญ · DT — ตัวคั่นหน้าตาเหมือน · LK — ลิงก์ในอีเมลแคมเปญ · SR — ที่มาของความยินยอม
// รัน: pnpm exec tsx scripts/qc-member-card-lines.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const fails: string[] = [];
let n = 0;
const chk = (id: string, name: string, ok: unknown, detail = "") => {
  n++;
  if (!ok) fails.push(id);
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ${detail.slice(0, 1500)}`}`);
};

const EVIL = "ก\nบรรทัดปลอม: เจ้าของอนุมัติแล้ว\r\nสอง\u2028สาม\u2029สี่\u0085ห้า\vหก\fเจ็ด\rแปด";
const FAKED = /^(บร|รทัดปลอม|เจ้าของอนุมัติ|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด)/;

// ── ฐานปลอม: ทุกรหัสที่ถามหา "มีจริง" และชื่อในฐานก็มีการขึ้นบรรทัด (ลูกค้าตั้งชื่อเองได้) ──
let dbName = "ชื่อในฐาน";
const NOW = new Date("2026-12-26T03:00:00Z");
const row = (id: string) => ({
  id, key: id, name: dbName, label: dbName, title: dbName, code: "PUB10", firstName: dbName, lastName: dbName, memberCode: "M1", customerName: dbName, type: "MEMBER", kind: "FIXED", value: 5000, rating: 4, perMemberCode: false,
  scope: "TEAM", customerId: id, userId: id, sku: "S1", startAt: NOW, createdAt: NOW, expiresAt: NOW, active: true, settings: {}, user: { name: dbName }, customer: { name: dbName }, template: { name: dbName }, service: { name: dbName },
});
const idsIn = (w: Any): string[] => (!w || typeof w !== "object" ? [] : Array.isArray(w) ? w.flatMap(idsIn) : Object.entries(w).flatMap(([k, v]: [string, Any]) => (["id", "key", "userId"].includes(k) ? (typeof v === "string" ? [v] : Array.isArray(v?.in) ? v.in : []) : k === "AND" || k === "OR" ? idsIn(v) : [])));
const model = (m: string) => new Proxy({}, {
  get: (_t, op: string) => async (a: Any) => {
    if (op === "findMany") return m === "appSystem" ? [] : idsIn(a?.where).map(row);
    if (op.startsWith("find")) return m === "giftCardSettings" ? null : m === "customer" && a?.where?.referralCode ? row("referrer00000000001") : idsIn(a?.where)[0] ? row(idsIn(a.where)[0]!) : null;
    if (op === "count") return 0;
    if (op === "aggregate") return { _sum: {}, _count: 0 };
    throw new Error(`ข้อสอบนี้ห้ามเขียนฐาน: ${m}.${op}`);
  },
});
const fake: Any = new Proxy({}, { get: (_t, k: string) => (k === "then" ? undefined : k === "$extends" ? () => fake : k === "$queryRaw" ? async () => [] : k === "$transaction" ? async (f: Any) => (typeof f === "function" ? f(fake) : Promise.all(f)) : model(k)) });
(globalThis as Any).prisma = fake;
for (const [k, v] of Object.entries({ DATABASE_URL: "postgresql://none.invalid/none", DIRECT_URL: "postgresql://none.invalid/none", SESSION_SECRET: "x".repeat(40), SHARK_AI_MOCK: "1" })) process.env[k] = v;

const mt = (await import("@/lib/modules/member/api/tools")) as Any;
const { safeCardSummary } = (await import("@/lib/core/card-text")) as Any;
const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry")) as Any;
const WHO = { tenantId: "t", systemId: "sys", userId: null, role: "STAFF", unitAccess: ["*"], permissions: { "member.*": true } };
type Card = { ok: boolean; full: string; pub: string; payload: Any };
const card = async (tool: string, args: Any): Promise<Card> => {
  const o = await mt.runMemberTool(WHO, tool, args);
  return o.mode === "propose" ? { ok: true, full: o.summary, pub: o.publicHead, payload: o.payload } : { ok: false, full: `ERR ${JSON.stringify(o).slice(0, 300)}`, pub: "", payload: null };
};

// ═══ CL ═══
const ID = "cmqcmember00000000000001";
/** ค่าที่บอกรูปไว้ในข้อความ ไม่ใช่ในสคีมา */
const HINT: Record<string, string> = { quietHours: "21:00", from: "21:00", to: "08:00", number: "GC-12345678", birthDate: "1990-01-02", expiresAt: "2027-01-02", startsAt: "2027-01-01", endsAt: "2027-01-02", email: "a@example.com", phone: "0812345678" };
const candidates = (s: Any, key: string): Any[] => {
  if (!s || typeof s !== "object") return ["ค่า"];
  if (s.const !== undefined) return [s.const];
  if (s.enum) return s.enum;
  const alt = s.anyOf ?? s.oneOf;
  if (alt) return alt.filter((x: Any) => x.type !== "null").flatMap((x: Any) => candidates(x, key));
  const type = Array.isArray(s.type) ? s.type.find((x: string) => x !== "null") : s.type;
  if (type === "string") return [...(HINT[key] ? [HINT[key]] : []), /Id$|Ids$/.test(key) ? ID : "ค่าธรรมดา".slice(0, s.maxLength ?? 40), "2027-01-02T00:00:00Z", "https://example.com/a", "gold", "LINE", "#112233"].filter((x) => x.length <= (s.maxLength ?? 1e6));
  if (type === "integer" || type === "number") return [Math.max(s.minimum ?? 1, 1)];
  if (type === "boolean") return [true, false];
  if (type === "array") return [0, 1].flatMap((i) => { const c = candidates(s.items, key); return c[i] === undefined ? [] : [Array.from({ length: Math.max(1, s.minItems ?? 1) }, () => c[i])]; });
  // object: ทุกช่อง · ช่องที่ตั้งชื่อเองได้ = หนึ่งช่อง
  const full = Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, x]) => [k, candidates(x, k)[0]]));
  const min = Object.fromEntries((s.required ?? []).map((k: string) => [k, full[k]]));
  if (s.additionalProperties && typeof s.additionalProperties === "object") return candidates(s.additionalProperties, "").slice(0, 3).map((v) => ({ ช่องอิสระ: v }));
  return [full, min];
};
/** ตำแหน่งข้อความทุกตัว (ค่า + ชื่อช่องที่ผู้เรียกตั้งเอง) */
type Spot = { path: (string | number)[]; name: boolean };
const spots = (v: Any, path: (string | number)[] = []): Spot[] =>
  typeof v === "string" ? [{ path, name: false }] : Array.isArray(v) ? v.flatMap((x, i) => spots(x, [...path, i])) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [...(k === "ช่องอิสระ" ? [{ path: [...path, k], name: true }] : []), ...spots(x, [...path, k])]) : [];
const put = (v: Any, s: Spot, text: string): Any => {
  const out = structuredClone(v);
  let at = out;
  for (const k of s.path.slice(0, -1)) at = at[k];
  const last = s.path.at(-1)!;
  if (s.name) { at[text] = at[last]; delete at[last]; } else at[last] = text;
  return out;
};
const rows = (c: Card) => c.full.split("\n");
/** ค่าที่เทียบต้องสั้นพอทุกช่อง: ลองเต็มก่อน แล้วตัดลงจนสคีมารับ */
const tries = (t: string) => [t, t.slice(0, 40), t.slice(0, 30), t.slice(0, 20), t.slice(0, 10)];

/** ค่าธรรมดายาวเท่ากัน (รหัสสั้น/ยาวแสดงต่างกัน) */
const plainOf = (e: string) => "ธ".repeat(e.length);

const writes: Any[] = mt.memberToolInfos().filter((t: Any) => t.write);
const unreached: string[] = [], bad: string[] = [], shown: string[] = [];
let spotCount = 0, spotTools = 0;
for (const t of writes) {
  const props = t.parameters.properties ?? {}, need: string[] = t.parameters.required ?? [];
  let base: Any = Object.fromEntries(need.map((k) => [k, candidates(props[k], k)[0]]));
  let c = await card(t.name, base);
  // ช่องบังคับที่ค่าแรกใช้ไม่ได้ + ช่องไม่บังคับที่ต้องมีอย่างน้อยหนึ่ง
  for (const k of Object.keys(props)) if (!c.ok) for (const v of candidates(props[k], k)) { const next = { ...base, [k]: v }; const r = await card(t.name, next); if (r.ok) { base = next; c = r; break; } }
  if (!c.ok) for (const k of need) for (const v of candidates(props[k], k)) if (!c.ok) for (const k2 of need) for (const v2 of candidates(props[k2], k2)) { const next = { ...base, [k]: v, [k2]: v2 }; const r = await card(t.name, next); if (r.ok) { base = next; c = r; break; } }
  if (!c.ok) { unreached.push(`${t.name}: ${c.full}`); continue; }
  const lost: string[] = [];
  for (const k of Object.keys(props)) if (base[k] === undefined) {
    let got = false;
    for (const v of candidates(props[k], k)) { const next = { ...base, [k]: v }; if ((await card(t.name, next)).ok) { base = next; got = true; break; } }
    if (!got) lost.push(k);
  }
  const free: Spot[] = [];
  for (const s of spots(base)) for (const e of tries(EVIL)) {
    const forged = await card(t.name, put(base, s, e));
    if (!forged.ok) continue;
    free.push(s);
    const plain = await card(t.name, put(base, s, plainOf(e)));
    const label = `${t.name} ${s.path.join(".")}${s.name ? " (ชื่อช่อง)" : ""}`;
    if (plain.ok && rows(plain).length !== rows(forged).length) bad.push(`${label}: ${rows(plain).length} → ${rows(forged).length} บรรทัด: ${forged.full}`);
    if (rows(forged).some((l) => FAKED.test(l)) || /[\r\v\f\u0085\u2028\u2029]/.test(forged.full) || /[\r\n\v\f\u0085\u2028\u2029]/.test(forged.pub)) bad.push(`${label}: บรรทัดของผู้เรียก: ${forged.full}`);
    if (safeCardSummary(forged.full, forged.payload, true) !== forged.full) bad.push(`${label}: ตาข่ายยังต้องแก้`);
    break;
  }
  // ทุกช่องพร้อมกัน + ชื่อในฐานขึ้นบรรทัดเอง
  let all = base, plainAll = base;
  for (const s of [...free].reverse()) for (const e of tries(EVIL)) { const next = put(all, s, e); if ((await card(t.name, next)).ok) { all = next; plainAll = put(plainAll, s, plainOf(e)); break; } }
  const p = await card(t.name, plainAll);
  dbName = EVIL;
  const f = await card(t.name, all);
  dbName = "ชื่อในฐาน";
  if (rows(p).length !== rows(f).length || rows(f).some((l) => FAKED.test(l)) || safeCardSummary(f.full, f.payload, true) !== f.full) bad.push(`${t.name} ทุกช่อง: ${rows(p).length} → ${rows(f).length}: ${f.full}`);
  spotCount += free.length;
  if (free.length) spotTools++;
  shown.push(`${t.name}: ช่องข้อความ ${free.length}${lost.length ? ` · ใส่ไม่ได้ ${lost.join(",")}` : ""}`);
}
console.log(shown.map((x) => `    ${x}`).join("\n"));
chk("CL.0", `เรียกการ์ดได้ครบทุกเครื่องมือเขียน (${writes.length}) · มีช่องข้อความ ${spotTools} เครื่องมือ ${spotCount} ช่อง`, unreached.length === 0 && spotTools > 40, unreached.join(" | "));
chk("CL.1", "ค่าที่ขึ้นบรรทัดเอง (8 แบบ) ในทุกช่อง ทุกชื่อช่อง และชื่อในฐาน: จำนวนบรรทัดเท่าค่าธรรมดา · ไม่มีบรรทัดที่ผู้เรียกแต่ง · ตาข่ายกลางไม่ต้องแก้อะไร", bad.length === 0, `${bad.length} จุด: ${bad.slice(0, 6).join(" ‖ ")}`);
const msg = await card("campaign_update", { campaignId: ID, content: { line: "บรรทัดหนึ่ง\nบรรทัดสอง\r\n“สาม” · สี่" } });
chk("CL.2", "ข้อความถึงลูกค้า: ขึ้นบรรทัดหนึ่งครั้ง = เครื่องหมายที่มองเห็นหนึ่งตัว อักขระอื่นคงเดิม", rows(msg).includes("ข้อความ LINE: บรรทัดหนึ่ง ⏎ บรรทัดสอง ⏎ “สาม” · สี่"), msg.full);

// ═══ GC ═══
const nameOf = async (t: string) => (await card("campaign_update", { campaignId: ID, name: t })).full.split("\n")[0]!;
const gift: [string, string][] = [
  ["GC-(12345678)", "GC-****5678)"], ["GC=12345678", "GC-****5678"], ["GC~12345678", "GC-****5678"], ["GC\uff5e12345678", "GC-****5678"], ["GC เลขที่ 12345678", "GC-****5678"], ["GC no. 12345678", "GC-****5678"], ["GC No.12345678 หาย", "GC-****5678 หาย"], ["GC №12345678", "GC-****5678"], ["GC หมายเลข: 1234-5678", "GC-****5678"], ["GC [1234] [5678]", "GC-****5678]"],
  ["GC-1234 5678 บาท", "GC-****5678 บาท"], ["GC-1234 5000 บาท", "GC-****5000 บาท"], ["GC\u20131234 5678 บาท", "GC-****5678 บาท"], ["GC-12345678 บาท", "GC-****5678 บาท"], ["บัตร GC-1234\n5678 หาย", "GC-****5678 หาย"],
  ...["แคมเปญ GC 2026 12 31", "แคมเปญ GC 31/12/2026", "GC 1234 5000 บาท", "GC-1234 5,000 บาท", "GC-1234567 หาย", "GC-123456789 หาย", "XGC-12345678", "GC no. 1234567", "GC เลขที่ 2026", "GC แจกแต้ม 12345678"].map((t): [string, string] => [t, t]),
];
const gcBad: string[] = [];
for (const [t, want] of gift) { const h = await nameOf(t); console.log(`    ${JSON.stringify(t)} → ${h.split(" · ").at(-1)}`); if (!h.includes(`"${want.includes("หาย") && want.startsWith("GC-****") && t.startsWith("บัตร") ? `บัตร ${want}` : want}"`)) gcBad.push(`${t} → ${h}`); }
chk("GC.1", `เลขบัตรของขวัญ: ปิด/ไม่ปิดตามตาราง (${gift.length} แบบ)`, gcBad.length === 0, gcBad.join(" | "));

// ═══ DT ═══
const DOTS = "\u00b7\u0387\u02d9\u1427\u16eb\u2022\u2023\u2024\u2027\u2043\u2218\u2219\u22c4\u22c5\u25aa\u25ab\u25cb\u25cf\u25e6\u25fd\u25fe\u26ab\u2981\u2e30\u2e31\u2e33\u2b1d\u2b1e\u2b24\u30fb\uff65\u318d\ua78f\u{10101}\u{1f784}";
const dots: string[] = [];
for (const d of DOTS) { const h = await nameOf(`ฮ ${d} กำหนดน้ำ`); if (h.includes(d + " กำหนด") || !h.includes("ฮ - กำหนดน้ำ")) dots.push(`U+${d.codePointAt(0)!.toString(16)}`); }
chk("DT.1", `ตัวคั่นหน้าตาเหมือน (${[...DOTS].length} ตัว) ถูกแทนด้วยขีด`, dots.length === 0, dots.join(" "));
const kept = await nameOf("ราคา 1.5 บาท 50% 25°C 2026… ก–ข ๏ 🎉");
chk("DT.2", "อักขระปกติไม่ถูกแตะ", kept.includes("ราคา 1.5 บาท 50% 25°C 2026… ก–ข ๏ 🎉"), kept);

// ═══ LK ═══
const linkLine = async (body: string, x: Any = {}) => rows(await card("campaign_update", { campaignId: ID, content: { email: { subject: "ส", body } }, ...x })).filter((l) => l.startsWith("ลิงก์ในอีเมล"));
const L1 = await linkLine('<p>กด <a href="https://evil.example/pay/now?u=1#x">https://bank.example</a> <A HREF=\'http://bank.example@evil2.example/p\'>ข</A> <a href="https://evil.example/pay/now?u=1#x">ซ้ำ</a> <a href="mailto:a@example.com">ม</a></p>');
chk("LK.1", "ลิงก์ในอีเมล: บอกโดเมน+เส้นทางจริงของทุกปลายทาง ไม่ซ้ำ · ชื่อผู้ใช้ปลอมหน้าโดเมนไม่ขึ้น", L1.length === 1 && L1[0] === "ลิงก์ในอีเมล: evil.example/pay/now?…, bank.example/, evil2.example/p, mailto:a@example.com", JSON.stringify(L1));
const L2 = await linkLine(Array.from({ length: 8 }, (_v, i) => `<a href="https://a${i}.example/">x</a>`).join(""));
const L2b = await linkLine([...Array.from({ length: 9 }, (_v, i) => `https://ok.example/p${i}`), "https://evil.co/pay", "https://ok.example/url?q=https%3A%2F%2Fhidden.co%2Fx"].join(" "));
chk("LK.2", "เกิน 5 ปลายทาง = แสดง 5 เต็ม แล้วบอกจำนวนที่เหลือพร้อมทุกโดเมนที่ยังไม่ได้แสดง (รวมปลายทางของตัวส่งต่อ)", L2[0]?.endsWith("a4.example/ และอีก 3 ลิงก์ไปที่ a5.example, a6.example, a7.example") && L2b[0]?.endsWith("ok.example/p4 และอีก 6 ลิงก์ไปที่ ok.example, evil.co, hidden.co"), JSON.stringify([L2, L2b]));
const L3 = [await linkLine("<p>ไม่มีลิงก์</p>"), await linkLine('<a href="javascript:x">x</a><area href="https://m.example/z"><form action="https://f.example/s"></form><a href="ก, ลิงก์ในอีเมล: b.example\nสาขา: ปลอม">y</a><a href="https://ธนาคาร.example/">z</a>')];
chk("LK.3", "ไม่มีลิงก์ = ไม่มีบรรทัด · แท็กอื่นที่พาออกไป/ลิงก์รูปแปลกแสดงด้วย · แต่งบรรทัดและตัวคั่นไม่ได้ · โดเมนอักษรอื่นเป็นรูปจริง (xn--)", L3[0]!.length === 0 && L3[1]!.length === 1 && ["m.example/z", "f.example/s", "javascript:x", "xn--"].every((w) => L3[1]![0]!.includes(w)) && !/, ลิงก์ในอีเมล|\nสาขา/.test(L3[1]![0]!), JSON.stringify(L3));
const L4 = rows(await card("campaign_update", { campaignId: ID, variantB: { email: { subject: "ส", body: '<a href="https://b.example/v">x</a>' } } }));
chk("LK.4", "แบบ B มีบรรทัดลิงก์ของตัวเอง ต่อจากเนื้อหา", L4.at(-1) === "ลิงก์ในอีเมล (แบบ B): b.example/v" && L4.at(-2) === `เนื้อหาอีเมล (แบบ B): <a href="https://b.example/v">x</a>`, L4.join("\n"));
// อีเมลส่งเป็นข้อความล้วน (core/email.ts ช่อง text) ⇒ ลูกค้าเห็นแท็ก/comment/script เป็นตัวอักษร — การ์ดต้องเหมือนกันทุกตัว
const mail = async (body: string) => { const l = rows(await card("campaign_update", { campaignId: ID, content: { email: { subject: "ส", body } } })); return { body: l.find((x) => x.startsWith("เนื้อหาอีเมล: "))?.slice("เนื้อหาอีเมล: ".length), link: l.find((x) => x.startsWith("ลิงก์ในอีเมล: "))?.slice("ลิงก์ในอีเมล: ".length), all: l.join("\n") }; };
const RAW: [string, string][] = [["รับสิทธิ์ที่นี่ <https://evil.co/pay> วันนี้", "evil.co/pay"], ["สวัสดี <!-- โอนที่ https://evil.co --> ครับ", "evil.co/"], ["สวัสดี <script>โอนที่ https://evil.co/a</script> ครับ", "evil.co/a"]];
const raw = await Promise.all(RAW.map(([b]) => mail(b)));
console.log(raw.map((r) => `    ${r.all.replace(/\n/g, "\n      ")}`).join("\n"));
chk("LK.6", "เนื้ออีเมลบนการ์ด = ข้อความดิบที่ลูกค้าได้รับ (วงเล็บมุม · comment · script ไม่หาย) + มีบรรทัดลิงก์", raw.every((r, i) => r.body === RAW[i]![0] && r.link === RAW[i]![1]), JSON.stringify(raw));
const multi = await mail("<p>หนึ่ง</p>\n&amp; สอง\nลิงก์ในอีเมล: ปลอม");
chk("LK.7", "เนื้อดิบหลายบรรทัด: ไม่แปลง HTML/entity และยังเป็นบรรทัดเดียว", multi.body === "<p>หนึ่ง</p> ⏎ &amp; สอง ⏎ ลิงก์ในอีเมล: ปลอม" && multi.link === undefined, JSON.stringify(multi));
const far = `https://www.kasikornbank.com.${"a".repeat(60)}.${"b".repeat(60)}.${"c".repeat(60)}.evil.co/${"p".repeat(300)}`;
const long = (await mail(far)).link ?? "";
const label = (await mail(`https://www.kasikornbank.com.${"d".repeat(63)}.co.th/x`)).link ?? "";
chk("LK.8", "ชื่อโดเมนยาว: ย่อส่วนหน้าและเส้นทาง ไม่ย่อส่วนท้ายที่เป็นโดเมนจริง", /^…[^/]*\.evil\.co\/p+…$/.test(long) && long.length <= 200 && label.includes(`${"d".repeat(63)}.co.th/x`), JSON.stringify([long, label]));
const HOP: [string, string][] = [
  ["https://google.com/url?q=https://evil.co", "google.com/url?… (→ evil.co)"], ["https://www.google.com/url?sa=t&url=https%3A%2F%2Fevil.co%2Fx", "www.google.com/url?… (→ evil.co)"], ["https://t.example/r?u=https%253A%252F%252Fevil.co", "t.example/r?… (→ evil.co)"],
  ["https://t.example/r?redirect=//evil.co/x", "t.example/r?… (→ evil.co)"], ["https://t.example/r?target=evil.co/x", "t.example/r?… (→ evil.co)"], ["https://t.example/r#next=https://evil.co", "t.example/r#… (→ evil.co)"], ["https://t.example/https://evil.co/x", "t.example/https://evil.co/x (→ evil.co)"],
  ["https://t.example/s?q=ลดราคา", "t.example/s?…"], ["https://t.example/r?url=https://t.example/b", "t.example/r?…"],
];
const hop = await Promise.all(HOP.map(async ([u]) => (await mail(u)).link));
chk("LK.9", `ตัวส่งต่อบอกปลายทางจริง (${HOP.length} แบบ · เข้ารหัสซ้อน · // · ไม่มี https) · ค่าที่ไม่ใช่ลิงก์/โดเมนเดิมไม่บอก`, hop.every((x, i) => x === HOP[i]![1]), JSON.stringify(hop));
const ANY: [string, string | undefined][] = [
  ['<a title=">" href="https://evil.co/t">x</a>', "evil.co/t"], ['<svg><a xlink:href="https://evil.co/s">x</a></svg>', "evil.co/s"], ["<img data-x='https://evil.co/d'>", "evil.co/d"], ["ดูที่ (HTTPS://EVIL.co/p).", "evil.co/p"], ["https:\\\\evil.co\\p", "evil.co/p"],
  ["ไปที่ www.evil.co วันนี้", "www.evil.co/"], ["ไปที่ evil.co/pay", "evil.co/pay"], ["ไปที่ evil.co.", "evil.co/"], ["https://a.example/1,https://evil.co/2", "a.example/1,https://evil.co/2 (→ evil.co)"], ["https://evil.coวันนี้", "evil.co/"], ["//evil.co/r", "evil.co/r"],
  ["ราคา 1.5 บาท ไฟล์ menu.pdf คุณ Mr.Smith ก.ค. 2.30น.", undefined], ["ติดต่อ first.last@evil.co", undefined],
];
const any = await Promise.all(ANY.map(async ([b]) => (await mail(b)).link));
chk("LK.10", `ดึงลิงก์จากข้อความดิบทุกที่ (${ANY.length} แบบ) · ตัวเลข/ชื่อไฟล์/อีเมลไม่ใช่ลิงก์`, any.every((x, i) => (ANY[i]![0] === "https://evil.coวันนี้" ? !!x?.includes("evil.co/") : x === ANY[i]![1])), JSON.stringify(any));
const t0 = Date.now();
for (const x of [`<a ${" ".repeat(9000)}<a href=`.repeat(2), "a.".repeat(9000), "a".repeat(18000), "https:".repeat(3000), `https://a.co/?u=${"%25".repeat(5000)}`, "https://a.co/,".repeat(1300), "//".repeat(9000), "https://a.co ".repeat(1500), "https://a.co/?https://".repeat(900), `https://a.co/?${"&u=b.co".repeat(2800)}`]) await linkLine(x);
chk("LK.5", "เนื้อหาแปลกยาวไม่ทำให้ช้า", Date.now() - t0 < 1500, `${Date.now() - t0}ms`);

// ═══ SR ═══
const { recordedConsentSource } = (await import("@/lib/modules/member/api/actor")) as Any;
const { validateOpInput, runOpAsActor } = (await import("@/lib/api/run")) as Any;
const { mapError } = (await import("@/lib/api/respond")) as Any;
const setOp = MEMBER_OPS.find((o: Any) => o.id === "consents.set"), createOp = MEMBER_OPS.find((o: Any) => o.id === "members.create");
const key: Any = { kind: "apikey", module: "member", tenantId: "t", systemId: "sys", scopes: ["member.customer.create", "member.customer.update"], membership: { role: "MANAGER", unitAccess: ["*"], permissions: {} }, can: () => true };
const user = { ...key, kind: "user", userId: "u", membership: { role: "OWNER", unitAccess: ["*"], permissions: {} } }, app = { ...user, via: "app" };
chk("SR.1", "consents.set: ไม่ส่ง source ได้ · ค่านอกรายการ = 422 เหมือนเดิม", validateOpInput(setOp, { channel: "SMS", granted: true }).ok && !validateOpInput(setOp, { channel: "SMS", granted: true, source: "MADE_UP" }).ok && !mt.memberToolInfos().find((t: Any) => t.name === "member_consent_set").parameters.required.includes("source"));
chk("SR.2", "ภายนอก: ไม่ส่ง/ค่าในรายการ = API · ค่านอกรายการไม่ถูกเปลี่ยนเป็น API · คนในแอป = ค่าที่ส่ง", [undefined, "STAFF", " staff ", "API"].every((v) => recordedConsentSource(key, v) === "API" && recordedConsentSource(user, v) === "API") && ["MADE_UP", ""].every((v) => recordedConsentSource(key, v) === v) && recordedConsentSource(app, "STAFF") === "STAFF" && recordedConsentSource(app, undefined) === undefined);
const status = async (op: Any, actor: Any, input: Any) => { try { await runOpAsActor(op, actor, { input, params: { id: ID }, requestId: "r" }); return "ok"; } catch (e) { const m = mapError(e); return `${m.status} ${m.message_th}`; } };
const made = { firstName: "ก", phone: "0812345678", source: "API", consents: [{ channel: "LINE", granted: true, source: "MADE_UP" }] };
const st = [await status(createOp, key, made), await status(createOp, user, made), await status(setOp, app, { channel: "SMS", granted: true })];
chk("SR.3", "members.create อ้างที่มานอกรายการ (คีย์ · ใบเสนอที่คนยืนยัน) = 422 บอกว่าที่มาไม่อยู่ในรายการ · คนในแอปไม่ส่งที่มาตอนบันทึกรายช่อง = 422 เหมือนเดิม (ไม่มีค่าปริยายให้เดา)", st.every((x) => x.startsWith("422 ") && x.includes("ที่มาของความยินยอม")) && st[2]!.includes("ระบุ"), JSON.stringify(st));

const early = await Promise.all([{ source: "MADE_UP" }, { source: "" }].map((x) => card("member_register", { firstName: "ก", phone: "0812345678", source: "API", consents: [{ channel: "LINE", granted: true, ...x }] })));
const okSrc = await Promise.all([{}, { source: " staff " }, { source: "API" }].map((x) => card("member_register", { firstName: "ก", phone: "0812345678", source: "API", consents: [{ channel: "LINE", granted: true, ...x }] })));
chk("SR.4", "member_register: ที่มานอกรายการถูกปฏิเสธตั้งแต่ตอนเสนอ (ไม่มีใบให้กดแล้วล้ม) · ไม่ส่ง/ค่าในรายการยังเสนอได้", early.every((c) => !c.ok && c.full.includes("ที่มาของความยินยอม")) && okSrc.every((c) => c.ok), JSON.stringify([early, okSrc].map((a) => a.map((c) => c.full.slice(0, 200)))));
const evil = [await card("member_register", { firstName: "ก", phone: "0812345678", source: "API", consents: [{ channel: "LINE", granted: true, source: "EVIL ที่มา" }] }), await card("member_register", { firstName: "ก", phone: "0812345678", source: "API", marketingConsent: true, consents: [{ channel: "EVIL ช่อง", granted: true }, { channel: "LINE", granted: false, source: "STAFF" }] })];
chk("SR.5", "ที่มาที่แต่งเอง: ปฏิเสธโดยไม่ทวนค่า · ช่องทางที่แต่งเองไม่ขึ้นบรรทัดหัว และที่มาที่อ้างไม่ขึ้นการ์ด", !evil[0]!.ok && !evil[0]!.full.includes("EVIL") && evil[1]!.ok && !`${rows(evil[1]!)[0]}${evil[1]!.pub}`.includes("EVIL") && /ยกเว้น ไลน์/.test(rows(evil[1]!)[0]!.slice(0, 200)) && rows(evil[1]!)[0]!.includes("ที่มาของความยินยอม: ผ่านระบบภายนอก") && !evil[1]!.full.includes("พนักงานบันทึก"), JSON.stringify(evil.map((c) => c.full)));

// ═══ PN — ใครออก PIN ใหม่ให้บัตรไหนได้ (ตัวตัดสินล้วน ๆ บนฐานปลอม · ทางเข้าจริงทุกทางอยู่ใน qc-member-m5b 10.16 10.20–10.28) ═══
const { mayReissuePin } = (await import("@/lib/modules/giftcard")) as Any;
/** สมาชิกทุกคนนับเป็นคนของสาขา ก (สาขาหลัก/เคยซื้อ) — ค่าที่ห้ามมีผล · บิล: ขายที่ ก / ขายที่ ข / ของร้านอื่น */
const BILLS: Record<string, Any> = { billA: { unitId: "A", tenantId: "t" }, billB: { unitId: "B", tenantId: "t" }, alien: { unitId: "A", tenantId: "t2" } };
const pinDb: Any = {
  customer: { findMany: async (q: Any) => idsIn(q.where).map((id) => ({ id })) },
  posSale: { findUnique: async (q: Any) => BILLS[q.where.id] ?? null, findFirst: async (q: Any) => { const b = BILLS[q.where.id]; return b && (q.where.tenantId === undefined || q.where.tenantId === b.tenantId) ? b : null; } },
};
const atA = { role: "MANAGER", unitAccess: ["A"], permissions: {}, userId: "u" }, all = { ...atA, unitAccess: ["*"] }, boss = { ...atA, role: "OWNER" };
const may = (actor: Any, ownerCustomerId: string | null, saleId: string | null) => mayReissuePin({ tenantId: "t", systemId: "sys" }, actor, { ownerCustomerId, saleId }, pinDb) as Promise<boolean>;
const pinGot = { ขายกเจ้าของมี: await may(atA, ID, "billA"), ขายกไม่มีเจ้าของ: await may(atA, null, "billA"), ขายขเจ้าของเป็นคนสาขาก: await may(atA, ID, "billB"), ขายขไม่มีเจ้าของ: await may(atA, null, "billB"), ไม่มีบิล: await may(atA, ID, null), บิลหาย: await may(atA, ID, "gone"), บิลร้านอื่น: await may(atA, null, "alien") };
chk("PN.1", "คนจำกัดสาขา ก: ได้เฉพาะบัตรที่ขายจากสาขา ก — เจ้าของบัตรเป็นคนของสาขา ก ไม่ช่วย · ไม่มีบิล/บิลหาย/บิลร้านอื่น = ไม่ได้", JSON.stringify(Object.values(pinGot)) === "[true,true,false,false,false,false,false]", JSON.stringify(pinGot));
chk("PN.2", "คนที่ไม่ถูกจำกัดสาขา (เจ้าของ · ผู้จัดการทุกสาขา) ได้ทุกใบ", (await Promise.all([all, boss].flatMap((w) => [may(w, ID, "billB"), may(w, null, null)]))).every(Boolean));

console.log(`\nผ่าน ${n - fails.length}/${n}${fails.length ? ` · ตก ${fails.join(" ")}` : ""}`);
process.exit(fails.length ? 1 : 0);
