// qc-trips-w1.5c-html.mts — ผู้เขียนข้อสอบ W1.5c รอบ 1 (8 ธ.ค. 2569): HTML ลูกค้าก่อน/หลัง W1.5c ต้องเท่ากันทุกไบต์ (หลังตัดค่าของ build เท่านั้น)
// โหมด (ร้านชั่วคราวตัวเดียวคงอยู่ระหว่าง build ก่อน/หลัง · ไม่มีการเขียนระหว่างสองการเก็บ):
//   setup   <dir>                     สร้างร้าน `trips-w15ccap-*` (ไม่ต้องมีเซิร์ฟเวอร์) + การจอง 1 รายการผ่านเส้นจริง (startBookHold → confirmBookHold) ⇒ <dir>/fixture.json
//   capture <dir> <label> --base URL  เก็บ HTML ดิบของทุกหน้า th/en ⇒ <dir>/<label>/*.html (HTTP ล้วน · ใช้ได้กับ build ใดก็ได้)
//   diff    <dir> <a> <b>             ตัดค่าของ build ตามกฎ NORM_RULES แล้วเทียบทีละหน้า ⇒ <dir>/diff-<a>-<b>.txt (+ ตัวควบคุมของตัวตัด)
//   cleanup <dir>                     ลบร้านชั่วคราว
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh pnpm exec tsx scripts/qc-trips-w1.5c-html.mts <mode> ...
// 🔴 ไม่อ่าน .env เอง (qc-trips.sh โหลดให้) · ร้านชั่วคราวเท่านั้น · ร้าน seed ไม่ถูกแตะ
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import pg from "pg";

const [mode, DIR, ...rest] = process.argv.slice(2);
const argOf = (k: string) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
if (!mode || !DIR) { console.error("usage: <setup|capture|diff|cleanup> <dir> …"); process.exit(2); }
mkdirSync(DIR, { recursive: true });
type Rec = Record<string, unknown>;
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const DAY = 86_400_000;
const ymdBkk = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const FIX = join(DIR, "fixture.json");
type Fix = { tenantId: string; shop: string; product: string; month: string; days: Record<string, string>; tok: Record<string, string>; extra: { perBooking: string; perPax: string }; booking: string; pages: [string, string][] };

