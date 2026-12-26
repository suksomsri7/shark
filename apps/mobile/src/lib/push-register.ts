// ลงทะเบียนรับ push — ขอ permission + Expo push token → POST /api/mobile/push/register
// เรียกหลังเข้าโซนกิจการ ((app)/_layout) · best-effort: ปฏิเสธ permission/พลาด = เงียบ ไม่กวน UX
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { api } from "@/src/api/client";
import { calActionOf, handleCalAction, registerCalCategories } from "@/src/lib/cal-notify";
import { getOwnAi, isHiddenWhenOff } from "@/src/lib/own-ai-core";

// 🔴 projectId ต้องอ่านจาก app.json เสมอ ห้ามพิมพ์ซ้ำในโค้ด (บทเรียน 22 ส.ค.)
// เดิมฮาร์ดโค้ด `c24ec712-…` = โปรเจกต์ของบัญชี @siamdive ที่เลิกใช้ไปตั้งแต่ย้ายบัญชี 20 ส.ค.
// → ขอ token ด้วย id ที่แอปไม่ได้เป็นเจ้าของ = ลงทะเบียน push ไม่ติด (และ catch กลืนเงียบ)
const PROJECT_ID: string | undefined =
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId
  ?? (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;

let registered = false;
let lastToken: string | null = null;

export async function registerPush(): Promise<void> {
  void registerCalCategories(); // CAL2.8: ปุ่มลัดของเตือนปฏิทิน (SEC_CAL / SEC_CAL_CALL) · ไม่ต้องรอ permission
  if (registered) return;
  try {
    const token = await currentPushToken({ ask: true });
    if (!token) return;
    await api("/api/mobile/push/register", { body: { expoToken: token, platform: Platform.OS } });
    registered = true;
  } catch {
    // เงียบ — ลงทะเบียนใหม่ครั้งหน้าได้เสมอ
  }
}

/**
 * token ของเครื่องนี้ — ใช้ตอน logout เพื่อบอกเซิร์ฟเวอร์ให้ลบทะเบียนเครื่องทิ้ง
 * ask=false (ค่าเริ่มต้น) จะไม่เด้งขอ permission ใหม่ — logout ไม่ควรถามอะไรผู้ใช้
 */
export async function currentPushToken(opts?: { ask?: boolean }): Promise<string | null> {
  if (lastToken) return lastToken;
  try {
    if (!Device.isDevice) return null; // simulator ไม่มี push token
    if (!PROJECT_ID) return null;
    // Android 13+: ต้องมี channel ก่อน ระบบถึงจะเด้งขอสิทธิ์แจ้งเตือน
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Lekaa",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let status = (await Notifications.getPermissionsAsync()).status;
    if (status !== "granted") {
      if (!opts?.ask) return null;
      status = (await Notifications.requestPermissionsAsync()).status;
    }
    if (status !== "granted") return null;
    lastToken = (await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID })).data ?? null;
    return lastToken;
  } catch {
    return null;
  }
}

/** logout แล้วต้องลงทะเบียนใหม่ตอน login ครั้งหน้า (คนละบัญชีบนเครื่องเดียวกัน) */
export function resetPushRegistration(): void {
  registered = false;
  lastToken = null;
}

// แตะ notification แล้วเข้าห้องแชทที่เกี่ยว (data.conversationId) — คืน id หรือ null
export function conversationIdFromNotification(resp: Notifications.NotificationResponse): string | null {
  const data = resp.notification.request.content.data as { conversationId?: unknown } | undefined;
  return typeof data?.conversationId === "string" ? data.conversationId : null;
}

