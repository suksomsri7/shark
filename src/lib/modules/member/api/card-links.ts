// card-links.ts — "ลูกค้าจะกดไปที่ไหน" ของข้อความที่ขึ้นการ์ดยืนยัน (ล้วน ๆ · ไม่แตะฐาน)
//   อ่านจากข้อความดิบ (ทุกช่องทางส่งเป็นข้อความล้วน — โปรแกรมปลายทางทำลิงก์จากตัวอักษรที่เห็น ไม่ใช่จากแท็ก) · ตัวแปร `{…}` ถูกแทนก่อนดึงเหมือนตอนส่งจริง
//   🔴 บอกโดเมนจริงเสมอ: ตัดอักขระซ่อนก่อนดึง · อักษรนอก a–z เป็นรูป xn-- พร้อมคำเตือน · แยกคำไม่ได้แน่ชัด = แสดงทุกแบบ
//   🔴 ทุก regex เป็นชุดอักขระเดียวหรือมีเพดานตัวนับ ⇒ เวลาโตตามความยาวข้อความ
import { cardText } from "@/lib/core/card-text";

const LINKS_MAX = 5;
const PATH_MAX = 80;
const HOST_MAX = 60;
/** ชื่อโดเมนยาวสุดตามมาตรฐาน — ยาวกว่านี้ดูเฉพาะส่วนท้าย (ส่วนที่บอกเจ้าของโดเมน) */
const HOST_LIMIT = 253;
/** ส่วนท้ายของโดเมนที่ห้ามย่อ: โดเมนที่จดทะเบียนยาวสุด 3 ชั้น (`ชื่อ.co.th`) */
const HOST_TAIL = 3;

/** ลงท้ายที่โปรแกรมปลายทางทำเป็นลิงก์ให้เองแม้ไม่มี `https://` และไม่มีเส้นทาง (นอกนี้นับเมื่อขึ้นต้น www. หรือมีเส้นทาง/scheme) — กัน `menu.pdf` `Mr.Smith` */
const BARE_TLD = new Set(
  ("com net org info biz mobi asia name shop store online site website space xyz top club live link click app dev page cloud digital email agency group center solutions services support news media today world life fun vip pro win bet casino loan money finance bank cash credit icu buzz rest work tech one monster quest cyou sbs lol zip mov " +
    "cc tv me io ai co ly gl gg to in th cn hk mo sg my vn jp kr tw id ph la mm kh ru uk ua by kz us ca mx br ar cl eu de fr it es pt nl be ch at se no fi dk pl cz sk hu ro bg gr tr il ae sa ir pk bd lk np au nz pw ws su tk ml ga cf gq st sh ac im is lt lv ee ge am az uz mn").split(" "),
);
/** ลงท้ายอักษรประจำชาติที่มีจริง */
const IDN_TLD = new Set(["ไทย", "คอม", "рф", "中国", "中國", "香港", "台灣", "台湾", "한국", "ලංකා", "భారత్", "भारत"]);

