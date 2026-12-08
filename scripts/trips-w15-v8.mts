// trips-w15-v8.mts — ตัวตัด V8 ของ W1.5 (หน้านอก /book ต้องเท่าเดิมทุกไบต์หลังตัดค่าที่เปลี่ยนต่อ build/คำขอ/วัน) · ใช้ร่วม qc-trips-w1.5a (H-9 PC-5 PC-6 PC-7) และ qc-trips-w1.5b (PC-3 H-8)
// ผู้เขียนข้อสอบ W1.5b รอบ 0 (3 ธ.ค. 2569) — ย้ายจาก qc-trips-w1.5a.mts (ตัวตัดรุ่น 1–3 ไม่เปลี่ยนความหมาย) + **รุ่น 4: ตัดค่าเดือนของ "วันนี้"** (มติผู้คุมรอบ 6 หนี้: รุ่น 3 ไม่ตัดค่าเดือน ⇒ H-9 แดงเมื่อข้ามเดือน)
//   รุ่น 4 ตัดเพิ่มเฉพาะคู่ `"year":<ปีของวันนี้>,"month":<เดือนของวันนี้>` ที่ตามด้วย `,"events":` และอยู่ในวัตถุเดียวกับ `"todayStr":"<วันนี้>"` (prop ของปฏิทินเดือนบน /app)
//   ปี/เดือนอื่น · คู่ที่ไม่มี todayStr ของวันนี้ในวัตถุเดียวกัน · ที่อื่นทั้งหมด ⇒ ไม่ตัด (ตัวควบคุม v8TodayControls)
// 🔴 ไม่ import อะไรนอก node: · ไม่มี I/O
import { createHash } from "node:crypto";

export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const V8_NORM = 4;
/** หน้าใน V8 ที่แสดง "วันนี้" (ตัดเฉพาะหน้าเหล่านี้) */
export const V8_TODAY_PAGES = new Set(["app"]);
export const bkkYmd = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
export const addYmd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** ป้ายวันแบบเดียวกับ dayLabel ของ src/components/calendar/CalendarDayNav.tsx (th-TH · weekday long · day numeric · month short · year numeric · Asia/Bangkok) */
export const thDayLabel = (ymd: string) => new Date(`${ymd}T12:00:00+07:00`).toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
export const todayKeyRe = (ymd: string) => new RegExp(`(\\\\*"todayStr\\\\*":\\\\*")${ymd}(\\\\*")`, "g");
/** รุ่น 4: ปี/เดือนของวันนี้ในวัตถุเดียวกับ todayStr ของวันนี้ (ไม่ข้ามคีย์ year/month อื่น) */
export const ymKeyRe = (ymd: string) => {
  const y = Number(ymd.slice(0, 4)), m = Number(ymd.slice(5, 7));
  return new RegExp(`(\\\\*"year\\\\*":)${y}(,\\\\*"month\\\\*":)${m}(?=,\\\\*"events\\\\*":(?:(?!\\\\*"(?:year|month|todayStr)\\\\*":)[^])*?\\\\*"todayStr\\\\*":\\\\*"${ymd}\\\\*")`, "g");
};
export function cutToday(html: string, ymd: string): string {
  return html.split(`>${thDayLabel(ymd)}<`).join(">[TODAY-LABEL]<").replace(ymKeyRe(ymd), "$1[YEAR]$2[MONTH]").replace(todayKeyRe(ymd), "$1[TODAY]$2");
}
export const todayHits = (html: string, ymd: string) => ({ label: html.split(`>${thDayLabel(ymd)}<`).length - 1, key: [...html.matchAll(todayKeyRe(ymd))].length, ym: [...html.matchAll(ymKeyRe(ymd))].length });