// ───────── S2.6 แตะแจ้งเตือนของเลขา → deep link (data.link + data.tenantId) ─────────
// 4 แบบของเซิร์ฟเวอร์ (รออนุมัติ · งานเสร็จ · โควตา · งานประจำ) ต่างกันแค่ link/ข้อความ — แอปอ่าน path อย่างเดียว (ตัด ?e=… / #… ทิ้ง · RESOLUTIONS §N)
// link ที่รับ (สัมพัทธ์ของเราเท่านั้น · id ตัวอักษร/ตัวเลข/_- ≤ 80):
//   /secretary/room/<id> · /secretary/team/<id> · /secretary/staff (B27) · /secretary/inbox · /secretary/scheduled · /secretary/help/<id> (+ /help/<id> ของเซิร์ฟเวอร์ = ห้องแจ้งปัญหา) · /customers/<id>
//   S2.20 ห้องลูกค้า: /customers/<id> และ /inbox/<id> (ลิงก์ที่ chat/routing.ts ของเซิร์ฟเวอร์ส่งจริงวันนี้) ⇒ /customers/<id>
//     + `?s=<data.systemId>` (ระบบแชทของห้อง) + `&e=<เหตุ>` เมื่อ ?e= ของลิงก์ ∈ helper|handoff|sla|assigned (K2 แสดงข้อความตามเหตุ)
//     🔴 3 แชทไม่ปน: ลิงก์แชทลูกค้าไม่ตกไปตัวจัดการเดิม (data.conversationId → /chat ของ 1.0 = ห้อง AI คนละชนิด)
//   อื่น ๆ (เช่น ลิงก์ CRM /app/sys/…) = null → ตัวจัดการเดิมใน (app)/_layout ทำต่อ (conversationId → /chat · CRM)
// data.tenantId ต่างจากกิจการ active และผู้ใช้เป็นสมาชิก ⇒ switchTenant ก่อน แล้ว router.push(link)
const SEC_ID = "([A-Za-z0-9_-]{1,80})";
const SEC_LINKS: { re: RegExp; to: (id: string) => string }[] = [
  { re: new RegExp(`^/secretary/room/${SEC_ID}$`), to: (id) => `/secretary/room/${id}` },
  { re: /^\/secretary\/inbox$/, to: () => "/secretary/inbox" },
  { re: /^\/secretary\/scheduled$/, to: () => "/secretary/scheduled" },
  { re: new RegExp(`^/(?:secretary/)?help/${SEC_ID}$`), to: (id) => `/secretary/help/${id}` },
  { re: new RegExp(`^/(?:customers|inbox)/${SEC_ID}$`), to: (id) => `/customers/${id}` },
  // B27 แชททีม ▸ ข้อความใหม่ = ห้องแชททีม · คำเชิญเข้าทีม = รายชื่อทีม (การ์ด "คุณได้รับคำเชิญ") ◂
  { re: new RegExp(`^/secretary/team/${SEC_ID}$`), to: (id) => `/secretary/team/${id}` },
  { re: /^\/secretary\/staff$/, to: () => "/secretary/staff" },
];
/** เหตุของแจ้งเตือนห้องลูกค้า (?e= ของเซิร์ฟเวอร์) ที่ K2 รู้จัก */
export const CUSTOMER_PUSH_REASONS = ["helper", "handoff", "sla", "assigned"] as const;
export type CustomerPushReason = (typeof CUSTOMER_PUSH_REASONS)[number];
export function customerPushReason(v: unknown): CustomerPushReason | null {
  return typeof v === "string" && (CUSTOMER_PUSH_REASONS as readonly string[]).includes(v) ? (v as CustomerPushReason) : null;
}
const SYS_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** data.link ของ push → เส้นทางในแอปเลขา · ไม่ใช่ลิงก์ของเลขา = null (pure) · `systemId` = data.systemId (ห้องลูกค้าเท่านั้น) */
export function secretaryRouteFromLink(link: unknown, systemId?: unknown, ownAi: boolean = true): string | null {
  const r = routeFromLink(link, systemId);
  // ใบ H3: AI ของเราปิด ⇒ ลิงก์เก่าไปจอที่ซ่อน (ห้องเลขา/งานประจำ ฯลฯ) = หน้าแรก "/"
  return !ownAi && r && isHiddenWhenOff(r) ? "/" : r;
}
function routeFromLink(link: unknown, systemId?: unknown): string | null {
  if (typeof link !== "string") return null;
  const s = link.trim();
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\")) return null;
  const [rawPath, rawQuery = ""] = s.split("#")[0]!.split("?");
  const path = rawPath!.replace(/\/+$/, "") || "/";
  // CAL2.8 (สัญญา §7.1): /secretary/calendar[?day=YYYY-MM-DD[&item=<id>]] — คงเฉพาะ day/item ที่ถูกรูป
  if (path === "/secretary/calendar") {
    const q: string[] = [];
    for (const kv of rawQuery.split("&")) {
      if (/^day=\d{4}-\d{2}-\d{2}$/.test(kv) && !q.some((x) => x.startsWith("day="))) q.push(kv);
      if (/^item=[A-Za-z0-9_-]{1,80}$/.test(kv) && !q.some((x) => x.startsWith("item="))) q.push(kv);
    }
    q.sort((a, b) => Number(b.startsWith("day=")) - Number(a.startsWith("day=")));
    return q.length ? `${path}?${q.join("&")}` : path;
  }
  for (const l of SEC_LINKS) {
    const m = l.re.exec(path);
    if (!m) continue;
    const to = l.to(m[1] ?? "");
    if (!to.startsWith("/customers/")) return to;
    // ห้องลูกค้า: ระบบแชท + เหตุ (ค่าที่ไม่รู้จัก/รูปแปลก = ไม่ใส่)
    const q: string[] = [];
    if (typeof systemId === "string" && SYS_ID.test(systemId)) q.push(`s=${systemId}`);
    let e: string | null = null;
    for (const kv of rawQuery.split("&")) if (kv.startsWith("e=")) e = kv.slice(2);
    const reason = customerPushReason(e);
    if (reason) q.push(`e=${reason}`);
    return q.length ? `${to}?${q.join("&")}` : to;
  }
  return null;
}

/** ปลายทางของใบนี้ขึ้นกับสวิตช์ AI ของเราไหม (ห้องเลขา/งานประจำ/ห้องแชท AI เก่า) — ปุ่มลัดปฏิทินและลิงก์อื่น = ไม่ขึ้น */
export function pushNeedsOwnAi(resp: Notifications.NotificationResponse): boolean {
  if (calActionOf(resp?.actionIdentifier)) return false;
  const data = (resp?.notification?.request?.content?.data ?? {}) as { link?: unknown; systemId?: unknown };
  const r = routeFromLink(data.link, data.systemId);
  return r ? isHiddenWhenOff(r) : conversationIdFromNotification(resp) !== null;
}

