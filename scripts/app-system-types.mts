// app-system-types.mts — โมดูลใดเรียกประตูแอปได้โดยไม่บอกระบบ (`systemType: null`) · ใช้โดย fitness F13.47 และ qc-b2-r6 (B-5)
const SHOP_LEVEL: ReadonlySet<string> = new Set(["assistant"]);

export function systemTypeProblems(mods: readonly { name: string; systemType: unknown }[]): string[] {
  return mods.flatMap(({ name, systemType: t }) => {
    if (t === null) return SHOP_LEVEL.has(name) ? [] : [`${name}: systemType null ใช้ได้เฉพาะ ${[...SHOP_LEVEL].join(" ")}`];
    if (typeof t !== "string" || !t) return [`${name}: ไม่ได้ประกาศ systemType (ประตูจะไม่กรองชนิดระบบ)`];
    return SHOP_LEVEL.has(name) ? [`${name}: เป็นคำสั่งระดับร้าน ต้องเป็น null (ตอนนี้ ${t})`] : [];
  });
}