/** ตัวตัดรุ่น 1 (รอบ 0) — ใช้ยืนยันว่า HTML ดิบคือชุดเดียวกับค่าตั้งต้นก่อน rehash เท่านั้น */
export function normV8Legacy(html: string, buildId: string | null): string {
  let s = html;
  if (buildId) s = s.split(buildId).join("<BUILD>");
  return s.replace(/(static\/(?:chunks|css|media)\/)[^"'\s\\)?]+/g, "$1<F>").replace(/\snonce="[^"]*"/g, ' nonce="<N>"');
}
/** ตัวตัดปัจจุบัน (รุ่น 4): วันนี้ (ป้าย · todayStr · ปี/เดือน) → buildId → ชื่อไฟล์ static → nonce → ก้อน RSC เรียงแถว (รุ่น 2) */
export function normV8(html: string, buildId: string | null, today: string | null = null): string {
  let s = today ? cutToday(html, today) : html;
  if (buildId) s = s.split(buildId).join("<BUILD>");
  s = s.replace(/(static\/(?:chunks|css|media)\/)[^"'\s\\)?]+/g, "$1<F>");
  s = s.replace(/\snonce="[^"]*"/g, ' nonce="<N>"');
  const parts: string[] = [];
  s = s.replace(/<script[^>]*>self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)<\/script>/g, (_m, p1: string) => { parts.push(p1); return ""; });
  if (parts.length) s += `<!--RSC:v2-->${parts.join("").split("\\n").sort().join("\\n")}`;
  return s;
}
/** วันนี้ของหน้า (เฉพาะหน้าใน V8_TODAY_PAGES) — ค่าตั้งต้น: p.today */
export const v8TodayOf = (p: Record<string, unknown>) => (V8_TODAY_PAGES.has(String(p.name)) ? (p.today as string | undefined) ?? null : null);
export const V8_DROP_HDR = /^(date|etag|set-cookie|content-length|x-nextjs-[\w-]+|keep-alive|connection|transfer-encoding)$/i;
export const normHdr = (v: string) => v.replace(/(static\/(?:chunks|css|media)\/)[^"'\s\\)?<>;,]+/g, "$1<F>");
export const hdrList = (h: Headers | string[]) => (Array.isArray(h) ? h.map((x) => { const i = x.indexOf(": "); return [x.slice(0, i), x.slice(i + 2)] as [string, string]; }) : [...h.entries()]).filter(([k]) => !V8_DROP_HDR.test(k)).map(([k, v]) => `${k.toLowerCase()}: ${normHdr(v)}`).sort();

/**
 * ตัวควบคุมของตัวตัด "วันนี้" (รุ่น 3 + 4) บน HTML ดิบของหน้า /app — คืนรายการที่ผิด (ว่าง = ผ่าน) + จำนวนตำแหน่งที่ลองแก้ 1 ตัวอักษร
 *  (1) วันนี้เลื่อน +1/+30/+60 วัน (ป้าย + todayStr + ปี/เดือน — +30/+60 ข้ามเดือนและข้ามปี) ⇒ sha เท่าเดิม
 *  (2) ปี/เดือนค้างของเดือนเก่าขณะวันนี้อยู่เดือนใหม่ ⇒ ต่าง · ตัดด้วยวันอื่น ⇒ ต่าง และของวันบันทึกคงอยู่ครบ
 *  (3) สังเคราะห์: ป้าย/todayStr/ปี-เดือนที่ไม่ใช่ของวันนี้ หรือไม่อยู่วัตถุเดียวกับ todayStr ของวันนี้ ⇒ ไม่ถูกตัด
 *  (4) แก้ตัวอักษรอื่น 1 ตัว (≥ 150 ตำแหน่ง + ขอบป้าย/คีย์/ค่า todayStr/ค่าปี-เดือน) ⇒ ต่างทุกตำแหน่ง
 */
export function v8TodayControls(raw: string, bid: string | null, t0: string, baseSha: string): { bad: string[]; tried: number } {
  const bad: string[] = [];
  const n0 = sha(normV8(raw, bid, t0));
  const h0 = todayHits(raw, t0);
  if (h0.label !== 1 || h0.key !== 1 || h0.ym !== 1) bad.push(`ดิบ: วันนี้ ${t0} ป้าย ${h0.label} · todayStr ${h0.key} · ปี/เดือน ${h0.ym} (ต้อง 1/1/1)`);
  if (n0 !== baseSha) bad.push("ดิบรอบ 0 ⇒ sha ≠ ค่าตั้งต้น (ยังไม่ rehash เป็นรุ่น 4?)");
  const ymOf = (ymd: string) => [Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7))] as const;
  const moveYm = (html: string, from: string, to: string) => { const [y1, m1] = ymOf(to); return html.replace(ymKeyRe(from), `$1${y1}$2${m1}`); };
  const moveDay = (html: string, from: string, to: string) => html.split(`>${thDayLabel(from)}<`).join(`>${thDayLabel(to)}<`).replace(todayKeyRe(from), `$1${to}$2`);
  // (1)
  for (const n of [1, 30, 60]) {
    const t = addYmd(t0, n); const m = moveDay(moveYm(raw, t0, t), t0, t);
    if (m === raw) bad.push(`+${n}: สร้างหน้าวันอื่นไม่ได้`);
    if (t.slice(0, 7) !== t0.slice(0, 7) && todayHits(m, t).ym !== 1) bad.push(`+${n}: ย้ายปี/เดือนไม่สำเร็จ`);
    if (sha(normV8(m, bid, t)) !== n0) bad.push(`วันนี้ +${n} (${t}) ⇒ sha ต่าง (ตัวตัดไม่พอ)`);
  }
  // (2)
  { const t = addYmd(t0, 30); const stale = moveDay(raw, t0, t); if (sha(normV8(stale, bid, t)) === n0) bad.push(`ปี/เดือนค้าง ${t0.slice(0, 7)} ขณะวันนี้ ${t} ⇒ sha เท่า (ตัดปี/เดือนที่ไม่ใช่ของวันนี้)`); }
  const t1 = addYmd(t0, 1);
  if (sha(normV8(raw, bid, t1)) === n0) bad.push(`ตัดด้วยวันอื่น (${t1}) ⇒ sha เท่า`);
  { const o = normV8(raw, bid, t1); const h = todayHits(o, t0); if (!o.includes(`>${thDayLabel(t0)}<`) || h.key !== 1 || h.ym !== 1) bad.push("ตัดด้วยวันอื่น ⇒ ของวันบันทึกหายไป"); }
  // (3)
  {
    const [y0, m0] = ymOf(t0); const tPrev = addYmd(t0, -40); const [yp, mp] = ymOf(tPrev);
    const esc = (o: Record<string, unknown>) => JSON.stringify(JSON.stringify(o)).slice(1, -1); // หนีอักขระแบบใน RSC payload
    const s = `<b>${thDayLabel(t1)}</b><i>x ${thDayLabel(t0)}</i><script>self.__next_f.push([1,"${esc({ year: y0, month: m0, events: [], todayStr: t1 })}\\n${esc({ year: yp, month: mp, events: [], todayStr: t0 })}\\n${esc({ year: y0, month: m0, events: [] })}\\n${esc({ todayStr: "x", date: t0, d: t0 })}\\n"])</script>`;
    const o = normV8(s, null, t0);
    const want = [`>${thDayLabel(t1)}<`, `x ${thDayLabel(t0)}`, esc({ year: y0, month: m0, events: [], todayStr: t1 }), esc({ year: y0, month: m0, events: [] }), `\\"date\\":\\"${t0}\\"`, `\\"year\\":${yp},\\"month\\":${mp}`];
    const miss = want.filter((w) => !o.includes(w));
    if (miss.length || /\[(TODAY-LABEL|YEAR|MONTH)\]/.test(o)) bad.push(`สังเคราะห์: ตัดของที่ไม่ใช่วันนี้ (${miss.map((x) => x.slice(0, 40)).join(" | ") || o.slice(0, 120)})`);
    const okCase = `<script>self.__next_f.push([1,"${esc({ year: y0, month: m0, events: [], todayStr: t0 })}\\n"])</script>`;
    if (!normV8(okCase, null, t0).includes("[YEAR]") || !normV8(okCase, null, t0).includes("[MONTH]")) bad.push("สังเคราะห์: ปี/เดือนของวันนี้ในวัตถุ todayStr ไม่ถูกตัด");
  }
  // (4)
  const mask = new Uint8Array(raw.length); const cover = (a: number, b: number) => { for (let i = Math.max(0, a - 2); i < Math.min(raw.length, b + 2); i++) mask[i] = 1; };
  if (bid) for (let i = raw.indexOf(bid); i >= 0; i = raw.indexOf(bid, i + 1)) cover(i, i + bid.length);
  for (const m of raw.matchAll(/static\/(?:chunks|css|media)\/[^"'\s\\)?]+/g)) cover(m.index!, m.index! + m[0].length);
  for (const m of raw.matchAll(/\snonce="[^"]*"/g)) cover(m.index!, m.index! + m[0].length);
  const lab = thDayLabel(t0), li = raw.indexOf(`>${lab}<`), ki = raw.search(todayKeyRe(t0)), yi = raw.search(ymKeyRe(t0));
  if (li < 0 || ki < 0 || yi < 0) { bad.push("หาตำแหน่งป้าย/คีย์/ปี-เดือนไม่พบ"); return { bad, tried: 0 }; }
  const kv = raw.indexOf(t0, ki), yv = raw.indexOf(String(Number(t0.slice(0, 4))), yi), mv = raw.indexOf("month", yi);
  const pos = new Set<number>([li, li + 1, li + lab.length, li + lab.length + 1, li + 1 + lab.length + 1, li - 1, li + 3, li + lab.length - 1, ki, ki + 3, kv - 1, kv, kv + 9, kv + 10, kv + 11,
    yi - 1, yi, yi + 2, yv, yv + 3, yv + 4, mv, mv + 4, mv + 6, mv + 7, mv + 8, mv + 9, mv + 10]);
  const step = Math.floor(raw.length / 160); for (let i = 7; i < raw.length; i += step) pos.add(i);
  let tried = 0;
  for (const i of pos) {
    if (i < 0 || i >= raw.length || mask[i]) continue; const c = raw.charCodeAt(i); if (c >= 0xd800 && c <= 0xdfff) continue;
    const ch = raw[i]!; const m = raw.slice(0, i) + (ch === "x" ? "y" : "x") + raw.slice(i + 1); tried++;
    if (sha(normV8(m, bid, t0)) === n0) bad.push(`แก้ตำแหน่ง ${i} (${JSON.stringify(raw.slice(Math.max(0, i - 12), i + 12))}) ⇒ sha เท่าเดิม`);
  }
  if (tried < 150) bad.push(`ตำแหน่งที่ลอง ${tried} (ต้อง ≥ 150)`);
  return { bad, tried };
}

// ── ORACLE-EDIT ล้างข้อขอบเขต (8 ธ.ค. 2569 · TRIPS-PROCESS-LEAN §2): HTML ดิบสังเคราะห์สำหรับตัวควบคุมที่ไม่ต้องมีเซิร์ฟเวอร์ (qc-trips-w1.5a PC-5 PC-6 · qc-trips-w1.5b PC-3)
//   ตัวควบคุมทดสอบ "ตัวตัด" บนอินพุตสังเคราะห์เท่านั้น ⇒ ไม่ขึ้นกับอายุของค่าตั้งต้น ledger/trips-probes/w1.5/v8-baseline.json (ค่าตั้งต้นใช้เฉพาะ H-9 ที่มี --base)
/** หนีอักขระแบบใน RSC payload (สตริงใน self.__next_f.push([1,"…"])) */
export const v8Esc = (o: unknown) => JSON.stringify(JSON.stringify(o)).slice(1, -1);
/**
 * หน้าสังเคราะห์: <head> มี css/chunk/nonce/buildId · เนื้อหา ~6KB · RSC หลายแถว (แถว provider `"messages":{` มี locale) ·
 * today ≠ null ⇒ มีป้ายวัน (CalendarDayNav) 1 + วัตถุปฏิทิน {"year","month","events","todayStr"} ของวันนั้น 1 (แบบหน้า /app)
 */
export function v8SyntheticPage(o: { name: string; locale: "th" | "en"; buildId: string; today?: string | null; providerAt?: number }): string {
  const rows: string[] = [`0:${v8Esc({ b: o.buildId, p: "", c: ["", o.name] })}`];
  for (let i = 1; i <= 8; i++) rows.push(`${i.toString(16)}:${v8Esc(["$", "div", null, { className: `row-${o.name}-${i}`, children: `${o.name} ข้อความแถว ${i} · line ${i * 7}` }])}`);
  const prov = `a:${v8Esc(["$", "$L9", null, { locale: o.locale, messages: { pos: { register: { title: o.locale === "th" ? "ขายหน้าร้าน" : "Register" } }, trips: { bk: { cta: o.locale === "th" ? "จอง" : "Book" } } }, children: "$Lb" }])}`;
  rows.splice(Math.min(o.providerAt ?? 4, rows.length), 0, prov);
  if (o.today) {
    const y = Number(o.today.slice(0, 4)), m = Number(o.today.slice(5, 7));
    rows.push(`c:${v8Esc(["$", "$Ld", null, { year: y, month: m, events: [{ id: "e1", title: "ทริปเช้า", date: o.today }], todayStr: o.today }])}`);
  }
  const payload = rows.map((r) => `${r}\\n`).join("");
  const half = Math.floor(rows.length / 2); const p1 = rows.slice(0, half).map((r) => `${r}\\n`).join(""), p2 = payload.slice(p1.length);
  const filler = Array.from({ length: 60 }, (_, i) => `<p class="f${i}">${o.name} ย่อหน้า ${i} — lorem ipsum dolor sit amet ${i * 13}</p>`).join("");
  const label = o.today ? `<nav><button>‹</button><span>${thDayLabel(o.today)}</span><button>›</button></nav>` : "";
  return `<!DOCTYPE html><html lang="${o.locale}"><head><meta charSet="utf-8"/><link rel="stylesheet" href="/_next/static/css/a1b2c3${o.name}.css" nonce="n0nce${o.name}"/>`
    + `<script src="/_next/static/chunks/webpack-${o.buildId}.js" nonce="n0nce${o.name}" async=""></script><script src="/_next/static/chunks/main-app-9f8e7d.js" async=""></script></head>`
    + `<body><main data-page="${o.name}"><h1>${o.name}</h1>${label}${filler}</main>`
    + `<script>self.__next_f.push([1,"${p1}"])</script><script>self.__next_f.push([1,"${p2}"])</script></body></html>`; // ก้อน RSC ไม่มี nonce (แบบหน้าจริง · ตัวตัดรุ่น 2 จับเฉพาะ <script> ที่ไม่มี ">" ในแอตทริบิวต์)
}
