import { contentDisposition } from "@/lib/core/content-disposition";
import { loadAccountSystem } from "@/lib/modules/account/guard";
import { accountCan } from "@/lib/modules/account/access";
import { buildTemplateCsv, templateFilename, IMPORT_FIELDS, type ImportKind } from "@/lib/modules/account/import-shared";

// WO 1.8 §8.5 — เทมเพลต CSV ดาวน์โหลด (หัวคอลัมน์ไทย + ตัวอย่าง 2 แถว + BOM ให้ Excel เปิดไทยไม่เพี้ยน)
//   ?kind=documents_revenue|documents_expense|contacts|products
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { auth } = await loadAccountSystem(id);
  // audit 1214 RV2 (A2 พบเพิ่ม) ▸ ไม่มีสิทธิ์ = 403 (เดิม ForbiddenError ใน route handler ⇒ 500) — แบบเดียวกับ ZIP สมุด/ชุดปิดบัญชี ◂
  if (!accountCan(auth, "account.import")) return new Response("forbidden", { status: 403 });

  const url = new URL(req.url);
  const kindRaw = url.searchParams.get("kind") ?? "";
  const kind = (IMPORT_FIELDS[kindRaw as ImportKind] ? kindRaw : "documents_revenue") as ImportKind;

  const csv = buildTemplateCsv(kind);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": contentDisposition(templateFilename(kind), { fallback: `import-template-${kind}.csv` }),
      "Cache-Control": "no-store",
    },
  });
}
