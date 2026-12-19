// GET /app/sys/<id>/account/accountant/closing-pack?p=YYYY-MM — ACC T6.4 (เลน 2) ▸ ชุดปิดบัญชี (ZIP) · ตรวจสิทธิ์ในตัว (account.report.view)
import { contentDisposition } from "@/lib/core/content-disposition";
import { loadAccountSystem } from "@/lib/modules/account/guard";
import { accountCan, mc } from "@/lib/modules/account/access";
import { canSeePayroll } from "@/lib/modules/account/payroll-mask";
import { buildClosingPack } from "@/lib/modules/account/accountant";
import { isPeriodKey } from "@/lib/modules/account/period-close";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const { auth, tenantId, systemId } = await loadAccountSystem(id);
  if (!accountCan(auth, "account.report.view")) return new Response("forbidden", { status: 403 });
  // audit 1214 S2-A (R2 กลาง 20) ▸ ชุดปิดบัญชีมีตัวเลข ภ.พ.30 / ภาษี ⇒ ต้องดูภาษีได้ด้วย ◂
  if (!accountCan(auth, "account.tax.view")) return new Response("forbidden", { status: 403 });
  const p = new URL(req.url).searchParams.get("p") ?? "";
  if (!isPeriodKey(p)) return new Response("รูปแบบงวดไม่ถูกต้อง", { status: 400 });
  const pack = await buildClosingPack({ tenantId, systemId }, p, { showPayroll: canSeePayroll(mc(auth)) }); // audit 1214 A2 (มติข้อ 12) ◂
  return new Response(new Uint8Array(pack.zip), {
    status: 200,
    headers: { "Content-Type": "application/zip", "Content-Disposition": contentDisposition(pack.filename, { fallback: `closing-pack-${p}.zip` }), "Cache-Control": "no-store" },
  });
}
