import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadReport } from "./_shared";

const REPORTS = [
  { slug: "trial-balance", title: "งบทดลอง", desc: "ยอดยกมา · เคลื่อนไหว · ยอดคงเหลือ — Σ เดบิต = เครดิต" },
  { slug: "profit-loss", title: "งบกำไรขาดทุน", desc: "รายได้ − ต้นทุน − ค่าใช้จ่าย · เทียบงวดก่อน" },
  { slug: "balance-sheet", title: "งบแสดงฐานะการเงิน", desc: "สินทรัพย์ = หนี้สิน + ส่วนของเจ้าของ ณ วันที่" },
  { slug: "equity", title: "งบแสดงการเปลี่ยนแปลงส่วนของเจ้าของ", desc: "ทุน · ถอนใช้ · กำไรสะสม ต้นงวด → ปลายงวด · เทียบปีก่อน" }, // ACC T5.8 ◂
  { slug: "cash-flow", title: "งบกระแสเงินสด", desc: "วิธีตรง · แยกกิจกรรมดำเนินงาน/ลงทุน/จัดหาเงิน" },
  { slug: "pp30", title: "ภ.พ.30 + รายงานภาษี", desc: "ภาษีขาย − ภาษีซื้อ · แยกอัตรา · เครดิตยกมา" },
  { slug: "revenue-novat", title: "รายได้ที่ไม่มี VAT", desc: "เอกสารขาย + บิล POS ต่อเดือน · ยกเว้น / 0% / ไม่คิด VAT" },
  { slug: "audit-trail", title: "รายงานการแก้ไขของบัญชี", desc: "ใคร ทำอะไร เมื่อไร · เหตุผลการยกเลิก · กลับรายการ · การเข้าระบบ" }, // ACC T4.4 ◂
  { slug: "pos-link", title: "ขายหน้าร้าน (POS) กับสมุดบัญชี", desc: "กระทบยอดรายวัน · บิลที่ยังไม่ลงบัญชี · เงินขาด/เกินปิดกะ · ทิป" }, // ACC T4.7 ◂
  { slug: "postings", title: "รายการลงบัญชีจากระบบอื่นที่ค้าง", desc: "POS · บัตรกำนัล · สลิปมัดจำ ที่ลงบัญชีไม่สำเร็จ · ลองใหม่ · กันปิดงวด" }, // audit 1214 B2 ◂
  { slug: "dorm-deposits", title: "ตรวจเงินประกันหอพัก", desc: "เงินประกันเทียบค่าเช่า · ระยะสัญญา · คำเตือนถือเป็นรายได้" }, // ACC T4.8 ◂
  { slug: "points-outstanding", title: "แต้มสะสมคงค้าง ณ วันสิ้นงวด", desc: "แต้มคงค้างย้อนวันได้ · มูลค่าตามอัตราแลก" }, // ACC T4.8 ◂
  { slug: "dimensions", title: "กำไรขาดทุนแยกโครงการ/ศูนย์ต้นทุน", desc: "คอลัมน์ต่อโครงการหรือศูนย์ต้นทุน + ไม่ระบุ · รวม = งบทั้งสมุด" }, // ACC T6.7 ◂
  { slug: "fx", title: "ยอดค้างสกุลเงินต่างประเทศ", desc: "ลูกหนี้/เจ้าหนี้สกุลต่างประเทศ ณ วันสิ้นงวด · ผลต่างจากอัตราปิด" }, // ACC T6.5 ◂
  { slug: "goods", title: "รายงานสินค้าและวัตถุดิบ", desc: "รับ · จ่าย · คงเหลือ · ของเสีย/ทำลาย · ของแถม · ถือเป็นขาย" }, // ACC T5.9 ◂
  { slug: "deferrals", title: "รายได้รับล่วงหน้าทยอยรับรู้", desc: "ค่าสมาชิกรายปี · คอร์ส · แพ็กเกจ · รับรู้รายเดือน" }, // ACC T5.10 ◂
  { slug: "branch-tax", title: "สาขาและรายงานภาษีแยกสาขา", desc: "สถานประกอบการ · ภาษีขาย/ซื้อต่อสาขา · วิธียื่น ภ.พ.30" }, // ACC T5.11 ◂
  { slug: "cash-book", title: "รายงานเงินสดรับ-จ่าย", desc: "เกณฑ์เงินสด รายวัน + สรุปรายเดือน · สำหรับร้านบุคคลธรรมดาที่ไม่จด VAT" },
  { slug: "tax-add-back", title: "รายจ่ายที่อาจต้องบวกกลับทางภาษี", desc: "ธงต่อบัญชีตาม ม.65 ตรี · ตัวช่วยเพดานค่ารับรอง" },
];

