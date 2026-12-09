// TRIPS T1.5 รอบ b ▸ ที่เก็บในเครื่องของจอเช็กอิน (ใบ §4 "ออฟไลน์" · มติรอบ 1 M7 · มติรอบ 3 D9)
//   ฐาน IndexedDB `shark-trips-ops:<ร้านหรือหน่วย>:<รอบ>` · store `roster` (ต่อการจอง) · `queue` (เหตุการณ์เช็กอินที่ยังไม่ได้ผลจากเซิร์ฟเวอร์) · `meta` (หัวรอบ · อายุลิงก์ · X18)
//   🔴 PDPA (OQ193): เก็บเฉพาะ ชื่อย่อ · รหัสการจอง · digest ของ QR · ที่นั่ง/ประเภทคน · จุดรับ+เวลา · ธงเอกสาร/ค้างชำระ (boolean) — ไม่มีเบอร์/เอกสาร/สุขภาพ/ยอดเงิน
//   🔴 ล้างทั้งฐานเมื่อ: ลิงก์หมดอายุ/เพิกถอน/ใช้ไม่ได้ · รอบปิดแล้วและคิวว่าง · ร้านปิด offlineCheckin (ไม่เก็บตั้งแต่แรก)
//   ไม่มี service worker (แบบ POS) ⇒ ต้องเปิดหน้าก่อนเสียสัญญาณ · เปิดฐานไม่ได้ (เบราว์เซอร์ในแอปแชท/โหมดส่วนตัว) ⇒ null (จอแจ้ง G8)

export type StoredRow = {
  bookingId: string;
  code: string;
  voucherDigest: string | null;
  bookerShort: string | null;
  seats: number;
  paxTypes: { label: { th: string; en: string | null }; qty: number }[];
  checkedInPax: number;
  checkinEpoch: number;
  docsIncomplete: boolean;
  unpaid: boolean;
  pickup: { place: string; time: string } | null;
};
export type StoredMeta = {
  departure: { id: string; title: { th: string; en: string | null }; localDate: string; timeText: string; startsAt: string; endsAt: string; cancelled: boolean; closedAt: string | null };
  shopName: string;
  offlineCheckin: boolean;
  otherDay: boolean;
  truncated: boolean;
  expiresAt: string | null;
  savedAt: string;
};
export type QueueItem = { eventKey: string; bookingId: string; paxCount: number; deviceId: string; epoch: number; deviceAt: string; late?: boolean };

