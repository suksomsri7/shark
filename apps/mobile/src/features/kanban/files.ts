// ไฟล์แนบของการ์ด: ขีดจำกัด · ชนิด · ที่อยู่ที่เปิดได้ · อ่านไฟล์ในเครื่องเป็น base64 — ล้วน ไม่แตะ React/โมดูล native (ข้อสอบ: apps/mobile/qc/kanban-k7f-logic.mjs)
//   ตัวเลือกไฟล์/กล้องอยู่ใน filePick.ts (จอเรียก) เพื่อให้ store และ hook ทดสอบได้โดยไม่มีโมดูลของเครื่อง

import { readyInTurns } from "./photoBytes";

/** เซิร์ฟเวอร์รับ 20 ไฟล์ต่อการ์ด (kanban/limits.ts attachmentsPerCard) */
export const FILES_PER_CARD = 20;
/** 🔴 เซิร์ฟเวอร์รับไฟล์ละ 10MB (attachmentMaxBytes) แต่คำขอเป็น base64 ใน JSON (โต 4/3) และโฮสต์ตัดคำขอที่เกิน ~4.5MB ก่อนถึงโค้ดเรา
 *  ⇒ ส่งได้จริงราว 3.3MB · ตั้ง 3MB (เท่า crm/scan-card) จนกว่าฐานจะมีทางส่งไฟล์ (CONTRACT 8.7) */
export const FILE_MAX_MB = 3;
export const FILE_MAX_BYTES = FILE_MAX_MB * 1024 * 1024;
/** ส่งไฟล์บนเน็ตช้าใช้เวลานานกว่าคำสั่งทั่วไป */
export const UPLOAD_MS = 120_000;

/** ชนิดที่เซิร์ฟเวอร์รับจริง = `ALLOWED_UPLOAD_TYPES` ∩ `bytesMatchDeclaredType` (SVG ไม่ผ่านด่านที่สอง) · ไม่มี HEIC: เซิร์ฟเวอร์รับ แต่แอปตัดพิกัดออกไม่ได้และหลายเครื่องเปิดไม่ได้ */
export const FILE_TYPES: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/plain": "txt",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};
const TYPE_OF_EXT: Record<string, string> = { jpeg: "image/jpeg", ...Object.fromEntries(Object.entries(FILE_TYPES).reverse().map(([type, ext]) => [ext, type])), webm: "audio/webm" };
const extOf = (name: string): string => /\.([a-z0-9]{1,5})$/i.exec(name.trim())?.[1]?.toLowerCase() ?? "";
/** ชนิดของไฟล์ที่เลือก · เครื่องไม่บอก/บอกกว้าง ๆ = ดูนามสกุล · เครื่องบอกชนิดอื่นชัดเจน = เชื่อเครื่อง (ไฟล์เปลี่ยนนามสกุล) */
export function typeOf(mime: string | null | undefined, name: string): string {
  const m = (mime ?? "").split(";")[0]!.trim().toLowerCase();
  if (m === "image/jpg") return "image/jpeg";
  if (m in FILE_TYPES) return m;
  const vague = !m || m === "application/octet-stream" || m === "application/zip" || m.startsWith("audio/");
  return (vague ? TYPE_OF_EXT[extOf(name)] : undefined) ?? m;
}
const NAME_MAX = 200;
/** ชื่อที่ส่ง: ไม่ว่าง ไม่เกินเพดานของคำสั่ง · รูปที่เครื่องแปลงเป็น JPEG ให้แล้วยังชื่อ .HEIC = เปลี่ยนนามสกุลตามชนิดจริง */
export function nameOf(raw: string | null | undefined, type: string, fallback: string): string {
  const ext = FILE_TYPES[type] ?? "";
  let n = (raw ?? "").trim() || fallback;
  if ((type.startsWith("image/") || type === "application/pdf") && ext && TYPE_OF_EXT[extOf(n)] !== type) n = `${n.replace(/\.[a-z0-9]{1,5}$/i, "")}.${ext}`;
  if (n.length <= NAME_MAX) return n;
  const e = extOf(n);
  return e ? `${n.slice(0, NAME_MAX - e.length - 1)}.${e}` : n.slice(0, NAME_MAX);
}

