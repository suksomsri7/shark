// ไบต์ของไฟล์ที่จะแนบ: ดูชนิดจากหัวไฟล์จริง · ตัดข้อมูลแฝง (พิกัดที่ถ่าย เครื่องที่ใช้ ภาพซ้อน) ออกจากรูปก่อนส่ง — ล้วน ไม่แตะ React/โมดูลของเครื่อง (ข้อสอบ: apps/mobile/qc/kanban-k7f-logic.mjs)
//   ทำไม: ลิงก์ไฟล์ของการ์ดเปิดได้โดยไม่ล็อกอินและไม่หมดอายุ (ลบจากการ์ดแล้วยังเปิดได้) และตัวเลือกรูปของ Android คัดลอกพิกัดกลับเข้าไฟล์ที่บีบแล้ว
//   🔴 ทำบนเธรดเดียวกับจอ ⇒ งานทุกชิ้นเป็นก้อนเล็ก (generator หยุดได้ทุก `yield`) · แอปใช้ `readyInTurns` ซึ่งคืนเธรดให้จอเป็นระยะ · `ready` `clean*` รวดเดียว = ข้อสอบเท่านั้น
//   ตัดเฉพาะส่วนหัว ไม่ถอดรหัสภาพ ⇒ ภาพเหมือนเดิมทุกจุด · คงทิศภาพ (Orientation) และโปรไฟล์สี (ICC)

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const VAL = new Uint8Array(128);
for (let i = 0; i < 64; i++) VAL[ABC.charCodeAt(i)] = i;

/** งานที่หยุดพักได้ */
type Work<T> = Generator<void, T, void>;
/** ก้อนละไม่กี่มิลลิวินาทีบนมือถือ */
const STEP = 32 * 1024;
const LOOPS = 1024;
/** ทำรวดเดียว */
function run<T>(w: Work<T>): T {
  for (;;) {
    const r = w.next();
    if (r.done) return r.value;
  }
}
const TURN_MS = 16;
const nextTurn = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));
/** ทำทีละไม่เกิน ~16 มิลลิวินาที แล้วให้จอวาด/รับนิ้วก่อนทำต่อ */
async function inTurns<T>(w: Work<T>, rest: () => Promise<void>): Promise<T> {
  for (;;) {
    const from = Date.now();
    do {
      const r = w.next();
      if (r.done) return r.value;
    } while (Date.now() - from < TURN_MS);
    await rest();
  }
}

function* decode(s: string): Work<Uint8Array> {
  const pad = s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0;
  const out = new Uint8Array((s.length / 4) * 3 - pad);
  for (let i = 0, o = 0; i < s.length; i += 4) {
    if (i % STEP === 0) yield;
    const n = (VAL[s.charCodeAt(i)]! << 18) | (VAL[s.charCodeAt(i + 1)]! << 12) | (VAL[s.charCodeAt(i + 2)]! << 6) | VAL[s.charCodeAt(i + 3)]!;
    out[o++] = n >> 16;
    out[o++] = n >> 8;
    out[o++] = n;
  }
  return out;
}
export const fromBase64 = (s: string): Uint8Array => run(decode(s));
function* encode(b: Uint8Array): Work<string> {
  const parts: string[] = [];
  const buf = new Uint8Array(8192);
  let k = 0;
  const flush = () => {
    parts.push(String.fromCharCode(...buf.subarray(0, k)));
    k = 0;
  };
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    buf[k++] = ABC.charCodeAt(n >> 18);
    buf[k++] = ABC.charCodeAt((n >> 12) & 63);
    buf[k++] = i + 1 < b.length ? ABC.charCodeAt((n >> 6) & 63) : 61;
    buf[k++] = i + 2 < b.length ? ABC.charCodeAt(n & 63) : 61;
    if (k === buf.length) {
      flush();
      yield;
    }
  }
  flush();
  return parts.join("");
}
export const toBase64 = (b: Uint8Array): string => run(encode(b));

