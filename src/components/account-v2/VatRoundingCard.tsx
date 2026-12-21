// VatRoundingCard — TAXOPT F2: วิธีปัด VAT ของสมุด (ต่อบรรทัด / ต่อเอกสาร) · server component บนหน้า ตั้งค่า › อัตราภาษีและกำหนดยื่น
//   กฎ: skill shark-thai-law common-vat-invoice.md §20 — ปัดครึ่งขึ้นที่ทศนิยมตำแหน่งที่สาม [V] · ปัดต่อบรรทัดหรือต่อเอกสาร ไม่พบกฎ [U]
import { saveVatRoundingAction } from "@/lib/modules/account/vat-rounding-actions";
import type { VatRounding } from "@/lib/modules/account/totals";

const OPTIONS: { value: VatRounding; label: string; help: string }[] = [
  {
    value: "LINE",
    label: "ปัดต่อบรรทัด (ค่าเริ่มต้น)",
    help: "คิดภาษีของแต่ละรายการแล้วปัดเศษสตางค์ทีละรายการ แล้วจึงรวมเป็นภาษีของเอกสาร — เป็นวิธีที่ระบบใช้มาตลอด",
  },
  {
    value: "DOCUMENT",
    label: "ปัดต่อเอกสาร",
    help: "รวมมูลค่าทุกรายการที่อัตราเดียวกันก่อน แล้วคิดภาษีและปัดเศษครั้งเดียว จากนั้นแบ่งภาษีกลับไปที่แต่ละรายการให้ผลรวมเท่ากับภาษีของเอกสารพอดี",
  },
];

export function VatRoundingCard({ systemId, value }: { systemId: string; value: VatRounding }) {
  return (
    <section id="vat-rounding" className="card flex flex-col gap-3" data-testid="vat-rounding">
      <h2 className="text-base font-semibold">วิธีปัดเศษภาษีมูลค่าเพิ่ม</h2>
      <p className="text-xs text-[color:var(--color-muted)]">
        ภาษีปัดที่ทศนิยมตำแหน่งที่สาม: ต่ำกว่า 5 ปัดทิ้ง ตั้งแต่ 5 ขึ้นไปปัดขึ้น ทั้งสองวิธี ต่างกันแค่ว่าปัดทีละรายการหรือปัดครั้งเดียวทั้งเอกสาร
        ซึ่งอาจทำให้ภาษีต่างกันได้ไม่กี่สตางค์ กรมสรรพากรไม่ได้กำหนดว่าต้องใช้วิธีใด โปรดตรวจกับนักบัญชีของร้าน
      </p>
      <form action={saveVatRoundingAction} className="flex flex-col gap-2" data-testid="vat-rounding-form">
        <input type="hidden" name="systemId" value={systemId} />
        {OPTIONS.map((o) => (
          <label key={o.value} className="flex items-start gap-2 rounded-xl border border-[color:var(--color-line)] p-3 text-sm" data-testid={`vat-rounding-opt-${o.value}`}>
            <input type="radio" name="vatRounding" value={o.value} defaultChecked={value === o.value} className="mt-1" data-testid={`vat-rounding-radio-${o.value}`} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">{o.label}</span>
              <span className="text-xs text-[color:var(--color-muted)]">{o.help}</span>
            </span>
          </label>
        ))}
        <p className="text-xs font-medium text-[color:var(--color-warning,inherit)]" data-testid="vat-rounding-warning">
          มีผลกับเอกสารที่สร้างหลังจากนี้ — ร่างที่ยังไม่ออกจะคิดใหม่ตามวิธีนี้เมื่อบันทึกครั้งถัดไป เอกสารที่ออกแล้วไม่เปลี่ยน ใบลดหนี้/ใบเพิ่มหนี้ใช้วิธีเดียวกับเอกสารต้นทาง
          และบิลขายหน้าร้าน (POS) ยังคิดภาษีตามสูตรของจุดขายเหมือนเดิม
        </p>
        {/* TAXOPT-REVIEW ข้อ 10 + 5 ▸ ขอบเขตของวิธีปัด ◂ */}
        <p className="text-xs text-[color:var(--color-muted)]" data-testid="vat-rounding-scope">
          ใช้กับเอกสารฝั่งขายเท่านั้น (ใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ ใบกำกับภาษี ใบลดหนี้/ใบเพิ่มหนี้ ฯลฯ) — เอกสารฝั่งซื้อและค่าใช้จ่ายคิดภาษีต่อบรรทัดเสมอ
          เพราะภาษีซื้อต้องตรงกับใบกำกับภาษีของผู้ขาย · ใบแจ้งหนี้ที่ระบบหอพักสร้างคิดภาษีต่อบรรทัดเสมอให้ตรงกับบิลค่าเช่าที่ส่งผู้เช่า
          · ใบลดหนี้หลายใบของเอกสารเดียวกันรวมภาษีได้ไม่เกินภาษีของเอกสารต้นทาง (ใบสุดท้ายถูกปรับให้พอดี)
        </p>
        <div>
          <button type="submit" className="btn btn-ghost btn-sm h-9" data-testid="vat-rounding-save">
            บันทึก
          </button>
        </div>
      </form>
    </section>
  );
}