/** อักษรของภาษาที่เขียนติดกันไม่เว้นวรรค — ติดหน้า/หลังโดเมนได้โดยเป็นคำคนละคำ */
const SPACELESS = "\\p{scx=Thai}\\p{scx=Lao}\\p{scx=Khmer}\\p{scx=Myanmar}\\p{scx=Han}\\p{scx=Hiragana}\\p{scx=Katakana}\\p{scx=Hangul}";
const DOT = ".\\u3002\\uff0e\\uff61";
const RUN = new RegExp(`[\\p{L}\\p{M}\\p{N}${DOT}-]+`, "gu");
const SEGMENT = new RegExp(`[^${SPACELESS}]+`, "gu");
const HAS_SPACELESS = new RegExp(`[${SPACELESS}]`, "u");
const DOTS = new RegExp(`[${DOT}]`, "g");
const AFTER_HOST = /(?::\d{1,5}(?!\d))?(?:[/?#\\][^\s<>"'`]*)?/uy;
/** ที่อยู่ที่บอก scheme · `//โดเมน` · mailto:/tel:/อื่น ๆ — จบที่ช่องว่าง เครื่องหมายคำพูด หรือวงเล็บมุม */
const SCHEMED = new RegExp(`(?:h(?:tt|xx)ps?|s?ftps?):[^\\s<>"'\`]+|(?<![\\w:.@/\\\\-])[\\\\/]{2}(?=[\\p{L}\\p{M}\\p{N}-]{1,63}[${DOT}])[^\\s<>"'\`]+|(?<![\\w.@-])(?:mailto|tel|sms|javascript|data|line|intent):[^\\s<>"'\`]+`, "giu");
const WEB_SCHEME = /^(h(?:tt|xx)ps?|s?ftps?):/i;

/** ช่องของตัวส่งต่อที่ค่าเป็นโดเมนเปล่าได้ (ค่าที่เป็น http/`//` นับทุกช่อง) */
const HOP_KEY = /^(?:u|q|r|to|go|url|uri|link|target|dest\w*|next|goto|continue|return\w*|redir\w*)$/i;
const BARE_HOST = /^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,24}(?=[:/?#]|$)/i;

// ───────────────────────── อักขระซ่อน ─────────────────────────

/** มองไม่เห็นบนจอ: ช่องว่างกว้างศูนย์ · ตัวกลับทิศ · ขีดแบ่งคำ · ตัวควบคุม (ไม่นับการขึ้นบรรทัด/แท็บ) */
const INVISIBLE = "\\u0000-\\u0008\\u000e-\\u001f\\u007f-\\u0084\\u0086-\\u009f\\p{Default_Ignorable_Code_Point}\\u2800\\ufff9-\\ufffb";
const HIDDEN = new RegExp(`[${INVISIBLE}]`, "gu");
/** ตัวเชื่อม/ตัวเลือกรูปของอิโมจิ = ปกติ ไม่นับ */
const EMOJI_GLUE = /(?<=\p{Emoji})[\ufe0e\ufe0f]|(?<=[\p{Extended_Pictographic}\ufe0f\u{1f3fb}-\u{1f3ff}])\u200d(?=\p{Extended_Pictographic})/gu;

/** จำนวนอักขระที่คนอนุมัติมองไม่เห็นแต่อยู่ในข้อความจริง */
export const hiddenCount = (raw: string): number => (raw.match(HIDDEN)?.length ?? 0) - (raw.match(EMOJI_GLUE)?.length ?? 0);

// ───────────────────────── โดเมน/เส้นทาง → ข้อความบนการ์ด ─────────────────────────

function webUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    return (u.protocol === "https:" || u.protocol === "http:") && u.host ? u : null;
  } catch {
    return null;
  }
}

/** โดเมนบนการ์ด: ยาวเกิน = ย่อจากหน้า ("….evil.co") ส่วนท้ายที่บอกเจ้าของโดเมนอยู่ครบเสมอ · อักษรที่ไม่ใช่ a–z = มีคำเตือน */
function shownHost(host: string): string {
  let t = host;
  if (host.length > HOST_MAX) {
    const labels = host.split(".");
    let from = labels.length;
    let size = 0;
    while (from > 0 && (labels.length - from < HOST_TAIL || size + labels[from - 1]!.length + 1 <= HOST_MAX)) size += labels[--from]!.length + 1;
    t = `${from > 0 ? "…." : ""}${labels.slice(from).join(".")}`;
  }
  return t;
}
const foreign = (host: string): boolean => /(?:^|\.)xn--/.test(host);
const FOREIGN_NOTE = "มีอักษรที่ไม่ใช่ a–z";
const hostWithNote = (host: string): string => `${shownHost(host)}${foreign(host) ? ` (${FOREIGN_NOTE})` : ""}`;

/** โดเมนปลายทางที่ซ่อนในเส้นทาง/ค่าต่อท้ายของลิงก์ (ตัวส่งต่อ · เข้ารหัสซ้อนได้ 3 ชั้น) ไม่รวมโดเมนของลิงก์เอง */
function hopHosts(u: URL): string[] {
  const out = new Set<string>();
  const add = (raw: string) => { const h = webUrl(raw)?.host; if (h && h !== u.host) out.add(h); };
  let t = `${u.pathname}${u.search}${u.hash}`;
  for (let depth = 0; depth < 4; depth++) {
    for (const part of t.split(/(?=https?:[\\/])/i)) if (/^https?:/i.test(part)) add(part.split(/[\s&<>"'`,]/, 1)[0]!);
    for (const pair of t.split(/[?&#;]/)) {
      const eq = pair.indexOf("=");
      const v = pair.slice(eq + 1);
      if (eq > 0 && (/^[\\/]{2}/.test(v) || (HOP_KEY.test(pair.slice(0, eq)) && BARE_HOST.test(v)))) add(`https:${/^[\\/]/.test(v) ? "" : "//"}${v}`);
    }
    const next = t.replace(/(?:%[0-9a-f]{2})+/gi, (x) => { try { return decodeURIComponent(x); } catch { return x; } });
    if (next === t) break;
    t = next;
  }
  return [...out];
}

type LinkSeen = { text: string; hosts: string[] };

/** หนึ่งที่อยู่ → ข้อความบนการ์ด (ชื่อผู้ใช้หน้า `@` ตัดทิ้ง · ค่าต่อท้าย = `?…`) · ไม่มีช่องว่างที่ผู้เขียนใส่เอง ⇒ แต่งตัวคั่นไม่ได้ */
function linkSeen(u: URL, scheme = ""): LinkSeen {
  const hops = hopHosts(u);
  const path = u.pathname.length > PATH_MAX ? `${u.pathname.slice(0, PATH_MAX)}…` : `${u.pathname}${u.search ? "?…" : u.hash && hops.length > 0 ? "#…" : ""}`;
  const to = hops.map(hostWithNote).join(" ");
  return { text: `${scheme}${shownHost(u.host)}${path}${foreign(u.host) ? ` (${FOREIGN_NOTE})` : ""}${to ? ` (→ ${to})` : ""}`, hosts: [u.host, ...hops] };
}

/** ที่อยู่ที่แปลงไม่ได้: คงท้ายของส่วนโดเมนไว้เสมอ (ส่วนหน้ามักเป็นชื่อหลอก) */
function unreadable(t: string): LinkSeen {
  const at = /^(?:[a-z]+:)?[\\/]*/i.exec(t)![0].length;
  const cut = t.slice(at).search(/[\\/?#]/);
  const host = cut < 0 ? t.slice(at) : t.slice(at, at + cut);
  const path = cut < 0 ? "" : t.slice(at + cut);
  const shown = `${host.length > HOST_MAX * 2 ? `…${host.slice(-HOST_MAX * 2)}` : `${t.slice(0, at)}${host}`}${path.length > PATH_MAX ? `${path.slice(0, PATH_MAX)}…` : path}`;
  return { text: `${cardText(shown).replace(/[\s,]+/g, "")} (อ่านที่อยู่ไม่ออก)`, hosts: [] };
}

// ───────────────────────── หาที่อยู่ในข้อความ ─────────────────────────

/** ตัดจุด/ขีดหัวท้าย (เดินทีละตัว — ข้อความจุดล้วนไม่ช้า) */
function trimHost(s: string): string {
  let a = 0;
  let b = s.length;
  const junk = (c: string) => c === "-" || c === "." || c === "。" || c === "．" || c === "｡";
  while (a < b && junk(s[a]!)) a++;
  while (b > a && junk(s[b - 1]!)) b--;
  return s.slice(a, b);
}

/** ชื่อนี้เป็นโดเมนที่กดได้ไหม · `strong` = มีเส้นทาง พอร์ต หรือ scheme กำกับ (คำลงท้ายใดก็ได้ที่เป็นตัวอักษร ≥ 2) */
function isHost(host: string, strong: boolean): boolean {
  const dot = host.lastIndexOf(".");
  if (dot < 0) return false;
  const tld = host.slice(dot + 1).normalize("NFKC").toLowerCase();
  if (BARE_TLD.has(tld) || IDN_TLD.has(tld)) return true;
  if (/^[a-z]{2,24}$/.test(tld) || /^xn--[a-z0-9-]{2,59}$/.test(tld)) return strong || /^www\./i.test(host);
  if (!strong) return false;
  const nums = host.split(".");
  if (nums.length === 4 && nums.every((x) => /^\d{1,3}$/.test(x) && Number(x) < 256)) return true;
  return !HAS_SPACELESS.test(tld) && /^\p{L}[\p{L}\p{M}]{1,23}$/u.test(tld); // คำลงท้ายหน้าตาเหมือนอังกฤษ (ซีริลลิก ฯลฯ)
}

/**
 * โดเมนที่อ่านได้จากคำติดกันหนึ่งคำ · `at` = จบที่ท้ายคำ (เส้นทางที่ตามมาเป็นของโดเมนนี้)
 *   ไทย/จีน/ญี่ปุ่นติดกับโดเมน ("ไปที่evil.coวันนี้"): ตัดตรงรอยต่อภาษาก่อน แล้วแสดงแบบไม่ตัดด้วย (โดเมนอักษรนั้นมีจริง) · อักษรอื่นปน (ซีริลลิก ฯลฯ) = คำเดียวกันเสมอ
 */
function hostsOf(run: string, strong: boolean, looseTail = false): { host: string; atEnd: boolean }[] {
  const word = run.replace(DOTS, ".");
  const out: { host: string; atEnd: boolean }[] = [];
  const add = (raw: string, atEnd: boolean) => {
    let host = trimHost(raw);
    if (host.length > HOST_LIMIT) host = trimHost(host.slice(-HOST_LIMIT));
    if (isHost(host, (strong && atEnd) || looseTail) && !out.some((x) => x.host === host)) out.push({ host, atEnd });
  };
  /** ส่วนของคำที่จบตรงนี้ โดยไม่ตัดรอยต่อภาษา · ชื่อชั้นที่ยาวเกิน 63 ตัวไม่ใช่โดเมน */
  const whole = (end: number): string | null => {
    let s = word.slice(Math.max(0, end - HOST_LIMIT), end);
    if (end > HOST_LIMIT) s = s.slice(s.indexOf(".") + 1);
    const labels = trimHost(s).split(".");
    let from = labels.length;
    while (from > 0 && labels[from - 1]!.length <= 63) from--;
    return labels.length - from >= 2 ? labels.slice(from).join(".") : null;
  };
  let mixed = false;
  for (const m of word.matchAll(SEGMENT)) {
    const end = m.index + m[0].length;
    const atEnd = end === word.length;
    if (m[0].includes(".")) add(m[0], atEnd);
    if (m.index === 0) continue;
    mixed = true;
    if (!/[\p{L}\p{N}]/u.test(m[0])) continue;
    const w = m[0].includes(".") ? whole(end) : null;
    if (w) add(w, atEnd);
  }
  const last = word.slice(word.lastIndexOf(".") + 1);
  if ((mixed || HAS_SPACELESS.test(word)) && IDN_TLD.has(last)) { const w = whole(word.length); if (w) add(w, true); }
  return out;
}

type Address = { start: number; end: number; links: LinkSeen[] };

const TAIL_MARKS = /[.,;:!?)\]}*]{1,20}$/;

/** ที่อยู่ทุกแบบในข้อความ เรียงตามตำแหน่ง */
function addresses(text: string): Address[] {
  const out: Address[] = [];
  const seen = new Map<string, LinkSeen | null>();
  const parsed = (url: string, scheme = ""): LinkSeen | null => {
    const key = `${scheme} ${url}`;
    if (!seen.has(key)) { const u = webUrl(url); seen.set(key, u && linkSeen(u, scheme)); }
    return seen.get(key)!;
  };
  const fixed: Address[] = [];
  for (const m of text.matchAll(SCHEMED)) {
    const t = m[0].replace(TAIL_MARKS, "");
    const links: LinkSeen[] = [];
    const scheme = WEB_SCHEME.exec(t)?.[1]?.toLowerCase();
    if (scheme || /^[\\/]{2}/.test(t)) {
      const rest = scheme ? t.slice(scheme.length + 1) : t;
      if (/[^\\/]/.test(rest)) {
        const tag = scheme && !/^https?$/.test(scheme) ? `${scheme}://` : "";
        const l = parsed(`${tag ? "https" : (scheme ?? "https")}:${rest}`, tag);
        links.push(l ?? unreadable(t));
        // ข้อความติดท้ายโดเมนโดยไม่เว้นวรรค ("https://evil.coวันนี้"): โปรแกรมปลายทางส่วนใหญ่ตัดลิงก์ที่รอยต่อภาษา
        const authority = /^[\\/]*([^\\/?#]*)/.exec(rest)![1]!;
        const host = authority.slice(authority.lastIndexOf("@") + 1);
        if (HAS_SPACELESS.test(host)) for (const h of hostsOf(/^[^:]*/.exec(host)![0], true, true)) if (!h.atEnd) { const cut = parsed(`https://${h.host}`, tag); if (cut) links.push(cut); }
      }
    } else if (t.length > t.indexOf(":") + 1) {
      const s = cardText(t).replace(/[\s,]+/g, "");
      links.push({ text: s.length > PATH_MAX ? `${s.slice(0, PATH_MAX)}…` : s, hosts: [] });
    }
    if (links.length > 0) fixed.push({ start: m.index, end: m.index + t.length, links });
  }
  let next = 0; // ที่อยู่ใน `fixed` ที่ยังไม่ผ่าน
  let covered = 0;
  for (const m of text.matchAll(RUN)) {
    while (next < fixed.length && fixed[next]!.end <= m.index) covered = Math.max(covered, fixed[next++]!.end);
    if (m.index < covered) continue;
    const stop = fixed[next];
    if (stop && stop.start <= m.index) continue;
    const run = stop && stop.start < m.index + m[0].length ? text.slice(m.index, stop.start) : m[0];
    if (run.search(DOTS) < 0) continue;
    const end = m.index + run.length;
    if (text[end] === "@") continue; // ชื่อหน้า @ (`bank.com@evil.co/pay`) — ปลายทางจริงอยู่หลัง @
    AFTER_HOST.lastIndex = end;
    const tail = stop && stop.start === end ? "" : AFTER_HOST.exec(text)![0].replace(TAIL_MARKS, "");
    const strong = /^(?::\d|[\\/])/.test(tail);
    if (text[m.index - 1] === "@" && !strong) continue; // อีเมล · ชื่อบัญชี
    const links: LinkSeen[] = [];
    let used = false;
    for (const h of hostsOf(run, strong)) {
      const l = parsed(`https://${h.host}${h.atEnd ? tail : ""}`) ?? unreadable(`${h.host}${h.atEnd ? tail : ""}`);
      links.push(l);
      used ||= h.atEnd;
    }
    if (links.length === 0) continue;
    covered = end + (used ? tail.length : 0);
    out.push({ start: m.index, end: covered, links });
  }
  return [...out, ...fixed].sort((a, b) => a.start - b.start);
}

/** ช่วงของข้อความที่เป็นลิงก์เว็บ [เริ่ม, จบ) — ตัวปิดเลขบัตรของขวัญห้ามแตะ (ชื่อโดเมนจริงต้องอ่านได้) */
export const linkRanges = (text: string): [number, number][] => addresses(text).filter((a) => a.links.some((l) => l.hosts.length > 0)).map((a) => [a.start, a.end]);

// ───────────────────────── บรรทัดลิงก์ ─────────────────────────

/** ตัวแปรที่ตัวส่งแทน → ค่าที่รู้แน่ตอนอนุมัติ (`null` = ขึ้นกับคนรับ/ว่างได้) · ชื่อที่ไม่อยู่ในนี้ = ส่งออกไปทั้งวงเล็บ */
export type MessageVars = Readonly<Record<string, string | null>>;

const VAR = /\{([^{}]+)\}/g;
/** แทนตัวแปรแบบเดียวกับตัวส่ง (`renderMessage` · `renderJourneyMessage` · `renderTemplate`) */
const fill = (raw: string, vars: MessageVars, unknown: (name: string) => string): string =>
  raw.replace(VAR, (whole, key: string) => { const k = key.trim(); return Object.hasOwn(vars, k) ? (vars[k] ?? unknown(k)) : whole; });

/** ข้อความนี้ใช้ตัวแปรนี้ไหม */
export const usesVar = (raw: string, name: string): boolean => [...raw.matchAll(VAR)].some((m) => m[1]!.trim() === name);

/**
 * ปลายทางไม่ซ้ำของทุกลิงก์ที่ลูกค้าจะเห็น · `null` = ไม่มีลิงก์
 *   ตัวแปรที่ยังไม่รู้ค่าอ่านสองแบบ: มีค่า (แสดงเป็น `{ชื่อ}`) และว่าง (`evi{voucher}l.co` = evil.co) · อยู่ในชื่อโดเมน = มีคำเตือน
 *   มีอักขระซ่อน = อ่านทั้งแบบตัดทิ้งและแบบที่มันคั่นคำ (โปรแกรมปลายทางทำได้ทั้งสองแบบ)
 * เกิน 5 = 5 ลิงก์แรก แล้วบอกทุกโดเมนที่ยังไม่ได้แสดง · เป็นข้อมูลเสริม: เนื้อเต็มอยู่บรรทัดก่อนหน้าเสมอ
 */
export function messageLinks(raw: string, vars: MessageVars = {}): string | null {
  const found = new Map<string, Set<string>>();
  // ป้ายแทนตัวแปรในชื่อโดเมน: อักษร a–z ล้วนที่ไม่มีในข้อความ
  const names: string[] = [];
  let mark = "zq";
  while (raw.toLowerCase().includes(mark)) mark = `${mark}${"xkjv"[mark.length % 4]}`;
  const markOf = (name: string) => { if (!names.includes(name)) names.push(name); return `${mark}${String.fromCharCode(97 + (names.indexOf(name) % 26))}q`; };
  const unmark = (t: string) => names.reduce((s, name, i) => s.replaceAll(`${mark}${String.fromCharCode(97 + (i % 26))}q`, `{${name}}`), t);
  const known = new Set<string>();
  const read = (text: string, onlyNew: boolean) => {
    const hidden = text.search(HIDDEN) >= 0;
    for (const t of hidden ? [text.replace(HIDDEN, ""), text.replace(HIDDEN, " ")] : [text]) {
      for (const { links } of addresses(t)) for (const l of links) {
        if (onlyNew && l.hosts.length > 0 && l.hosts.every((h) => known.has(h))) continue;
        const inHost = names.filter((_n, i) => l.hosts[0]?.includes(`${mark}${String.fromCharCode(97 + (i % 26))}q`));
        const label = `${unmark(l.text)}${inHost.length > 0 ? ` (โดเมนขึ้นกับค่าของ ${inHost.map((n) => `{${n}}`).join(" ")})` : ""}`;
        const had = found.get(label) ?? new Set<string>();
        found.set(label, had);
        for (const h of l.hosts) { known.add(h); had.add(unmark(h)); }
      }
    }
  };
  read(fill(raw, vars, markOf), false);
  if (names.length > 0) read(fill(raw, vars, () => ""), true);
  if (found.size === 0) return null;
  const links = [...found];
  const more = links.slice(LINKS_MAX);
  // ชื่อโดเมนที่ 5 ลิงก์แรกแสดงแล้วแสดงซ้ำได้ (บอกว่าที่เหลือไปไหนให้ครบ)
  const rest = [...new Set(more.flatMap(([, hosts]) => [...hosts]))].map(hostWithNote).join(", ");
  return `${links.slice(0, LINKS_MAX).map(([text]) => text).join(", ")}${more.length > 0 ? ` และอีก ${more.length} ลิงก์${rest ? `ไปที่ ${rest}` : ""}` : ""}`;
}