/** กฎตัดค่าของ build (ไม่แตะข้อความ/ราคา/ตัวเลข/ลิงก์ของหน้า) */
export const NORM_RULES: [string, RegExp, string][] = [
  ["buildId ของ Next (\"b\":\"…\" / \"buildId\":\"…\")", /(\\*"(?:b|buildId)\\*":\\*")[A-Za-z0-9_-]{10,40}(\\*")/g, "$1<BUILD>$2"],
  ["ชื่อไฟล์ใต้ /_next/static/(chunks|css|media)/", /(static\/(?:chunks|css|media)\/)[^"'\s\\)?]+/g, "$1<F>"],
  ["nonce ของ <script>", /\snonce="[^"]*"/g, ' nonce="<N>"'],
  ["เลขโมดูล client ในแถว RSC I[<เลข>,[…]]", /\bI\[\d+,/g, "I[<M>,"],
  ["เลข chunk ในรายการ chunk ของแถว RSC (\"12345\",\"static/chunks/<F>\")", /(\\*")\d{2,6}(\\*",\\*"static\/chunks\/<F>)/g, "$1<C>$2"],
  ["รหัส server action 40–42 hex", /\b[0-9a-f]{40,42}\b/g, "<ACTION>"],
  ["nonce ของฟอร์มถือที่ (ค่าต่อคำขอ <สุ่ม 22>.<วินาที>.<MAC>)", /[A-Za-z0-9_-]{22}\.\d{10}\.[A-Za-z0-9_-]{20,}/g, "<FORMNONCE>"],
  ["ชุดแท็ก <script src=chunks> ที่ติดกัน (จำนวน chunk ต่างตาม build — นับแยกในรายงาน)", /(?:<script src="\/_next\/static\/chunks\/<F>" async=""><\/script>)+/g, "<CHUNK-SCRIPTS>"],
  ["รายการ chunk ของแถว RSC I[…,[\"<C>\",\"static/chunks/<F>\",…]] (จำนวนต่างตาม build)", /\[(?:\\*"<C>\\*",\\*"static\/chunks\/<F>\\*",?)+\]/g, "[<CHUNKS>]"],
  ["ลำดับแถว RSC (เรียงแถวของ self.__next_f — ก้อนแบ่งต่างกันตาม build)", /$^/g, ""],
];
function norm(html: string): string {
  let s = html; for (const [, re, to] of NORM_RULES) s = s.replace(re, to);
  const rows: string[] = []; s = s.replace(/<script[^>]*>self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)<\/script>/g, (_m, p1: string) => { rows.push(p1); return ""; });
  const all = rows.join("").split("\\n").filter(Boolean).sort();
  return `${s}\n<!-- RSC rows (sorted) -->\n${all.join("\n")}`;
}

async function main(): Promise<void> {
  if (mode === "diff") {
    const [a, b] = rest; if (!a || !b) throw new Error("diff <dir> <a> <b>");
    // ตัวควบคุมของตัวตัด: ค่าของ build ต่าง ⇒ เท่า · ตัวเลข/ข้อความต่าง 1 ตัว ⇒ ต่าง
    const x = `<script src="/_next/static/chunks/aa11.js" nonce="n1"></script><script>self.__next_f.push([1,"5:I[12345,[\\"678\\",\\"static/chunks/aa11.js\\"],\\"X\\"]\\n6:{\\"b\\":\\"BUILDAAAAAAAA\\",\\"p\\":\\"฿3,500.00\\"}\\n"])</script>`;
    const y = `<script src="/_next/static/chunks/bb22.js" nonce="n2"></script><script>self.__next_f.push([1,"6:{\\"b\\":\\"BUILDBBBBBBBB\\",\\"p\\":\\"฿3,500.00\\"}\\n"])</script><script>self.__next_f.push([1,"5:I[999,[\\"12\\",\\"static/chunks/bb22.js\\"],\\"X\\"]\\n"])</script>`;
    const ctl = [norm(x) === norm(y), norm(x) !== norm(x.replace("3,500", "3,600")), norm(x) !== norm(x.replace('\\"X\\"', '\\"Y\\"')), norm(`<a href="/book/s?t=abc">`) !== norm(`<a href="/book/s?t=abd">`)];
    const out: string[] = [`ตัวควบคุมตัวตัด (ค่า build ต่าง ⇒ เท่า · ราคาต่าง ⇒ ต่าง · ชื่อ export ต่าง ⇒ ต่าง · ลิงก์ต่าง ⇒ ต่าง): ${JSON.stringify(ctl)} ${ctl.every(Boolean) ? "OK" : "FAIL"}`, "กฎตัด:", ...NORM_RULES.map(([n, re, to]) => `  - ${n}: ${String(re)} → ${JSON.stringify(to)}`)];
    let same = 0, diffN = 0;
    for (const f of readdirSync(join(DIR, a)).filter((n) => n.endsWith(".html")).sort()) {
      const A = readFileSync(join(DIR, a, f), "utf8"), B = existsSync(join(DIR, b, f)) ? readFileSync(join(DIR, b, f), "utf8") : null;
      if (B === null) { out.push(`${f}: ไม่มีใน ${b}`); diffN++; continue; }
      const na = norm(A), nb = norm(B); writeFileSync(join(DIR, a, f.replace(/\.html$/, ".norm.txt")), na); writeFileSync(join(DIR, b, f.replace(/\.html$/, ".norm.txt")), nb);
      const sc = (h: string) => (h.match(/<script src="\/_next\/static\/chunks\//g) ?? []).length;
      if (na === nb) { same++; out.push(`${f}: เท่ากัน (ดิบ ${A.length} / ${B.length} ไบต์ · แท็ก script chunk ${sc(A)} → ${sc(B)})`); continue; }
      diffN++; const la = na.split("\n"), lb = nb.split("\n"); const sa = new Set(la), sb = new Set(lb);
      out.push(`${f}: ต่าง — เฉพาะ ${a}: ${la.filter((l) => !sb.has(l)).slice(0, 8).map((l) => l.slice(0, 400)).join(" ⏎ ")} ‖ เฉพาะ ${b}: ${lb.filter((l) => !sa.has(l)).slice(0, 8).map((l) => l.slice(0, 400)).join(" ⏎ ")}`);
    }
    out.push(`สรุป: เท่ากัน ${same} · ต่าง ${diffN}`);
    writeFileSync(join(DIR, `diff-${a}-${b}.txt`), out.join("\n")); console.log(out.join("\n").slice(0, 6000)); return;
  }
  const { loadTripsQcEnv } = await import("./trips-qc-env.mjs"); loadTripsQcEnv("qc-trips-w1.5c-html");
  if (mode === "capture") {
    const base = (argOf("--base") ?? "").replace(/\/+$/, ""); const label = rest[0]; if (!base || !label) throw new Error("capture <dir> <label> --base URL");
    const fx = JSON.parse(readFileSync(FIX, "utf8")) as Fix; mkdirSync(join(DIR, label), { recursive: true }); let n = 0;
    for (const [name, path] of fx.pages) {
      n++; const r = await fetch(`${base}${path}`, { headers: { "x-forwarded-for": `100.71.${(n >> 8) & 255}.${n & 255}` }, redirect: "manual" });
      const html = await r.text(); writeFileSync(join(DIR, label, `${name}.html`), html); console.log(`${label} ${name} HTTP ${r.status} ${html.length} B ${path}`);
    }
    return;
  }
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  try {
    if (mode === "cleanup") {
      const tids = (await pool.query<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE 'trips-w15ccap-%'`)).rows.map((r) => r.id); // ร้านของเครื่องมือนี้ทั้งหมด (รวมที่ตั้งค้าง)
      let pending = (await pool.query<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).rows.map((r) => r.t);
      for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
      await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]);
      await pool.query(`DELETE FROM "Membership" WHERE "userId" IN (SELECT id FROM "User" WHERE email LIKE 'trips-w15ccap-%')`).catch(() => undefined);
      await pool.query(`DELETE FROM "User" WHERE email LIKE 'trips-w15ccap-%'`);
      console.log(`ลบร้าน ${tids.length} · เหลือ ${(await pool.query(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE 'trips-w15ccap-%'`)).rows[0]?.n}`); return;
    }
    if (mode !== "setup") throw new Error(`mode ${mode}`);
    const FX = await import("./trips-fixture.mjs"); const R = FX.PRODUCT_RACHA;
    const cols = new Map<string, { column_name: string; data_type: string; is_nullable: string; column_default: string | null }[]>();
    const rid = (p: string) => `w15ccap_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
    const ins = async (table: string, vals: Rec): Promise<string> => {
      if (!cols.has(table)) cols.set(table, (await pool.query(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table])).rows);
      const c0 = cols.get(table)!; const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name)); for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
      if (!("id" in v)) v.id = rid("id"); if (names.has("updatedAt") && !("updatedAt" in v)) v.updatedAt = new Date();
      const ks = Object.keys(v); await pool.query(`INSERT INTO "${table}" (${ks.map((k) => `"${k}"`).join(",")}) VALUES (${ks.map((_, i) => `$${i + 1}`).join(",")})`, ks.map((k) => v[k])); return String(v.id);
    };
    const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`; const tA = rid("t"), uA = rid("u"), owner = rid("uo"), SA = `trips-w15ccap-${STAMP}`;
    const M = ymdBkk(Date.now() + 45 * DAY).slice(0, 7); const D = (n: number) => `${M}-${String(n).padStart(2, "0")}`;
    await ins("Tenant", { id: tA, name: "ทดสอบ W1.5c HTML", slug: SA, status: "ACTIVE" });
    await ins("BusinessUnit", { id: uA, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วยทดสอบ", slug: `trips-w15ccap-u-${STAMP}`, settings: JSON.stringify({}) });
    await ins("User", { id: owner, email: `trips-w15ccap-o-${STAMP}@shark.local`, name: "ผู้ทดสอบ" });
    await ins("Membership", { id: rid("mb"), userId: owner, tenantId: tA, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date() });
    await ins("PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: `ร้าน W15c ${STAMP}` });
    const pid = rid("pC"), opt = rid("oC"), slug = `w15ccap-c-${STAMP}`;
    await ins("TripProduct", { id: pid, tenantId: tA, unitId: uA, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `${R.name} C`, en: "Racha capture C" }), body: JSON.stringify({ summary: { th: "สรุป C", en: "Summary C" }, itinerary: { th: "08:00 รับที่โรงแรม", en: "08:00 hotel pickup" }, includes: { th: "อาหารกลางวัน", en: "Lunch" } }), currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-01-01T00:00:00Z") });
    await ins("TripOption", { id: opt, tenantId: tA, unitId: uA, productId: pid, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 510, sortOrder: 1, active: true });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await ins("TripPaxType", { id: rid(`pt${code}`), tenantId: tA, unitId: uA, productId: pid, code, label: JSON.stringify({ th: code === "ADULT" ? "ผู้ใหญ่" : code === "CHILD" ? "เด็ก" : "ทารก", en: code === "ADULT" ? "Adult" : code === "CHILD" ? "Child" : "Infant" }), ageMin: code === "CHILD" ? R.childAge.min : code === "ADULT" ? 12 : null, ageMax: code === "CHILD" ? R.childAge.max : code === "INFANT" ? 3 : null, countsCapacity: code !== "INFANT", active: true, sortOrder: i });
    const xBase = { tenantId: tA, unitId: uA, productId: pid, currency: "THB", commissionable: false, discountable: false, taxKind: "NONE", active: true };
    await ins("TripExtra", { ...xBase, id: rid("xpark"), kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: R.parkAdultSatang, passThrough: true, name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: R.parkAdultSatang, CHILD: R.parkChildSatang }), sortOrder: 0 });
    await ins("TripExtra", { ...xBase, id: rid("xeq"), kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: false, priceMinor: 50_000, passThrough: false, name: JSON.stringify({ th: "เช่าอุปกรณ์", en: "Gear rental" }), sortOrder: 1 });
    await ins("TripExtra", { ...xBase, id: rid("xdsd"), kind: "COURSE", basis: "PER_PAX", mandatory: false, priceMinor: 190_000, passThrough: false, name: JSON.stringify({ th: "ทดลองดำน้ำลึก", en: "Discover scuba" }), sortOrder: 2 });
    const price = (paxCode: string, amount: number, o: Rec = {}) => ins("TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: pid, optionId: null, paxTypeId: pt[paxCode], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, ...o });
    for (const [code, amount] of [["ADULT", R.adultSatang], ["CHILD", R.childSatang], ["INFANT", 0]] as const) await price(code, amount);
    const dep = (date: string, hm: string, o: Rec = {}) => { const s = BKK(date, hm); return ins("TripDeparture", { id: rid("d"), tenantId: tA, unitId: uA, productId: pid, optionId: opt, scheduleId: null, localDate: date, startsAt: s, endsAt: new Date(s.getTime() + 8.5 * 3_600_000), status: "OPEN", capacity: 10, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: s, version: 0, ...o }); };
    const days: Record<string, string> = { two: D(10), full: D(11), low: D(12), own: D(16), season: D(22) };
    const d10a = await dep(D(10), "08:00"), d10b = await dep(D(10), "13:00");
    await dep(D(11), "08:00", { sold: 10 }); await dep(D(12), "08:00", { sold: 9 });
    const d16a = await dep(D(16), "08:00"), d16b = await dep(D(16), "13:00"); await price("ADULT", 420_000, { departureId: d16b, priority: 5 }); // รอบที่มีราคาของตัวเอง
    const se = await ins("TripSeason", { id: rid("se"), tenantId: tA, unitId: uA, name: "ช่วงพิเศษ", dateStart: BKK(D(20), "00:00"), dateEnd: BKK(D(25), "00:00"), priority: 1, status: "ACTIVE" });
    await price("ADULT", 390_000, { seasonId: se, priority: 1 }); const d22 = await dep(D(22), "08:00"); // ราคาช่วงพิเศษ
    await price("ADULT", 300_000, { bookFrom: new Date(Date.now() - 30 * DAY), bookTo: new Date(Date.now() - 2 * DAY), priority: 3 }); // กติกาที่หมดอายุแล้ว (จองก่อน)
    await price("ADULT", 310_000, { bookFrom: new Date(Date.now() + 20 * DAY), bookTo: new Date(Date.now() + 40 * DAY), priority: 3 }); // กติกาที่ยังไม่เริ่ม
    const SETI = (await import("@/lib/core/settings")) as unknown as { setSettings: (...a: unknown[]) => Promise<Rec> };
    const r = await SETI.setSettings({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owner }, { tenantId: tA }, [{ key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: uA, value: true }, { key: "trips.public.shopContact", scope: "UNIT", scopeId: uA, value: { phone: "076-000-515", line: "@w15ccap", address: "15 ถนนทดสอบ ภูเก็ต" } }], { ackLegalWarn: true });
    if (asRec(r)?.ok !== true) throw new Error(`setSettings ${JSON.stringify(r).slice(0, 200)}`);
    const PUB = (await import("@/lib/platform/trips-public")) as unknown as { bookSlotToken: (t: string, d: string) => string | null; bookClientKey: (ip: string) => string };
    const BS = (await import("@/lib/platform/trips-book")) as unknown as Record<string, (...a: unknown[]) => unknown>;
    const tok = { d10a: PUB.bookSlotToken(tA, d10a) ?? "", d10b: PUB.bookSlotToken(tA, d10b) ?? "", d16a: PUB.bookSlotToken(tA, d16a) ?? "", d16b: PUB.bookSlotToken(tA, d16b) ?? "", d22: PUB.bookSlotToken(tA, d22) ?? "" };
    const ck = PUB.bookClientKey("100.71.250.1");
    const o0 = asRec(await BS.quoteBookSelection!({ shop: SA, productSlug: slug, query: { d: D(10) }, acceptLanguage: "th", clientKey: ck })) ?? {};
    const exs = ((asRec(o0.options)?.extras as Rec[]) ?? []); const refOf = (re: RegExp) => String(exs.find((e) => re.test(JSON.stringify(e.name ?? "")))?.ref ?? "");
    const extra = { perBooking: refOf(/เช่าอุปกรณ์|Gear/), perPax: refOf(/ทดลองดำน้ำ|scuba/) }; if (!extra.perBooking || !extra.perPax) throw new Error(`ไม่พบ ref รายการเสริม ${JSON.stringify(exs).slice(0, 300)}`);
    // การจอง 1 รายการผ่านเส้นจริง (รอบ 08:00 วัน 10 · 2 ผู้ใหญ่ + อุปกรณ์ต่อการจอง)
    const sq = { "n.ADULT": "2", [`x.${extra.perBooking}`]: "1" };
    const s0 = asRec(await BS.quoteBookSelection!({ shop: SA, productSlug: slug, query: { d: D(10), t: tok.d10a, ...sq }, acceptLanguage: "th", clientKey: ck })) ?? {}; const sum = asRec(s0.summary);
    if (s0.ok !== true || !sum) throw new Error(`quote ${JSON.stringify(s0).slice(0, 300)}`);
    const nonce = (purpose: string) => BS.issueBookFormNonce!({ now: new Date(Date.now() - 60_000), scope: { tenantId: tA, purpose } }) as string;
    const h = asRec(await BS.startBookHold!({ shop: SA, productSlug: slug, form: { d: D(10), t: String(sum.slotToken), ...sq, nonce: nonce("hold"), seen: String(sum.totalSatang) }, acceptLanguage: "th", clientKey: ck })) ?? {};
    if (h.ok !== true) throw new Error(`hold ${JSON.stringify(h).slice(0, 300)}`);
    const c = asRec(await BS.confirmBookHold!({ shop: SA, basketToken: h.basketToken, sel: h.sel, form: { name: "ผู้จอง จับภาพ", phone: "0890001516", email: "", accept: "on", nonce: nonce("confirm"), seen: String(sum.totalSatang) }, clientKey: ck })) ?? {};
    if (c.ok !== true) throw new Error(`confirm ${JSON.stringify(c).slice(0, 300)}`);
    const T = `/book/${SA}/t/${slug}`; const pages: [string, string][] = [];
    for (const lang of ["th", "en"]) {
      const l = `lang=${lang}`, m = (d: string) => `m=${d.slice(0, 7)}&d=${d}`;
      pages.push([`front-${lang}`, `/book/${SA}?${l}`], [`P2-${lang}`, `${T}?${l}`],
        [`P3-two-${lang}`, `${T}?${l}&${m(D(10))}`], [`P3-full-${lang}`, `${T}?${l}&${m(D(11))}`], [`P3-low-${lang}`, `${T}?${l}&${m(D(12))}`], [`P3-own-${lang}`, `${T}?${l}&${m(D(16))}`], [`P3-season-${lang}`, `${T}?${l}&${m(D(22))}`],
        [`P4-two-13-${lang}`, `${T}?${l}&${m(D(10))}&t=${tok.d10b}&n.ADULT=2&n.CHILD=1`], [`P4-own-${lang}`, `${T}?${l}&${m(D(16))}&t=${tok.d16b}&n.ADULT=2`], [`P4-season-${lang}`, `${T}?${l}&${m(D(22))}&t=${tok.d22}&n.ADULT=2&n.CHILD=1`],
        [`step-extras-${lang}`, `${T}?${l}&${m(D(10))}&t=${tok.d10a}&n.ADULT=2&x.${extra.perBooking}=1&x.${extra.perPax}=1`], [`P3-full-t-${lang}`, `${T}?${l}&${m(D(11))}`],
        [`my-${lang}`, `/book/${SA}/my/${String(c.token)}?${l}`]);
    }
    const fx: Fix = { tenantId: tA, shop: SA, product: slug, month: M, days, tok, extra, booking: String(c.token), pages };
    writeFileSync(FIX, JSON.stringify(fx, null, 1)); console.log(`ร้าน ${SA} · สินค้า ${slug} · ${pages.length} หน้า · การจอง ok`);
  } finally { await pool.end(); }
}
await main();
