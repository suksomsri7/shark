// เมนูโมดูลบัญชี V2 — แหล่งเดียว (single source of truth) ตาม DESIGN-SPEC-V2.md §2 (ผังเมนูฉบับสุดท้าย 9 หมวด)
// ใช้ทั้งใน:
//   - src/components/account-v2/AccountTabBar.tsx (แถบเมนู 9 หมวด + dropdown 2 ระดับ บนเดสก์ท็อป/มือถือ)
//   - src/components/account-v2/AccountBreadcrumb.tsx (breadcrumb ไล่จาก pathname)
//   - src/app/app/layout.tsx (ผ่าน accountNavChildren() → drawer ของแอป ☰)
//
// กติกาแมป status:
//   "ready" = มีหน้าจริงอยู่ใต้ src/app/app/sys/[id]/account/** วันนี้ (นับรวม route ที่ใช้ query param
//             สลับ docType/tab เดิมของ WO ก่อนหน้า เช่น po?docType=ASSET_PURCHASE_ORDER)
//   "soon"  = ยังไม่มีหน้า (จะทยอยแทนใน WO เฟส 1 เป็นต้นไป) → เมนูจาง + ป้าย "เร็ว ๆ นี้" + href:"#" aria-disabled
//             (รายการที่ยังไม่มีหน้าจริง ล่าสุดหลัง WO 2.3: ดูภาพรวม (การเงิน — WO 5.2)
//              · นำเข้า (เอกสาร/สินค้า) · กลุ่มผู้ติดต่อ · รวมผู้ติดต่อซ้ำ · การเชื่อมต่อคู่ค้า · หน่วย
//              · ใบปรับต้นทุนสินค้า (CA) · ไปที่คลังสินค้า ↗ (ต้อง lookup ระบบข้ามโมดูล — เลื่อนไป WO เชื่อมระบบ)
//              · สำรองรับ/จ่าย · โอนระหว่างช่องทาง · กระทบยอดธนาคาร · กล่องขาเข้า · AI ช่วยบันทึก (ถ่ายบิล — ยังไม่มีจุดเข้าในฟอร์ม)
//              · DBD e-Filing · ตั้งค่า/นโยบายบัญชี/สิทธิ์ผู้ใช้งาน/การเชื่อมต่อ (หน้าตั้งค่าวันนี้มีแผ่นเดียวรวมองค์กร+เอกสาร)
//              (WO 1.2 ทำ DP/CNR/DNR ให้ "ready" ไปแล้ว · WO 1.6 ทำ CN/DN/CNR/DNR สร้างตรงได้ผ่าน wizard + RPR "ready"
//               · WO 2.3 ทำ "ดูภาพรวม" รายรับ/รายจ่าย ให้ "ready" แล้ว)
//
// ไอคอน: ค่า `icon` เป็นคีย์ของ src/components/account-v2/AccountIcon.tsx (เส้นบาง stroke 1.7 ตาม mockup.html)
// **ไม่ใช่ emoji** — QC ของ WO 0.4 รอบ 2 (Fable) ตีกลับเพราะแถบเมนูใช้ emoji ซึ่ง UI_STANDARD ห้ามนอก nav/header
// ที่ไม่ใช่ icon ประจำระบบ และไม่ตรงแบบ (มาตรฐานคือเส้นเดียว currentColor)

export type AccountNavStatus = "ready" | "soon";
export type AccountNavKind = "doc" | "page";

export type AccountNavFlyoutItem = {
  label: string; // ปุ่มสร้างขึ้นต้นด้วย "+ " → AccountTabBar เรนเดอร์เป็นปุ่มดำ (ตาม SPEC §1: "+ สร้าง" ปุ่มดำ)
  href: string;
  /** คีย์ผลลัพธ์ของ accountFlyoutCounts() (service.ts) เช่น "INVOICE:awaiting" — มีก็ต่อเมื่อมีตัวนับจริงให้โชว์ (g18) */
  countKey?: string;
};

export type AccountNavItem = {
  label: string;
  href: string; // "#" เมื่อ status:"soon"
  kind: AccountNavKind;
  status: AccountNavStatus;
  /** คีย์ไอคอนเส้นบาง (AccountIcon) — แสดงในแถวระดับ 1 ของ dropdown/sheet ตาม f2/f4 */
  icon: string;
  /** ตัวชี้ QC/ทดสอบที่เสถียร — `data-testid="acc-item-<testId>"` (มักเป็นชื่อ AccountDocType จริงสำหรับ item ประเภทเอกสาร) */
  testId: string;
  /** ทางลัดสถานะ + สร้าง/ดูทั้งหมด/ล่าสุด ของเอกสารชนิดนี้ (ระดับ 2 · โชว์ก็ต่อเมื่อมีรายการ) */
  flyout?: AccountNavFlyoutItem[];
  /** เส้นคั่นเหนือรายการนี้ (จัดกลุ่มย่อยใน dropdown ระดับ 1 ตามมาตรฐาน f2/f4: เอกสาร → นำเข้า → ทางลัดอื่น) */
  sep?: boolean;
};

export type AccountNavGroup = {
  key: string;
  label: string;
  /** คีย์ไอคอนเส้นบาง (AccountIcon) ของหมวด — 18px ในแถบ/22px ในหัว sheet มือถือ */
  icon: string;
  href: string; // ปลายทางเมื่อกดตัวหมวดตรง ๆ (ไม่เปิด dropdown) — ใช้รายการ "ready" แรกของหมวดเป็นค่าเริ่มต้น
  items: AccountNavItem[];
  /**
   * หน้าใต้หมวดที่ไม่อยู่ในเมนู แต่ต้องจับคู่ breadcrumb/แถบสว่างให้ถูก (ไม่แสดงใน dropdown)
   * — กันหน้าใต้ path ของเมนูอื่นถูกจับเป็นเมนูนั้น (เช่น /tax/parked-vat เคยขึ้น "ภ.ง.ด.3/53" เพราะเมนูนั้นคือ /tax)
   */
  hiddenPages?: AccountNavItem[];
};