const VERSION = 1;
const req = <T,>(r: IDBRequest<T>): Promise<T> => new Promise((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
const done = (tx: IDBTransaction): Promise<void> => new Promise((ok, bad) => { tx.oncomplete = () => ok(); tx.onerror = () => bad(tx.error); tx.onabort = () => bad(tx.error); });

export const opsDbName = (scope: string, departureId: string) => `shark-trips-ops:${scope}:${departureId}`;

export type OpsStore = {
  load(): Promise<{ meta: StoredMeta | null; rows: StoredRow[]; queue: QueueItem[] }>;
  saveRoster(meta: StoredMeta, rows: StoredRow[]): Promise<void>;
  putQueue(items: QueueItem[]): Promise<void>;
  dropQueue(keys: string[]): Promise<void>;
  wipe(): Promise<void>;
  close(): void;
};

/** เปิดฐาน (ตรวจความพร้อมจริง · D9 ไม่ดู user-agent) · ไม่ได้ ⇒ null */
export async function openOpsStore(name: string): Promise<OpsStore | null> {
  if (typeof indexedDB === "undefined") return null;
  let db: IDBDatabase;
  try {
    const r = indexedDB.open(name, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("roster")) d.createObjectStore("roster", { keyPath: "bookingId" });
      if (!d.objectStoreNames.contains("queue")) d.createObjectStore("queue", { keyPath: "eventKey" });
      if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
    };
    db = await req(r);
    // ทดสอบเขียนจริง (บางเบราว์เซอร์เปิดได้แต่เขียนไม่ได้)
    const tx = db.transaction("meta", "readwrite");
    tx.objectStore("meta").put(Date.now(), "probe");
    await done(tx);
  } catch {
    return null;
  }
  return {
    async load() {
      const tx = db.transaction(["roster", "queue", "meta"], "readonly");
      const [meta, rows, queue] = await Promise.all([req(tx.objectStore("meta").get("meta")), req(tx.objectStore("roster").getAll()), req(tx.objectStore("queue").getAll())]);
      return { meta: (meta as StoredMeta | undefined) ?? null, rows: rows as StoredRow[], queue: (queue as QueueItem[]).sort((a, b) => a.deviceAt.localeCompare(b.deviceAt)) };
    },
    async saveRoster(meta, rows) {
      const tx = db.transaction(["roster", "meta"], "readwrite");
      const st = tx.objectStore("roster");
      st.clear();
      for (const r of rows) st.put(r);
      tx.objectStore("meta").put(meta, "meta");
      await done(tx);
    },
    async putQueue(items) {
      const tx = db.transaction("queue", "readwrite");
      for (const i of items) tx.objectStore("queue").put(i);
      await done(tx);
    },
    async dropQueue(keys) {
      if (!keys.length) return;
      const tx = db.transaction("queue", "readwrite");
      for (const k of keys) tx.objectStore("queue").delete(k);
      await done(tx);
    },
    close() {
      try {
        db.close();
      } catch {
        /* ปิดแล้ว */
      }
    },
    async wipe() {
      try {
        db.close();
      } catch {
        /* ปิดแล้ว */
      }
      await new Promise<void>((ok) => {
        const r = indexedDB.deleteDatabase(name);
        r.onsuccess = r.onerror = r.onblocked = () => ok();
      });
    },
  };
}
const PREFIX = "shark-trips-ops:";
const KEEP_DAYS_MS = 7 * 86_400_000;
/**
 * มติรอบ 7 ข้อ 6 ▸ กวาดฐานในเครื่องของใบนี้ตอนเปิดหน้า: ลิงก์หมดอายุแล้ว (meta.expiresAt) หรือบันทึกล่าสุดเก่ากว่า 7 วัน (meta.savedAt) ⇒ ลบทั้งฐาน ·
 * ฐานที่ไม่มี meta + คิวว่าง ⇒ ลบ · ข้ามชื่อใน keep (ฐานของหน้าที่เปิดอยู่) · เบราว์เซอร์ไม่มี indexedDB.databases() ⇒ ไม่ทำ (ไม่เดาชื่อ)
 */
export async function sweepOpsStores(now: Date, keep: readonly string[] = []): Promise<number> {
  if (typeof indexedDB === "undefined" || typeof indexedDB.databases !== "function") return 0;
  let list: IDBDatabaseInfo[];
  try {
    list = await indexedDB.databases();
  } catch {
    return 0;
  }
  let n = 0;
  for (const info of list) {
    const name = info.name;
    if (!name || !name.startsWith(PREFIX) || keep.includes(name) || name.startsWith(`${PREFIX}sel:`)) continue;
    const s = await openOpsStore(name);
    if (!s) continue;
    try {
      const { meta, queue } = await s.load();
      const savedAt = meta ? Date.parse(meta.savedAt) : NaN;
      const expired = !!meta?.expiresAt && Date.parse(meta.expiresAt) <= now.getTime();
      const stale = meta ? !Number.isFinite(savedAt) || now.getTime() - savedAt > KEEP_DAYS_MS : queue.length === 0;
      if (expired || stale) {
        await s.wipe();
        n++;
      } else s.close();
    } catch {
      s.close();
    }
  }
  return n;
}

/** ลบฐานตามชื่อ (ใช้ตอนลิงก์ใช้ไม่ได้ก่อนเปิดฐาน) */
export async function wipeOpsStore(name: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await new Promise<void>((ok) => {
    try {
      const r = indexedDB.deleteDatabase(name);
      r.onsuccess = r.onerror = r.onblocked = () => ok();
    } catch {
      ok();
    }
  });
}

/** sha256 hex ของ payload QR (เทียบกับ voucherDigest ในเครื่อง · payload ดิบไม่ออกจากเครื่อง) */
export async function sha256Hex(text: string): Promise<string | null> {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}
/** รหัสเครื่อง (สุ่มครั้งแรก · เก็บ localStorage · ไม่มี ⇒ สุ่มต่อหน้า) */
export function deviceIdOf(): string {
  const make = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID().replace(/-/g, "").slice(0, 24) : Math.random().toString(36).slice(2, 14));
  try {
    const k = "shark-trips-ops-device";
    const v = localStorage.getItem(k);
    if (v && /^[A-Za-z0-9]{8,64}$/.test(v)) return v;
    const n = make();
    localStorage.setItem(k, n);
    return n;
  } catch {
    return make();
  }
}
export const newEventKey = (deviceId: string): string => `ck:${deviceId}:${typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`}`.slice(0, 120);
