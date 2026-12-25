// app-access.ts — คำสั่ง "ให้ AI ทำทันที" ที่จอแอปเรียกได้ (native B2e/B2f · ชนิด: `lib/api/app-access.ts`)
//
// ไม่มีปุ่มเว็บให้เทียบ — `web` ชี้ด่านจริงในบริการ (อ่านบทบาท/เจ้าของการเชื่อมจากฐานทุกครั้ง) · ทุก handler รับเฉพาะคนที่กดเองในแอป (`personInApp`)
// `guard` ตรวจก่อนทุกคำตอบรวมคำตอบซ้ำของคีย์กันซ้ำ: คนที่ถูกลดบทบาทแล้วกดซ้ำต้องไม่ได้คำตอบเก่า

import type { AppAccessTable } from "@/lib/api/app-access";
import { ApiError } from "@/lib/api/respond";

export const ASSISTANT_APP_ACCESS: AppAccessTable = {
  open: {
    "immediate.get": { input: "", web: "lib/modules/assistant/api/registry.ts:19 personInApp" },
    "immediate.set": {
      input: "enabled",
      web: "lib/ai/secretary/immediate.ts:45 setImmediate",
      guard: ({ actor }) => {
        if (actor.membership.role !== "OWNER") throw new ApiError(403, "forbidden", "เปิดหรือปิดได้เฉพาะเจ้าของร้าน", "Only the shop owner can change this switch.");
      },
    },
    "connections.list": { input: "", web: "lib/oauth/immediate.ts:88 connectionsWithSwitch" },
    "connections.immediate.set": {
      input: "enabled",
      web: "lib/oauth/immediate.ts:23 grantForSwitch",
      guard: async ({ actor, params, input }) => {
        const { grantForSwitch } = await import("@/lib/oauth/immediate");
        await grantForSwitch(actor.tenantId, params.id ?? "", actor.userId ?? "", input.enabled === true);
      },
    },
    "actions.list": { input: "connectionId cursor state take", web: "lib/ai/immediate-log.ts:74 listAtOnce" },
    // เห็นเฉพาะงานของการเชื่อมตัวเอง (เจ้าของร้าน = ทุกการเชื่อม) — ตัดสินรายใบในบริการ: ของคนอื่น = "ไม่พบรายการนี้"
    "actions.undo": { input: "ids", web: "lib/ai/immediate-log.ts:139 undoAtOnce" },
    "actions.summary": { input: "day", web: "lib/ai/immediate-log.ts:184 atOnceSummary" },
  },
  closed: {},
  undecided: [],
};