type ItemOpts = {
  label: string;
  href: string;
  status: AccountNavStatus;
  icon: string;
  testId: string;
  flyout?: AccountNavFlyoutItem[];
  sep?: boolean;
};

const doc = (o: ItemOpts): AccountNavItem => ({ kind: "doc", ...o });
const page = (o: ItemOpts): AccountNavItem => ({ kind: "page", ...o });
const soon = (label: string, icon: string, testId: string, sep?: boolean): AccountNavItem => ({
  label,
  href: "#",
  kind: "page",
  status: "soon",
  icon,
  testId,
  ...(sep ? { sep: true } : {}),
});

// ผังเมนูฉบับสุดท้าย — DESIGN-SPEC-V2.md §2 (9 หมวด · ระดับ 2 = flyout)
export function ACCOUNT_NAV(base: string, vatRegistered: boolean): AccountNavGroup[] {
  return [
    // 1. หน้าหลัก — ไม่มี dropdown (คลิกพาไปหน้า hub ตรง ๆ)
    { key: "home", label: "หน้าหลัก", icon: "home", href: base, items: [] },

    // 2. รายรับ
    {
      key: "revenue",
      label: "รายรับ",
      icon: "in",
      href: `${base}/docs/INVOICE`,
      items: [
        page({ // WO 2.3: ดูภาพรวมรายรับ (§6)
          label: "ดูภาพรวม",
          href: `${base}/overview/revenue`,
          status: "ready",
          icon: "chart",
          testId: "REVENUE_OVERVIEW",
        }),
        doc({
          label: "ใบเสนอราคา",
          href: `${base}/docs/QUOTATION`,
          status: "ready",
          icon: "doc",
          testId: "QUOTATION",
          flyout: [
            { label: "+ สร้างใบเสนอราคา", href: `${base}/docs/QUOTATION/new` },
            { label: "รอตอบรับ", href: `${base}/docs/QUOTATION?tab=awaiting`, countKey: "QUOTATION:awaiting" },
            { label: "ยอมรับแล้ว", href: `${base}/docs/QUOTATION?tab=accepted`, countKey: "QUOTATION:accepted" },
            { label: "พ้นกำหนด", href: `${base}/docs/QUOTATION?tab=overdue`, countKey: "QUOTATION:overdue" },
            { label: "ดูทั้งหมด", href: `${base}/docs/QUOTATION?tab=all`, countKey: "QUOTATION:all" },
            { label: "ล่าสุด", href: `${base}/docs/QUOTATION?sort=recent` },
          ],
        }),
        doc({
          label: "ใบรับเงินมัดจำ",
          href: `${base}/docs/DEPOSIT_RECEIPT`,
          status: "ready",
          icon: "cash",
          testId: "DEPOSIT_RECEIPT",
          flyout: [
            { label: "+ สร้างใบรับเงินมัดจำ", href: `${base}/docs/DEPOSIT_RECEIPT/new` },
            { label: "รอชำระ", href: `${base}/docs/DEPOSIT_RECEIPT?tab=awaiting`, countKey: "DEPOSIT_RECEIPT:awaiting" },
            { label: "พ้นกำหนด", href: `${base}/docs/DEPOSIT_RECEIPT?tab=overdue`, countKey: "DEPOSIT_RECEIPT:overdue" },
            { label: "รอหักมัดจำ", href: `${base}/docs/DEPOSIT_RECEIPT?tab=deduct`, countKey: "DEPOSIT_RECEIPT:deduct" },
            { label: "ดูทั้งหมด", href: `${base}/docs/DEPOSIT_RECEIPT?tab=all`, countKey: "DEPOSIT_RECEIPT:all" },
            { label: "ล่าสุด", href: `${base}/docs/DEPOSIT_RECEIPT?sort=recent` },
          ],
        }),
        doc({
          label: "ใบแจ้งหนี้ (ใบส่งของ)",
          href: `${base}/docs/INVOICE`,
          status: "ready",
          icon: "file",
          testId: "INVOICE",
          flyout: [
            { label: "+ สร้างใบแจ้งหนี้", href: `${base}/docs/INVOICE/new` },
            { label: "รอชำระ", href: `${base}/docs/INVOICE?tab=awaiting`, countKey: "INVOICE:awaiting" },
            { label: "ชำระแล้ว", href: `${base}/docs/INVOICE?tab=paid`, countKey: "INVOICE:paid" },
            { label: "พ้นกำหนด", href: `${base}/docs/INVOICE?tab=overdue`, countKey: "INVOICE:overdue" },
            { label: "ดูทั้งหมด", href: `${base}/docs/INVOICE?tab=all`, countKey: "INVOICE:all" },
            { label: "ล่าสุด", href: `${base}/docs/INVOICE?sort=recent` },
          ],
        }),
        doc({
          label: "ใบเสร็จรับเงิน",
          href: `${base}/docs/RECEIPT`,
          status: "ready",
          icon: "check",
          testId: "RECEIPT",
          flyout: [
            { label: "ชำระแล้ว", href: `${base}/docs/RECEIPT?tab=paid`, countKey: "RECEIPT:paid" },
            { label: "ดูทั้งหมด", href: `${base}/docs/RECEIPT?tab=all`, countKey: "RECEIPT:all" },
            { label: "ล่าสุด", href: `${base}/docs/RECEIPT?sort=recent` },
          ],
        }),
        ...(vatRegistered
          ? [
              doc({
                label: "ใบกำกับภาษีขาย",
                href: `${base}/docs/TAX_INVOICE`,
                status: "ready" as AccountNavStatus,
                icon: "pct",
                testId: "TAX_INVOICE",
                flyout: [
                  { label: "ออกแล้ว", href: `${base}/docs/TAX_INVOICE?tab=issued`, countKey: "TAX_INVOICE:issued" },
                  { label: "ดูทั้งหมด", href: `${base}/docs/TAX_INVOICE?tab=all`, countKey: "TAX_INVOICE:all" },
                  { label: "ล่าสุด", href: `${base}/docs/TAX_INVOICE?sort=recent` },
                ],
              }),
            ]
          : []),
        doc({
          label: "ใบวางบิล",
          href: `${base}/docs/BILLING_NOTE`,
          status: "ready",
          icon: "report",
          testId: "BILLING_NOTE",
          flyout: [
            // WO 1.7: "+ สร้างใบวางบิล" = ฟอร์มพิเศษ §5.2 K (เลือกลูกค้า → ติ๊กใบแจ้งหนี้ค้างชำระ)
            { label: "+ สร้างใบวางบิล", href: `${base}/docs/BILLING_NOTE/new` },
            { label: "รอรับชำระ", href: `${base}/docs/BILLING_NOTE?tab=awaiting`, countKey: "BILLING_NOTE:awaiting" },
            { label: "เกินเวลารับชำระ", href: `${base}/docs/BILLING_NOTE?tab=overdue`, countKey: "BILLING_NOTE:overdue" },
            { label: "รับชำระแล้ว", href: `${base}/docs/BILLING_NOTE?tab=paid`, countKey: "BILLING_NOTE:paid" },
            { label: "ดูทั้งหมด", href: `${base}/docs/BILLING_NOTE?tab=all`, countKey: "BILLING_NOTE:all" },
            { label: "ล่าสุด", href: `${base}/docs/BILLING_NOTE?sort=recent` },
          ],
        }),
        doc({
          label: "ใบลดหนี้",
          href: `${base}/docs/CREDIT_NOTE`,
          status: "ready",
          icon: "in",
          testId: "CREDIT_NOTE",
          flyout: [
            { label: "+ สร้างใบลดหนี้", href: `${base}/docs/CREDIT_NOTE/new` },
            { label: "ดูทั้งหมด", href: `${base}/docs/CREDIT_NOTE?tab=all`, countKey: "CREDIT_NOTE:all" },
            { label: "ล่าสุด", href: `${base}/docs/CREDIT_NOTE?sort=recent` },
          ],
        }),
        doc({
          label: "ใบเพิ่มหนี้",
          href: `${base}/docs/DEBIT_NOTE`,
          status: "ready",
          icon: "out",
          testId: "DEBIT_NOTE",
          flyout: [
            { label: "+ สร้างใบเพิ่มหนี้", href: `${base}/docs/DEBIT_NOTE/new` },
            { label: "ดูทั้งหมด", href: `${base}/docs/DEBIT_NOTE?tab=all`, countKey: "DEBIT_NOTE:all" },
            { label: "ล่าสุด", href: `${base}/docs/DEBIT_NOTE?sort=recent` },
          ],
        }),
        { // WO 1.9: เอกสารประจำ (§0.3 ข้อ 7) — หน้าเดียวใช้ร่วมทั้ง 2 หมวด (กรองชนิดในหน้า)
          ...page({
            label: "เอกสารประจำ",
            href: `${base}/recurring`,
            status: "ready",
            icon: "clock",
            testId: "REVENUE_RECURRING",
          }),
          sep: true,
        },
        { // WO 1.8: นำเข้าเอกสารรายรับจาก CSV (§8.5)
          ...page({
            label: "นำเข้าเอกสาร",
            href: `${base}/import/documents?side=revenue`,
            status: "ready",
            icon: "import",
            testId: "REVENUE_IMPORT",
          }),
        },
        // WO 8.1: ชี้ไปหัวข้อย่อยจริงของ §9.2 (เดิมชี้ `${base}/settings` ซึ่งเป็น path เดียวกับเมนู "ข้อมูลกิจการ"
        // ⇒ breadcrumb/แถบเมนูของหน้าตั้งค่าองค์กร ไปสว่างที่หมวด "รายรับ" แทนหมวด "ตั้งค่า")
        { ...page({ label: "ลิงก์ให้ลูกค้าขอใบกำกับภาษี (QR)", href: `${base}/settings/documents?s=public`, status: "ready", icon: "qr", testId: "REVENUE_QR_LINK" }), sep: true },
      ],
    },

    // 3. รายจ่าย
    {
      key: "expense",
      label: "รายจ่าย",
      icon: "out",
      href: `${base}/expense`,
      items: [
        page({ // WO 2.3: ดูภาพรวมรายจ่าย (§6)
          label: "ดูภาพรวม",
          href: `${base}/overview/expense`,
          status: "ready",
          icon: "chart",
          testId: "EXPENSE_OVERVIEW",
        }),
        doc({
          label: "ใบสั่งซื้อ",
          href: `${base}/po`,
          status: "ready",
          icon: "truck",
          testId: "PURCHASE_ORDER",
          flyout: [
            { label: "+ สร้างใบสั่งซื้อ", href: `${base}/po/new` },
            { label: "รออนุมัติ", href: `${base}/po?tab=awaiting_approval`, countKey: "PURCHASE_ORDER:awaiting_approval" },
            { label: "อนุมัติแล้ว", href: `${base}/po?tab=approved`, countKey: "PURCHASE_ORDER:approved" },
            { label: "ดูทั้งหมด", href: `${base}/po?tab=all`, countKey: "PURCHASE_ORDER:all" },
            { label: "ล่าสุด", href: `${base}/po?sort=recent` },
          ],
        }),
        doc({ // WO 1.2
          label: "ใบจ่ายเงินมัดจำ",
          href: `${base}/deposit-payment`,
          status: "ready",
          icon: "cash",
          testId: "DEPOSIT_PAYMENT",
          flyout: [{ label: "+ สร้างใบจ่ายเงินมัดจำ", href: `${base}/deposit-payment/new` }],
        }),
        doc({
          label: "บันทึกซื้อสินค้า",
          href: `${base}/purchase`,
          status: "ready",
          icon: "box",
          testId: "PURCHASE",
          flyout: [
            { label: "+ บันทึกซื้อสินค้า", href: `${base}/purchase/new` },
            { label: "รอชำระ", href: `${base}/purchase?tab=awaiting`, countKey: "PURCHASE:awaiting" },
            { label: "ชำระแล้ว", href: `${base}/purchase?tab=paid`, countKey: "PURCHASE:paid" },
            { label: "พ้นกำหนด", href: `${base}/purchase?tab=overdue`, countKey: "PURCHASE:overdue" },
            { label: "ดูทั้งหมด", href: `${base}/purchase?tab=all`, countKey: "PURCHASE:all" },
            { label: "ล่าสุด", href: `${base}/purchase?sort=recent` },
          ],
        }),
        doc({
          label: "บันทึกค่าใช้จ่าย",
          href: `${base}/expense`,
          status: "ready",
          icon: "doc",
          testId: "EXPENSE",
          flyout: [
            { label: "+ บันทึกค่าใช้จ่าย", href: `${base}/expense/new` },
            { label: "รอชำระ", href: `${base}/expense?tab=awaiting`, countKey: "EXPENSE:awaiting" },
            { label: "ชำระแล้ว", href: `${base}/expense?tab=paid`, countKey: "EXPENSE:paid" },
            { label: "พ้นกำหนด", href: `${base}/expense?tab=overdue`, countKey: "EXPENSE:overdue" },
            { label: "ดูทั้งหมด", href: `${base}/expense?tab=all`, countKey: "EXPENSE:all" },
            { label: "ล่าสุด", href: `${base}/expense?sort=recent` },
          ],
        }),
        doc({
          label: "ใบสั่งซื้อสินทรัพย์",
          href: `${base}/po?docType=ASSET_PURCHASE_ORDER`,
          status: "ready",
          icon: "asset",
          testId: "ASSET_PURCHASE_ORDER",
          flyout: [
            { label: "+ สร้างใบสั่งซื้อสินทรัพย์", href: `${base}/asset-po/new` },
            {
              label: "รออนุมัติ",
              href: `${base}/po?docType=ASSET_PURCHASE_ORDER&tab=awaiting_approval`,
              countKey: "ASSET_PURCHASE_ORDER:awaiting_approval",
            },
            {
              label: "อนุมัติแล้ว",
              href: `${base}/po?docType=ASSET_PURCHASE_ORDER&tab=approved`,
              countKey: "ASSET_PURCHASE_ORDER:approved",
            },
            {
              label: "ดูทั้งหมด",
              href: `${base}/po?docType=ASSET_PURCHASE_ORDER&tab=all`,
              countKey: "ASSET_PURCHASE_ORDER:all",
            },
          ],
        }),
        doc({
          label: "ซื้อสินทรัพย์",
          href: `${base}/asset-buy`,
          status: "ready",
          icon: "asset",
          testId: "ASSET_PURCHASE",
          flyout: [
            { label: "+ ซื้อสินทรัพย์", href: `${base}/asset-buy/new` },
            { label: "รอชำระ", href: `${base}/asset-buy?tab=awaiting`, countKey: "ASSET_PURCHASE:awaiting" },
            { label: "พ้นกำหนด", href: `${base}/asset-buy?tab=overdue`, countKey: "ASSET_PURCHASE:overdue" },
            { label: "รับใบเสร็จแล้ว", href: `${base}/asset-buy?tab=received`, countKey: "ASSET_PURCHASE:received" },
            { label: "ดูทั้งหมด", href: `${base}/asset-buy?tab=all`, countKey: "ASSET_PURCHASE:all" },
          ],
        }),
        doc({
          label: "ใบกำกับภาษีซื้อ",
          href: `${base}/asset-buy?docType=PURCHASE_TAX_INVOICE`,
          status: "ready",
          icon: "pct",
          testId: "PURCHASE_TAX_INVOICE",
          flyout: [
            {
              label: "รอรับ",
              href: `${base}/asset-buy?docType=PURCHASE_TAX_INVOICE&tab=awaiting_receive`,
              countKey: "PURCHASE_TAX_INVOICE:awaiting_receive",
            },
            {
              label: "รับแล้ว",
              href: `${base}/asset-buy?docType=PURCHASE_TAX_INVOICE&tab=received`,
              countKey: "PURCHASE_TAX_INVOICE:received",
            },
            {
              label: "ดูทั้งหมด",
              href: `${base}/asset-buy?docType=PURCHASE_TAX_INVOICE&tab=all`,
              countKey: "PURCHASE_TAX_INVOICE:all",
            },
          ],
        }),
        doc({ // WO 1.2
          label: "รับใบลดหนี้",
          href: `${base}/credit-note-received`,
          status: "ready",
          icon: "in",
          testId: "CREDIT_NOTE_RECEIVED",
          flyout: [{ label: "+ บันทึกรับใบลดหนี้", href: `${base}/credit-note-received/new` }],
        }),
        doc({ // WO 1.2
          label: "รับใบเพิ่มหนี้",
          href: `${base}/debit-note-received`,
          status: "ready",
          icon: "out",
          testId: "DEBIT_NOTE_RECEIVED",
          flyout: [{ label: "+ บันทึกรับใบเพิ่มหนี้", href: `${base}/debit-note-received/new` }],
        }),
        doc({ // WO 1.7 — ใบรวมจ่าย (§5.2 K): เลือกผู้ขาย → ติ๊กบิลค้างจ่าย → จ่ายครั้งเดียวกระจายให้ใบลูก
          label: "ใบรวมจ่าย",
          href: `${base}/combined-payment`,
          status: "ready",
          icon: "report",
          testId: "COMBINED_PAYMENT",
          flyout: [
            { label: "+ สร้างใบรวมจ่าย", href: `${base}/combined-payment/new` },
            { label: "รอชำระ", href: `${base}/combined-payment?tab=awaiting`, countKey: "COMBINED_PAYMENT:awaiting" },
            { label: "เกินเวลาชำระ", href: `${base}/combined-payment?tab=overdue`, countKey: "COMBINED_PAYMENT:overdue" },
            { label: "ชำระแล้ว", href: `${base}/combined-payment?tab=paid`, countKey: "COMBINED_PAYMENT:paid" },
            { label: "ดูทั้งหมด", href: `${base}/combined-payment?tab=all`, countKey: "COMBINED_PAYMENT:all" },
            { label: "ไฟล์รายการโอน", href: `${base}/payment-files` }, // ACC T6.10 ▸ รูปแบบที่ร้านตั้งเอง · ไม่ส่งไปธนาคาร ◂
          ],
        }),
        { // WO 1.9: เอกสารประจำ (§0.3 ข้อ 7) — หน้าเดียวกับฝั่งรายรับ
          ...page({
            label: "เอกสารประจำ",
            href: `${base}/recurring`,
            status: "ready",
            icon: "clock",
            testId: "EXPENSE_RECURRING",
          }),
          sep: true,
        },
        { // WO 1.8: นำเข้าเอกสารรายจ่ายจาก CSV (§8.5)
          ...page({
            label: "นำเข้าเอกสาร",
            href: `${base}/import/documents?side=expense`,
            status: "ready",
            icon: "import",
            testId: "EXPENSE_IMPORT",
          }),
        },
        soon("AI ช่วยบันทึก (ถ่ายบิล)", "spark", "EXPENSE_AI_SCAN"),
      ],
      // ACC T1.4/T1.5 ▸ หน้าเอกสารใบกำกับภาษีซื้อ (/purchase-tax-invoice/…) — เมนูชี้ไปรายการที่ /asset-buy?docType=… ⇒ breadcrumb เคยตกเป็น "หน้าหลัก" ◂
      hiddenPages: [page({ label: "ใบกำกับภาษีซื้อ", href: `${base}/purchase-tax-invoice`, status: "ready", icon: "pct", testId: "PURCHASE_TAX_INVOICE_DOC" })],
    },

    // 4. ผู้ติดต่อ
    {
      key: "contacts",
      label: "ผู้ติดต่อ",
      icon: "users",
      href: `${base}/contacts`,
      items: [
        page({ label: "ผู้ติดต่อ", href: `${base}/contacts`, status: "ready", icon: "users", testId: "CONTACTS" }),
        page({ // WO 3.2: ดูภาพรวมผู้ติดต่อ (§7.4)
          label: "ดูภาพรวม",
          href: `${base}/contacts/overview`,
          status: "ready",
          icon: "chart",
          testId: "CONTACTS_OVERVIEW",
        }),
        soon("กลุ่มผู้ติดต่อ", "tag", "CONTACT_GROUPS"),
        page({ // WO 3.4: รวมผู้ติดต่อซ้ำ (§7.3 · ภาพ g7)
          label: "รวมผู้ติดต่อซ้ำ",
          href: `${base}/contacts/merge`,
          status: "ready",
          icon: "copy",
          testId: "CONTACT_MERGE",
        }),
        soon("การเชื่อมต่อคู่ค้า", "link", "CONTACT_LINK"),
      ],
    },

    // 5. สินค้า
    {
      key: "products",
      label: "สินค้า",
      icon: "box",
      href: `${base}/products`,
      items: [
        page({ label: "สินค้า/บริการ", href: `${base}/products`, status: "ready", icon: "box", testId: "PRODUCTS" }),
        // WO 4.3 §8.3 — หน่วยนับ (f6-products-menu.png เรียกว่า "หน่วยนับ")
        page({ label: "หน่วยนับ", href: `${base}/units`, status: "ready", icon: "tag", testId: "UNITS" }),
        doc({
          label: "ใบเบิกสินค้า",
          href: `${base}/goods-issue`,
          status: "ready",
          icon: "truck",
          testId: "GOODS_ISSUE",
          flyout: [
            { label: "+ สร้างใบเบิกสินค้า", href: `${base}/goods-issue/new` },
            { label: "ดูทั้งหมด", href: `${base}/goods-issue` },
          ],
        }),
        doc({ // WO 1.6 — RPR wizard 2 ขั้น (§5.2 J): เลือก PRR → กรอกจำนวนที่คืน (ยังไม่มีหน้ารายการแยก — ลิงก์ตรงไป wizard)
          label: "ใบส่งคืนเบิกสินค้า",
          href: `${base}/goods-issue/return/new`,
          status: "ready",
          icon: "upload",
          testId: "GOODS_ISSUE_RETURN",
          flyout: [{ label: "+ สร้างใบส่งคืนเบิกสินค้า", href: `${base}/goods-issue/return/new` }],
        }),
        // ACC T6.11 (เลน 2) — ใบรับสินค้า (สร้างจากใบสั่งซื้อที่อนุมัติแล้ว — ไม่มีปุ่มสร้างเปล่า)
        doc({
          label: "ใบรับสินค้า",
          href: `${base}/goods-receipt`,
          status: "ready",
          icon: "upload",
          testId: "GOODS_RECEIPT",
          flyout: [{ label: "ดูทั้งหมด", href: `${base}/goods-receipt` }, { label: "ใบสั่งซื้อที่รอรับของ", href: `${base}/po?tab=approved` }],
        }),
        // WO 4.3 §8.4 — ใบปรับต้นทุนสินค้า (CA)
        doc({
          label: "ใบปรับต้นทุนสินค้า",
          href: `${base}/cost-adjustment`,
          status: "ready",
          icon: "pct",
          testId: "COST_ADJUSTMENT",
          flyout: [
            { label: "+ สร้างใบปรับต้นทุนสินค้า", href: `${base}/cost-adjustment/new` },
            { label: "ดูทั้งหมด", href: `${base}/cost-adjustment` },
          ],
        }),
        { // WO 1.8: นำเข้าสินค้า/บริการจาก CSV (§8.5)
          ...page({
            label: "นำเข้าสินค้า",
            href: `${base}/import/products`,
            status: "ready",
            icon: "import",
            testId: "PRODUCTS_IMPORT",
          }),
          sep: true,
        },
        soon("ไปที่คลังสินค้า ↗", "box", "INVENTORY_LINK"),
      ],
    },

    // 6. การเงิน
    {
      key: "finance",
      label: "การเงิน",
      icon: "wallet",
      href: `${base}/finance`,
      items: [
        // WO 5.2: ทำแล้ว (หน้าแยก /finance/overview + /finance/petty-cash) → เปลี่ยนจาก soon เป็น ready
        page({ label: "ดูภาพรวม", href: `${base}/finance/overview`, status: "ready", icon: "chart", testId: "FINANCE_OVERVIEW" }),
        page({ label: "เงินสด/ธนาคาร/e-Wallet", href: `${base}/finance`, status: "ready", icon: "bank", testId: "FINANCE" }),
        page({ label: "สำรองรับ/จ่าย", href: `${base}/finance/petty-cash`, status: "ready", icon: "pig", testId: "PETTY_CASH" }),
        page({ label: "เช็ครับ", href: `${base}/cheque?dir=IN`, status: "ready", icon: "cheque", testId: "CHEQUE_IN" }),
        page({ label: "เช็คจ่าย", href: `${base}/cheque?dir=OUT`, status: "ready", icon: "cheque", testId: "CHEQUE_OUT" }),
        page({ label: "ภาษีถูกหัก ณ ที่จ่าย", href: `${base}/wht?tab=credit`, status: "ready", icon: "pct", testId: "WHT_CREDIT" }),
        page({ label: "ภาษีหัก ณ ที่จ่าย", href: `${base}/wht?tab=deduct`, status: "ready", icon: "pct", testId: "WHT_DEDUCT" }),
        // WO 5.1: ทำแล้ว (modal บนหน้าเงินสด/ธนาคาร/e-Wallet — ไม่ใช่หน้าแยก) → เปลี่ยนจาก soon เป็น ready
        page({ label: "โอนระหว่างช่องทาง", href: `${base}/finance?transfer=1`, status: "ready", icon: "swap", testId: "FINANCE_TRANSFER", sep: true }),
        // WO 5.3: หน้าจริงพร้อมใช้แล้ว (§10.2 · g10)
        page({ label: "กระทบยอดธนาคาร", href: `${base}/finance/reconcile`, status: "ready", icon: "bank", testId: "BANK_RECONCILE" }),
      ],
      // ACC T6.9 (เลน 2) ▸ ตลาดออนไลน์ (เข้าจากตั้งค่า › การเชื่อมต่อ) ◂
      hiddenPages: [page({ label: "ขายผ่านตลาดออนไลน์", href: `${base}/finance/marketplace`, status: "ready", icon: "shop", testId: "MARKETPLACE" })],
    },

    // 7. บัญชี
    {
      key: "accounting",
      label: "บัญชี",
      icon: "book",
      href: `${base}/journal`,
      items: [
        page({ label: "ผังบัญชี", href: `${base}/accounts`, status: "ready", icon: "tree", testId: "CHART_OF_ACCOUNTS" }),
        page({
          label: "สมุดรายวัน", // WO 6.1: เดิม "บัญชีรายวัน" — เฟรม f8-chart-of-accounts-menu.png เขียน "สมุดรายวัน"
          href: `${base}/journal`,
          status: "ready",
          icon: "book",
          testId: "JOURNAL",
          flyout: [
            { label: "+ สร้างสมุดรายวัน", href: `${base}/journal/new` },
            { label: "ทั้งหมด", href: `${base}/journal?tab=ALL` },
            { label: "ซื้อ", href: `${base}/journal?tab=PURCHASES` },
            { label: "ขาย", href: `${base}/journal?tab=SALES` },
            { label: "จ่าย", href: `${base}/journal?tab=PAYMENTS` },
            { label: "รับ", href: `${base}/journal?tab=RECEIPTS` },
            { label: "ทั่วไป", href: `${base}/journal?tab=GENERAL` },
          ],
        }),
        page({ label: "บัญชีแยกประเภท", href: `${base}/ledger`, status: "ready", icon: "list", testId: "LEDGER" }),
        page({ label: "งบทดลอง", href: `${base}/reports/trial-balance`, status: "ready", icon: "report", testId: "TRIAL_BALANCE" }),
        page({ label: "งบแสดงฐานะการเงิน", href: `${base}/reports/balance-sheet`, status: "ready", icon: "report", testId: "BALANCE_SHEET" }),
        page({ label: "งบกำไรขาดทุน", href: `${base}/reports/profit-loss`, status: "ready", icon: "chart", testId: "PROFIT_LOSS" }),
        page({ label: "งบกระแสเงินสด", href: `${base}/reports/cash-flow`, status: "ready", icon: "chart", testId: "CASH_FLOW" }),
        { ...page({ label: "ภ.พ.30", href: `${base}/reports/pp30`, status: "ready", icon: "pct", testId: "PP30" }), sep: true },
        page({ label: "ภ.ง.ด.", href: `${base}/tax`, status: "ready", icon: "pct", testId: "WHT_FILING" }),
        // WO 6.1: ลำดับ/ป้าย 3 รายการท้ายให้ตรง f8-chart-of-accounts-menu.png (ปิดงวด → ทะเบียนสินทรัพย์ → อายุหนี้)
        { ...page({ label: "ปิดงวดบัญชี", href: `${base}/periods`, status: "ready", icon: "lock", testId: "PERIOD_CLOSE" }), sep: true },
        page({ label: "ทะเบียนสินทรัพย์", href: `${base}/assets`, status: "ready", icon: "asset", testId: "ASSETS" }),
        page({ label: "อายุหนี้ (ลูกหนี้-เจ้าหนี้)", href: `${base}/aging`, status: "ready", icon: "clock", testId: "AGING" }),
        soon("DBD e-Filing", "upload", "DBD_EFILING") // f8-menu เขียน "ยื่นงบ DBD e-Filing" แต่ SPEC §2 (แหล่งจริงที่ qc-acc-v2-nav ตรวจ) เขียน "DBD e-Filing",
      ],
      // ACC T1.2/T1.5 ▸ หน้าภาษีใต้ /tax ที่ไม่ใช่ ภ.ง.ด. (เข้าจากหน้ารายงาน/ภ.พ.30) — breadcrumb ต้องไม่ขึ้น "ภ.ง.ด.3/53" ◂
      hiddenPages: [
        page({ label: "ภาษีขายที่ค้างพัก", href: `${base}/tax/parked-vat`, status: "ready", icon: "pct", testId: "PARKED_VAT" }),
        page({ label: "ใบกำกับภาษีซื้อรอรับ", href: `${base}/tax/pending-input-vat`, status: "ready", icon: "pct", testId: "PENDING_INPUT_VAT" }),
        // ACC T5.8–T5.11 ▸ หน้ารายงานใหม่ (เข้าจากดัชนีรายงาน) — breadcrumb ขึ้นชื่อหน้า ไม่ใช่ "หน้าหลัก" ◂
        page({ label: "งบแสดงการเปลี่ยนแปลงส่วนของเจ้าของ", href: `${base}/reports/equity`, status: "ready", icon: "report", testId: "EQUITY_STATEMENT" }),
        page({ label: "รายงานสินค้าและวัตถุดิบ", href: `${base}/reports/goods`, status: "ready", icon: "report", testId: "GOODS_REPORT" }),
        page({ label: "รายได้รับล่วงหน้าทยอยรับรู้", href: `${base}/reports/deferrals`, status: "ready", icon: "report", testId: "DEFERRALS" }),
        page({ label: "สาขาและรายงานภาษีแยกสาขา", href: `${base}/reports/branch-tax`, status: "ready", icon: "pct", testId: "BRANCH_TAX" }),
        // ACC T5 (เลน 2) ▸ หน้าใหม่เข้าจากหน้ารายงาน/อายุหนี้ (breadcrumb) — ไม่เพิ่มเมนูหลัก ◂
        page({ label: "ปฏิทินภาษีของร้าน", href: `${base}/tax/calendar`, status: "ready", icon: "clock", testId: "TAX_CALENDAR" }),
        page({ label: "รายงานเงินสดรับ-จ่าย", href: `${base}/reports/cash-book`, status: "ready", icon: "report", testId: "CASH_BOOK" }),
        page({ label: "รายจ่ายที่อาจต้องบวกกลับทางภาษี", href: `${base}/reports/tax-add-back`, status: "ready", icon: "report", testId: "TAX_ADD_BACK" }),
        page({ label: "หนี้สูญและค่าเผื่อหนี้สงสัยจะสูญ", href: `${base}/aging/bad-debt`, status: "ready", icon: "clock", testId: "BAD_DEBT" }),
        // ACC T6.4 (เลน 2) ▸ พื้นที่นักบัญชี (เข้าจากหน้าปิดเดือน) ◂
        page({ label: "พื้นที่นักบัญชี", href: `${base}/accountant`, status: "ready", icon: "users", testId: "ACCOUNTANT" }),
        // ACC T6 Job 0 ข้อ 4 (เลน 2) ▸ breadcrumb ของรายงานใหม่ T6.5/T6.7 ◂
        page({ label: "รายงานสกุลเงินต่างประเทศ", href: `${base}/reports/fx`, status: "ready", icon: "report", testId: "FX_REPORT" }),
        page({ label: "กำไรขาดทุนแยกโครงการ/ศูนย์ต้นทุน", href: `${base}/reports/dimensions`, status: "ready", icon: "report", testId: "DIM_REPORT" }),
      ],
    },

    // 8. คลังเอกสาร
    {
      key: "documents",
      label: "คลังเอกสาร",
      icon: "folder",
      href: `${base}/documents`,
      items: [
        // WO 7.2: หน้าจริงแล้ว (เดิม soon) — §12 "กล่องขาเข้า" · เฟรม g15/g20
        page({ label: "กล่องขาเข้า", href: `${base}/documents/inbox`, status: "ready", icon: "mail", testId: "INBOX" }),
        page({ label: "คลังเอกสาร", href: `${base}/documents`, status: "ready", icon: "folder", testId: "DOCUMENTS" }),
      ],
    },

    // 9. ตั้งค่า
    {
      key: "settings",
      label: "ตั้งค่า",
      icon: "gear",
      href: `${base}/settings`,
      items: [
        // WO 8.1: ป้าย/ลำดับตรงกับเมนูซ้ายของหน้าตั้งค่า (f10-settings-menu.png) — แหล่งเดียวที่ settings-nav.ts
        page({ label: "ข้อมูลกิจการ", href: `${base}/settings`, status: "ready", icon: "shop", testId: "SETTINGS_ORG" }),
        page({ label: "เอกสารและเลขที่", href: `${base}/settings/documents`, status: "ready", icon: "doc", testId: "SETTINGS_DOC" }),
        // WO 8.2: เปิดใช้แล้ว (§9.3)
        page({ label: "นโยบายบัญชี", href: `${base}/settings/policy`, status: "ready", icon: "lock", testId: "SETTINGS_POLICY" }),
        // WO 8.3: เปิดใช้แล้ว (§9.4–§9.5)
        page({ label: "สิทธิ์ผู้ใช้งาน", href: `${base}/settings/permissions`, status: "ready", icon: "users", testId: "SETTINGS_PERMISSIONS" }),
        page({ label: "การเชื่อมต่อ", href: `${base}/settings/connections`, status: "ready", icon: "link", testId: "SETTINGS_CONNECTIONS" }),
        soon("แพ็กเกจและการใช้งาน", "tag", "SETTINGS_PLAN"),
        // 🔴 10.1: หน้า /account/help มีมาตั้งแต่ WO 9.4 แต่วันนี้เข้าได้แค่ทาง ⌘K (สร้างด่วน) กับเช็กลิสต์หน้าหลัก
        // (ซึ่งซ่อนไปเมื่อทำครบ) — เพิ่มทางเข้าถาวรในเมนู "ตั้งค่า" ให้หาเจอได้เสมอ
        page({ label: "วิธีใช้งาน / คู่มือ", href: `${base}/help`, status: "ready", icon: "help", testId: "SETTINGS_HELP" }),
      ],
      // ACC T6.8 (เลน 2) ▸ ภาพรวมการเชื่อม (เข้าจากตั้งค่า › การเชื่อมต่อ) ◂
      hiddenPages: [
        page({ label: "ภาพรวมการเชื่อมระบบ", href: `${base}/settings/connections/overview`, status: "ready", icon: "link", testId: "INTEGRATIONS" }),
        // ACC T6 Job 0 ข้อ 4 (เลน 2) ▸ breadcrumb ของหน้าตั้งค่าใหม่ (เดิมขึ้น "ข้อมูลกิจการ") ◂
        page({ label: "สกุลเงิน แม่แบบ อนุมัติ", href: `${base}/settings/advanced`, status: "ready", icon: "doc", testId: "SETTINGS_ADVANCED" }),
      ],
    },
  ];
}