/** H3-R1: แตะแจ้งเตือนก่อน /me ตอบ = ยังไม่รู้ค่าสวิตช์ ⇒ พักเฉพาะใบที่ปลายทางขึ้นกับสวิตช์ แล้วเปิดเมื่อ auth พร้อม (`ready()`) */
export function makePushWaiter(open: (resp: Notifications.NotificationResponse) => void): { tap: (resp: Notifications.NotificationResponse) => void; ready: () => void } {
  let known = false;
  const waiting: Notifications.NotificationResponse[] = [];
  return {
    tap: (resp) => {
      if (!known && pushNeedsOwnAi(resp)) waiting.push(resp);
      else open(resp);
    },
    ready: () => {
      known = true;
      for (const resp of waiting.splice(0)) open(resp);
    },
  };
}

export type SecretaryPushDeps = {
  activeTenantId: string | null;
  tenantIds: readonly string[];
  switchTenant: (tenantId: string) => Promise<void>;
  push: (href: string) => void;
};

const handledPush = new Set<string>();

/**
 * แตะแจ้งเตือน: ลิงก์ของเลขา ⇒ จัดการ (สลับกิจการถ้าต้อง แล้วเปิด) และคืน true · อื่น ๆ = false (ผู้เรียกทำทางเดิมต่อ)
 * ใบเดิมซ้ำ (listener + เปิดแอปจากแจ้งเตือน) = เปิดครั้งเดียว (จำ identifier)
 */
export function handleSecretaryPush(resp: Notifications.NotificationResponse, deps: SecretaryPushDeps): boolean {
  // CAL2.8 ปุ่มลัดของเตือนปฏิทิน (เสร็จ/เลื่อน/โทร) — ทำในนามกิจการของรายการ แล้วเปิดปฏิทินวันนั้น (ใบเดิม+ปุ่มเดิม = ครั้งเดียว)
  if (calActionOf(resp?.actionIdentifier)) {
    const k = `${resp.notification?.request?.identifier ?? ""}#${resp.actionIdentifier}`;
    if (handledPush.has(k)) return true;
    const ok = handleCalAction(resp, (link) => {
      const href = secretaryRouteFromLink(link, undefined, getOwnAi());
      if (!href) return;
      const tid = (resp.notification.request.content.data as { tenantId?: unknown } | undefined)?.tenantId;
      void (async () => {
        try {
          if (typeof tid === "string" && tid && tid !== deps.activeTenantId && deps.tenantIds.includes(tid)) await deps.switchTenant(tid);
        } catch {
          /* เปิดในกิจการเดิม */
        }
        deps.push(href);
      })();
    });
    if (ok) handledPush.add(k);
    if (ok) return true;
  }
  const data = (resp?.notification?.request?.content?.data ?? {}) as { link?: unknown; tenantId?: unknown; systemId?: unknown };
  const href = secretaryRouteFromLink(data.link, data.systemId, getOwnAi());
  if (!href) return false;
  const key = resp.notification.request.identifier ?? "";
  if (key) {
    if (handledPush.has(key)) return true;
    handledPush.add(key);
  }
  const tid = typeof data.tenantId === "string" ? data.tenantId : "";
  const go = async () => {
    try {
      if (tid && tid !== deps.activeTenantId && deps.tenantIds.includes(tid)) await deps.switchTenant(tid);
    } catch {
      // สลับไม่ได้ = เปิดในกิจการเดิม (จอแสดง "ไม่พบ" เอง)
    }
    deps.push(href);
  };
  void go();
  return true;
}

/** เปิดแอปจากการแตะแจ้งเตือนตอนแอปปิดอยู่ — แจ้งเตือนล่าสุดที่เป็นลิงก์เลขา (ยังไม่เคยเปิด) · เปิดแล้วล้าง (ไม่เปิดซ้ำรอบหน้า) */
export function openLastSecretaryPush(deps: SecretaryPushDeps): void {
  try {
    const last = Notifications.getLastNotificationResponse();
    if (last && handleSecretaryPush(last, deps)) Notifications.clearLastNotificationResponse();
  } catch {
    // เงียบ (เว็บ/เครื่องที่ไม่มีโมดูล)
  }
}

/** badge ไอคอนแอป (iOS/Android) = GET secretary/badge ของกิจการ active (ตอนเปิดแอป/กลับมา foreground) · พลาด = ไม่แตะ */
export async function syncAppBadge(fetchBadge: () => Promise<number | null>): Promise<void> {
  if (Platform.OS === "web") return; // เว็บไม่มี badge ไอคอนแอป (และไม่ยิงเส้นเพิ่มในจอ QC)
  try {
    const n = await fetchBadge();
    if (typeof n === "number") await Notifications.setBadgeCountAsync(n);
  } catch {
    // เงียบ
  }
}
