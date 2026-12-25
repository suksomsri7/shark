// app-access.ts — คำสั่ง "ให้ AI ทำทันที" ที่จอแอปเรียกได้ (native B2e/B2f · ชนิด: `lib/api/app-access.ts`)
//
// ไม่มีปุ่มเว็บให้เทียบ — `web` ชี้ด่านจริงในบริการ (อ่านบทบาท/เจ้าของการเชื่อมจากฐานทุกครั้ง) · ทุก handler รับเฉพาะคนที่กดเองในแอป (`personInApp`)
// `guard` มีเฉพาะสวิตช์สองชั้นและการตัดการเชื่อม: ตรวจก่อนทุกคำตอบรวมคำตอบซ้ำของคีย์กันซ้ำ (ถูกลดบทบาทแล้วกดซ้ำต้องไม่ได้คำตอบเก่า)
// 🔴 `actions.undo` **ไม่มี guard**: สิทธิ์ตัดสินรายใบในบริการ (ของคนอื่น = "ไม่พบรายการนี้") · กดซ้ำด้วยคีย์เดิมหลังถูกลดบทบาท = ได้คำตอบเก่าของตัวเอง (รหัสกับผลที่เคยเห็นแล้ว ไม่มีการย้อนใหม่)

import type { AppAccessTable } from "@/lib/api/app-access";
import { ApiError } from "@/lib/api/respond";

export const ASSISTANT_APP_ACCESS: AppAccessTable = {
  open: {
    "immediate.get": { input: "", web: "lib/modules/assistant/api/registry.ts:24 personInApp" },
    "immediate.set": {
      input: "commands enabled",
      web: "lib/ai/secretary/immediate.ts:63 setImmediate",
      guard: ({ actor }) => {
        if (actor.membership.role !== "OWNER") throw new ApiError(403, "forbidden", "เปิดหรือปิดได้เฉพาะเจ้าของร้าน", "Only the shop owner can change this switch.");
      },
    },
    "connections.list": { input: "cursor take", web: "lib/oauth/immediate.ts:133 connectionsWithSwitch" },
    "connections.immediate.set": {
      input: "commands enabled",
      web: "lib/oauth/immediate.ts:46 grantForSwitch",
      guard: async ({ actor, params, input }) => {
        const { grantForSwitch } = await import("@/lib/oauth/immediate");
        await grantForSwitch(actor.tenantId, params.id ?? "", actor.userId ?? "", input.enabled === true);
      },
    },
    "connections.revoke": {
      input: "",
      web: "lib/oauth/immediate.ts:31 assertOwnsConnection",
      // รวมการเชื่อมที่ตัดไปแล้ว: กดซ้ำด้วยคีย์เดิมหลังตัดสำเร็จต้องได้คำตอบเดิม
      guard: async ({ actor, params }) => {
        const { assertOwnsConnection } = await import("@/lib/oauth/immediate");
        await assertOwnsConnection(actor.tenantId, params.id ?? "", actor.userId ?? "");
      },
    },
    "actions.list": { input: "connectionId cursor state take", web: "lib/ai/immediate-log.ts:73 listAtOnce" },
    "actions.undo": { input: "confirmChanged ids", web: "lib/ai/immediate-log.ts:157 undoAtOnce" },
    "actions.summary": { input: "day", web: "lib/ai/immediate-log.ts:199 atOnceSummary" },
  },
  closed: {},
  undecided: [],
};
