import { notFound, redirect } from "next/navigation";
import { requireAccountPageAnySide } from "@/lib/modules/account/guard";
import { accountCanDoc } from "@/lib/modules/account/access";
import { loadPrintView } from "@/lib/modules/account/print-view";
import { printEntry, recordDocPrint } from "@/lib/modules/account/print-log";
import { PRINT_CHANNEL_LABEL_TH, PRINT_KIND_LABEL_TH, printStateOf } from "@/lib/modules/account/print-shared";
import { formatThaiDateLong } from "@/lib/ui/date";
import { PrintDocument, type PrintMark } from "@/components/account-v2/PrintDocument";
import { PrintToolbar } from "@/components/account-v2/PrintToolbar";

// หน้าเอกสารสำหรับพิมพ์/บันทึก PDF (Ctrl+P) — B&W A4 · เนื้อกระดาษ = PrintDocument (ACC T2.7)
// ใบกำกับภาษี: ครั้งแรก = ต้นฉบับ · ครั้งต่อไป = "สำเนาใบกำกับภาษี" + "เอกสารออกเป็นชุด" · ใบแทน · ร่าง = ลายน้ำ (skill common-vat-invoice.md §14)
//   ?p=<printId>  แถวการพิมพ์ที่ปุ่มบนหน้ารายละเอียดสร้างไว้ (รีเฟรชไม่สร้างต้นฉบับใหม่) · &auto=1 เปิดกล่องพิมพ์ทันที
//   ไม่มี p (ลิงก์เก่า/พิมพ์จาก URL) = บันทึกการพิมพ์ช่องทางหน้าจอ แล้วพาไป ?p= · ?copy=1 เดิม = ขอสำเนา · ?preview=1 = ตัวอย่างในหน้าตั้งค่า (ไม่บันทึก)
// โครงแอป (เมนู · เบรดครัมบ์ · ปุ่มลอย) ไม่ขึ้นบนกระดาษ — @media print ซ่อนทุกอย่างนอก [data-print-root] (จอนอกข้อ 1–2)
export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; docId: string }>;
  searchParams: Promise<{ copy?: string; p?: string; auto?: string; preview?: string; tpl?: string; lang?: string }>;
}) {
  const { id, docId } = await params;
  const sp = await searchParams;
  // audit 1214 รอบ 2 (A) ▸ หน้าพิมพ์ใช้ร่วมทั้งสองฝั่ง: เปิดได้เมื่อดูได้อย่างน้อยฝั่งหนึ่ง แล้วตรวจฝั่งของเอกสารจริงด้านล่าง ◂
  const { tenantId, systemId, userId, auth } = await requireAccountPageAnySide(id); // ทะเบียน: "account.doc.view|account.expense.view"
  // ACC T6.6 ▸ ตัวอย่างสดในหน้าตั้งค่า: ?preview=1&tpl=&lang= (เฉพาะโหมดตัวอย่าง — ไม่บันทึก/ไม่เปลี่ยนเอกสาร) ◂
  const loaded = await loadPrintView(tenantId, systemId, docId, sp.preview === "1" ? { template: sp.tpl ?? null, language: sp.lang ?? null } : null);
  if (!loaded) notFound();
  const { doc, view } = loaded;
  if (!accountCanDoc(auth, "account.doc.view", doc.docType)) notFound();
  const state = printStateOf(doc.status);

  let mark: PrintMark;
  let toolbar = "";
  if (sp.preview === "1") {
    mark = { state: "PREVIEW" };
    toolbar = "ตัวอย่างการพิมพ์ (ไม่บันทึกประวัติ)";
  } else if (state === "DRAFT") {
    mark = { state: "DRAFT" };
    toolbar = "ร่าง — พิมพ์เป็นร่างเท่านั้น";
  } else if (state === "VOID") {
    mark = { state: "VOID" };
    toolbar = "เอกสารนี้ยกเลิกแล้ว";
  } else {
    const entry = sp.p ? await printEntry({ tenantId, systemId }, doc.id, sp.p) : null;
    if (!entry) {
      const rec = await recordDocPrint({ tenantId, systemId }, doc.id, { request: sp.copy === "1" ? "COPY" : "PRINT", channel: "SCREEN", actorId: userId });
      if (!rec.ok) notFound();
      redirect(`/app/sys/${id}/account/print/${doc.id}?p=${rec.printId}${sp.auto === "1" ? "&auto=1" : ""}`);
    }
    mark = view.docTypeTaxInvoice
      ? {
          state: "PRINT",
          kind: entry.kind,
          reprintNo: entry.reprintNo,
          substitute: entry.kind === "SUBSTITUTE" && entry.substituteSeq ? { seq: entry.substituteSeq, date: formatThaiDateLong(entry.substituteDate ?? entry.createdAt), reason: entry.substituteReason ?? "" } : null,
        }
      : { state: "PLAIN" };
    toolbar = `${view.docTypeTaxInvoice ? PRINT_KIND_LABEL_TH[entry.kind] : "พิมพ์"} · ${PRINT_CHANNEL_LABEL_TH[entry.channel]} · บันทึกในประวัติเอกสารแล้ว`;
  }

  return (
    <>
      <style>{`@media print { body * { visibility: hidden !important; } [data-print-root], [data-print-root] * { visibility: visible !important; } [data-print-root] { position: absolute; left: 0; top: 0; width: 100%; } }`}</style>
      <PrintToolbar label={toolbar} auto={sp.auto === "1"} />
      <div data-print-root>
        <PrintDocument view={view} mark={mark} />
      </div>
    </>
  );
}
