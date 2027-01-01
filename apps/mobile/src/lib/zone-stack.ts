// โครงจอใหม่ ชิ้น 2A — สลับระบบ/โซนจากเมนู = เปลี่ยนเนื้อหาในแผ่นขาวอยู่กับที่ · บริสุทธิ์ ไม่ import React/RN (ข้อสอบ apps/mobile/qc/zone-stack-logic.mjs)
//   เดิม: router.navigate ไปหน้าแรกของโซนที่ไม่ใช่จอบนสุดของ Stack = ดันจอใหม่ซ้อน (slide_from_right) ⇒ ทั้งจอสไลด์ และปุ่มย้อนไล่ผ่านทุกโซนที่เคยสลับ
//   ตอนนี้: จอใน `homes` (ปลายทางของเมนู) ไม่มี animation · ขึ้นมาอยู่หน้าแล้วตัดจอที่ค้างใต้มันทิ้ง ⇒ ย้อนครั้งเดียวออกจากโซน (Drawer → หน้าหลักร้าน)
//   จอลึกในระบบ (เปิดบอร์ด · รายคน · ตั้งค่าย่อย) ไม่อยู่ใน `homes` = สไลด์และย้อนตามเดิม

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
