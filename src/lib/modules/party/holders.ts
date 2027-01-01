// party/holders.ts — ทะเบียน "ผู้ถือ Party" ตัวเดียวของร้าน (การลบตาม PDPA: สมาชิก `eraseMember` + CRM `eraseContact` ใช้ร่วมกัน)
//   นับได้ 0 = ผู้เรียกล้างชื่อ/เบอร์/อีเมล/เลขภาษี/ที่อยู่ของ Party ถาวร ⇒ ขาดตารางใด เอกสารของตารางนั้นเสียชื่อ (เช่น ใบกำกับภาษีหอพักอ่าน Party สด)
//   🔴 คอลัมน์ใหม่ที่เก็บ Party.id ต้องลงทะเบียนที่นี่เสมอ: เป็นผู้ถือ → PARTY_HOLDERS · ไม่ใช่ → PARTY_NON_HOLDERS พร้อมเหตุผล
//      (`scripts/qc-party-holders.mts` อ่าน prisma/schema แล้วแดงถ้าตกหล่น) · ไม่แน่ใจ = ใส่ PARTY_HOLDERS (นับเกิน = แค่ไม่ล้าง Party)
//   ทุกตารางมี `tenantId` ของตัวเอง — กรองตรงทุกตัว ห้ามนับข้ามร้าน · ใช้ prisma client ตรง (ของกลางห้าม import โมดูลอื่น — fitness F2)

import type { Prisma } from "@prisma/client";

/** ชื่อที่ระบบสมาชิกเขียนทับแถวที่ลบข้อมูลแล้ว — สำเนาเดียวของทั้งระบบ (`member/privacy.ts` ส่งออกต่อในชื่อ `ERASED_NAME`) */
export const ERASED_MEMBER_NAME = "ลูกค้าที่ถูกลบ";

/** แถวที่ผู้เรียกกำลังลบอยู่ — ไม่นับเป็นผู้ถือ */
export type PartyHolderExclude = { crmContactIds?: readonly string[]; customerIds?: readonly string[] };

type Where = { tenantId: string; partyId: string };
type Counter = (c: Prisma.TransactionClient, w: Where, exclude: PartyHolderExclude) => Promise<number>;

const notIn = (ids: readonly string[] | undefined) => (ids && ids.length ? { id: { notIn: [...ids] } } : {});

/**
 * ลูกค้าที่ยังเป็นผู้ถือ = ทุกแถว ยกเว้นแถวที่ลบข้อมูลไปแล้ว (CLOSED **และ** ชื่อ = ERASED_MEMBER_NAME — ตัวแยกเดียวกับโมดูลสมาชิก)
 *   • ปิดเฉย ๆ (CLOSED ชื่อจริงยังอยู่) เปิดกลับได้ ⇒ นับ
 *   • ถูกรวมเข้าคนอื่น (MERGED) ยังมีชื่อ/อาจมีเบอร์ ⇒ นับ จนกว่าระบบสมาชิกจะลบข้อมูลรหัสเก่านั้นด้วย
 * `name: null` ต้องแยกบรรทัด — ใน SQL `name <> '…'` ของ NULL ไม่เป็นจริง แถวไม่มีชื่อที่ปิดไว้จะหลุดการนับ
 */
const customerStillHolds: Prisma.CustomerWhereInput = {
  OR: [{ status: { not: "CLOSED" } }, { name: null }, { name: { not: ERASED_MEMBER_NAME } }],
};

