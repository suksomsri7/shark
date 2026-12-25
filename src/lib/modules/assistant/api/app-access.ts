// app-access.ts — คำสั่งตั้งค่าผู้ช่วยที่จอแอปเรียกได้ (native B2e · ชนิด: `lib/api/app-access.ts`)
//
// 🔴 ยังไม่ต่อประตูแอป (`app-modules.ts` — งาน B2f): โมดูลนี้ไม่มีใบ `AppSystem` ⇒ ต้องมีโหมดไม่บังคับหัวระบบก่อน
// ไม่มีปุ่มเว็บให้เทียบ — `web` ชี้ด่านจริงของคำสั่งในบริการ (คนกดเองในแอป + เจ้าของร้าน/เจ้าของการเชื่อมจากฐานทุกครั้ง) · ผู้ตรวจ B2f ต้องอ่านด่านนั้นแทนการเทียบปุ่ม

import type { AppAccessTable } from "@/lib/api/app-access";

export const ASSISTANT_APP_ACCESS: AppAccessTable = {
  open: {
    "immediate.get": { input: "", web: "lib/modules/assistant/api/registry.ts:19 personInApp" },
    "immediate.set": { input: "enabled", web: "lib/ai/secretary/immediate.ts:45 setImmediate" },
    "connections.list": { input: "", web: "lib/oauth/immediate.ts:82 connectionsWithSwitch" },
    "connections.immediate.set": { input: "enabled", web: "lib/oauth/immediate.ts:23 setGrantImmediate" },
    "actions.list": { input: "connectionId cursor state take", web: "lib/ai/immediate-log.ts:69 listAtOnce" },
    "actions.undo": { input: "ids", web: "lib/ai/immediate-log.ts:123 undoAtOnce" },
    "actions.summary": { input: "day", web: "lib/ai/immediate-log.ts:170 atOnceSummary" },
  },
  closed: {},
  undecided: [],
};
