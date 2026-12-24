// /api/v1/coupon/openapi.json — สัญญาของ API ระบบคูปอง (ไม่ต้องใช้คีย์ · ไม่มีข้อมูลของร้านใด)
import { buildCouponOpenApi } from "@/lib/modules/coupon/api/openapi";

export async function GET(): Promise<Response> {
  return new Response(JSON.stringify(buildCouponOpenApi()), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}