// รายงานที่อยู่นอกโฟลเดอร์ reports/ แต่อยู่ในชุดเดียวกันตาม §11.3 (แถบเครื่องมือเดียวกัน)
const OTHER = [
  { href: "ledger", title: "บัญชีแยกประเภท", desc: "ยอดยกมา · เคลื่อนไหวรายบรรทัด · ยอดยกไป — ปลายทางของ drill-down" },
  { href: "wht?tab=deduct", title: "ภ.ง.ด.3 / 53", desc: "หนังสือรับรองหัก ณ ที่จ่าย · ไฟล์รายการ CSV ช่วยกรอกแบบ" },
  { href: "aging", title: "อายุหนี้ (ลูกหนี้-เจ้าหนี้)", desc: "ยอดค้างแยกช่วงเกินกำหนด ณ วันนี้" },
  { href: "tax/parked-vat", title: "ภาษีขายที่ค้างพัก", desc: "VAT ที่ยังไม่เข้า ภ.พ.30 ต่อใบแจ้งหนี้ · อายุ · ปล่อยด้วยการออกใบกำกับ" },
  { href: "tax/calendar", title: "ปฏิทินภาษีของร้าน", desc: "กำหนดยื่นรายเดือน/รายปีตามประเภทผู้ประกอบการ · ยอดขายเทียบเกณฑ์จด VAT · ตรวจภาษีประจำเดือน" },
  { href: "aging/bad-debt", title: "หนี้สูญและค่าเผื่อหนี้สงสัยจะสูญ", desc: "ตัดหนี้สูญ (ไม่ลดรายได้) · ตั้งค่าเผื่อ · เงื่อนไขทางภาษี" },
  { href: "tax/pending-input-vat", title: "ใบกำกับภาษีซื้อรอรับ", desc: "ภาษีซื้อที่พักรอใบกำกับจากผู้ขาย · อายุ · เดือนสุดท้ายที่ยังเคลมได้ · บันทึกรับ" },
];

export default async function ReportsIndexPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await loadReport(id);
  const base = `/app/sys/${id}/account`;

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <PageHeader
        title="งบและรายงาน"
        back={{ href: base, label: "ระบบบัญชี" }}
        desc="คำนวณสด ๆ จากสมุดรายวัน"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {REPORTS.map((r) => (
          <Link key={r.slug} href={`${base}/reports/${r.slug}`} className="card hover:bg-[color:var(--color-surface-2)]">
            <div className="font-medium">{r.title}</div>
            <div className="mt-1 text-xs text-[color:var(--color-muted)]">{r.desc}</div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {OTHER.map((r) => (
          <Link key={r.href} href={`${base}/${r.href}`} className="card hover:bg-[color:var(--color-surface-2)]">
            <div className="font-medium">{r.title}</div>
            <div className="mt-1 text-xs text-[color:var(--color-muted)]">{r.desc}</div>
          </Link>
        ))}
        {/* ACC T6.13 ▸ แทนการ์ดเดิมที่ยังไม่เปิด (§11.6) — ส่งออกตามผังรายการย่อของ DBD (ไม่ใช่ไฟล์ยื่น) ◂ */}
        <Link href={`${base}/reports/dbd`} className="card hover:bg-[color:var(--color-surface-2)]" data-testid="reports-dbd">
          <div className="font-medium">ส่งออกงบตามผังสำหรับกรอก DBD e-Filing</div>
          <div className="mt-1 text-xs text-[color:var(--color-muted)]">จัดยอดเข้าบรรทัดรายการย่อของ DBD (แบบ 1 / แบบ 2) · เทียบปีก่อน · ตรวจกระทบยอด — ไม่ใช่ไฟล์ยื่น</div>
        </Link>
      </div>
    </div>
  );
}
