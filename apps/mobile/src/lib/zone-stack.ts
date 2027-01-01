// โครงจอใหม่ ชิ้น 2A — สลับระบบ/โซนจากเมนู = เปลี่ยนเนื้อหาในแผ่นขาวอยู่กับที่ · บริสุทธิ์ ไม่ import React/RN (ข้อสอบ apps/mobile/qc/zone-stack-logic.mjs)
//   เดิม: router.navigate ไปหน้าแรกของโซนที่ไม่ใช่จอบนสุดของ Stack = ดันจอใหม่ซ้อน (slide_from_right) ⇒ ทั้งจอสไลด์ และปุ่มย้อนไล่ผ่านทุกโซนที่เคยสลับ
//   ตอนนี้: จอใน `homes` (ปลายทางของเมนู) ไม่มี animation · ขึ้นมาอยู่หน้าแล้วตัดจอที่ค้างใต้มันทิ้ง ⇒ ย้อนครั้งเดียวออกจากโซน (Drawer → หน้าหลักร้าน · zoneRouter ข้างล่าง)
//   จอลึกในระบบ (เปิดบอร์ด · รายคน · ตั้งค่าย่อย) ไม่อยู่ใน `homes` = สไลด์และย้อนตามเดิม
import type { ComponentProps } from "react";
import type { Drawer } from "expo-router/drawer";
import { getOwnAi } from "./own-ai-core";

/** 🔧 ที่เดียวที่กำหนดว่าจอไหนเป็น "ปลายทางของเมนู" ของแต่ละโซน (ชื่อจอใน Stack ของโซน) */
export const ZONE_HOMES = {
  secretary: ["inbox", "calendar/index", "staff/index", "settings/index"] as readonly string[],
  customers: ["index"] as readonly string[],
  kanban: ["index"] as readonly string[],
  member: ["index"] as readonly string[],
  crmN: ["index", "deals", "customers"] as readonly string[],
  /** ชั้นนอกของ CRM: จอใหม่ทั้งโซน "n" เป็นปลายทางเดียว (เปิดอยู่ที่หน้าระดับบนของมัน) — จอเดิม (index · tasks · call-log) ที่แจ้งเตือนเปิดไว้ต้องไม่ค้างใต้ */
  crm: ["n", "n/index", "n/deals", "n/customers"] as readonly string[],
};

/** โหมดเปิด AI ของเรา: ไม่มีจอไหนเป็นปลายทางเมนู ⇒ สไลด์/ย้อน/ค้างใน stack แบบก่อนมีโครงจอใหม่ทุกอย่าง */
export const NO_HOMES: readonly string[] = [];

// ── จอที่ห้ามถอด ── (useHoldRoute) ถือของที่กู้ไม่ได้ เช่น PIN บัตรของขวัญที่มีครั้งเดียว · งานเงินที่ส่งไปแล้วยังไม่ตอบ
//   ตัด stack (trimToHome) และเปิดจอลึกข้ามโซน (zoneRouter) เหลือจอพวกนี้ไว้ใต้จอใหม่ ⇒ ย้อนแล้วเจอจอเดิมพร้อมของเดิม
/** `pin` = กำลังออก/แสดงรหัสที่มีครั้งเดียว · `who` = "ผู้ใช้|ร้าน" เจ้าของของที่ค้าง (แถบบนหน้าแรกของโซนขึ้นเฉพาะของตัวเอง) */
export type Hold = { pin?: boolean; who?: string };
const held = new Map<string, Set<Hold>>();
const holdSubs = new Set<() => void>();
export function holdRoute(key: string, hold: Hold = {}): () => void {
  const mine = { ...hold };
  held.set(key, (held.get(key) ?? new Set<Hold>()).add(mine));
  holdSubs.forEach((f) => f());
  return () => {
    const all = held.get(key);
    if (!all?.delete(mine)) return;
    if (!all.size) held.delete(key);
    holdSubs.forEach((f) => f());
  };
}
export function onHolds(f: () => void): () => void {
  holdSubs.add(f);
  return () => void holdSubs.delete(f);
}
/** จอที่ห้ามถอดของ `who` ที่อยู่ใต้จอ `key` ใน stack เดียวกัน (ใบที่ใกล้ที่สุด) · `back` = ต้องถอยกี่จอจึงถึง */
export function heldUnder(state: StackState | undefined, key: string, who: string): { back: number; pin: boolean } | null {
  const at = state?.routes.findIndex((r) => r.key === key) ?? -1;
  for (let i = at - 1; i >= 0; i--) {
    const mine = [...(held.get(state!.routes[i]!.key) ?? [])].filter((h) => h.who === who);
    if (mine.length) return { back: at - i, pin: mine.some((h) => h.pin) };
  }
  return null;
}
/** route นี้ หรือจอข้างในของมัน ห้ามถอด */
const keeps = (r: RouteLike): boolean => (!!r.key && held.has(r.key)) || !!r.state?.routes.some(keeps);