/** ไฟล์ที่ผู้ใช้เลือก · size 0 = ไม่รู้/เชื่อไม่ได้ (ตรวจตอนอ่านจริง — รูปจากกล้อง/คลังเป็น 0 เสมอ) */
export type Picked = { uri: string; name: string; type: string; size: number };
/** ส่งไม่ได้เพราะตัวไฟล์ — ไม่เคยถึงเซิร์ฟเวอร์ */
export type FileNo = "type" | "big" | "empty" | "full" | "gone" | "heic" | "broken" | /** ออกจากระบบ/สลับบัญชีก่อนถึงคิวส่ง */ "left";
const HEIC = /^image\/hei[cf]$/;
export class FileError extends Error {
  constructor(readonly why: FileNo) {
    super(why);
  }
}
/** `room` = แนบได้อีกกี่ไฟล์ */
export function sortPicked(list: Picked[], room: number): { ok: Picked[]; no: { name: string; why: FileNo }[] } {
  const ok: Picked[] = [];
  const no: { name: string; why: FileNo }[] = [];
  for (const f of list) {
    const why: FileNo | null = HEIC.test(f.type) ? "heic" : !(f.type in FILE_TYPES) ? "type" : f.size > FILE_MAX_BYTES ? "big" : ok.length >= room ? "full" : null;
    if (why) no.push({ name: f.name, why });
    else ok.push(f);
  }
  return { ok, no };
}

/** "820 KB" · "1.2 MB" */
export const sizeText = (n: number): string => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace(/\.0$/, "")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** โฮสต์ที่ไฟล์ของร้านอยู่จริง (SHARK_BUNNY_CDN ของ production) + โดเมนของเรา · อื่น ๆ = ไม่เปิดและไม่โหลดรูปย่อ */
const OUR_HOSTS = ["shark-in-th.b-cdn.net", "shark.in.th", "lekha.plus"];
/** ที่อยู่ไฟล์ที่แอปเปิดได้: https + โฮสต์ของเรา (ไม่มีชื่อผู้ใช้/พอร์ตปน) */
export function ourFile(url: string | null | undefined): boolean {
  const host = /^https:\/\/([a-z0-9.-]+)(?:[/?#][^\s\\]*)?$/i.exec(url ?? "")?.[1]?.toLowerCase();
  return !!host && OUR_HOSTS.some((h) => host === h || (h !== OUR_HOSTS[0] && host.endsWith(`.${h}`)));
}

/** อ่านเข้ามาได้มากสุด (รูปที่กล้องต่อวิดีโอไว้ท้ายไฟล์ เล็กลงหลังตัดข้อมูลแฝง) */
const READ_MAX_BYTES = 12 * 1024 * 1024;
/** ไฟล์ในเครื่อง → base64 ล้วน (ไม่มี `data:`) · XMLHttpRequest + FileReader ของ React Native เอง ⇒ ไม่ต้องใช้โมดูลเพิ่ม (รับทั้ง file:// และ content://) */
function readBase64(uri: string): Promise<string> {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.onerror = () => no(new FileError("gone"));
    x.onload = () => {
      const blob = x.response as (Blob & { close?: () => void }) | null;
      const quit = (why: FileNo) => {
        blob?.close?.();
        no(new FileError(why));
      };
      if (!blob) return quit("gone");
      if (!blob.size) return quit("empty");
      if (blob.size > READ_MAX_BYTES) return quit("big");
      const r = new FileReader();
      r.onerror = () => quit("gone");
      r.onload = () => {
        blob.close?.();
        const s = String(r.result);
        ok(s.slice(s.indexOf(",") + 1));
      };
      r.readAsDataURL(blob);
    };
    x.responseType = "blob";
    x.open("GET", uri);
    x.send();
  });
}
/** เนื้อคำขอของ attachments.create จากไบต์จริง: ชนิดและนามสกุลตามหัวไฟล์ · รูปไม่มีพิกัด/ข้อมูลแฝง · 3MB วัดหลังตัดแล้ว */
export async function bodyOf(f: Picked): Promise<{ filename: string; contentType: string; dataBase64: string }> {
  const r = await readyInTurns(await readBase64(f.uri), f.type, FILE_MAX_BYTES);
  if (typeof r === "string") throw new FileError(r === "type" && f.type.startsWith("image/") ? "broken" : r); // เลือกรูปมาแต่เนื้อไม่ใช่รูปที่รู้จัก: อย่าตอบว่า "แนบได้เฉพาะรูป"
  if (r.size > FILE_MAX_BYTES) throw new FileError("big");
  return { filename: nameOf(f.name, r.type, "file"), contentType: r.type, dataBase64: r.b64 };
}
/** ลองใหม่ด้วยไฟล์เดิมแล้วมีโอกาสผ่านไหม · ตัวไฟล์มีปัญหา หรือเซิร์ฟเวอร์ตรวจเนื้อแล้วไม่รับ (400 413 415 422) = ไม่มี ต้องเลือกไฟล์ใหม่ */
export const canRetry = (e: unknown): boolean => (e instanceof FileError ? e.why === "gone" || e.why === "left" : ![400, 413, 415, 422].includes((e as { status?: number } | null)?.status ?? 0));
