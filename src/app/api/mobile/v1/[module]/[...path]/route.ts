// /api/mobile/v1/<module>/<path…> — ประตูเดียวของแอป Lekha เข้าทะเบียน op กลาง (native B1)
//
// path/method เหมือน `/api/v1/<module>/<path…>` ทุกตัวอักษร ต่างกันที่ตัวตน: คนที่ล็อกอิน (Bearer session + X-Tenant-Id) ไม่ใช่คีย์ API
// 🔴 ไฟล์นี้ต้อง "บาง" เสมอ: ด่านตัวตน = `lib/api/app-gateway.ts` · รายชื่อโมดูล = `lib/api/app-modules.ts` · ที่เหลือ = dispatch ของแกนกลาง
import { dispatchApp } from "@/lib/api/app-gateway";
import { loadAppModule } from "@/lib/api/app-modules";
import type { ApiMethod } from "@/lib/api/op";
import { fail, newRequestId } from "@/lib/api/respond";

type Ctx = { params: Promise<{ module: string; path: string[] }> };

async function handle(method: ApiMethod, req: Request, ctx: Ctx): Promise<Response> {
  const { module, path } = await ctx.params;
  const m = await loadAppModule(module);
  if (!m) return fail(404, "not_found", "ไม่พบปลายทางนี้", "No operation matches this path.", newRequestId());
  return dispatchApp(m, method, req, path);
}

export async function GET(req: Request, ctx: Ctx): Promise<Response> {
  return handle("GET", req, ctx);
}
export async function POST(req: Request, ctx: Ctx): Promise<Response> {
  return handle("POST", req, ctx);
}
export async function PATCH(req: Request, ctx: Ctx): Promise<Response> {
  return handle("PATCH", req, ctx);
}
export async function PUT(req: Request, ctx: Ctx): Promise<Response> {
  return handle("PUT", req, ctx);
}
export async function DELETE(req: Request, ctx: Ctx): Promise<Response> {
  return handle("DELETE", req, ctx);
}