const text = (b: Uint8Array, at: number, n: number): string => String.fromCharCode(...b.subarray(at, at + n));
/** ชนิดจากหัวไฟล์ · null = ไม่รู้จัก (เอกสาร เสียง ข้อความ — ใช้ชนิดที่เครื่องบอก) */
export function sniff(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (text(b, 0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (/^GIF8[79]a/.test(text(b, 0, 6))) return "image/gif";
  if (text(b, 0, 4) === "RIFF" && text(b, 8, 4) === "WEBP") return "image/webp";
  if (text(b, 4, 4) === "ftyp" && /^(hei[cxms]|hev[cxm]|mif1|msf1)$/.test(text(b, 8, 4))) return "image/heic";
  if (text(b, 4, 4) === "ftyp" && /^avi[fs]$/.test(text(b, 8, 4))) return "image/avif";
  if (text(b, 0, 4) === "%PDF") return "application/pdf";
  return null;
}

type Cut = [from: number, to: number];
/** ช่วงที่ติดกันรวมเป็นช่วงเดียว */
function add(keep: (Cut | Uint8Array)[], from: number, to: number): void {
  const last = keep[keep.length - 1];
  if (last && !(last instanceof Uint8Array) && last[1] === from) last[1] = to;
  else keep.push([from, to]);
}
function join(b: Uint8Array, keep: (Cut | Uint8Array)[]): Uint8Array {
  const parts = keep.map((k) => (k instanceof Uint8Array ? k : b.subarray(k[0], k[1])));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** ค่า Orientation (1–8) ในส่วน EXIF ที่เริ่มที่ `at` (ไบต์แรกของ "Exif\0\0") · อ่านไม่ออก = 1 */
function orientationAt(b: Uint8Array, at: number, end: number): number {
  const t = at + 6;
  const le = text(b, t, 2) === "II";
  const u16 = (i: number) => (i + 2 > end ? 0 : le ? b[i]! | (b[i + 1]! << 8) : (b[i]! << 8) | b[i + 1]!);
  const u32 = (i: number) => (le ? u16(i) + u16(i + 2) * 65536 : u16(i) * 65536 + u16(i + 2));
  const ifd = t + u32(t + 4);
  for (let i = 0, n = u16(ifd); i < n; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > end) break;
    if (u16(e) === 0x0112) {
      const v = u16(e + 8);
      return v >= 1 && v <= 8 ? v : 1;
    }
  }
  return 1;
}
/** ส่วน EXIF ที่มีแท็กเดียว: Orientation */
const onlyTurn = (v: number): Uint8Array => new Uint8Array([0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, v, 0, 0, 0, 0, 0, 0]);

/** JPEG: คงเฉพาะ APP0 · โปรไฟล์สี · Adobe · ตารางและภาพ — ทิ้ง EXIF XMP IPTC หมายเหตุ และทุกอย่างหลังจบภาพหลัก (ภาพซ้อน/วิดีโอที่กล้องต่อท้าย มีพิกัดของตัวเอง) · null = โครงไฟล์เสีย */
function* jpeg(b: Uint8Array): Work<Uint8Array | null> {
  const keep: (Cut | Uint8Array)[] = [[0, 2]];
  let n0 = 0;
  let turn = 1;
  let seen = false; // เจอภาพแล้ว
  let i = 2;
  while (i < b.length) {
    if (++n0 % LOOPS === 0) yield;
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) if (++i % STEP === 0) yield; // ไบต์เติม
    const m = b[i + 1];
    if (m === undefined) break;
    if (m === 0xd9) {
      add(keep, i, i + 2);
      break;
    }
    const n = i + 3 < b.length ? (b[i + 2]! << 8) | b[i + 3]! : 0;
    const end = i + 2 + n;
    if (n < 2 || end > b.length) return null;
    if (m === 0xe1 && text(b, i + 4, 6) === "Exif\0\0") turn = turn === 1 ? orientationAt(b, i + 4, end) : turn;
    const app = m >= 0xe0 && m <= 0xef;
    if (m === 0xfe || (app && m !== 0xe0 && m !== 0xee && !(m === 0xe2 && text(b, i + 4, 12) === "ICC_PROFILE\0"))) {
      i = end;
      continue;
    }
    if (m === 0xe0 && text(b, i + 4, 5) !== "JFIF\0") {
      i = end; // ส่วนขยายของ APP0 เก็บภาพย่อ
      continue;
    }
    if (m !== 0xda) {
      add(keep, i, end);
      i = end;
      continue;
    }
    // เนื้อภาพ: ยาวจนเจอเครื่องหมายถัดไปที่ไม่ใช่ FF00 (ไบต์จริง) หรือ RST
    seen = true;
    let j = end;
    while (j < b.length) {
      if (++n0 % LOOPS === 0) yield;
      const f = b.indexOf(0xff, j);
      if (f < 0 || f + 1 >= b.length) {
        j = b.length;
        break;
      }
      const x = b[f + 1]!;
      if (x === 0 || (x >= 0xd0 && x <= 0xd7)) j = f + 2;
      else if (x === 0xff) j = f + 1;
      else {
        j = f;
        break;
      }
    }
    add(keep, i, j);
    i = j;
  }
  if (!seen) return null;
  if (turn !== 1) {
    const first = keep[0] as Cut;
    keep.splice(0, 1, [0, 2], onlyTurn(turn), [2, first[1]]);
  }
  return join(b, keep);
}
export const cleanJpeg = (b: Uint8Array): Uint8Array | null => run(jpeg(b));

/** PNG: ทิ้ง eXIf และข้อความแฝง (XMP อยู่ใน iTXt) และทุกอย่างหลัง IEND */
function* png(b: Uint8Array): Work<Uint8Array | null> {
  const keep: Cut[] = [[0, 8]];
  let n0 = 0;
  for (let i = 8; i + 12 <= b.length; ) {
    if (++n0 % LOOPS === 0) yield;
    const n = b[i]! * 16777216 + ((b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!);
    const type = text(b, i + 4, 4);
    const end = i + 12 + n;
    if (end > b.length) return null;
    if (!/^(eXIf|tEXt|zTXt|iTXt|tIME)$/.test(type)) add(keep, i, end);
    if (type === "IEND") return join(b, keep);
    i = end;
  }
  return null;
}

export const cleanPng = (b: Uint8Array): Uint8Array | null => run(png(b));

/** WebP: ทิ้งส่วน EXIF และ XMP · แก้ธงและขนาดรวมให้ตรง */
function* webp(b: Uint8Array): Work<Uint8Array | null> {
  const keep: Cut[] = [[0, 12]];
  let n0 = 0;
  let parts = 0;
  for (let i = 12; i + 8 <= b.length; ) {
    if (++n0 % LOOPS === 0) yield;
    const n = b[i + 4]! + b[i + 5]! * 256 + b[i + 6]! * 65536 + b[i + 7]! * 16777216;
    const end = i + 8 + n + (n % 2);
    if (i + 8 + n > b.length) return null;
    if (!/^(EXIF|XMP )$/.test(text(b, i, 4))) {
      add(keep, i, Math.min(end, b.length));
      parts++;
    }
    i = end;
  }
  if (!parts) return null;
  const out = join(b, keep);
  if (text(out, 12, 4) === "VP8X") out[20] = out[20]! & ~0x0c;
  const size = out.length - 8;
  out.set([size & 255, (size >> 8) & 255, (size >> 16) & 255, (size >> 24) & 255], 4);
  return out;
}
export const cleanWebp = (b: Uint8Array): Uint8Array | null => run(webp(b));
const CLEAN: Record<string, (b: Uint8Array) => Work<Uint8Array | null>> = { "image/jpeg": jpeg, "image/png": png, "image/webp": webp };

/** ไบต์ที่จะส่งจริง · `b64` = ใช้ของเดิมได้ทั้งก้อน (ไม่ใช่รูป) · "heic" = มีพิกัดที่ตัดไม่ได้ · "broken" = แยกส่วนของรูปไม่ออก จึงตัดไม่ได้ · "type" = ชนิดที่บอกเป็นรูป/PDF แต่เนื้อไม่ใช่ */
type Ready = { type: string; b64: string; size: number } | "heic" | "broken" | "type" | "big";
function* prepare(b64: string, said: string, max = Infinity): Work<Ready> {
  const type = sniff(fromBase64(b64.slice(0, 64)));
  const whole = { b64, size: (b64.length / 4) * 3 - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0) };
  if (type === "image/heic") return "heic";
  if (type === "image/avif") return "type";
  if (type === null) return said.startsWith("image/") || said === "application/pdf" ? "type" : { type: said, ...whole };
  const clean = CLEAN[type];
  if (!clean) return { type, ...whole };
  const out = yield* clean(yield* decode(b64));
  if (!out) return "broken";
  if (out.length > max) return "big"; // ส่งไม่ได้อยู่แล้ว ไม่ต้องเข้ารหัส
  // ไม่มีอะไรถูกตัด = ไบต์เดิม ไม่ต้องเข้ารหัสใหม่ (WebP อาจถูกแก้ธงโดยความยาวเท่าเดิม)
  if (out.length === whole.size && type !== "image/webp") return { type, ...whole };
  return { type, b64: yield* encode(out), size: out.length };
}
export const ready = (b64: string, said: string): Ready => run(prepare(b64, said));
/** ที่แอปใช้: จอไม่ค้างระหว่างเตรียมรูป · `rest` = วิธีคืนเธรด (ข้อสอบวัดเวลาแต่ละช่วง) · `max` = ขนาดหลังตัดที่ส่งได้ */
export const readyInTurns = (b64: string, said: string, max = Infinity, rest: () => Promise<void> = nextTurn): Promise<Ready> => inTurns(prepare(b64, said, max), rest);
