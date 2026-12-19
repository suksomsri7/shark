// ACC T6.5 · T6.6 · T6.7 (เลน 2) — แปลงเอกสาร: สิ่งที่ต้องติดไปใบใหม่ (สกุลเงิน/อัตรา · มิติโครงการ/ศูนย์ต้นทุน · แม่แบบพิมพ์)
//   บรรทัดจับคู่ตาม sourceLineId (ถ้ามี) ไม่งั้นตามลำดับ · เรียกในธุรกรรมเดียวกับการสร้างใบใหม่
import type { Prisma } from "@prisma/client";
import { copyDocFx } from "./fx";

export async function carryDocExtrasInTx(tx: Prisma.TransactionClient, fromId: string, toId: string): Promise<void> {
  const src = await tx.accountDocument.findFirst({ where: { id: fromId }, select: { projectCode: true, costCentreCode: true, printLanguage: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, projectCode: true, costCentreCode: true } } } });
  if (!src) return;
  if (src.projectCode || src.costCentreCode || src.printLanguage)
    await tx.accountDocument.update({ where: { id: toId }, data: { projectCode: src.projectCode, costCentreCode: src.costCentreCode, printLanguage: src.printLanguage } });
  if (src.lines.some((l) => l.projectCode || l.costCentreCode)) {
    const to = await tx.accountDocumentLine.findMany({ where: { documentId: toId }, orderBy: { sortOrder: "asc" }, select: { id: true, sourceLineId: true } });
    const byId = new Map(src.lines.map((l) => [l.id, l]));
    for (let i = 0; i < to.length; i++) {
      const s = (to[i]!.sourceLineId ? byId.get(to[i]!.sourceLineId!) : null) ?? src.lines[i];
      if (s && (s.projectCode || s.costCentreCode)) await tx.accountDocumentLine.update({ where: { id: to[i]!.id }, data: { projectCode: s.projectCode, costCentreCode: s.costCentreCode } });
    }
  }
  await copyDocFx(tx, fromId, toId);
}
