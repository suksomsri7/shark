// config.ts — คำสั่งตั้งค่าผู้ช่วยต่อเข้าทางเข้าแอปอย่างไร (native B2f)
//
// 🔴 เป็นคำสั่งระดับร้าน ไม่มีใบ `AppSystem` ⇒ `systemType: null` = ทางเข้าแอปไม่ถามหัว X-Shark-System (โมดูลนี้โมดูลเดียว — qc-b2f 4.6)
// 🔴 ไม่มีทาง REST ของคีย์ API: ไม่มี route ใต้ `/api/v1/` และ `makeActor` ปฏิเสธเสมอ
import type { ApiActor } from "@/lib/api/actor";
import type { AppModuleConfig } from "@/lib/api/app-gateway";
import { ApiError } from "@/lib/api/respond";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";

export const ASSISTANT_API_CONFIG: AppModuleConfig = {
  module: "assistant",
  systemType: null,
  scopePrefix: "ai.",
  rateNs: "asst",
  makeActor: () => {
    throw new ApiError(403, "human_confirmation_required", "ต้องกดเองในแอป — คีย์ API ตั้งค่านี้ไม่ได้", "API keys cannot use this module.");
  },
  messages: {
    keyExpiredTh: "คีย์ API ใช้กับการตั้งค่าผู้ช่วยไม่ได้",
    keyExpiredEn: "API keys cannot use this module.",
    systemMismatchTh: "ระบบที่ระบุใช้กับร้านนี้ไม่ได้",
    systemMismatchEn: "The requested system is not available in this shop.",
    systemRequiredTh: "ยังไม่ได้ระบุว่าจะทำงานกับระบบไหน",
    systemRequiredEn: "Send the X-Shark-System header.",
    scopeMissingTh: "บัญชีของคุณยังไม่มีสิทธิ์ใช้ผู้ช่วย — ขอสิทธิ์จากเจ้าของร้าน",
    scopeMissingEn: "Your account cannot use the assistant.",
    notFoundTh: "ไม่พบปลายทางนี้",
    notFoundEn: "No operation matches this path.",
  },
};

/** คนที่ล็อกอินในแอป — ช่องทาง (`via: "app"`) ใส่โดยทางเข้าแอปเท่านั้น */
export function assistantPersonActor(a: { tenantId: string; systemId: string; userId: string; membership: MembershipCtx }): ApiActor {
  return {
    kind: "user",
    module: "assistant",
    tenantId: a.tenantId,
    systemId: a.systemId,
    userId: a.userId,
    keyName: "",
    scopes: [],
    membership: a.membership,
    can: (action) => evaluate(a.membership, { module: "ai", action }),
  };
}