/**
 * เมนูเดียวกันในรูปแบบ "ลิสต์แบน" สำหรับ drawer ของแอป (☰ ด้านบน)
 *
 * เฉพาะรายการ "ready" เท่านั้น (drawer ของแอปไม่มีกลไกแสดงป้าย "เร็ว ๆ นี้" แบบ AccountTabBar
 * — ใส่ลิงก์ที่ยังไม่มีหน้าเข้าไปจะกลายเป็นลิงก์ตาย) · `group` ใส่เฉพาะรายการแรกของแต่ละหมวด
 * เพื่อให้ drawer ขึ้นหัวข้อคั่นได้ (เหมือนพฤติกรรมเดิม)
 */
export function accountNavChildren(
  base: string,
  vatRegistered: boolean,
): { href: string; label: string; group?: string }[] {
  return ACCOUNT_NAV(base, vatRegistered).flatMap((g) => {
    const ready = g.items.filter((it) => it.status === "ready");
    return ready.map((it, i) => (i === 0 ? { href: it.href, label: it.label, group: g.label } : { href: it.href, label: it.label }));
  });
}

// ตัดส่วน query/hash ออกจาก href — ใช้จับคู่กับ pathname (usePathname ไม่มี query/hash ติดมา)
function stripQueryHash(href: string): string {
  const cut = Math.min(
    ...[href.indexOf("?"), href.indexOf("#")].filter((n) => n >= 0),
    href.length,
  );
  return href.slice(0, cut);
}