type StackState = { index: number; routes: { key: string; name: string }[] };
type Nav = { getState: () => StackState | undefined; reset: (state: never) => void };

export function zoneAnimation(homes: readonly string[], name: string): "none" | "slide_from_right" {
  return homes.includes(name) ? "none" : "slide_from_right";
}

/** stack ที่เหลือเมื่อ `key` ได้ focus · null = ไม่ต้องตัด (จอลึก · ไม่มีอะไรค้างใต้ · ไม่ใช่จอบนสุดแล้ว) */
export function trimToHome<S extends StackState>(state: S | undefined, key: string, homes: readonly string[]): S | null {
  const top = state?.routes[state.index];
  if (!state || !top || state.index === 0 || top.key !== key || !homes.includes(pathOf(top).join("/"))) return null;
  const under = state.routes.slice(0, state.index).filter(keeps);
  return under.length === state.index ? null : { ...state, index: under.length, routes: [...under, top] };
}

/** screenListeners ของ Stack ประจำโซน — ตัดหลังจอใหม่อยู่หน้าแล้ว (จอบนสุดคีย์เดิม ⇒ ไม่ถูกถอด ไม่โหลดใหม่ ไม่มี animation) */
export function zoneListeners(homes: readonly string[]) {
  return ({ navigation, route }: { navigation: unknown; route: { key: string } }) => ({
    focus: () => {
      const nav = navigation as Nav;
      const next = trimToHome(nav.getState(), route.key, homes);
      if (next) nav.reset(next as never);
    },
  });
}

// ── ย้อนข้ามโซน ──
//   เหตุเดิม: Drawer ของ expo-router ไม่ตั้ง backBehavior = "firstRoute" (routers/TabRouter.js BaseTabRouter) ⇒ ทุกครั้งที่เปลี่ยนโซน history = [จอแรก, โซนนี้]
//     เปิดสมาชิกจากจอลูกค้าของ CRM แล้วย้อน จึงได้หน้าหลัก ไม่ใช่จอลูกค้า · ถ้าโซนปลายทางเคยเปิดไว้ ย้อนจะเจอหน้าแรกของโซนนั้นก่อนด้วย (จอลึกซ้อนบน Stack เดิมของโซน)
//   backBehavior="history" เฉย ๆ ไม่พอ: สลับเมนูแล้วย้อนจะไล่ผ่านทุกโซนที่เคยสลับ และไม่แก้ Stack เดิมของโซนปลายทาง
//   history จำร้านไว้ด้วย (shop): แจ้งเตือนของอีกร้านสลับร้านให้แล้วเปิดจอ ⇒ ย้อน = หน้าหลักของร้านใหม่ ไม่ใช่จอลึกของร้านเดิม
//   โหมดเปิด AI ของเรา (own-ai-core) = Drawer เดิมทุกอย่าง
//   กติกา: เปิด "จอลึก" ข้ามโซน = จำโซนที่มา และจอลึกเป็นจอเดียวใน Stack ปลายทาง · ย้อนจาก "ปลายทางเมนู" = หน้าหลักร้านเสมอ · นอกนั้นตามเดิม

type DrawerRouterOverride = NonNullable<ComponentProps<typeof Drawer>["UNSTABLE_router"]>;
type RouteLike = { key?: string; name: string; params?: object; state?: { stale?: boolean; index?: number; routes: readonly RouteLike[] } };

/** จอในโซนนอกเหนือจากปลายทางเมนูที่นับเป็นหน้าแรกของโซนด้วย (หน้าเลขา · CRM เดิม) */
const DRAWER_HOMES: Record<string, readonly string[]> = {
  ...ZONE_HOMES,
  secretary: ["index", ...ZONE_HOMES.secretary],
  crm: ["index", ...ZONE_HOMES.crm],
};

/** จอที่เปิดอยู่จริงใน route ของ Drawer เช่น ["crm","n","c/[contactId]"] — Stack ในโซนยังไม่ขึ้น = อ่านปลายทางจาก params.screen */
function pathOf(route: RouteLike): string[] {
  const kids = route.state?.routes;
  const to = route.params as { screen?: unknown; params?: object } | undefined;
  const next = kids?.length ? kids[route.state?.index ?? kids.length - 1] : typeof to?.screen === "string" ? { name: to.screen, params: to.params } : undefined;
  return next ? [route.name, ...pathOf(next)] : [route.name];
}

