// openapi.ts — คำนำของเอกสาร OpenAPI ระบบคูปอง (รายการ endpoint มาจากทะเบียนล้วน)
import { buildOpenApi, type ApiDocInfo, type OpenApiDocument } from "@/lib/api/openapi";
import { API_RATE_LIMITS } from "@/lib/api/require";
import { COUPON_OPS } from "./registry";

export const COUPON_DOC_INFO: ApiDocInfo = {
  title: "Lekha Coupon API",
  version: "1.0.0",
  serverUrl: "https://shark.in.th/api/v1/coupon",
  serverDescription: "Production",
  description: [
    "REST API for one coupon system of a shop. It works for shops that use coupons without a membership system; shops that have one can keep using `/api/v1/member/coupons`, which works on the same codes.",
    "",
    "1. Authentication is `Authorization: Bearer <api key>`. The key must be bound to a system of type COUPON, or send its id in `X-Shark-System`. An id of another shop answers the same 403 `system_mismatch` as an id that does not exist.",
    "2. Creating and editing need `coupon.coupon.create`, switching on and off needs `coupon.coupon.toggle`. Any `coupon.*` scope, or `member.promo.read` on its own, is enough to read and to check a discount.",
    "3. Personal codes issued to one member are hidden unless the key also holds `member.promo.manage`.",
    "4. Money is in satang (100 satang = 1 baht). Timestamps are ISO-8601; send an offset when you write.",
    "5. Every write needs an `Idempotency-Key` header. The same key with the same body replays the first answer; with a different body it fails with 409 `idempotency_conflict`.",
    `6. Limits per key and minute: ${API_RATE_LIMITS.read.limit} reads, ${API_RATE_LIMITS.write.limit} writes, ${API_RATE_LIMITS.report.limit} discount checks (POST /coupons/validate).`,
    "7. Success is `{ data, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }`.",
  ].join("\n"),
  securityDescription: "API key bound to the shop's coupon system. Send it as `Authorization: Bearer <key>`.",
};

export const buildCouponOpenApi = (): OpenApiDocument => buildOpenApi(COUPON_OPS, COUPON_DOC_INFO);