/**
 * หา group/item ที่ตรงกับ pathname ปัจจุบัน — ใช้ทั้งใน AccountTabBar (ตัวหนา+ขีดล่างของหมวด active)
 * และ AccountBreadcrumb (ไล่ บัญชี › หมวด › รายการ)
 * กติกา: จับคู่แบบ "prefix ยาวสุดชนะ" (กันเคสหน้า detail เช่น docs/INVOICE/<id> ที่ href ของเมนูชี้แค่ list)
 */
export function findActiveNav(
  pathname: string,
  base: string,
  groups: AccountNavGroup[],
): { group: AccountNavGroup; item?: AccountNavItem } | null {
  if (pathname === base) {
    const home = groups.find((g) => g.key === "home");
    return home ? { group: home } : null;
  }
  // 🔴 WO 8.1: เมนู "ทางลัด" ข้ามหมวดทำให้ path ซ้ำกันได้ (เช่น รายรับ › "ลิงก์ให้ลูกค้าขอใบกำกับภาษี (QR)"
  //    ชี้เข้าหน้าตั้งค่าเหมือนกับหมวด "ตั้งค่า") — เดิมตัวที่อยู่หมวดก่อนหน้าชนะเสมอ ⇒ เปิดหน้าตั้งค่าแล้ว
  //    แถบเมนู/breadcrumb ไปสว่างที่ "รายรับ" ซึ่งผิด
  //    ตัวตัดสินใหม่เมื่อความยาว path เท่ากัน: **หมวดที่เป็นเจ้าของ path นั้นชนะ** (pathname อยู่ใต้ group.href)
  const ownsPath = (g: AccountNavGroup) => {
    const gp = stripQueryHash(g.href);
    return !!gp && gp !== base && (pathname === gp || pathname.startsWith(gp + "/"));
  };
  let best: { group: AccountNavGroup; item: AccountNavItem; len: number; own: boolean } | null = null;
  for (const g of groups) {
    for (const it of [...g.items, ...(g.hiddenPages ?? [])]) {
      if (it.status !== "ready") continue;
      const p = stripQueryHash(it.href);
      if (!p || p === base) continue;
      if (!(pathname === p || pathname.startsWith(p + "/"))) continue;
      const own = ownsPath(g);
      const better =
        best === null || p.length > best.len || (p.length === best.len && own && !best.own);
      if (better) best = { group: g, item: it, len: p.length, own };
    }
  }
  if (best) return { group: best.group, item: best.item };
  // ไม่เจอ item เจาะจง — ลองจับคู่แค่ระดับ group.href (กันหน้าที่ไม่อยู่ใน items แต่ยังอยู่ในหมวด)
  // WO 9.4 — บั๊กที่เจอจริง (eye-check /account/help): หมวด "หน้าหลัก" มี href = base เดียวกับรากของทุกหมวด
  // ⇒ `pathname.startsWith(p + "/")` แมตช์ **ทุกหน้าที่ยังไม่ลงทะเบียน** (ไม่ใช่แค่ /help) ว่าเป็น "หน้าหลัก" ผิด ๆ
  // (แถบเมนูสว่างที่ "หน้าหลัก" ทั้งที่อยู่หน้าอื่น) — หน้าหลักจับคู่ได้แค่ exact เท่านั้น (เช็คไปแล้วด้านบนสุดของฟังก์ชัน)
  for (const g of groups) {
    const p = stripQueryHash(g.href);
    if (!p || p === base) continue;
    if (pathname === p || pathname.startsWith(p + "/")) return { group: g };
  }
  return null;
}

export default ACCOUNT_NAV;