/** คีย์ = "<Model>.<คอลัมน์>" */
export const PARTY_HOLDERS = {
  "AccountContact.partyId": (c, w) => c.accountContact.count({ where: w }),
  "Appointment.partyId": (c, w) => c.appointment.count({ where: w }),
  "BookingWaitlist.partyId": (c, w) => c.bookingWaitlist.count({ where: w }), // ไม่มีชื่อ/เบอร์ในตาราง — อ่านจาก Party ตอนส่ง
  "ChatContact.partyId": (c, w) => c.chatContact.count({ where: w }),
  "ClinicVisit.partyId": (c, w) => c.clinicVisit.count({ where: w }),
  "CrmCompany.partyId": (c, w) => c.crmCompany.count({ where: w }),
  "CrmContact.partyId": (c, w, x) => c.crmContact.count({ where: { ...w, ...notIn(x.crmContactIds) } }),
  "Customer.partyId": (c, w, x) => c.customer.count({ where: { ...w, ...customerStillHolds, ...notIn(x.customerIds) } }),
  // หอพัก: สัญญา/บิล/พัสดุ/แจ้งซ่อมไม่มีชื่อผู้เช่าของตัวเอง — หน้าจอ ใบเสร็จ และใบกำกับภาษีอ่านจาก Party สด
  "DormBill.partyId": (c, w) => c.dormBill.count({ where: w }),
  "DormLease.partyId": (c, w) => c.dormLease.count({ where: w }),
  "DormParcel.partyId": (c, w) => c.dormParcel.count({ where: w }),
  "DormParcel.pickedUpByPartyId": (c, w) => c.dormParcel.count({ where: { tenantId: w.tenantId, pickedUpByPartyId: w.partyId } }),
  "DormRepair.partyId": (c, w) => c.dormRepair.count({ where: w }),
  "HotelGuestRecord.partyId": (c, w) => c.hotelGuestRecord.count({ where: w }),
  "HotelReservation.partyId": (c, w) => c.hotelReservation.count({ where: w }),
  "HrEmployee.partyId": (c, w) => c.hrEmployee.count({ where: w }),
  "KanbanCardLink.linkId": (c, w) => c.kanbanCardLink.count({ where: { tenantId: w.tenantId, linkType: "PARTY", linkId: w.partyId, removedAt: null } }),
  "PatientRecord.partyId": (c, w) => c.patientRecord.count({ where: w }),
  "PaymentSlip.partyId": (c, w) => c.paymentSlip.count({ where: w }), // หลักฐานรับเงิน
  "PosCreditAccount.partyId": (c, w) => c.posCreditAccount.count({ where: w }), // ลูกหนี้ — วงเงินไม่มีชื่อของตัวเอง
  "PosOrder.partyId": (c, w) => c.posOrder.count({ where: w }),
  "PosSale.customerPartyId": (c, w) => c.posSale.count({ where: { tenantId: w.tenantId, customerPartyId: w.partyId } }),
  "QueueTicket.partyId": (c, w) => c.queueTicket.count({ where: w }),
  "RentalBooking.partyId": (c, w) => c.rentalBooking.count({ where: w }),
  "SchoolEnrollment.partyId": (c, w) => c.schoolEnrollment.count({ where: w }),
  "ShopOrder.partyId": (c, w) => c.shopOrder.count({ where: w }),
  "Supplier.partyId": (c, w) => c.supplier.count({ where: w }),
  "TicketOrder.partyId": (c, w) => c.ticketOrder.count({ where: w }),
} satisfies Record<string, Counter>;

/** คอลัมน์ที่เก็บ Party.id แต่**ไม่ใช่**ผู้ถือ — ต้องมีเหตุผล */
export const PARTY_NON_HOLDERS: Readonly<Record<string, string>> = {
  "CustomRecord.partyId": "สำเนา partyId ของแม่ (ผู้ติดต่อ/บริษัท/ดีล/สมาชิก) ซึ่งถูกนับเองอยู่แล้ว — รายการมีชื่อของตัวเอง ไม่มีจุดใดอ่านชื่อจาก Party ผ่านคอลัมน์นี้",
  "DormAnnouncementRead.partyId": "ธงว่าอ่านประกาศแล้ว — ใช้นับจำนวนผู้อ่านเท่านั้น ไม่แสดงชื่อ (ผู้เช่าเองถูกนับที่ DormLease)",
  "ServiceMessageLog.partyId": "บันทึกผลส่งข้อความ — ค้นด้วย dedupeKey เท่านั้น ไม่มีจุดใดอ่านชื่อจาก Party (เจ้าของเรื่องคือนัด/บิล/พัสดุ ซึ่งถูกนับเอง)",
  "Party.mergedIntoId": "ทางเชื่อมจากตัวตนเก่าที่ถูกรวม — เป็นตัวตนเดียวกัน ไม่ใช่ผู้ใช้ตัวตน · เอกสารที่ชี้ตัวเก่าอ่านชื่อจากแถวเก่าเอง",
  "PartyMergeCandidate.partyAId": "คู่ที่ระบบสงสัยว่าซ้ำ — เป็นข้อเสนอ ไม่ใช่เอกสาร",
  "PartyMergeCandidate.partyBId": "คู่ที่ระบบสงสัยว่าซ้ำ — เป็นข้อเสนอ ไม่ใช่เอกสาร",
};

/** จำนวนแถวที่ยังถือ Party นี้ทั้งร้าน (ไม่นับแถวใน `exclude`) · `client` บังคับ (tx/prisma ของผู้เรียก) */
export async function countPartyHolders(
  tenantId: string,
  partyId: string,
  exclude: PartyHolderExclude,
  client: Prisma.TransactionClient,
): Promise<number> {
  const w = { tenantId, partyId };
  const counts = await Promise.all((Object.values(PARTY_HOLDERS) as Counter[]).map((count) => count(client, w, exclude)));
  return counts.reduce((a, b) => a + b, 0);
}
