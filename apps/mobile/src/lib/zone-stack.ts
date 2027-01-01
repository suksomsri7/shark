// โครงจอใหม่ ชิ้น 2A — สลับระบบ/โซนจากเมนู = เปลี่ยนเนื้อหาในแผ่นขาวอยู่กับที่ · บริสุทธิ์ ไม่ import React/RN (ข้อสอบ apps/mobile/qc/zone-stack-logic.mjs)
//   เดิม: router.navigate ไปหน้าแรกของโซนที่ไม่ใช่จอบนสุดของ Stack = ดันจอใหม่ซ้อน (slide_from_right) ⇒ ทั้งจอสไลด์ และปุ่มย้อนไล่ผ่านทุกโซนที่เคยสลับ
//   ตอนนี้: จอใน `homes` (ปลายทางของเมนู) ไม่มี animation · ขึ้นมาอยู่หน้าแล้วตัดจอที่ค้างใต้มันทิ้ง ⇒ ย้อนครั้งเดียวออกจากโซน (Drawer → หน้าหลักร้าน · zoneRouter ข้างล่าง)
//   จอลึกในระบบ (เปิดบอร์ด · รายคน · ตั้งค่าย่อย) ไม่อยู่ใน `homes` = สไลด์และย้อนตามเดิม
import type { ComponentProps } from "react";
import type { Drawer } from "expo-router/drawer";

/** 🔧 ที่เดียวที่กำหนดว่าจอไหนเป็น "ปลายทางของเมนู" ของแต่ละโซน (ชื่อจอใน Stack ของโซน) */
export const ZONE_HOMES = {
  secretary: ["inbox", "calendar/index", "staff/index", "settings/index"] as readonly string[],
  customers: ["index"] as readonly string[],
  kanban: ["index"] as readonly string[],
  member: ["index"] as readonly string[],
  crmN: ["index", "deals", "customers"] as readonly string[],
};

type StackState = { index: number; routes: { key: string; name: string }[] };
type Nav = { getState: () => StackState | undefined; reset: (state: never) => void };

export function zoneAnimation(homes: readonly string[], name: string): "none" | "slide_from_right" {
  return homes.includes(name) ? "none" : "slide_from_right";
}

/** stack ที่เหลือเมื่อ `key` ได้ focus · null = ไม่ต้องตัด (จอลึก · ไม่มีอะไรค้างใต้ · ไม่ใช่จอบนสุดแล้ว) */
export function trimToHome<S extends StackState>(state: S | undefined, key: string, homes: readonly string[]): S | null {
  const top = state?.routes[state.index];
  if (!state || !top || state.index === 0 || top.key !== key || !homes.includes(top.name)) return null;
  return { ...state, index: 0, routes: [top] };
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
//   กติกา: เปิด "จอลึก" ข้ามโซน = จำโซนที่มา และจอลึกเป็นจอเดียวใน Stack ปลายทาง · ย้อนจาก "ปลายทางเมนู" = หน้าหลักร้านเสมอ · นอกนั้นตามเดิม

type DrawerRouterOverride = NonNullable<ComponentProps<typeof Drawer>["UNSTABLE_router"]>;
type RouteLike = { name: string; params?: object; state?: { index?: number; routes: readonly RouteLike[] } };

/** จอในโซนนอกเหนือจากปลายทางเมนูที่นับเป็นหน้าแรกของโซนด้วย (หน้าเลขา · CRM เดิม) */
const DRAWER_HOMES: Record<string, readonly string[]> = {
  ...ZONE_HOMES,
  secretary: ["index", ...ZONE_HOMES.secretary],
  crm: ["index", "n", ...ZONE_HOMES.crmN.map((x) => `n/${x}`)],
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

let seq = 0;

/** UNSTABLE_router ของ Drawer (app/(app)/_layout.tsx) */
export const zoneRouter: DrawerRouterOverride = (original) => ({
  getStateForAction(state, action, options) {
    const from = state.routes[state.index];
    if (action.type === "GO_BACK" && from && state.index > 0 && isZoneHome(from) && !state.history.some((x) => x.type === "drawer")) {
      // ปลายทางเมนู: หน้าหลักร้านในครั้งเดียว แม้ก่อนหน้านี้เข้าโซนนี้มาจากจอลึกของโซนอื่น
      return original.getStateForAction({ ...state, history: [{ type: "route", key: state.routes[0]!.key }, { type: "route", key: from.key }] }, action, options);
    }
    const next = original.getStateForAction(state, action, options);
    if (action.type !== "NAVIGATE" || !next || next.index === undefined || next.index === state.index || next.index === 0) return next;
    const to = next.routes[next.index];
    const go = to?.params as { screen?: unknown; params?: object; initial?: boolean } | undefined;
    if (!to?.key || isZoneHome({ name: to.name, params: to.params })) return next;
    const key = to.key;
    // จอลึก = จอเดียวใน Stack ของโซน · เขียน state เต็มเสมอ: Stack ที่เพิ่งขึ้นเก็บ state ไว้ในตัวเอง ยังไม่ส่งขึ้น Drawer จนมี action แรก (useNavigationBuilder: getIsInitial)
    //   ⇒ ดูจาก to.state ไม่รู้ว่าโซนเปิดอยู่แล้วหรือยัง · routeNames ชั่วคราว ตัว Stack แทนด้วยรายชื่อจริงเองตอนเรนเดอร์ (getStateForRouteNamesChange)
    const only = typeof go?.screen === "string" && go.initial !== false ? { stale: false as const, type: "stack", key: `stack-zone${++seq}`, routeNames: [go.screen], preloadedRoutes: [], ...to.state, index: 0, routes: [{ key: `${go.screen}-zone${seq}`, name: go.screen, params: go.params }] } : to.state;
    return {
      ...next,
      history: [...state.history.filter((x) => x.type === "route" && x.key !== key), { type: "route", key }],
      routes: next.routes.map((r) => (r.key === key ? { ...r, state: only } : r)),
    } as typeof next;
  },
});
