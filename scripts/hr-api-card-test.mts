// hr-api-card-test.mts — ตัวช่วยข้อสอบของทุกใบ HRAPI: "เปลี่ยนช่องไหนของ input การ์ดยืนยันต้องเปลี่ยนตาม" (HRAPI-0 รอบแก้ · B3)
//   เรียกทางจริง (`runHrTool` — ยังไม่เขียนแถวข้อเสนอ) ด้วยผู้กระทำจริงบนฐาน QC
//   ใช้: chk("Cx", (await cardGaps(BR, tc, op, base, alts)).length === 0, …)
//     tc = { tenantId, systemId, person: { userId, role }, ownChat: true, conversationId: "x" } (คน · แชทส่วนตัว) หรือ { …, key: { keyId } }
//     base = args ที่เสนอได้ · alts = ค่าอื่นที่ถูกต้องของ **ทุกช่อง** ใน input (id ต้องมีจริง) · ช่องที่ไม่มีใน alts = ฟ้อง
//     ค่าเป็น object = ชุดช่องที่ต้องเปลี่ยนพร้อมกัน ({ $with: { toDate: "…" }, value: "…" })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export async function cardGaps(BR: Any, tc: Any, op: Any, base: Record<string, unknown>, alts: Record<string, unknown>): Promise<string[]> {
  const cardOf = async (args: Record<string, unknown>): Promise<string> => {
    const r = await BR.runHrTool(tc, op.tool.name, args);
    return r.mode === "propose" ? r.summary : `!${JSON.stringify(r).slice(0, 160)}`;
  };
  const first = await cardOf(base);
  if (first.startsWith("!")) return [`base${first}`];
  const out: string[] = [];
  const fields = Object.keys(op.input?.shape ?? {});
  if (!fields.length && op.input && op.input.shape === undefined) out.push("อ่านช่องของ input ไม่ได้ (schema ไม่ใช่ z.object)");
  for (const f of fields) {
    if (!(f in alts)) {
      out.push(`${f}: ไม่มีค่าทดสอบใน alts`);
      continue;
    }
    const a = alts[f] as Any;
    const grouped = a && typeof a === "object" && "$with" in a;
    const next = await cardOf({ ...base, [f]: grouped ? a.value : a, ...(grouped ? a.$with : {}) });
    if (next.includes("ไม่มีอะไรเปลี่ยน")) continue; // HRAPI-FINAL-FIX L8 ▸ ค่าที่ลองเท่ากับค่าปัจจุบัน ⇒ ปฏิเสธ = การ์ดรู้จักช่องนี้ ◂
    if (next.startsWith("!")) out.push(`${f}${next}`);
    else if (next === first) out.push(`${f}: เปลี่ยนแล้วการ์ดเหมือนเดิม`);
  }
  return out;
}