/** true = ปลายทางเมนู/หน้าแรกของโซน · false = จอลึก */
export function isZoneHome(route: RouteLike): boolean {
  const [zone = "", ...rest] = pathOf(route);
  return rest.length ? !!DRAWER_HOMES[zone]?.includes(rest.join("/")) : !zone.includes("[");
}

/** Stack ข้างในส่ง state จริง (มีคีย์จอ) ขึ้นมาครบทุกชั้นแล้ว ⇒ เทียบกับทะเบียนจอห้ามถอดได้ */
function seen(r: RouteLike): boolean {
  return r.state?.stale === false && r.state.routes.every((x) => !!x.key && (x.state ? seen(x) : typeof (x.params as { screen?: unknown } | undefined)?.screen !== "string"));
}

let seq = 0;
let shop = "";
/** ร้านที่ใช้อยู่ — auth-context.switchTenant แจ้งก่อนเปลี่ยน state (แจ้งเตือนสั่งเปิดจอต่อทันที ไม่รอวาดใหม่) · app/(app)/_layout แจ้งตอนเปิดแอป */
export function setZoneShop(tenantId: string | null | undefined): void {
  shop = tenantId ?? "";
}
type Hist = { type: string; key: string; shop?: string };

/** UNSTABLE_router ของ Drawer (app/(app)/_layout.tsx) */
export const zoneRouter: DrawerRouterOverride = (original) => ({
  getStateForAction(state, action, options) {
    if (getOwnAi()) return original.getStateForAction(state, action, options);
    const from = state.routes[state.index];
    const past = state.history as readonly Hist[];
    const here = past[past.length - 1];
    if (action.type === "GO_BACK" && from && state.index > 0 && !past.some((x) => x.type === "drawer") && (isZoneHome(from) || (here?.shop !== undefined && here.shop !== shop))) {
      // ปลายทางเมนู: หน้าหลักร้านในครั้งเดียว แม้ก่อนหน้านี้เข้าโซนนี้มาจากจอลึกของโซนอื่น · จอที่เปิดไว้ตอนอยู่อีกร้าน: หน้าหลักเช่นกัน
      return original.getStateForAction({ ...state, history: [{ type: "route", key: state.routes[0]!.key }, { type: "route", key: from.key }] }, action, options);
    }
    const next = original.getStateForAction(state, action, options);
    if (action.type === "GO_BACK" || !next || next.index === undefined || next.index === state.index || next.index === 0) return next;
    const to = next.routes[next.index];
    if (!to?.key) return next;
    const key = to.key;
    const mine: Hist = { type: "route", key, shop };
    if (action.type !== "NAVIGATE" || isZoneHome({ name: to.name, params: to.params })) return { ...next, history: [...(next.history ?? []).slice(0, -1), mine] } as typeof next;
    // จอลึก = จอเดียวใน Stack ของโซน (+ จอที่ห้ามถอดของโซนนั้นอยู่ข้างใต้) · เขียน state เต็มเสมอ: Stack ที่เพิ่งขึ้นเก็บ state ไว้ในตัวเอง ยังไม่ส่งขึ้น Drawer จนมี action แรก (useNavigationBuilder: getIsInitial)
    //   ⇒ ดูจาก to.state ไม่รู้ว่าโซนเปิดอยู่แล้วหรือยัง · routeNames ชั่วคราว ตัว Stack แทนด้วยรายชื่อจริงเองตอนเรนเดอร์ (getStateForRouteNamesChange)
    //   มองไม่เห็นข้างใน (state ยังไม่ขึ้นมา หรือเป็นโครงจากลิงก์ที่ยังไม่มีคีย์จอ) ขณะมีจอที่ห้ามถอดอยู่ที่ไหนสักที่ = ไม่แทน ซ้อนทับแบบเดิม
    const go = to.params as { screen?: unknown; params?: object; initial?: boolean } | undefined;
    const under = ((to.state?.routes ?? []) as readonly RouteLike[]).filter(keeps);
    const blind = held.size > 0 && !seen(to);
    const only =
      typeof go?.screen === "string" && go.initial !== false && !blind
        ? { stale: false as const, type: "stack", key: `stack-zone${++seq}`, routeNames: [...new Set([...under.map((r) => r.name), go.screen])], preloadedRoutes: [], ...to.state, index: under.length, routes: [...under, { key: `${go.screen}-zone${seq}`, name: go.screen, params: go.params }] }
        : to.state;
    return {
      ...next,
      history: [...past.filter((x, i) => x.type === "route" && x.key !== key && (i === 0 || x.shop === undefined || x.shop === shop)), mine],
      routes: next.routes.map((r) => (r.key === key ? { ...r, state: only } : r)),
    } as typeof next;
  },
});
