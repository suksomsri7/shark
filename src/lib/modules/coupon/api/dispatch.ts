// dispatch.ts — ผูกทะเบียนคูปองเข้ากับแกน REST กลาง (ด่านคีย์/ระบบ/เพดาน/กันซ้ำ/audit อยู่ที่ `src/lib/api/dispatch.ts` ทั้งหมด)
import { dispatch as coreDispatch } from "@/lib/api/dispatch";
import type { ApiMethod } from "@/lib/api/op";
import type { ApiModuleConfig } from "@/lib/api/require";
import { couponKeyActor } from "./actor";
import { COUPON_OPS } from "./registry";

export const COUPON_API_CONFIG: ApiModuleConfig = {
  module: "coupon",
  systemType: "COUPON",
  scopePrefix: "coupon.",
  rateNs: "cpn",
  makeActor: couponKeyActor,
  messages: {
    keyExpiredTh: "คีย์ API หมดอายุแล้ว — กรุณาออกคีย์ใหม่",
    keyExpiredEn: "This API key has expired. Issue a new one.",
    systemMismatchTh: "ระบบคูปองที่ระบุใช้กับคีย์นี้ไม่ได้",
    systemMismatchEn: "The requested coupon system is not available to this API key.",
    systemRequiredTh: "คีย์นี้ไม่ได้ผูกระบบคูปอง — ต้องส่งส่วนหัว X-Shark-System บอกว่าจะทำงานกับระบบไหน",
    systemRequiredEn: "This key is not bound to a coupon system. Send the X-Shark-System header with the AppSystem id.",
    scopeMissingTh: "คีย์นี้ไม่มีสิทธิ์ทำรายการนี้ในระบบคูปอง",
    scopeMissingEn: "This API key does not have the scope required for this operation.",
    notFoundTh: "ไม่พบปลายทางนี้ใน API ระบบคูปอง",
    notFoundEn: "No API operation matches this path.",
  },
};

export function dispatch(method: ApiMethod, req: Request, params: { path?: string[] }): Promise<Response> {
  return coreDispatch(COUPON_OPS, method, req, params, COUPON_API_CONFIG);
}
