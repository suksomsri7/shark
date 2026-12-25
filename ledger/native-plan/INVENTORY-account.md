# INVENTORY — ระบบ "บัญชี" (Accounting V2) สำหรับแผนทำจอ native

สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (main ล่าสุด) วันที่ 23 ธ.ค. 2026
ไม่ได้รัน build / typecheck / test ใด ๆ — ตัวเลขทุกตัวมาจากคำสั่ง `find` / `grep` / สคริปต์นับ

ตัวย่อ path ที่ใช้ทั้งไฟล์
- `@/` = `src/app/app/sys/[id]/account/`
- `M/` = `src/lib/modules/account/`
- `C/` = `src/components/account-v2/`
- `O/` = `src/lib/modules/account/api/ops/`

---

## 0. ตัวเลขรวม (ข้อ 8)

| รายการ | จำนวน | วิธีนับ |
|---|---|---|
| หน้าเว็บ (`page.tsx`) | **133** | `find @/ -name page.tsx \| wc -l` (รวม `dev-components` ที่ปิดบน production และ `help`) |
| route handler (ดาวน์โหลด/อัปโหลด) | **6** | `find @/ -name route.ts \| wc -l` |
| ไฟล์ `"use server"` | 41 ไฟล์ · **273** ฟังก์ชัน `export async function` | สคริปต์นับ (รวมตัวโหลดข้อมูล/ตัวที่ไม่มีใครเรียก) |
| server action แบบฝังในหน้า (inline `"use server"`) | **11** | `grep '"use server"' --include=page.tsx` (12 บรรทัด มี 1 บรรทัดเป็นคอมเมนต์) |
| **การกระทำของผู้ใช้ในตารางข้อ 2** | **304** | นับแถว `\| A###` ในไฟล์นี้ |
| REST op ทั้งหมด | **368** | นับ `defineOp(` ใน `O/*.ts` = 368 (read 163 · write 188 · danger 17 / GET 157 · POST 142 · PUT 31 · PATCH 19 · DELETE 19) |
| AI tool ของระบบบัญชี | **303** | op ที่ประกาศ `tool:` (อ่าน 130 · เขียน 159 · อันตราย 14 · ในนี้เป็น "ชุดข้อเสนอ" (batch) 5 ตัว) |
| op ที่ใช้ผ่าน tool ของ op อื่น (VIA) | 10 | `ACCOUNT_OPS_VIA_TOOL` ใน `M/api/assistant-coverage.ts` |
| op ที่ตั้งใจไม่เปิดให้ AI (NOT_EXPOSED) | 55 | `ACCOUNT_OPS_NOT_EXPOSED` (303 + 10 + 55 = 368 ครบ) |
| การกระทำที่ **ไม่มี REST op** | **16** | นับแถวที่คอลัมน์ REST = `ไม่มี` |
| การกระทำที่ **AI/MCP ทำไม่ได้วันนี้** | **41** | นับแถวที่คอลัมน์ AI ขึ้นต้น `ไม่` (รวมทั้งที่ไม่มี op และที่ตั้งใจปิด) |
| จอ native บัญชีที่มีอยู่แล้ว | **0** | `apps/mobile/app/**` ไม่มีจอบัญชี |
| `/api/mobile/*` ที่เป็นของบัญชีโดยตรง | **0** | มีแต่ของกลาง (webview-session · proposals · secretary rooms) |

หมายเหตุความแม่นยำ: จำนวน op / tool / หน้า = นับจากโค้ดจริง · จำนวน "การกระทำ" = ผมไล่จากจุดเรียก server action + ป้ายปุ่มในไฟล์ UI (ดูข้อ 9 ว่าส่วนไหนอนุมาน)

---

## 1. ผังเมนู / หน้า

แหล่งเมนูเดียว: `M/nav.ts` (`ACCOUNT_NAV` 9 หมวด) · สิทธิ์ต่อหน้า: `ACCOUNT_PAGE_PERMISSIONS` ใน `M/guard.ts` · ตัวกรองเมนูตามสิทธิ์: `M/nav-access.ts`
บทบาท: OWNER / MANAGER ผ่านทุกหน้า · STAFF ต้องมีคีย์สิทธิ์ตามคอลัมน์ "สิทธิ์" (บทบาทสำเร็จรูปใน `M/permissions-matrix.ts`: ผู้ดูแลบัญชี · พนักงานขาย · ผู้อนุมัติ · ดูอย่างเดียว · หรือบทบาทที่ร้านตั้งเอง)
หมวด "รายรับ" เห็นเมื่อมี `account.doc.view` · หมวด "รายจ่าย" เห็นเมื่อมี `account.expense.view`

### 1.1 หน้าหลัก
| path | ใช้ทำอะไร | สิทธิ์ |
|---|---|---|
| `/account` | แดชบอร์ด: ยอดรับ-จ่าย กราฟ 12 เดือน ลูกหนี้/เจ้าหนี้ งานค้าง การ์ดสรุปงานของเลขา เช็กลิสต์เริ่มต้น | `doc.view` หรือ `expense.view` |
| `/account/help` | คู่มือเริ่มต้น (อ่านอย่างเดียว) | เหมือนหน้าหลัก |
| `/account/dev-components` | แกลเลอรีส่วนประกอบของผู้พัฒนา (ปิดบน production) | — ไม่ต้องทำ native |

### 1.2 รายรับ (เอกสารขาย) — ใช้หน้าเดียวกัน `docs/[docType]`
ชนิด: QUOTATION ใบเสนอราคา · DEPOSIT_RECEIPT ใบรับเงินมัดจำ · INVOICE ใบแจ้งหนี้ · RECEIPT ใบเสร็จรับเงิน · TAX_INVOICE ใบกำกับภาษีขาย (เฉพาะร้านจด VAT) · BILLING_NOTE ใบวางบิล · CREDIT_NOTE ใบลดหนี้ · DEBIT_NOTE ใบเพิ่มหนี้
| path | ใช้ทำอะไร | สิทธิ์ |
|---|---|---|
| `/overview/revenue` | ภาพรวมรายรับ (กราฟ + สรุป) | `account.doc.view` |
| `/docs/[docType]` | รายการเอกสาร + แท็บสถานะ + ตัวกรอง + เลือกหลายใบ | `account.doc.view` |
| `/docs/[docType]/new` · `/[docId]/edit` | ฟอร์มเอกสาร (autosave ร่าง) | `account.doc.create` |
| `/docs/[docType]/[docId]` | หน้าเอกสาร 1 ใบ + การชำระ + ไฟล์แนบ + ประวัติ | `account.doc.view` |
| `/print/[docId]` · `/print/batch` | หน้าพิมพ์/PDF (ใบเดียว · หลายใบ) | ฝั่งใดฝั่งหนึ่ง |
| `/recurring` · `/recurring/new` · `/recurring/[ruleId]/edit` | เอกสารประจำ (ใช้ร่วมสองฝั่ง) | ดู = ฝั่งใดฝั่งหนึ่ง · สร้าง = `doc.create` หรือ `expense.create` |
| `/import/documents?side=revenue` | นำเข้าเอกสารจาก CSV | `account.import` |

### 1.3 รายจ่าย — แต่ละชนิดมี 4 หน้า (รายการ · new · [docId] · [docId]/edit)
| โฟลเดอร์ | เอกสาร | สิทธิ์ (ดู / สร้าง) |
|---|---|---|
| `/overview/expense` | ภาพรวมรายจ่าย | `expense.view` |
| `/po` | ใบสั่งซื้อ (และใบสั่งซื้อสินทรัพย์ผ่าน `?docType=ASSET_PURCHASE_ORDER`) | `expense.view` / `expense.create` |
| `/asset-po` | ใบสั่งซื้อสินทรัพย์ (ฟอร์ม/หน้าเอกสาร) | เดียวกัน |
| `/deposit-payment` | ใบจ่ายเงินมัดจำ | เดียวกัน |
| `/purchase` | บันทึกซื้อสินค้า | เดียวกัน |
| `/expense` | บันทึกค่าใช้จ่าย | เดียวกัน |
| `/asset-buy` | ซื้อสินทรัพย์ (และรายการใบกำกับภาษีซื้อผ่าน `?docType=PURCHASE_TAX_INVOICE`) | เดียวกัน |
| `/purchase-tax-invoice` | ใบกำกับภาษีซื้อ | เดียวกัน |
| `/credit-note-received` · `/debit-note-received` | รับใบลดหนี้ / รับใบเพิ่มหนี้ | เดียวกัน |
| `/combined-payment` (รายการ · new · [docId]) | ใบรวมจ่าย | เดียวกัน |
| `/payment-files` | ไฟล์รายการโอน (ส่งธนาคารเอง) | `account.payment.record` |
| `/goods-receipt` · `/goods-receipt/[docId]` | ใบรับสินค้า (สร้างจากใบสั่งซื้อ) | `expense.view` |
| `/import/documents?side=expense` | นำเข้าเอกสารรายจ่าย | `account.import` |

### 1.4 ผู้ติดต่อ
| path | ใช้ทำอะไร | สิทธิ์ |
|---|---|---|
| `/contacts` | รายการ + กลุ่ม + เลือกหลายราย | `account.contact.view` |
| `/contacts/[contactId]` | โปรไฟล์ 360° (ข้อมูล · เอกสาร · ไฟล์ · การเชื่อมต่อ) | `account.contact.view` |
| `/contacts/overview` | ภาพรวมผู้ติดต่อ | `account.contact.view` |
| `/contacts/merge` | รวมผู้ติดต่อซ้ำ | `account.contact.merge` |
| `/import/contacts` | นำเข้าผู้ติดต่อ | `account.import` |

### 1.5 สินค้า
| path | ใช้ทำอะไร | สิทธิ์ |
|---|---|---|
| `/products` | สินค้า/บริการ | `account.product.view` (แก้ = `product.manage`) |
| `/units` | หน่วยนับ + หมวดหมู่ | `account.product.manage` |
| `/goods-issue` · `/goods-issue/new` · `/goods-issue/return/new` | ใบเบิกสินค้า · ใบส่งคืนเบิก | `account.product.manage` |
| `/cost-adjustment` · `/cost-adjustment/new` | ใบปรับต้นทุนสินค้า | `account.product.manage` |
| `/import/products` | นำเข้าสินค้า | `account.import` |

### 1.6 การเงิน
| path | ใช้ทำอะไร | สิทธิ์ |
|---|---|---|
| `/finance/overview` | ภาพรวมการเงิน + ปฏิทินเงินเข้า-ออก | `account.finance.manage` |
| `/finance` | เงินสด/ธนาคาร/e-Wallet (+ โมดัลโอน `?transfer=1`) | `account.finance.manage` |
| `/finance/[financeId]/statement` | รายการเดินบัญชีของช่องทาง | `account.finance.manage` |
| `/finance/petty-cash` | เงินสดย่อย (สำรองรับ-จ่าย) | `account.finance.manage` |
| `/finance/reconcile` | กระทบยอดธนาคาร | `account.finance.manage` |
| `/finance/marketplace` | ขายผ่านตลาดออนไลน์ (นำเข้าไฟล์แพลตฟอร์ม) | `account.import` |
| `/cheque?dir=IN\|OUT` | เช็ครับ / เช็คจ่าย | `account.cheque.manage` |
| `/wht?tab=credit\|deduct` · `/wht/[certId]/print` | ภาษีหัก ณ ที่จ่าย · พิมพ์ 50 ทวิ | `account.wht.manage` |

### 1.7 บัญชี
| path | ใช้ทำอะไร | สิทธิ์ |
|---|---|---|
| `/accounts` · `/accounts/print` | ผังบัญชี · หน้าพิมพ์ | `account.chart.manage` |
| `/accounts/mapping` | ผูกบัญชีอัตโนมัติ | `account.mapping.manage` |
| `/import/chart-of-accounts` | นำเข้าผังบัญชี | `account.import` |
| `/journal` · `/journal/new` · `/journal/[entryId]` · `/journal/print` | สมุดรายวัน | ดู `journal.view` · สร้าง `journal.adjust` |
| `/ledger` · `/ledger/print` · `/ledger/subsidiary` | บัญชีแยกประเภท · บัญชีย่อยลูกหนี้/เจ้าหนี้ | `account.journal.view` |
| `/reports` | ดัชนีรายงาน | `account.report.view` |
| `/reports/trial-balance` · `balance-sheet` · `profit-loss` · `cash-flow` · `equity` · `cash-book` | งบการเงิน 6 หน้า | `account.report.view` |
| `/reports/pp30` | ภ.พ.30 + รายงานภาษีขาย/ซื้อ | `account.report.view` |
| `/reports/revenue-novat` · `tax-add-back` · `branch-tax` · `fx` · `dimensions` · `deferrals` · `goods` · `dbd` | รายงานภาษี/เฉพาะเรื่อง 8 หน้า | `account.report.view` |
| `/reports/audit-trail` · `pos-link` · `postings` · `dorm-deposits` · `points-outstanding` | รายงานตรวจ/เชื่อมระบบ 5 หน้า | `account.report.view` |
| `/tax` | ภ.ง.ด. (1 / 1ก / 2 / 3 / 53 / 54) | `account.tax.view` |
| `/tax/parked-vat` · `/tax/pending-input-vat` · `/tax/calendar` | ภาษีขายค้างพัก · ใบกำกับซื้อรอรับ · ปฏิทินภาษี | `tax.view` / `report.view` |
| `/periods` | ปิดงวดบัญชี | `account.period.close` |
| `/month-close` | เลขาช่วยปิดเดือน | `account.period.close` |
| `/audit` | ตรวจสมุดบัญชี | `account.report.view` |
| `/accountant` | พื้นที่นักบัญชี (เชิญ · รอตรวจ · ลงนามปิดงวด) | `account.journal.view` |
| `/assets` · `/assets/[assetId]` | ทะเบียนสินทรัพย์ · ตารางค่าเสื่อม | `account.asset.manage` |
| `/aging` · `/aging/bad-debt` | อายุหนี้ · หนี้สูญ | `account.report.view` |

### 1.8 คลังเอกสาร
| path | ใช้ทำอะไร | สิทธิ์ |
|---|---|---|
| `/documents/inbox` | กล่องขาเข้า (บิลที่ถ่าย/ส่งเข้ามา · AI อ่านบิล) | `account.document.manage` |
| `/documents` | คลังไฟล์แนบ (ตาราง/กริด · โฟลเดอร์) | `account.document.manage` |

### 1.9 ตั้งค่า
| path | ใช้ทำอะไร | สิทธิ์ |
|---|---|---|
| `/settings` | ข้อมูลกิจการ | `account.settings.manage` |
| `/settings/documents` | เอกสารและเลขที่ | เดียวกัน |
| `/settings/policy` | นโยบายบัญชี | เดียวกัน |
| `/settings/tax` | อัตราภาษี/ตารางค่ากฎหมาย | เดียวกัน |
| `/settings/advanced` | สกุลเงิน · แม่แบบพิมพ์ · ตรา/ลายเซ็น · สายอนุมัติ · โครงการ/ศูนย์ต้นทุน · รับสินค้า · ส่งเอกสาร/เตือนชำระ | เดียวกัน |
| `/settings/permissions` | สิทธิ์ผู้ใช้งาน + วงเงินของเลขา | เดียวกัน |
| `/settings/connections` · `/connections/overview` | การเชื่อมต่อ · คีย์ API · webhook · MCP · ภาพรวมการเชื่อม | `settings.manage` / `report.view` |

### 1.10 route handler (ไฟล์)
| path | คืนอะไร | สิทธิ์ |
|---|---|---|
| `@/export/books/route.ts` | ZIP สมุดบัญชี + ไฟล์แนบ | `account.report.view` |
| `@/tax/export/route.ts` | CSV ช่วยยื่น ภ.ง.ด. | `account.tax.view` |
| `@/accountant/closing-pack/route.ts` | ZIP ชุดปิดบัญชี | `account.report.view` |
| `@/import/template/route.ts` | เทมเพลต CSV นำเข้า | `account.import` |
| `@/etax-file/[fileId]/route.ts` | ไฟล์ e-Tax ที่เก็บไว้ | `account.doc.view` |
| `@/settings/advanced/upload/route.ts` | รับรูปตราประทับ/ลายเซ็น (POST) | `account.settings.manage` |

---

## 2–4. การกระทำของผู้ใช้ + REST op ที่ตรง + ทาง AI/MCP

ตารางนี้รวมข้อ 2 (การกระทำ) · ตารางความครอบคลุมของข้อ 3 (REST) · และข้อ 4 (AI/MCP) ไว้แถวเดียวกัน เพื่อไม่ให้ข้อมูลซ้ำ

วิธีอ่านคอลัมน์
- **แก้** = เปลี่ยนข้อมูลไหม (✔ / —)
- **อ่อนไหว** = ฿ เงิน/ลงบัญชี · 🔑 สิทธิ์/ข้อมูลรับรอง · 👤 ข้อมูลส่วนบุคคล · 🧾 เอกสารภาษี/การยื่นแบบ
- **REST** = id ของ op ใน `/api/v1/account` (ดูข้อ 3) หรือ `ไม่มี`
- **AI/MCP** = `ได้` (มี tool: อ่าน = ทำทันที · เขียน = สร้างข้อเสนอให้คนกดยืนยัน) · `ได้*` = ทำได้ด้วยหลาย tool ต่อกัน · `ไม่ (ปิด)` = มี REST op แต่ตั้งใจไม่เปิดให้ AI · `ไม่ (ไม่มี op)` = ไม่มีทางเลย

### 2.1 หน้าหลัก `/account` (M/ui.tsx · C/Dash*.tsx · C/QuickCreate.tsx)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A001 | ดูแดชบอร์ด (ยอด กราฟ งานค้าง) | `M/dashboard-home.ts` (โหลดในหน้า) | — | ฿ | `dashboard.get` · `dashboard.series` | ได้ (`account_dashboard`) |
| A002 | + สร้างเอกสาร (เมนูเลือกชนิด) | ลิงก์ `C/DashCreateMenu.tsx` | — | | — (นำทาง) | ได้ (นำทางไม่จำเป็น) |
| A003 | สร้างด่วน ⌘K (พิมพ์ข้อความ → เปิดฟอร์ม) + เอกสารล่าสุด 5 ใบ | `M/quick-create-actions.ts:22` · `M/quick-create-parse.ts` | — | | `documents.parse` · `documents.list` | ได้ (`account_parse_quick_create`) |
| A004 | เลือกบัญชีเงินที่ติดตาม (ปักหมุด) | `M/undo-stack.ts:214` pinFinanceWithUndoAction | ✔ | | ไม่มี | ไม่ (ไม่มี op) |
| A005 | เลือกบัญชีที่ติดตาม (ปักหมุดผังบัญชี) | `M/undo-stack.ts:225` pinLedgerWithUndoAction | ✔ | | ไม่มี | ไม่ (ไม่มี op) |
| A006 | การ์ดสรุปงานวันนี้ของเลขา (โหลด) | `M/assistant-daily-actions.ts:8` | — | ฿ | `assistant.daily-digest` | ได้ (`account_daily_digest`) |
| A007 | ให้เลขาร่างรายจ่ายจากบิล | `src/lib/ai/account-screen-actions.ts:83` | ✔ (สร้างข้อเสนอ) | ฿ | `inbox.draft-expenses` | ได้ (`account_inbox_draft_expenses` batch) |
| A008 | ให้เลขาตามหนี้ | `src/lib/ai/account-screen-actions.ts:88` | ✔ (สร้างข้อเสนอ) | ฿ 👤 | `assistant.collections` | ได้ (`account_collections_followup` batch) |
| A009 | เลิกทำ (Undo toast 5 นาที ใช้ทุกหน้า) | `M/undo-stack.ts:38` undoAction | ✔ | | ไม่มี | ไม่ (ไม่มี op) |
| A010 | สลับโหมดง่าย/เต็ม · พับบล็อก · เลือกช่วงกราฟ | client (`C/EasyModeToggle.tsx` · `C/DashCollapseToggle.tsx`) | — | | — | — (ค่าหน้าจอ) |

### 2.2 รายการเอกสาร (รายรับ `@/docs/[docType]/page.tsx` · รายจ่าย `M/expense-page.tsx` · `C/DocListPage.tsx` · `C/DocTableInteractive.tsx`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A011 | ดูรายการ + แท็บสถานะ + ค้นหา/กรอง/เรียง/แบ่งหน้า | โหลดในหน้า (`M/service.ts`) | — | ฿ 👤 | `documents.list` | ได้ (`account_list_documents`) |
| A012 | + สร้าง (ไปฟอร์ม) | ลิงก์ | — | | — | — |
| A013 | เมนูแถว: เปิดเอกสาร / แก้ไข / พิมพ์ร่าง | ลิงก์ | — | | `documents.get` · `documents.print-link` | ได้ |
| A014 | เมนูแถว: ออกเอกสาร | `M/actions.ts:158` issueDocumentAction | ✔ | ฿ 🧾 | `documents.issue` | ได้ (`account_issue_document`) |
| A015 | เมนูแถว: ลูกค้ายอมรับ / ลูกค้าปฏิเสธ (ใบเสนอราคา) | `M/actions.ts:321` | ✔ | | `documents.respond` | ได้ |
| A016 | เมนูแถว: แปลงเป็น… / ออกใบกำกับภาษี | `M/actions.ts:240` convertDocumentAction | ✔ | ฿ 🧾 | `documents.convert` | ได้ |
| A017 | เมนูแถว: ยกเลิกร่าง | `M/undo-stack.ts:205` cancelDraftFormAction | ✔ | | `documents.delete` | ได้ |
| A018 | เมนูแถว: ยกเลิกเอกสาร (ใส่เหตุผล) | `M/actions.ts:342` · รายจ่าย `M/expense-actions.ts:250` | ✔ | ฿ 🧾 | `documents.void` (danger) | ได้ (ยืนยันสองชั้น) |
| A019 | เมนูแถวรายจ่าย: ส่งอนุมัติ | `M/expense-actions.ts:361` / `M/t6-actions.ts:147` | ✔ | 🔑 | `documents.approval.submit` | ได้ |
| A020 | เมนูแถวรายจ่าย: บันทึก/ตั้งเจ้าหนี้ | `M/expense-actions.ts:168` issueExpenseDocAction | ✔ | ฿ 🧾 | `documents.issue` | ได้ |
| A021 | เมนูแถว PO: อนุมัติ | `M/expense-actions.ts:381` approvePOAction | ✔ | ฿ 🔑 | `documents.approve` | ได้ |
| A022 | เมนูแถว PO: แปลงเป็นบันทึกซื้อ / ซื้อสินทรัพย์ | `M/expense-actions.ts:461` | ✔ | ฿ | `documents.convert` | ได้ |
| A023 | เลือกหลายใบ → พิมพ์ที่เลือก | ลิงก์ `/print/batch?ids=` | — | 🧾 | `documents.print-link` (ทีละใบ) | ได้* |
| A024 | เลือกหลายใบ → ใส่ในใบวางบิล / ใบรวมจ่าย | ลิงก์ไปฟอร์มกลุ่ม (`M/group-actions.ts:239` ไม่มีผู้เรียกแล้ว) | — | | `documents.group-candidates` | ได้ |
| A025 | ส่งออก CSV ของรายการ | client (Blob) | — | ฿ 👤 | `documents.list` + `Accept: text/csv` (ต้องยืนยันว่า op นี้มี `csv`) | ได้ (อ่านข้อมูล · ไม่ได้ไฟล์) |

### 2.3 ฟอร์มเอกสาร (`C/DocEditorV2.tsx` 1,935 บรรทัด · `C/DocLineTable.tsx` · `C/DocTotals.tsx` · `M/editor-actions.ts`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A026 | บันทึก (autosave ร่าง / บันทึกร่าง) | `M/editor-actions.ts:146` saveDraftAction | ✔ | ฿ | `documents.create` · `documents.update` | ได้ (`account_create_document` · `account_update_draft`) |
| A027 | อนุมัติ / อนุมัติและพิมพ์ / บันทึกและสร้างใหม่ | `M/editor-actions.ts:336` approveDocAction | ✔ | ฿ 🧾 | `documents.issue` | ได้ |
| A028 | อนุมัติใบเสร็จพร้อมรายการรับชำระ | `M/payment-actions.ts:155` | ✔ | ฿ 🧾 | `documents.issue` + `payments.record` | ได้* |
| A029 | ยกเลิก / ยกเลิกร่างนี้ | `M/editor-actions.ts:549` discardDraftAction | ✔ | | `documents.delete` | ได้ |
| A030 | เลือกผู้ติดต่อ (ค้นหา) + สร้างผู้ติดต่อใหม่ในฟอร์ม | `M/editor-actions.ts:432` · `M/contact-modal-actions.ts:24` | — | 👤 | `contacts.list` | ได้ |
| A031 | + เพิ่มรายการ (ค้นสินค้า · แก้บรรทัด · ส่วนลด · VAT · หัก ณ ที่จ่าย) | `M/editor-actions.ts:448` + client | — | ฿ | `products.list` (บรรทัดไปกับ create/update) | ได้ |
| A032 | บันทึก/เรียกชุดรายการโปรด | `M/editor-actions.ts:530` | ✔ | | `favorites.save` · `favorites.list` | ไม่ (ปิด) |
| A033 | + เลือกเงินมัดจำ (หักมัดจำ) | `M/payment-actions.ts:54` · `:86` | ✔ | ฿ | `documents.deposits` · `documents.set-deposits` | ได้ |
| A034 | แนบไฟล์ / ลบไฟล์แนบ | `M/editor-actions.ts:467` · `:514` | ✔ | 👤 | `documents.add-attachment` (รับ URL) · `documents.delete-attachment` | ได้ (ไฟล์ที่มี URL) |
| A035 | ใส่/ลบแท็ก | `M/undo-stack.ts:113` + ฟอร์ม | ✔ | | `documents.set-tags` · `tags.list` | ได้ (อ่านรายการแท็ก = ปิด) |
| A036 | ตัวช่วยเลือกเอกสารอ้างอิง (wizard ใบลดหนี้/เพิ่มหนี้ ขั้น 1) | `M/editor-actions.ts:419` | — | | `documents.list` | ได้ |
| A037 | คำเตือนกฎหมาย + ติ๊กรับทราบก่อนออก | `C/LegalWarnings.tsx` | ✔ (ack) | 🧾 | `documents.legal-warnings` + ช่อง `acknowledge` | ได้ (แต่ ack ต้องเป็นคนกดบนการ์ดเท่านั้น) |
| A038 | ฟอร์มกลุ่ม ใบวางบิล/ใบรวมจ่าย: เลือกผู้ติดต่อ → ติ๊กใบ → สร้าง | `M/group-actions.ts:69` · `:91` (`C/GroupDocEditor.tsx`) | ✔ | ฿ | `documents.group-candidates` · `documents.create` (ยืนยันว่ารับชนิดกลุ่ม — อนุมาน) | ได้ (อนุมาน) |
| A039 | ฟอร์มรับใบกำกับภาษีซื้อ (`C/PtxReceiveForm.tsx`) | `M/expense-actions.ts:277` | ✔ | ฿ 🧾 | `documents.receive` | ได้ |

### 2.4 หน้าเอกสาร 1 ใบ (`C/DocDetailPage.tsx` 1,560 บรรทัด · `M/expense-ui.tsx` · `C/T6DocPanel.tsx`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A040 | ดูเอกสาร + ประวัติ + เอกสารที่เกี่ยวข้อง | โหลดในหน้า (`M/doc-detail.ts`) | — | ฿ 👤 | `documents.get` | ได้ |
| A041 | ออกเอกสาร / บันทึก/ตั้งเจ้าหนี้ / รับเงินและออกใบเสร็จ | `M/actions.ts:158` · `M/expense-actions.ts:168` | ✔ | ฿ 🧾 | `documents.issue` (+ `payments.record`) | ได้ |
| A042 | แก้ไข (ร่าง) | ลิงก์ | — | | — | — |
| A043 | รับชำระ / บันทึกจ่าย (แผงชำระ: หลายครั้ง · WHT · ค่าธรรมเนียม · เช็ค) | `M/payment-actions.ts:110` · `:122` (`C/PaymentPanel.tsx`) | ✔ | ฿ 🧾 | `payments.list` · `payments.record` | ได้ (`account_record_payment`) |
| A044 | ยกเลิกการชำระ (บันทึกผิดรายการ) | `M/payment-actions.ts:187` · `M/expense-actions.ts:226` | ✔ | ฿ | `payments.void` (danger) | ได้ |
| A045 | รับ/จ่ายชำระแบบกลุ่ม + ยกเลิก (ใบวางบิล/ใบรวมจ่าย) | `M/group-actions.ts:138` · `:157` · `:213` | ✔ | ฿ | `payments.record-group` · `payments.void-group` | ได้ |
| A046 | ลิงก์ชำระเงิน (สร้างลิงก์ + QR พร้อมเพย์ · คัดลอก) | `M/payment-actions.ts:289` · `:308` (`C/PayLinkButton.tsx`) | ✔ | ฿ | `payment-requests.create` · `finance-accounts.list` | ได้ |
| A047 | ยืนยันรับเงินแล้ว (QR นิ่ง) | `M/payment-actions.ts:321` | ✔ | ฿ | `payment-requests.confirm` | ได้ |
| A048 | ยกเลิกลิงก์ (ชำระเงิน) | `M/payment-actions.ts:336` | ✔ | | `payment-requests.cancel` | ได้ |
| A049 | คืนมัดจำ (ใส่เหตุผล) | `M/payment-actions.ts:215` | ✔ | ฿ 🧾 | `documents.deposit-settlement` · `documents.refund-deposit` (danger) | ได้ |
| A050 | ริบมัดจำ | `M/payment-actions.ts:257` | ✔ | ฿ 🧾 | `documents.forfeit-deposit` (danger) | ได้ |
| A051 | ลูกค้ายอมรับ / ปฏิเสธ | `M/actions.ts:321` | ✔ | | `documents.respond` | ได้ |
| A052 | แปลงเป็น… (ใบแจ้งหนี้ / ใบเสร็จ / ใบกำกับ / บันทึกซื้อ) | `M/actions.ts:240` · `M/expense-actions.ts:461` | ✔ | ฿ 🧾 | `documents.convert` | ได้ |
| A053 | ออกใบลดหนี้ / ออกใบเพิ่มหนี้ / บันทึกรับใบลดหนี้ / รับใบเพิ่มหนี้ | ลิงก์ไปฟอร์ม (อ้างใบนี้) | — | 🧾 | `documents.create` | ได้ |
| A054 | ยกเลิกและออกแทน (ใบกำกับภาษี) | `M/actions.ts:188` | ✔ | ฿ 🧾 | `documents.replace-tax-invoice` | ได้ |
| A055 | ปล่อยภาษีขายที่ค้างพัก (เลือกวันที่ใบกำกับ) | `M/actions.ts:217` (`C/ParkedVatPanel.tsx`) | ✔ | 🧾 | `documents.release-vat` | ได้ |
| A056 | บันทึกรับใบกำกับ (ภาษีซื้อ) | `M/expense-actions.ts:277` (`C/InputVatPanel.tsx`) | ✔ | 🧾 | `documents.receive` | ได้ |
| A057 | เคลมไม่ได้ (ภาษีซื้อ) | `M/expense-actions.ts:315` | ✔ | 🧾 | `documents.input-vat-not-claimable` | ได้ |
| A058 | รับใบเสร็จแล้ว (ซื้อสินทรัพย์) | `M/expense-actions.ts:340` markAssetReceivedAction | ✔ | | `documents.receive` (อนุมาน — ยังไม่ได้ยืนยันว่า op เดียวกัน) | ได้ (อนุมาน) |
| A059 | ส่งอนุมัติ / ส่งอนุมัติใหม่ | `M/t6-actions.ts:147` | ✔ | 🔑 | `documents.approval.submit` | ได้ |
| A060 | อนุมัติขั้นที่ n / ไม่อนุมัติขั้นที่ n (สายอนุมัติ) | `M/t6-actions.ts:135` | ✔ | ฿ 🔑 | `documents.approval` · `documents.approval.decide` | ได้ (ข้อเสนอผูก hash เนื้อหาเอกสาร) |
| A061 | อนุมัติ / ไม่อนุมัติ ใบสั่งซื้อ (ใส่เหตุผล) | `M/expense-actions.ts:381` · `:441` | ✔ | ฿ 🔑 | `documents.approve` · `documents.reject` | ได้ |
| A062 | ยกเลิกร่าง | `M/undo-stack.ts:205` | ✔ | | `documents.delete` | ได้ |
| A063 | ยกเลิกเอกสาร (เหตุผล) | `M/actions.ts:342` · `M/expense-actions.ts:250` | ✔ | ฿ 🧾 | `documents.void` | ได้ |
| A064 | คัดลอกเป็นร่างใหม่ | ลิงก์ไปฟอร์ม (`?copy=`) | — | | `documents.get` + `documents.create` | ได้* |
| A065 | ตั้งเป็นเอกสารประจำ | ลิงก์ไป `/recurring/new` | — | | `recurring.create` | ได้ |
| A066 | พักการตามหนี้… / เลิกพักการตามหนี้ | `M/collection-hold-actions.ts:11` | ✔ | 👤 | `documents.collection-hold` · `.clear` | ได้ |
| A067 | ใส่ในใบวางบิล / ใส่ในใบรวมจ่าย | ลิงก์ไปฟอร์มกลุ่ม | — | | `documents.group-candidates` | ได้ |
| A068 | พิมพ์ / PDF: สำเนา · ต้นฉบับ · ชุดต้นฉบับ+สำเนา · พิมพ์ต้นฉบับซ้ำ · ออกใบแทน | `M/print-actions.ts:23` printDocAction (`C/PrintMenu.tsx`) | ✔ (ลง log การพิมพ์ต้นฉบับ) | 🧾 | `documents.pdf` · `documents.pdf.original` · `documents.print-link` | ได้เฉพาะลิงก์สำเนา (`account_document_print_link`) · ต้นฉบับ/ไบต์ PDF = ไม่ (ปิด) |
| A069 | รูปแบบใบพิมพ์ของเอกสารนี้ (แม่แบบ/ภาษา) | `M/t6-actions.ts:106` | ✔ | | `documents.print-template` | ได้ |
| A070 | ส่งเอกสารถึงลูกค้า (อีเมล/LINE · ดูข้อความก่อนส่ง) | `M/t6b-actions.ts:32` · `:40` (`C/SendDocDialog.tsx`) | ✔ | 👤 | `documents.send-status` · `documents.send-preview` · `documents.send` | ได้ (หมวดกลับไม่ได้ SEND) |
| A071 | แชร์ลิงก์ (คัดลอกลิงก์สาธารณะ/ขอใบกำกับ) | `M/actions.ts:788` (`C/SendMenu.tsx`) | ✔ | 👤 | `documents.public-link` | ได้ |
| A072 | เพิกถอนลิงก์เอกสารที่ส่งไปแล้ว | `M/actions.ts:802` | ✔ | 🔑 | `documents.public-link.revoke` | ไม่ (ปิด) |
| A073 | เตือนชำระ (อีเมล) | `documents.remind` ผ่านกล่องส่ง (`M/recurring-actions.ts:278` ไม่มีผู้เรียกแล้ว) | ✔ | 👤 | `documents.remind` | ได้ (`account_email_document`) |
| A074 | ให้ผู้ติดต่อนี้รับ/ไม่รับเตือนอัตโนมัติ | `M/t6b-actions.ts:57` | ✔ | 👤 | `contacts.reminder-opt-out` | ได้ |
| A075 | บันทึกสกุล/อัตรา (เอกสารสกุลต่างประเทศ) | `M/t6-actions.ts:33` | ✔ | ฿ | `documents.currency` | ได้ |
| A076 | รับ/จ่ายชำระสกุลต่างประเทศ | `M/t6-actions.ts:45` | ✔ | ฿ | `payments.record` (ยืนยันว่ารับช่องอัตรา — อนุมาน) | ได้ (อนุมาน) |
| A077 | บันทึกโครงการ/ศูนย์ต้นทุน | `M/t6-actions.ts:173` | ✔ | | `documents.dimensions` | ได้ |
| A078 | ทำเครื่องหมายรอตรวจ / ปิดรายการรอตรวจ | `M/t6b-actions.ts:125` · `:136` | ✔ | | `review.add` · `review.resolve` | ได้ |
| A079 | สร้างใบรับสินค้า (จากใบสั่งซื้อ) | `M/t6-actions.ts:203` | ✔ | | `purchase-orders.receipt-status` · `goods-receipts.create` | ได้ |
| A080 | ออกใบรับสินค้า (รับเข้าคลัง) | `M/t6-actions.ts:220` | ✔ | ฿ | `goods-receipts.issue` | ได้ |
| A081 | ยกเลิกใบรับสินค้า | `M/t6-actions.ts:232` | ✔ | ฿ | `goods-receipts.void` | ได้ (DESTRUCTIVE) |
| A082 | ทำใบซื้อจากใบรับสินค้านี้ | `M/t6-actions.ts:243` | ✔ | ฿ | `goods-receipts.to-purchase` | ได้ |
| A083 | e-Tax: ดูตัวอย่าง + ส่ง (ประทับเวลา) | `M/etax-actions.ts:38` · `:50` (`C/EtaxTsBlocks.tsx`) | ✔ | 🧾 | `etax.document` · `etax.send` | ได้ (หมวดกลับไม่ได้ ETAX) |
| A084 | e-Tax: อัปโหลดไฟล์ที่ประทับเวลาแล้ว | `M/etax-actions.ts:74` | ✔ | 🧾 | `etax.stamped` | ได้ (ไฟล์ที่มี URL — ต้องตรวจรูปแบบ input) |
| A085 | e-Tax: ดาวน์โหลดไฟล์ที่เก็บไว้ | `@/etax-file/[fileId]/route.ts` | — | 🧾 | `etax.file` | ไม่ (ปิด) |
| A086 | ตั้งสาขาที่ออกเอกสาร / ผู้ออกส่วนลด | ฟอร์มในเอกสาร (ผู้เรียกฝั่ง UI ไม่ได้ไล่ถึงบรรทัด) | ✔ | 🧾 | `documents.branch` · `documents.discount-funder` | ได้ |
| A087 | ดูไฟล์แนบของเอกสาร | `C/DocAttachments.tsx` | — | 👤 | `documents.attachments` | ได้ |

### 2.5 เอกสารประจำ (`M/recurring-page.tsx` · `C/RecurringRuleForm.tsx`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A088 | ดูกฎ + ประวัติรอบ | โหลดในหน้า | — | | `recurring.list` · `recurring.runs` | ได้ |
| A089 | + ตั้งเอกสารประจำ / แก้ไข (บันทึก) | `M/recurring-actions.ts:127` | ✔ | ฿ | `recurring.create` · `recurring.update` | ได้ |
| A090 | หยุดชั่วคราว / เปิดใช้งาน | `M/recurring-actions.ts:174` | ✔ | | `recurring.set-active` | ได้ |
| A091 | สร้างรอบตอนนี้ / สร้างรอบที่ถึงกำหนด | `M/recurring-actions.ts:199` | ✔ | ฿ | `recurring.run` | ได้ |
| A092 | ลบเอกสารประจำ | `M/recurring-actions.ts:234` | ✔ | | `recurring.delete` | ได้ |

### 2.6 ไฟล์รายการโอน `/payment-files` (`@/payment-files/page.tsx`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A093 | ดูรายการไฟล์ + ตัวอย่างเนื้อไฟล์ | โหลดในหน้า | — | ฿ 👤 | `payment-files.list` · `payment-files.preview` | ได้ |
| A094 | บันทึกบัญชีรับเงินของผู้ติดต่อ | `M/t6c-actions.ts:55` | ✔ | 👤 ฿ | `contacts.payee-bank` | ได้ |
| A095 | สร้างไฟล์ (n รายการ) | `M/t6c-actions.ts:66` | ✔ | ฿ | `payment-files.prepare` | ได้ |
| A096 | ดาวน์โหลด (เนื้อไฟล์) | ลิงก์ดาวน์โหลด | — | ฿ 👤 | `payment-files.content` | ไม่ (ปิด) |
| A097 | ทำเครื่องหมายว่าส่งให้ธนาคารแล้ว | `M/t6c-actions.ts:78` | ✔ | ฿ | `payment-files.mark-sent` | ได้ |
| A098 | ยกเลิกไฟล์ | `M/t6c-actions.ts:89` | ✔ | ฿ | `payment-files.void` | ได้ (DESTRUCTIVE) |
| A099 | ตั้งแม่แบบไฟล์ธนาคาร | `M/t6c-actions.ts:100` | ✔ | | `payment-files.templates` · `.update` | ไม่ (ปิด) |

### 2.7 ผู้ติดต่อ (`C/ContactsPanel.tsx` · `M/contacts-ui.tsx` · `C/ContactModal.tsx` 1,117 บรรทัด · `C/ContactProfilePanel.tsx` · `C/ContactMergePanel.tsx`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A100 | ดูรายการ + ค้นหา + กรอง + แถบกลุ่ม | โหลดในหน้า | — | 👤 ฿ | `contacts.list` | ได้ |
| A101 | + เพิ่มผู้ติดต่อ / แก้ไขข้อมูล (บันทึก) | `M/actions.ts:469` saveContactAction | ✔ | 👤 | `contacts.create` · `contacts.update` | ได้ |
| A102 | ค้นหา — ดึงชื่อ/ที่อยู่จากกรมพัฒนาธุรกิจการค้า | `M/actions.ts:584` | — | 👤 | `contacts.lookup-tax-id` | ได้ |
| A103 | เชื่อมกับสมาชิก/CRM: "ใช่ คนเดียวกัน" / "ไม่ใช่" | `M/actions.ts:592` · `:604` | ✔ | 👤 | `contacts.link-suggestions` · `contacts.link` | ได้ |
| A104 | ปิดใช้งาน / เปิดใช้งานคืน | `M/undo-stack.ts:47` · `:75` | ✔ | | `contacts.archive` · `contacts.restore` | ได้ |
| A105 | + เพิ่มกลุ่ม | `M/actions.ts:706` | ✔ | | `contact-groups.create` | ไม่ (ปิด) |
| A106 | เพิ่มเข้ากลุ่ม (เลือกหลายราย) / + เพิ่มที่เลือก | `M/actions.ts:718` | ✔ | | `contact-groups.add-members` | ไม่ (ปิด) |
| A107 | ลบสมาชิกออกจากกลุ่ม | `M/actions.ts:738` (ไม่พบผู้เรียกใน UI) | ✔ | | `contact-groups.remove-member` | ไม่ (ปิด) |
| A108 | + เพิ่มผู้ติดต่อยอดนิยม | `M/actions.ts:750` | ✔ | | ไม่มี (ทำได้ด้วย `contacts.create` ทีละราย) | ไม่ (ไม่มี op) |
| A109 | เมนูแถว: สร้างใบเสนอราคา / ใบแจ้งหนี้ / ใบเสร็จ / บันทึกค่าใช้จ่าย | ลิงก์ไปฟอร์ม | — | | — | — |
| A110 | ดูโปรไฟล์ 360° (ข้อมูล · เอกสาร · ไฟล์แนบ · การเชื่อมต่อ) | `M/actions.ts:890` | — | 👤 ฿ | `contacts.get` · `contacts.documents` | ได้ (เอกสารของผู้ติดต่อใช้ `account_list_documents`) |
| A111 | ส่งใบแจ้งเตือน / ดูใบแยกประเภทลูกหนี้ | ลิงก์ | — | | `documents.remind` · `reports.subsidiary-ledger` | ได้ |
| A112 | พิมพ์รายงาน (รายชื่อ) | client print | — | 👤 | `contacts.list` | ได้ (ข้อมูล) |
| A113 | นำเข้า (ไป wizard) | ลิงก์ | — | | ดู 2.17 | ดู 2.17 |
| A114 | รวมผู้ติดต่อ: สลับตัวหลัก → ยืนยันรวม | `M/actions.ts:912` | ✔ | 👤 ฿ | `contacts.merge-candidates` · `contacts.merge` (danger) | ได้ |
| A115 | ข้าม / ไม่ใช่คนเดียวกัน | `M/undo-stack.ts:127` | ✔ | | `contacts.dismiss-merge` | ได้ |
| A116 | ดูภาพรวมผู้ติดต่อ | `M/contacts-overview.ts` | — | ฿ | `overview.get` (อนุมาน) | ไม่ (ปิด — ซ้ำกับ dashboard/report) |

### 2.8 สินค้า (`C/ProductsPanel.tsx` · `C/ProductModal.tsx` 1,012 บรรทัด · `@/products/page.tsx` · `@/units/page.tsx`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A117 | ดูรายการ + ค้นหา + ดูความเคลื่อนไหว | โหลดในหน้า | — | ฿ | `products.list` · `products.get` · `products.movements` | ได้ |
| A118 | + เพิ่มสินค้า / แก้ไขสินค้า (บันทึก: ข้อมูล · ราคา · การบันทึกบัญชี · สูตรชุด) | `M/product-actions.ts:455` saveProductAction | ✔ | ฿ | `products.create` · `products.update` · `products.set-bundle` · `products.bundle` | ได้ |
| A119 | ติ๊ก "ติดตามสต็อกในคลังสินค้า" / เลิกผูก (แท็บการเชื่อมต่อ) | ในตัว saveProductAction (`:203` · `:229` ไม่มีผู้เรียกตรง) | ✔ | | `products.link-inventory` · `products.unlink-inventory` | ไม่ (ปิด) |
| A120 | + เพิ่มยอดยกมา (lot) | `M/product-actions.ts:560` | ✔ | ฿ | `products.opening-lots` · `products.add-opening-lot` | ได้ |
| A121 | ปิดใช้งาน / เปิดใช้งาน | `M/undo-stack.ts:84` | ✔ | | `products.archive` (เปิดคืน = `products.update` — อนุมาน) | ได้ |
| A122 | ตั้งชนิดเงินประกันของสินค้า/บริการ | ในโมดัลสินค้า | ✔ | ฿ | `products.deposit-kind` | ได้ |
| A123 | เลือกสินค้าที่ติดตาม (ปักหมุด) | client/ลิงก์ | ✔ | | ไม่มี (อนุมาน) | ไม่ (ไม่มี op) |
| A124 | พิมพ์รายงาน | client print | — | | `products.list` | ได้ (ข้อมูล) |
| A125 | หน่วยนับ: + เพิ่มหน่วย / บันทึก (เปลี่ยนชื่อ) / ลบหน่วยนี้ | `M/product-actions.ts:54` · `:75` · `:90` | ✔ | | `units.list` · `units.create` · `units.update` · `units.archive` | ไม่ (ปิด) |
| A126 | + เติมหน่วยมาตรฐาน | `M/product-actions.ts:354` | ✔ | | ไม่มี (ทำได้ด้วย `units.create` 12 ครั้ง) | ไม่ |
| A127 | หมวดหมู่: เพิ่มกลุ่ม / แก้ / ลบกลุ่มนี้ | `M/product-actions.ts:107` · `:127` · `:141` | ✔ | | `categories.*` | ไม่ (ปิด) |
| A128 | ใบเบิกสินค้า / ใบส่งคืนเบิก: บันทึกร่าง / อนุมัติ | `M/product-actions.ts:308` (`C/GoodsIssueForm.tsx` · `M/GoodsReturnEditor.tsx`) | ✔ | ฿ 🧾 | `stock-documents.create` · `stock.issue-reasons` | ได้ (`account_issue_goods`) |
| A129 | อนุมัติใบเบิก (รับทราบคำเตือน "ถือเป็นการขาย") | `M/product-actions.ts:586` | ✔ | ฿ 🧾 | `stock-documents.approve` | ได้ |
| A130 | ใบปรับต้นทุนสินค้า: บันทึกร่าง / อนุมัติใบปรับต้นทุน | `M/product-actions.ts:609` | ✔ | ฿ | `stock-documents.create` (type `COST_ADJUSTMENT`) | ได้ |

### 2.9 การเงิน: ช่องทาง · โอน · เงินสดย่อย · ภาพรวม
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A131 | ดูช่องทางการเงิน + ยอดคงเหลือ | โหลดในหน้า | — | ฿ | `finance-accounts.list` · `.get` | ได้ |
| A132 | เพิ่ม/แก้ไขช่องทาง (เงินสด · ธนาคาร · e-Wallet · สำรองรับ-จ่าย: เลขบัญชี · PromptPay · ใช้รับ/จ่าย · แสดงบนเอกสาร) | `@/finance/actions.ts:67` saveFinanceAction (`C/FinanceModal.tsx`) | ✔ | ฿ 👤 | `finance-accounts.create` · `.update` | ได้ |
| A133 | เพิ่มยอดยกมา | `@/finance/actions.ts:114` | ✔ | ฿ | `finance-accounts.add-opening` | ได้ |
| A134 | ลบยอดยกมา | `@/finance/actions.ts:131` | ✔ | ฿ | ไม่มี | ไม่ (ไม่มี op) |
| A135 | ปิดใช้งานช่องทาง | `@/finance/actions.ts:152` | ✔ | | `finance-accounts.archive` | ได้ |
| A136 | โอนระหว่างช่องทาง | `@/finance/actions.ts:166` (`C/FinanceTransferModal.tsx`) | ✔ | ฿ | `finance.transfer` | ได้ |
| A137 | ดูความเคลื่อนไหว (statement ช่องทาง · กรองวันที่) | `@/finance/[financeId]/statement/page.tsx` | — | ฿ | `finance-accounts.statement` | ได้ |
| A138 | ภาพรวมการเงิน + ปฏิทินเงินเข้า-ออก + ดูรายละเอียดรายวัน | `@/finance/overview/actions.ts:11` | — | ฿ | `finance.overview` · `finance.calendar` | ได้ |
| A139 | เงินสดย่อย: เติมเงิน | `@/finance/petty-cash/actions.ts:21` | ✔ | ฿ | `petty-cash.list` · `petty-cash.top-up` | ได้ |
| A140 | เงินสดย่อย: เบิกชดเชย (เลือกใบค่าใช้จ่าย) | `@/finance/petty-cash/actions.ts:39` · `:47` | ✔ | ฿ | `petty-cash.reimburse` | ได้ |

### 2.10 เช็ค `/cheque` (`@/cheque/page.tsx` · `@/cheque/actions.ts`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A141 | ดูทะเบียนเช็ค (แท็บสถานะ) | โหลดในหน้า | — | ฿ | `cheques.list` · `cheques.get` | ได้ |
| A142 | + บันทึกเช็ค | `:24` createChequeAction | ✔ | ฿ | `cheques.create` | ได้ |
| A143 | นำฝาก | `:77` | ✔ | ฿ | `cheques.deposit` | ได้ |
| A144 | เรียกเก็บได้ (ผ่าน) | `:80` | ✔ | ฿ | `cheques.clear` | ได้ |
| A145 | บันทึกเช็คเด้ง (ยืนยันเด้ง) | `:83` | ✔ | ฿ | `cheques.bounce` | ได้ |
| A146 | ยกเลิกเช็คจ่าย (ยืนยันยกเลิก) | `:86` | ✔ | ฿ | `cheques.void` (danger) | ได้ |

### 2.11 กระทบยอดธนาคาร `/finance/reconcile` (`C/ReconcilePanel.tsx` 776 บรรทัด · `C/BankStatementImportModal.tsx` · `@/finance/reconcile/actions.ts`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A147 | เลือกช่องทาง/เดือน + ดูยอด statement / ยอดในระบบ / ส่วนต่าง | โหลดในหน้า | — | ฿ | `reconcile.channels` · `reconcile.get` | ได้ |
| A148 | นำเข้ารายการเดินบัญชี (CSV): เลือกรูปแบบธนาคาร → เลือกไฟล์ → ตรวจ | `:51` previewStatementAction | — | ฿ | `reconcile.bank-formats` · `reconcile.preview-statement` | รูปแบบ = ได้ · ตรวจไฟล์ = ไม่ (ปิด — ข้อเสนอนำเข้าตรวจซ้ำเอง) |
| A149 | บันทึกและตรวจใหม่ (จับคอลัมน์ไฟล์ธนาคาร) | `:101` saveMappingAction | ✔ | | `reconcile.statement-mapping` · `.update` | ได้ |
| A150 | นำเข้าจริง | `:63` importStatementAction | ✔ | ฿ | `reconcile.import-statement` | ได้ (เนื้อ CSV ต้องส่งเป็นข้อความ) |
| A151 | จับคู่อัตโนมัติ | `:84` | ✔ | ฿ | `reconcile.auto-match` · `reconcile.smart-match` | ได้ |
| A152 | รับข้อเสนอจับคู่ (1 คลิก) | `:93` | ✔ | ฿ | `reconcile.accept-proposal` | ได้ |
| A153 | จับคู่ด้วยมือ | `:117` | ✔ | ฿ | `reconcile.match` | ได้ |
| A154 | ยกเลิกการจับคู่ | `:125` | ✔ | ฿ | `reconcile.unmatch` | ได้ |
| A155 | ข้ามรายการ | `:133` | ✔ | | `reconcile.skip` | ได้ |
| A156 | สร้างรายการจากแถวนี้ (ค่าธรรมเนียม · ดอกเบี้ย · โอน · รับ/จ่ายชำระเอกสาร) | `:143` | ✔ | ฿ | `reconcile.create-entry` | ได้ |
| A157 | ยืนยันกระทบยอดเดือนนี้ | `:151` | ✔ | ฿ | `reconcile.confirm` | ได้ |
| A158 | เปิดกลับเดือนที่ยืนยันแล้ว | `:159` | ✔ | ฿ | `reconcile.reopen` | ได้ |
| A159 | ลบชื่อผู้โอนที่ระบบจำไว้ | `:109` (ไม่พบผู้เรียกใน UI) | ✔ | 👤 | `reconcile.aliases` · `.add` · `.remove` | ได้ |

### 2.12 ตลาดออนไลน์ `/finance/marketplace` (`C/MarketplaceImportPanel.tsx`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A160 | ตรวจไฟล์ (ยอดขายแพลตฟอร์ม) + จับคอลัมน์ | `M/t6b-actions.ts:171` · `:180` | ✔ (mapping) | ฿ | `marketplace.preview` · `marketplace.mappings` · `marketplace.mapping.update` | ได้ |
| A161 | นำเข้าเป็นร่าง | `M/t6b-actions.ts:190` | ✔ | ฿ | `marketplace.import` · `marketplace.imports` | ได้ |
| A162 | บันทึกสถานะใบกำกับค่าธรรมเนียม | `M/t6b-actions.ts:199` | ✔ | 🧾 | `marketplace.fee-invoice` | ได้ |
| A163 | ลงบัญชี (เลือกวันที่) | `M/t6b-actions.ts:210` | ✔ | ฿ | `marketplace.post` | ได้ |
| A164 | ยกเลิก (กลับรายการ) / ทิ้งร่าง | `M/t6b-actions.ts:224` | ✔ | ฿ | `marketplace.void` | ได้ (DESTRUCTIVE) |

### 2.13 ภาษีหัก ณ ที่จ่าย + ภ.ง.ด. (`@/wht/page.tsx` · `@/tax/page.tsx` · `@/wht/actions.ts`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A165 | ดูทะเบียนหัก ณ ที่จ่าย / เครดิตถูกหัก | โหลดในหน้า | — | 🧾 👤 | `wht.list` · `wht.credits` · `wht.credits-owed` | ได้ |
| A166 | ได้รับแล้ว / ยกเลิก (50 ทวิ จากลูกค้า) | `@/wht/actions.ts:107` | ✔ | 🧾 | `wht.mark-received` · `wht.unmark-received` | ได้ |
| A167 | ดู ภ.ง.ด. รายงวด (1 · 1ก · 2 · 3 · 53 · 54) | `@/tax/page.tsx` | — | 🧾 👤 | `wht.pnd` · `wht.pnd1k` · `wht.filing-state` · `wht.filings` | ได้ |
| A168 | ออก 50 ทวิ | `@/wht/actions.ts:58` | ✔ | 🧾 | `wht.issue-cert` | ได้ |
| A169 | พิมพ์ 50 ทวิ | `/wht/[certId]/print` | — | 🧾 👤 | `wht.cert` (ข้อมูล — ไม่มี PDF) | ได้ (ข้อมูล) |
| A170 | ยกเลิกและออกใบแทน (50 ทวิ) | `@/wht/actions.ts:85` | ✔ | 🧾 | `wht.replace-cert` | ได้ |
| A171 | ทำเครื่องหมายนำส่งทั้งงวด | `@/wht/actions.ts:17` · inline `@/tax/page.tsx:95` | ✔ | 🧾 | `wht.mark-filed` | ได้ (หมวด FILING สองชั้น) |
| A172 | ยกเลิกเครื่องหมายนำส่ง (เหตุผล) | `@/wht/actions.ts:37` · inline `@/tax/page.tsx:85` | ✔ | 🧾 | `wht.unmark-filed` (danger) | ได้ |
| A173 | บันทึกแบบยื่นเพิ่มเติม ภ.ง.ด. | inline `@/tax/page.tsx:105` | ✔ | 🧾 | `wht.additional-filing` | ได้ |
| A174 | นำส่ง / CSV (ไฟล์ช่วยกรอกแบบ) | `@/tax/export/route.ts` | — | 🧾 👤 | `wht.pnd` (CSV ผ่าน `Accept` — ต้องยืนยันว่า op มี `csv`) | ได้ (ข้อมูล) |

### 2.14 ผังบัญชี · สมุดรายวัน · แยกประเภท
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A175 | ดูผังบัญชี | `C/ChartPanel.tsx` | — | | `chart.list` · `chart.get` | ได้ (`chart.get` ปิดเพราะซ้ำ) |
| A176 | เพิ่มบัญชี / แก้ไขบัญชี (บันทึก) | `@/accounts/actions.ts:21` | ✔ | ฿ | `chart.create` · `chart.update` | ได้ |
| A177 | เพิ่มบัญชีเงิน (เปิดโมดัลช่องทางการเงิน) | `@/finance/actions.ts:67` | ✔ | ฿ | `finance-accounts.create` | ได้ |
| A178 | เปิด/ปิดใช้งานบัญชี | `@/accounts/actions.ts:50` | ✔ | | `chart.set-active` | ได้ |
| A179 | ตั้งบัญชีของการผูกอัตโนมัติ | `@/accounts/actions.ts:73` | ✔ | ฿ | `mappings.list` · `mappings.set` | ได้ (หมวด SHOP_SETTINGS) |
| A180 | พิมพ์ผังบัญชี | `/accounts/print` | — | | `chart.list` | ได้ (ข้อมูล) |
| A181 | ดูสมุดรายวัน (แท็บ ทั้งหมด/ซื้อ/ขาย/จ่าย/รับ/ทั่วไป · กรอง · กางรายละเอียด) | `@/journal/page.tsx` | — | ฿ | `journal.list` · `journal.get` | ได้ |
| A182 | สร้างสมุดรายวัน (JV มือ: หลายบรรทัด เดบิต/เครดิต) | `@/journal/actions.ts:67` · `:81` (`C/ManualJvModal.tsx`) | ✔ | ฿ | `journal.create` | ได้ (`account_post_journal`) |
| A183 | อนุมัติ (JV มือ) | `@/journal/actions.ts:141` | ✔ | ฿ 🔑 | `journal.approve` | ได้ |
| A184 | กลับรายการใบสำคัญ (เหตุผล) | `@/journal/actions.ts:155` | ✔ | ฿ | `journal.reverse` (danger) | ได้ |
| A185 | ติดธงต้องตรวจ / ปลดธง | `@/journal/actions.ts:179` | ✔ | | `journal.flag` | ได้ |
| A186 | พิมพ์สมุดรายวัน | `/journal/print` | — | | `reports.journal-book` | ได้ (ผ่าน `account_report`) |
| A187 | ดูบัญชีแยกประเภท + พิมพ์/ส่งออกบัญชีนี้ / ทุกบัญชี | `@/ledger/page.tsx` · `/ledger/print` | — | ฿ | `reports.general-ledger` | ได้ (ผ่าน `account_report`) |
| A188 | บัญชีย่อยลูกหนี้/เจ้าหนี้รายตัว | `/ledger/subsidiary` | — | ฿ 👤 | `reports.subsidiary-ledger` | ได้ (ผ่าน `account_report`) |

### 2.15 รายงาน (`@/reports/**` · `@/reports/ReportToolbar.tsx`)
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A189 | ดูงบทดลอง / งบแสดงฐานะ / งบกำไรขาดทุน / งบกระแสเงินสด (เลือกช่วง · เทียบงวด · drill-down) | โหลดในหน้า (`M/reports.ts`) | — | ฿ | `reports.trial-balance` · `.balance-sheet` · `.profit-loss` · `.cash-flow` | ได้ (`account_report`) |
| A190 | งบแสดงการเปลี่ยนแปลงส่วนของเจ้าของ | `@/reports/equity` | — | ฿ | `reports.equity` | ได้ |
| A191 | รายงานเงินสดรับ-จ่าย | `@/reports/cash-book` | — | ฿ | `reports.cash-book` | ได้ (ผ่าน `account_report`) |
| A192 | ปุ่มแถบรายงาน: พิมพ์ / PDF · ส่งออก CSV (Excel) | client (`ReportToolbar.tsx:87` Blob) | — | ฿ | op รายงานเดียวกัน + `Accept: text/csv` (เฉพาะ op ที่มี `csv`) | ได้ (ข้อมูล · ไม่ได้ไฟล์) |
| A193 | ส่งรายงานสรุปทางอีเมล | ไม่พบปุ่มใน UI ที่ไล่ (มีแต่ op) | ✔ | 👤 | `reports.email` | ได้ |
| A194 | อายุหนี้ ลูกหนี้-เจ้าหนี้ | `@/aging/page.tsx` | — | ฿ 👤 | `reports.aging` | ได้ (ผ่าน `account_report`) |
| A195 | หนี้สูญ: ตั้งค่าเผื่อหนี้สงสัยจะสูญ | `M/tax-t5-actions.ts:82` | ✔ | ฿ | `bad-debt.summary` · `bad-debt.allowance` | ได้ |
| A196 | หนี้สูญ: ตัดหนี้สูญ (ดูคำเตือน → ยืนยัน) | `M/tax-t5-actions.ts:47` · `:59` | ✔ | ฿ 🧾 | `bad-debt.write-off` | ได้ |
| A197 | หนี้สูญ: รับเงินคืน (หนี้สูญได้รับคืน) | `M/tax-t5-actions.ts:96` | ✔ | ฿ | `bad-debt.recover` | ได้ |
| A198 | หนี้สูญ: ยกเลิกรายการรับคืน | `M/tax-t5-actions.ts:110` | ✔ | ฿ | `bad-debt.recovery-void` (danger) | ได้ |
| A199 | ภ.พ.30: ดูรายงานภาษีขาย/ซื้อ + ลองเครดิตยกมา | `@/reports/pp30/page.tsx` | — | 🧾 | `reports.vat-pp30` · `reports.purchase-tax` | ได้ |
| A200 | ภ.พ.30: ยื่น ภ.พ.30 (ทำเครื่องหมายยื่น) | inline `pp30/page.tsx:327` | ✔ | 🧾 | `periods.vat-filed` | ได้ (FILING สองชั้น) |
| A201 | ภ.พ.30: ยื่นแบบเพิ่มเติม | inline `pp30/page.tsx:351` | ✔ | 🧾 | `periods.vat-additional` | ได้ |
| A202 | ภ.พ.30: บันทึกเครดิตยกมา / กลับไปใช้ค่าที่ระบบคิด | inline `pp30/page.tsx:370` | ✔ | 🧾 | `periods.vat-credit-carry` | ได้ |
| A203 | ภ.พ.30: ยกเลิกเครื่องหมายยื่น | inline `pp30/page.tsx:385` | ✔ | 🧾 | `periods.vat-unfiled` (danger) | ได้ |
| A204 | ภ.พ.30: ใบกำกับภาษีอย่างย่อ — ตั้งเป็นค่าเริ่มต้นของสมุด | `M/sales-tax-actions.ts:16` | ✔ | 🧾 | ไม่มี (ไม่พบช่องนี้ใน op ตั้งค่า) | ไม่ (ไม่มี op) |
| A205 | ภาษีขายที่ค้างพัก (รายการ + ปล่อย) | `@/tax/parked-vat` | ✔ | 🧾 | `reports.parked-vat` · `documents.release-vat` | ได้ |
| A206 | ใบกำกับภาษีซื้อรอรับ (รายการ + บันทึกรับ / เคลมไม่ได้) | `@/tax/pending-input-vat` | ✔ | 🧾 | `reports.pending-input-vat` · `documents.receive` · `.input-vat-not-claimable` | ได้ |
| A207 | ปฏิทินภาษี: ดูกำหนดยื่น + ยอดขายเทียบเกณฑ์จด VAT | `@/tax/calendar` | — | 🧾 | `settings.tax.deadlines` · `tax.vat-threshold` · `tax.checks` | ได้ |
| A208 | ปฏิทินภาษี: บันทึกรหัสรับรองเสียอากรแสตมป์ | `M/tax-t5-actions.ts:20` | ✔ | 🧾 | `documents.stamp-duty-ref` | ได้ |
| A209 | ปฏิทินภาษี: บันทึกวันประชุมใหญ่อนุมัติงบ | `M/tax-t5-actions.ts:125` | ✔ | 🧾 | `settings.statement-meeting` | ได้ |
| A210 | รายได้ที่ไม่มี VAT | `@/reports/revenue-novat` | — | 🧾 | `reports.revenue-without-vat` | ได้ |
| A211 | บวกกลับทางภาษี: ติ๊กธงบัญชี | `M/tax-t5-actions.ts:33` | ✔ | 🧾 | `reports.tax-add-back` · `chart.set-tax-add-back` | ได้ |
| A212 | สาขา: บันทึกสาขา + ดูรายงานภาษีแยกสาขา | `M/t5b-actions.ts:96` | ✔ | 🧾 | `branches.list` · `branches.update` · `reports.branch-tax` | ได้ |
| A213 | สกุลต่างประเทศ: ดูยอดค้าง + บันทึกรายการปรับปรุงผลต่าง | `M/t6-actions.ts:73` | ✔ | ฿ | `fx.open-items` · `fx.revaluation` | ได้ |
| A214 | กำไรขาดทุนแยกโครงการ/ศูนย์ต้นทุน | `@/reports/dimensions` | — | ฿ | `reports.profit-loss-by-dimension` | ได้ |
| A215 | รายได้รับล่วงหน้า: ตั้งรายการ | `M/t5b-actions.ts:46` | ✔ | ฿ | `deferrals.list` · `deferrals.create` | ได้ |
| A216 | รายได้รับล่วงหน้า: ลงรายการรับรู้ถึงเดือน | `M/t5b-actions.ts:63` | ✔ | ฿ | `deferrals.recognize` | ได้ |
| A217 | รายได้รับล่วงหน้า: ยกเลิก (กลับรายการ) | `M/t5b-actions.ts:82` | ✔ | ฿ | `deferrals.cancel` | ได้ |
| A218 | สินค้าและวัตถุดิบ: ดูรายงาน · ของเสีย · ของแถม/ถือเป็นขาย | `@/reports/goods` | — | ฿ 🧾 | `stock.goods-report` · `stock.waste-log` · `stock.deemed-sales` | ได้ |
| A219 | บันทึกพยาน/รูปของใบเบิก (ของเสีย) | `M/t5b-actions.ts:20` | ✔ | 🧾 | `stock.waste-evidence` | ได้ |
| A220 | ตั้งค่า "ใช้ส่วนตัว/ขาด ถือเป็นการขาย" | `M/t5b-actions.ts:33` | ✔ | 🧾 | ไม่มี (ไม่พบช่องนี้ใน op) | ไม่ (ไม่มี op) |
| A221 | DBD: ดู/ดาวน์โหลดงบตามผัง | `@/reports/dbd` · `C/TextDownloads.tsx` | — | 🧾 | `reports.dbd-export` | ได้ |
| A222 | DBD: เพิ่ม/ลบแถวจับคู่บัญชีกับบรรทัดผังงบ | `M/t6c-actions.ts:26` · `:39` | ✔ | 🧾 | `reports.dbd-mapping` · `.update` | ได้ |
| A223 | รายงานการแก้ไขของบัญชี (audit trail) | `@/reports/audit-trail` | — | 🔑 👤 | `audit.changes` · `audit.list` | ได้ |
| A224 | POS กับสมุดบัญชี: ดูบิลยังไม่ลง · กระทบยอดรายวัน · เงินขาด/เกิน | `@/reports/pos-link` | — | ฿ | `pos.unposted-bills` · `pos.daily-reconciliation` · `pos.shift-variances` | ได้ |
| A225 | ลงบัญชีเงินขาด/เกิน (ปิดกะ) | `M/compliance-actions.ts:55` | ✔ | ฿ | `pos.shift-variances.post` | ได้ |
| A226 | ทิปที่รับผ่านจุดขาย — บันทึกวิธีลง | `M/compliance-actions.ts:42` | ✔ | ฿ 🧾 | `settings.compliance.update` | ได้ |
| A227 | รายการลงบัญชีค้าง: ลองใหม่ | `@/reports/postings/actions.ts:14` | ✔ | ฿ | `postings.list` · `postings.retry` | ได้ |
| A228 | รายการลงบัญชีค้าง: รับทราบ/ปิดรายการ (เหตุผล) | `@/reports/postings/actions.ts:32` | ✔ | ฿ | `postings.acknowledge` | ได้ |
| A229 | ลงบัญชีรอบเงินเดือนตอนนี้ | `@/reports/postings/actions.ts:47` | ✔ | ฿ 👤 | `postings.retry` (อนุมาน — action นี้ถูก import ใน `O/ai-coverage.ts`) | ได้ (อนุมาน) |
| A230 | ตรวจเงินประกันหอพัก / แต้มคงค้าง | `@/reports/dorm-deposits` · `points-outstanding` | — | ฿ | `dorm.deposit-check` · `points.outstanding` | ได้ |
| A231 | ดาวน์โหลดสมุดบัญชี + ไฟล์แนบ (ZIP) | `@/export/books/route.ts` | — (ลง log) | ฿ 👤 🧾 | ไม่มี (`books.retention` เป็นข้อมูลหน้าที่เก็บ ไม่ใช่ไฟล์) | ไม่ (ไม่มี op) |

### 2.16 ปิดงวด · ปิดเดือน · ตรวจสมุด · นักบัญชี · สินทรัพย์
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A232 | ดูงวด + ตรวจเช็กลิสต์ + ผลต่างหลังยื่น | `@/periods/page.tsx` | — | 🧾 | `periods.list` · `periods.checklist` · `periods.filed-differences` | ได้ |
| A233 | ปิดงวดนี้ (ยืนยันปิดงวด) | inline `periods/page.tsx:55` | ✔ | ฿ 🧾 | `periods.close` | ได้ (หมวด PERIOD สองชั้น) |
| A234 | เปิดงวดใหม่ (เหตุผล) | inline `periods/page.tsx:77` | ✔ | ฿ 🧾 | `periods.reopen` (danger) | ได้ |
| A235 | ให้เลขาเตรียมชุดปิดเดือน / เตรียมชุดใหม่ | `src/lib/ai/account-screen-actions.ts:59` (`C/AssistantActions.tsx`) | ✔ (ข้อเสนอ) | ฿ 🧾 | `month-close.status` · `month-close.prepare` | ได้ (batch) |
| A236 | ยืนยัน / ยืนยัน (สองชั้น) / ไม่ทำ / ยืนยันทั้งชุด (การ์ดข้อเสนอบนจอ) | `src/lib/ai/actions.ts:204` · `:226` · `:242` | ✔ | ฿ | ไม่ใช่ op บัญชี — เป็นของกลาง (`/api/mobile/secretary/proposals/[id]/approve` มีอยู่แล้ว) | คนเท่านั้น (ตั้งใจ) |
| A237 | ตรวจสมุดบัญชี: ตรวจใหม่ + กรองระดับ | `@/audit/page.tsx` | — | ฿ | `audit.run` · `audit.findings` | ได้ |
| A238 | ปิดข้อค้นพบ (เหตุผล) / เปิดคืน | inline `audit/page.tsx:64` · `:72` | ✔ | | `audit.dismiss` · `audit.reopen` | ได้ |
| A239 | ให้เลขาแก้ (ข้อค้นพบ) | `src/lib/ai/account-screen-actions.ts:54` | ✔ (ข้อเสนอ) | ฿ | `audit.propose-fix` | ได้ (batch) |
| A240 | นักบัญชี: เชิญนักบัญชี (ชื่อ · เบอร์ · บทบาท) | `M/t6b-actions.ts:105` | ✔ | 🔑 👤 | `accountants.list` · `accountants.invite` | ไม่ (ปิด — สิทธิ์) |
| A241 | นักบัญชี: ถอนสิทธิ์ | `M/t6b-actions.ts:115` | ✔ | 🔑 | `accountants.revoke` | ไม่ (ปิด — สิทธิ์) |
| A242 | เพิ่มความเห็น / ปิดรายการรอตรวจ | `M/t6b-actions.ts:125` · `:136` | ✔ | | `review.queue` · `review.add` · `review.resolve` | ได้ |
| A243 | นักบัญชีอนุมัติงวดนี้ / เจ้าของรับทราบ (ลงนามปิดงวด) | `M/t6b-actions.ts:146` | ✔ | 🧾 🔑 | `periods.signoffs` · `periods.signoff` | ได้ |
| A244 | ถอนการลงนาม (เหตุผล) | `M/t6b-actions.ts:157` | ✔ | 🧾 | `periods.signoff-revoke` | ได้ |
| A245 | ดาวน์โหลดชุดปิดบัญชี (ZIP) | `@/accountant/closing-pack/route.ts` | — | ฿ 🧾 | `periods.closing-pack` | ไม่ (ปิด — ไฟล์ไบต์) |
| A246 | สินทรัพย์: ดูทะเบียน + ตารางค่าเสื่อม | `@/assets/page.tsx` · `[assetId]` | — | ฿ | `assets.list` · `assets.get` · `assets.depreciation-preview` | ได้ |
| A247 | + ขึ้นทะเบียนสินทรัพย์ (จากเอกสารซื้อ / คีย์ยกมา) | `@/assets/actions.ts:26` | ✔ | ฿ | `assets.register` | ได้ |
| A248 | เปลี่ยนประเภททางภาษี (บันทึกประเภท) | `@/assets/actions.ts:65` | ✔ | 🧾 | `assets.set-tax-class` | ได้ |
| A249 | คิดค่าเสื่อมงวดนี้ (ยืนยันลงบัญชี) | `@/assets/actions.ts:78` | ✔ | ฿ | `assets.depreciation-run` | ได้ |
| A250 | ขาย / ตัดจำหน่าย | `@/assets/actions.ts:100` | ✔ | ฿ | `assets.dispose` (danger) | ได้ |

### 2.17 คลังเอกสาร · กล่องขาเข้า · นำเข้า CSV
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A251 | ดูคลังไฟล์ (ตาราง/กริด · แท็บ · กรอง · โฟลเดอร์) + ดูตัวอย่าง/ดาวน์โหลด | `@/documents/page.tsx` | — | 👤 | `files.list` | ได้ |
| A252 | อัปโหลดไฟล์ / + เลือกไฟล์ (PDF/JPG/PNG) / ถ่ายบิล | `@/documents/actions.ts:61` (`C/AttachmentUpload.tsx` — `capture="environment"`) | ✔ | 👤 | `inbox.ingest` (ไบต์) | ไม่ (ปิด) — AI ใช้ `account_upload_file` กับไฟล์ที่มี URL |
| A253 | แนบกับเอกสารที่มีอยู่ (ค้นเอกสาร → แนบ) | `@/documents/actions.ts:128` · `:160` | ✔ | | `files.update` (documentId) | ได้ |
| A254 | แยกออกจากเอกสาร | `M/undo-stack.ts:177` | ✔ | | `files.update` (documentId: null) | ได้ |
| A255 | เปลี่ยนประเภท | `M/undo-stack.ts:166` | ✔ | | `files.update` (docTypeHint) | ได้ |
| A256 | ย้ายโฟลเดอร์ (ทีละไฟล์ / หลายไฟล์) | `M/undo-stack.ts:155` · `@/documents/actions.ts:177` | ✔ | | `files.update` · `files.bulk` | ทีละไฟล์ = ได้ · หลายไฟล์ = ไม่ (ปิด) |
| A257 | ลบไฟล์ (เก็บถาวร ทีละไฟล์ / หลายไฟล์) + กู้คืน | `M/undo-stack.ts:102` · `@/documents/actions.ts:197` · `:205` | ✔ | | `files.update` (archived) · `files.bulk` | ทีละไฟล์ = ได้ · หลายไฟล์ = ไม่ (ปิด) |
| A258 | สร้างเอกสารจากไฟล์ | ลิงก์ไปฟอร์ม | — | | — | — |
| A259 | กล่องขาเข้า: ดูรายการ | `@/documents/inbox/page.tsx` | — | 👤 | `inbox.get` | ได้ |
| A260 | อ่านด้วย AI / อ่านใหม่ (ใบเดียว) | `@/documents/inbox/actions.ts:16` | ✔ | ฿ (เครดิต AI) | `inbox.read` | ได้ (`account_read_bill_image`) |
| A261 | อ่านด้วย AI ทั้งหมด (ครั้งละ ≤ 10) | `@/documents/inbox/actions.ts:25` | ✔ | ฿ (เครดิต AI) | `inbox.read` วนทีละใบ | ได้* |
| A262 | สร้างบันทึกค่าใช้จ่าย → สร้างร่างค่าใช้จ่าย (แผ่นยืนยัน) | `@/documents/inbox/actions.ts:34` (`C/InboxCreateExpenseSheet.tsx`) | ✔ | ฿ 🧾 | `inbox.create-expense` | ได้ |
| A263 | ไม่ใช่เอกสารบัญชี | `M/undo-stack.ts:144` | ✔ | | `files.update` (notAccounting) | ได้ |
| A264 | ลบ (การ์ดที่อ่านไม่ได้) | `@/documents/inbox/actions.ts:50` | ✔ | | `files.update` (archived) | ได้ |
| A265 | นำเข้า CSV (เอกสาร · ผู้ติดต่อ · สินค้า · ผังบัญชี): อัปโหลด → จับคู่คอลัมน์ → ตรวจสอบ | `M/import-actions.ts:34` (`C/ImportWizard.tsx`) | — | 👤 ฿ | `import.preview` | ไม่ (ปิด — dry run) |
| A266 | นำเข้า (จริง) + สรุปผล | `M/import-actions.ts:51` | ✔ | 👤 ฿ | `import.run` | ได้ (`account_import_csv`) |
| A267 | ดาวน์โหลดเทมเพลต CSV | `@/import/template/route.ts` | — | | `import.template` | ไม่ (ปิด) |

### 2.18 ตั้งค่า
| # | ป้าย UI | เรียก | แก้ | อ่อนไหว | REST | AI/MCP |
|---|---|---|---|---|---|---|
| A268 | ข้อมูลกิจการ: บันทึกการตั้งค่า (ชื่อ · เลขภาษี · ที่อยู่ · จด VAT · โลโก้) | `M/actions.ts:814` saveSettingsAction | ✔ | 🧾 👤 | `settings.get` · `settings.update` | ได้ (หมวด SHOP_SETTINGS) |
| A269 | เอกสารและเลขที่: รูปแบบเลขที่ / ตั้งเลขถัดไป | `M/settings-actions.ts:77` | ✔ | 🧾 | `settings.documents` · `settings.documents.update` · `.next-no` | ได้ |
| A270 | หมายเหตุท้ายเอกสาร · วันครบกำหนดตั้งต้น · ลิงก์สาธารณะ (QR ขอใบกำกับ) · ออกใบกำกับอัตโนมัติ | `M/settings-actions.ts:124` · `:141` · `:179` · `:207` | ✔ | 🧾 | `settings.documents.update` | ได้ |
| A271 | ลำดับช่องทางรับเงิน (เลื่อนขึ้น/ลง) | `M/settings-actions.ts:163` | ✔ | | ไม่มี (ไม่พบช่องนี้ใน op) | ไม่ (ไม่มี op) |
| A272 | แม่แบบพิมพ์ต่อชนิดเอกสาร (ดูตัวอย่าง) | `M/settings-actions.ts:243` | ✔ | | `print.templates.update` (อนุมาน) | ได้ (อนุมาน) |
| A273 | แท็กเอกสาร: เพิ่ม | `M/settings-actions.ts:267` | ✔ | | `settings.tags.create` | ได้ |
| A274 | แท็กเอกสาร: ลบ | `M/settings-actions.ts:283` | ✔ | | ไม่มี | ไม่ (ไม่มี op) |
| A275 | บัญชีรายวันต่อชนิดเอกสาร | `M/settings-actions.ts:295` | ✔ | ฿ | `doc-type-accounts.list` · `doc-type-accounts.set` | ได้ |
| A276 | คืนค่าเริ่มต้น (ตั้งค่าเอกสาร) | `M/settings-actions.ts:313` | ✔ | | ไม่มี | ไม่ (ไม่มี op) |
| A277 | นโยบายบัญชี: บันทึก (ทุกหัวข้อ) + ปลดล็อกหัวข้อ | `M/policy-actions.ts:108` (`C/PolicyPanel.tsx` 741 บรรทัด) | ✔ | ฿ 🧾 | `settings.policy` · `settings.policy.update` | ได้ |
| A278 | วิธีปัด VAT ของเอกสารขาย | `M/vat-rounding-actions.ts:13` | ✔ | 🧾 | `settings.vat-rounding.update` | ได้ |
| A279 | อัตราภาษี/ค่ากฎหมาย: เพิ่มแถวของร้าน / แก้ / ตั้งค่าของร้านแทน | `M/tax-settings-actions.ts:19` | ✔ | 🧾 | `settings.tax` · `settings.tax.update` | ได้ |
| A280 | ค่าตั้งหัก ณ ที่จ่าย (e-WHT · สูตรออกภาษีให้) | `M/tax-settings-actions.ts:49` | ✔ | 🧾 | `settings.tax.update` (`ewhtEnabled` · `grossUp*`) | ได้ |
| A281 | ค่ากฎหมายอื่นของร้าน (บันทึกต่อคีย์) | `M/compliance-actions.ts:18` | ✔ | 🧾 | `settings.compliance` · `.update` | ได้ |
| A282 | e-Tax: ค่าของระบบประทับเวลา (บันทึก) | `M/etax-actions.ts:17` | ✔ | 🧾 | `etax.settings` · `.update` | ได้ |
| A283 | สกุลเงิน/แหล่งอัตราแลกเปลี่ยน | `M/t6-actions.ts:58` | ✔ | ฿ | `fx.settings` · `.update` | ได้ |
| A284 | บันทึกแม่แบบใบพิมพ์ทั้งสมุด (แม่แบบ · ภาษา) | `M/t6-actions.ts:86` | ✔ | | `print.templates` · `.update` | ได้ |
| A285 | อัปโหลด / ลบรูป ตราประทับ · ลายเซ็น | `@/settings/advanced/upload/route.ts` | ✔ | 🔑 (ลายเซ็น) | `print.images.update` (รับ URL/อ้างไฟล์ — ต้องตรวจ input) | ได้ (ไฟล์ที่มี URL) |
| A286 | บันทึกสายอนุมัติ (หลายขั้น) | `M/t6-actions.ts:117` | ✔ | 🔑 ฿ | `approval.settings` · `.update` | ได้ |
| A287 | โครงการ / ศูนย์ต้นทุน (รหัส · ชื่อ) | `M/t6-actions.ts:157` | ✔ | | `dimensions.list` · `.update` | ได้ |
| A288 | การรับสินค้า (ค่าเผื่อ 3 ทาง) | `M/t6-actions.ts:189` | ✔ | | `goods-receipts.settings` · `.update` | ได้ |
| A289 | ส่งเอกสาร · เตือนชำระอัตโนมัติ (แม่แบบข้อความ · โหมดทดสอบ) | `M/t6b-actions.ts:69` | ✔ | 👤 | `reminders.settings` · `.update` | ได้ |
| A290 | สิทธิ์: + เพิ่มบทบาท | `M/permissions-actions.ts:72` | ✔ | 🔑 | `settings.permissions.get` · `.add-role` | ไม่ (ปิด — สิทธิ์) |
| A291 | สิทธิ์: แก้สิทธิ์ (ตาราง 8 หมวด × 7 คอลัมน์) | `M/permissions-actions.ts:47` (`C/PermissionsPanel.tsx` 660 บรรทัด) | ✔ | 🔑 | `settings.permissions.save-role` | ไม่ (ปิด) |
| A292 | สิทธิ์: กำหนดบทบาทให้ผู้ใช้ / เชิญผู้ใช้ | `M/permissions-actions.ts:89` | ✔ | 🔑 👤 | `settings.permissions.assign` | ไม่ (ปิด) |
| A293 | สิทธิ์: ตั้งเพดานอนุมัติรายคน | `M/permissions-actions.ts:107` | ✔ | 🔑 ฿ | `settings.permissions.set-cap` | ไม่ (ปิด) |
| A294 | สิทธิ์: ถอดสิทธิ์บัญชี | `M/permissions-actions.ts:127` | ✔ | 🔑 | `settings.permissions.revoke` (danger) | ไม่ (ปิด) |
| A295 | วงเงินของเลขาต่อบทบาท | `M/permissions-actions.ts:149` (`C/AssistantLimitsCard.tsx`) | ✔ | 🔑 ฿ | `settings.assistant-limits` · `.update` | ได้ (มี tool — ควรทบทวนว่าควรเปิดไหม) |
| A296 | การเชื่อมต่อ: เชื่อม / เชื่อมกลับ ระบบอื่น | `M/connections-actions.ts:34` | ✔ | ฿ | `links.list` · `links.connect` | ได้ |
| A297 | การเชื่อมต่อ: ตัดการเชื่อม | `M/connections-actions.ts:53` | ✔ | ฿ | `links.disconnect` (danger) | ได้ |
| A298 | การเชื่อมต่อ: สวิตช์ตัวเลือกของการ์ด | `M/connections-actions.ts:72` | ✔ | ฿ | `links.update` | ได้ |
| A299 | คีย์ API: ออกคีย์ใหม่ (เลือกสิทธิ์รายตัว) | `M/connections-actions.ts:99` | ✔ | 🔑 | ไม่มี (มีแค่ `api-keys.list`) | ไม่ (ไม่มี op) |
| A300 | คีย์ API: หมุนคีย์ / เพิกถอน | `M/connections-actions.ts:175` · `:161` | ✔ | 🔑 | ไม่มี | ไม่ (ไม่มี op) |
| A301 | เปิด MCP / ปิด MCP ต่อคีย์ | `M/connections-actions.ts:281` (`C/McpCard.tsx`) | ✔ | 🔑 | ไม่มี | ไม่ (ไม่มี op) |
| A302 | Webhook: เพิ่มปลายทาง / เปิด-ปิด / ลบ / ทดสอบ / ดูประวัติส่ง | `M/connections-actions.ts:198` · `:227` · `:251` | ✔ | 🔑 | `webhooks.list` · `.create` · `.update` · `.delete` · `.test` · `.deliveries` | ไม่ (ปิด — ผู้พัฒนา) |
| A303 | ภาพรวมการเชื่อมระบบ | `@/settings/connections/overview` | — | | `integrations.overview` | ได้ |
| A304 | คู่มือ / อภิธานศัพท์ | `@/help/page.tsx` | — | | `help.glossary` | ไม่ (ปิด) |

---

## 3. REST API

- ทางเข้า: `src/app/api/v1/account/[...path]/route.ts` (26 บรรทัด → dispatch กลาง `src/lib/api/dispatch.ts`) · OpenAPI: `/api/v1/account/openapi.json` · คู่มือ: `docs/api/ACCOUNT-API.md` (7,179 บรรทัด)
- ทะเบียนเดียว: `M/api/registry.ts` → `ACCOUNT_OPS` รวม 28 ไฟล์ใน `O/`
- ด่าน: `Authorization: Bearer <คีย์ API>` + หัว `X-Shark-System` (`M/api/require.ts` → `src/lib/api/require.ts`) · scope ของคีย์ = `op.action` · เพดานอัตรา · `Idempotency-Key` สำหรับเขียน · op ชนิด danger ต้อง confirm + reason
- 🔴 **REST นี้รับเฉพาะคีย์ API** — ไม่มีเลนรับ session/โทเคนของผู้ใช้แอปมือถือ (`ACCOUNT_API_CONFIG` มีแค่ `altAuth` ที่ครอบคีย์ API · ไม่เหมือนระบบสมาชิกที่มีเลน session ลูกค้า)

### 3.1 จำนวน op ต่อไฟล์ (นับด้วยสคริปต์ รวม 368)
| ไฟล์ใน `O/` | op | ทรัพยากรหลัก |
|---|---|---|
| `core.ts` | 4 | ping · echo (ทดสอบ) |
| `documents-read.ts` | 14 | documents (list/get/attachments/parse/legal-warnings/wht-context/deposit-settlement) · tags · favorites · recurring (list/runs) · dashboard · overview |
| `documents-write.ts` | 27 | documents (create/update/delete/issue/convert/respond/approve/reject/receive/void/deposits/public-link/tags/attachments/remind/release-vat/replace-tax-invoice/input-vat-not-claimable) · favorites.save · recurring (create/update/set-active/delete/run) |
| `payments-write.ts` | 11 | payments (record/list/void/record-group/void-group) · refund/forfeit-deposit · payment-requests (create/confirm/cancel) · group-candidates |
| `contacts-read.ts` / `contacts-write.ts` | 7 / 10 | contacts (list/get/documents/merge-candidates/link-suggestions/lookup-tax-id · create/update/archive/restore/merge/dismiss-merge/link) · contact-groups |
| `products-read.ts` / `products-write.ts` | 8 / 15 | products (list/get/movements/bundle/opening-lots · create/update/archive/set-bundle/add-opening-lot/link-inventory) · units · categories · warehouses · stock-documents |
| `finance-read.ts` / `finance-write.ts` | 19 / 19 | finance-accounts · finance overview/calendar/transfer · petty-cash · payment-requests.list · reconcile (channels/get) · cheques · wht (list/cert/pnd/pnd1k/credits/filings + issue/mark-filed/replace/additional/received) |
| `reconcile-write.ts` | 9 | reconcile statements (preview/import/auto-match) · lines (match/unmatch/skip/create-entry) · confirm/reopen |
| `gl-read.ts` / `gl-write.ts` | 25 / 19 | chart · mappings · doc-type-accounts · journal · reports (GL/TB/PL/BS/CF/PP30/aging/parked-vat/pending-input-vat/purchase-tax/revenue-without-vat/journal-book/subsidiary-ledger) · periods · assets |
| `settings-read.ts` / `settings-write.ts` | 10 / 17 | settings (get/policy/documents/tax/deadlines) · links · files.list · inbox.get · audit.list · help.glossary · permissions · tags · vat-rounding · api-keys.list |
| `files-write.ts` | 5 | files (update/bulk) · inbox (ingest/read/create-expense) |
| `import.ts` | 4 | import (preview/run/template) · reports.email |
| `webhooks.ts` | 6 | webhooks |
| `compliance.ts` | 11 | audit.changes · books.retention · settings.compliance · pos (unposted/daily-recon/shift-variances) · stock.issue-reasons · dorm · points |
| `t5b.ts` | 15 | reports.equity · stock (goods-report/waste-log/deemed-sales) · deferrals · branches · products.deposit-kind · documents (discount-funder/branch) |
| `tax-t5.ts` | 12 | reports (cash-book/tax-add-back) · tax (vat-threshold/checks) · bad-debt · stamp-duty-ref · statement-meeting |
| `etax.ts` | 6 | etax (settings/document/send/stamped/file) |
| `t6a.ts` | 26 | fx · print templates/images · approval · dimensions · goods-receipts · documents (currency/print-template/dimensions/approval) |
| `t6b.ts` | 34 | documents send · reminders · collections.due · reconcile (bank-formats/statement-mapping/smart-match/accept/aliases) · accountants · review · period signoff/closing-pack · integrations · marketplace |
| `t6c.ts` | 12 | reports dbd · payment-files · contacts.payee-bank |
| `assistant-t7.ts` | 11 | assistant-limits · legal (lookup/warnings) · audit (run/findings/dismiss/reopen/propose-fix) · month-close |
| `assistant-daily.ts` | 6 | daily-digest · inbox drafts · sales-draft · collections · collection-hold |
| `ai-coverage.ts` | 6 | postings (list/retry/acknowledge) · documents (pdf/pdf.original/print-link) |

รายการเต็ม 368 แถว (method · path · id · kind · tool) สร้างซ้ำได้ด้วยการไล่ `defineOp(` ใน `O/*.ts` — ตารางข้อ 2 อ้าง id ของ op ครบทุกตัวที่ UI ใช้

### 3.2 การกระทำบนจอที่ **ไม่มี REST op** (ช่องว่าง)
| # | การกระทำ | หมายเหตุ |
|---|---|---|
| A004 A005 A123 | ปักหมุดบัญชีเงิน / บัญชีแยกประเภท / สินค้าที่ติดตาม (แดชบอร์ด) | ค่าหน้าจอของร้าน — ต้องมี op ถ้าแดชบอร์ด native จะให้เลือกได้ |
| A009 | เลิกทำ (Undo 5 นาที) | `M/undo-stack.ts` ผูก session · REST ไม่มีแนวคิดนี้ (ทำตรงข้ามเองได้เป็นส่วนใหญ่ เช่น restore) |
| A108 A126 | เพิ่มผู้ติดต่อยอดนิยม · เติมหน่วยมาตรฐาน | ตัวช่วยเริ่มต้น — ใช้ op สร้างทีละรายการแทนได้ |
| A134 | ลบยอดยกมาของช่องทางการเงิน | มีแต่ `add-opening` |
| A204 | โหมดใบกำกับภาษีอย่างย่อของสมุด | เก็บที่ `ACCOUNT_SETTING_KEYS.salesTaxAbbMode` |
| A220 | ค่าตั้ง "ใช้ส่วนตัว/ขาด ถือเป็นการขาย" | `M/t5b-actions.ts:33` |
| A231 | ดาวน์โหลดสมุดบัญชี ZIP | route handler เท่านั้น |
| A271 A274 A276 | ลำดับช่องทางรับเงิน · ลบแท็ก · คืนค่าเริ่มต้นตั้งค่าเอกสาร | |
| A299 A300 A301 | ออก/หมุน/เพิกถอนคีย์ API · เปิด-ปิด MCP | ข้อมูลรับรอง — ตั้งใจให้ทำบนจอเท่านั้น |

---

## 4. AI tool / MCP — กลไกที่พบในโค้ด

### 4.1 กลไก (อ่านจากโค้ดจริง)
1. **ทะเบียนเดียว หลายทางออก** — `M/api/registry.ts` ประกาศ op ทั้งหมด · op ไหนใส่ `tool: { name, hint, skill }` op นั้นกลายเป็น AI tool อัตโนมัติ (`src/lib/ai/account-ops.ts:470` `accountToolOps()` = `ACCOUNT_OPS.filter(o => o.tool)`) · `src/lib/ai/tools-account.ts` บางมาก ไม่มีตรรกะบัญชี · สคีมา / การตรวจ input / สิทธิ์ / audit ใช้ตัวเดียวกับ REST ผ่าน `src/lib/api/run.ts`
   → **ไม่ใช่สะพานทั่วไปแบบ "เรียก op ไหนก็ได้ด้วย id"** และ **ไม่ใช่ชุดเขียนมือ** — เป็น tool รายตัวที่สร้างจากทะเบียน (303 ตัว) · op ที่ไม่มี `tool` ต้องถูกตัดสินใน `M/api/assistant-coverage.ts` ว่า VIA (10) หรือ NOT_EXPOSED พร้อมเหตุผล (55) ไม่งั้นด่าน fitness แดง
2. **อ่าน = ทำทันที** ด้วย actor `assistant` (สิทธิ์อ่านอย่างเดียว ∩ สิทธิ์บัญชีของคนถาม) · ผลแปลงเป็น JSON คีย์ไทย เงินเป็นบาท
3. **เขียน/อันตราย = ไม่ทำ** — คืน "ข้อเสนอ" (`AiProposal` kind `account.<op id>`) ผูกกับบทสนทนา · คนกดยืนยันแล้วจึงรันด้วย actor `user` = สิทธิ์ของคนกด (`dispatchAccountKind` ใน `account-ops.ts:1167` · เรียกจาก `proposals.executeProposal`) · ข้อเสนอหมดอายุ 24 ชม.
4. **รั้ว (fence)** `src/lib/ai/account-fence.ts` (ACC T7.6) — ตัดสินตอนเสนอและตอนยืนยัน:
   - ① คนถามต้องมีสิทธิ์ op นั้นเอง (เลขาทำเกินคนสั่งไม่ได้)
   - ② ช่อง `acknowledge` (รับทราบคำเตือนกฎหมาย) ที่โมเดลส่งมา **ถูกตัดทิ้งเสมอ** — คนเท่านั้นที่ติ๊กบนการ์ด
   - ③ op ที่ "ลงเงิน" (`POSTING_OPS`) ยอดเกินวงเงินของบทบาทคนถาม = ไม่เสนอ (วงเงินตั้งที่ ตั้งค่า › สิทธิ์ › วงเงินของเลขา)
   - ④ งานกลับไม่ได้ 8 หมวด (NUMBERED · FILING · PERIOD · VOID · ETAX · SHOP_SETTINGS · FILED_MONTH · SEND) + op ชนิด danger ทุกตัว = **ยืนยันสองชั้น** พร้อมสรุปไทยว่าอะไรย้อนไม่ได้ · รายการที่ลงในเดือนที่ยื่นแบบแล้วก็เข้าข่ายนี้
   - ⑤ ข้อเสนออนุมัติเอกสารผูก hash เนื้อหาเอกสารตอนเสนอ (แก้เอกสารระหว่างรอ = ยืนยันไม่ผ่าน)
5. **ชุดข้อเสนอ (batch)** 5 tool: op อ่านที่คืน `proposals[]` → ชั้น tool สร้างข้อเสนอทีละใบผ่านรั้วเดียวกัน (`proposeBatch` ใน `tools-account.ts`) — ร่างรายจ่ายจากกล่องขาเข้า · ร่างเอกสารขาย · ตามหนี้ · แก้ข้อค้นพบ · ชุดปิดเดือน
6. **สกิล** — tool บัญชีแบ่งเป็นแกน `account` + หมวด `account_*` (ประกาศใน `src/lib/ai/skills.ts:75` ว่า "แกน + 13 หมวด") โหลดตามต้องการเพื่อลด token · ระดับต่อระบบของร้าน OFF / READ / DRAFT (`src/lib/ai/tool-access.ts:503`) ตัด tool ได้อีกชั้น
7. **MCP สองปลายทาง** ใช้ทะเบียนเดียวกัน ไม่มีรายการ tool ชุดที่สอง:
   - `/api/v1/account/mcp` (`M/api/mcp.ts`) — เฉพาะบัญชี · ด่านเดียวกับ REST (คีย์ + scope) + คีย์ต้องเปิด MCP (`ApiKey.mcpEnabledAt`) · `tools/call` เดิน `runTool` ทางเดียวกับแชท
   - `/api/v1/mcp` (`src/lib/mcp/server.ts` · `tools.ts`) — ทั้งแพลตฟอร์ม · คีย์ทั่วไป **ไม่เห็น** tool บัญชี ต้องใช้คีย์ที่ออกจากหน้าตั้งค่าบัญชี (`docs/api/MCP.md` §1)
   - ผู้ช่วยภายนอกเขียนเองไม่ได้: ได้แค่ข้อเสนอ ที่คนไปกดยืนยันใน "รออนุมัติ" ของแอปมือถือ (`/api/mobile/secretary/proposals/[id]/approve`) · ร่องรอย "ผ่านผู้ช่วยภายนอก <ชื่อคีย์>"
8. **ปุ่มบนจอเว็บที่เรียกเลขา** (`src/lib/ai/account-screen-actions.ts`) เดิน `runTool` ตัวเดียวกัน — จึงไม่มีทางลัดข้ามรั้ว

### 4.2 tool แยกตามชนิด (303)
| ชนิด | จำนวน | พฤติกรรม |
|---|---|---|
| อ่าน | 130 (ในนี้ 5 ตัวเป็น batch ที่สร้างข้อเสนอ) | ทำทันที |
| เขียน | 159 (3 ตัวติดธง `DESTRUCTIVE`: ยกเลิกใบรับสินค้า · ยกเลิกนำเข้าแพลตฟอร์ม · ยกเลิกไฟล์รายการโอน) | ข้อเสนอ → คนยืนยัน |
| อันตราย | 14 | ข้อเสนอ → ยืนยันสองชั้น |

### 4.3 op ที่ตั้งใจไม่เปิดให้ AI (55) — จัดกลุ่มตามเหตุผลใน `assistant-coverage.ts`
| กลุ่ม | op | ผลต่อ "เสียงทำได้ทุกอย่าง" |
|---|---|---|
| ทดสอบ (4) | ping · echo ×3 | ไม่กระทบ |
| ตัวเลือกฟอร์ม (11) | tags.list · units ×4 · categories ×4 · warehouses.list · (chart.get ซ้ำ) | **กระทบ**: จัดการหน่วย/หมวดหมู่ด้วยเสียงไม่ได้ |
| รายการโปรด (2) · กลุ่มผู้ติดต่อ (4) | favorites ×2 · contact-groups ×4 | กระทบ (งานจัดระเบียบ) |
| ซ้ำกับ tool อื่น (3) | dashboard.series · overview.get · contacts.documents | ไม่กระทบ |
| ผูกคลัง (2) | products.link/unlink-inventory | กระทบ |
| dry-run / เทมเพลต / help (4) | import.preview · reconcile.preview-statement · import.template · help.glossary | กระทบน้อย |
| อัปโหลดไบต์ / หลายไฟล์ (2) | inbox.ingest · files.bulk | **กระทบ**: รูปบิลจากกล้องต้องมีทางส่งไฟล์ของ native เอง |
| สิทธิ์ (8) | settings.permissions ×6 · accountants.invite/revoke | **ตั้งใจปิดถาวร** (T7.6) |
| ข้อมูลรับรอง/ผู้พัฒนา (7) | api-keys.list · webhooks ×6 | ตั้งใจปิด |
| ไฟล์ไบต์ (5) | etax.file · periods.closing-pack · payment-files.content · documents.pdf · documents.pdf.original | AI ให้ได้แค่ลิงก์หน้าพิมพ์สำเนา |
| ผังไฟล์ธนาคาร (2) · เพิกถอนลิงก์ (1) | payment-files.templates ×2 · documents.public-link.revoke | กระทบน้อย |

---

## 5. มือถือวันนี้

- **จอ native ของบัญชี: ไม่มี** — `apps/mobile/app/(app)/` มีเฉพาะ secretary · customers · team · crm · member · business · chat (`secretary/settings/account.tsx` คือ "บัญชีผู้ใช้ของฉัน" ไม่ใช่ระบบบัญชี)
- **`/api/mobile/*` ของบัญชี: ไม่มี** — ไม่มีโฟลเดอร์ `src/app/api/mobile/account` (ที่เจอคือ `secretary/account/delete` = ลบบัญชีผู้ใช้)
- **เปิดเว็บอย่างไร**: `apps/mobile/app/(app)/index.tsx` เป็น WebView ของ `/app` — ขอรหัสใช้ครั้งเดียวจาก `POST /api/mobile/webview-session` แล้วโหลด `/api/mobile/webview-exchange?code=…` เพื่อแลกเป็น cookie เว็บ (ไม่ใส่ token ใน URL/หัว) · เมนูระบบมาจาก `GET /api/mobile/secretary/systems` (`src/app/api/mobile/secretary/systems/_nav.ts`) · จอ native อื่นสั่งให้ WebView เปิด path ได้
- **ของกลางที่บัญชีใช้ได้เลย**: กล่องรออนุมัติ (`/api/mobile/proposals` · `/api/mobile/secretary/proposals/[id]/approve|reject|edit`) → ข้อเสนอบัญชีจากเลขา/MCP ยืนยันในแอปได้อยู่แล้ว · ห้องแชทเลขา (`secretary/rooms/*`) · `rooms/[id]/page-context` (บอกเลขาว่าผู้ใช้เปิดหน้าไหน) · แนบไฟล์ (`secretary/attachments`) · บันทึกการทำ + เลิกทำ (`secretary/log/[id]/undo` เรียก `undoAction` ของบัญชี)

---

## 6. จุดยาก/ต่างบน native

| เรื่อง | ทำไมยาก | ไฟล์อ้างอิง |
|---|---|---|
| ทางเรียกข้อมูลของผู้ใช้แอป | REST `/api/v1/account` รับเฉพาะคีย์ API · จอ native ต้องมีเลนใหม่ที่รันทะเบียน op เดิมด้วยสิทธิ์ของผู้ใช้ (มี `runOpAsActor` actor `user` ใช้อยู่แล้วตอนยืนยันข้อเสนอ) ไม่งั้นต้องเขียน endpoint ซ้ำ 368 ตัว | `M/api/require.ts` · `src/lib/api/run.ts` · `src/lib/ai/account-ops.ts:1167` |
| ฟอร์มเอกสารมีบรรทัดรายการ | 1,935 บรรทัด + ตารางบรรทัด 671 · autosave ร่าง · คิด VAT/ส่วนลด/WHT ต่อบรรทัด · หักมัดจำ · wizard อ้างเอกสาร · 15+ ชนิดเอกสารใช้ config ต่างกัน | `C/DocEditorV2.tsx` · `C/DocLineTable.tsx` · `C/DocTotals.tsx` · `M/doc-editor-config.ts` · `M/totals.ts` |
| สูตรคิดยอดต้องตรงเซิร์ฟเวอร์ | ปัด VAT 2 วิธี · WHT gross-up · สกุลต่างประเทศ — ถ้าคิดซ้ำฝั่งแอปจะเพี้ยนเป็นสตางค์ | `M/totals.ts` · `M/wht-calc.ts` · `M/fx.ts` · `C/VatRoundingCard.tsx` |
| คำเตือนกฎหมาย + ติ๊กรับทราบ | REST ตอบ 409 `legal_ack_required` ต้องแสดงคำเตือนแล้วส่งซ้ำพร้อม `acknowledge` | `C/LegalWarnings.tsx` · `M/legal-gate.ts` · `M/api/ack-field.ts` |
| พิมพ์ / PDF / ต้นฉบับ-สำเนา | หน้าพิมพ์เป็น HTML + `window.print()` · ต้นฉบับพิมพ์ได้ครั้งเดียว (ลง log) · ใบแทน · หลายแม่แบบ/ภาษา · ตรา/ลายเซ็น | `C/PrintDocument.tsx` (478) · `C/PrintMenu.tsx` · `M/print-actions.ts` · `M/print-log.ts` · `M/public-doc-pdf.tsx` · op `documents.pdf(.original)` |
| หน้าพิมพ์สมุด/รายงาน | พิมพ์ผังบัญชี สมุดรายวัน แยกประเภท 50 ทวิ ไม่มี PDF ฝั่งเซิร์ฟเวอร์ (มีแต่ข้อมูล) | `C/BookPrintPages.tsx` · `@/journal/print` · `@/ledger/print` · `M/wht-cert-print.ts` |
| ตารางกว้าง | งบทดลอง · แยกประเภท · สมุดรายวัน · อายุหนี้ · ภ.พ.30 · ตารางสิทธิ์ 8×7 · กระทบยอด 2 ฝั่ง | `@/reports/**` · `C/JournalTable.tsx` · `C/PermissionsPanel.tsx` (660) · `C/ReconcilePanel.tsx` (776) |
| กราฟ | เส้น/แท่งซ้อน/โดนัท เขียนเองด้วย SVG | `C/DashChart.tsx` · `C/DashStackChart.tsx` · `C/DashDonut.tsx` · `C/FinanceOverviewPanel.tsx` |
| อัปโหลดไฟล์ / ถ่ายบิล | เว็บใช้ `<input type=file capture>` + server action รับไบต์ · REST `documents.add-attachment` กับ tool `account_upload_file` รับ **URL** · `inbox.ingest` รับไบต์แต่ปิดจาก AI | `C/AttachmentUpload.tsx:105-128` · `@/documents/actions.ts:61` · `O/files-write.ts:188` · `M/inbox-ai.ts` |
| นำเข้า statement ธนาคาร / ไฟล์แพลตฟอร์ม / CSV | เลือกไฟล์จากเครื่อง · จับคอลัมน์ · ตรวจก่อนนำเข้า · รูปแบบธนาคารหลายแบบ | `C/BankStatementImportModal.tsx` · `M/bank-statement-csv.ts` · `C/ImportWizard.tsx` · `C/MarketplaceImportPanel.tsx` |
| ฟอร์มยาวมาก | ผู้ติดต่อ 1,117 บรรทัด · สินค้า 1,012 (5 แท็บ) · นโยบายบัญชี 741 · ตั้งค่าเอกสาร 1,053 · ตั้งค่าขั้นสูง 364 | `C/ContactModal.tsx` · `C/ProductModal.tsx` · `C/PolicyPanel.tsx` · `C/DocSettingsPanel.tsx` |
| e-Tax | ส่งแบบประทับเวลา · อัปโหลดไฟล์ที่ประทับแล้ว · ดาวน์โหลดไฟล์ · ผู้ให้บริการยังไม่เปิด | `C/EtaxTsBlocks.tsx` · `M/etax-ts.ts` · `M/etax-pdf.ts` · `M/etax-transport.ts` |
| ลายเซ็น/ตราประทับ | วันนี้เป็นการอัปโหลดรูป (ไม่ใช่เซ็นบนจอ) — native อาจอยากเซ็นด้วยนิ้ว = ของใหม่ | `@/settings/advanced/upload/route.ts` · op `print.images.update` |
| เลิกทำ 5 นาที | ผูก session เว็บ · native ต้องเรียกผ่าน `/api/mobile/secretary/log/[id]/undo` หรือทำ op ตรงข้าม | `M/undo-stack.ts` · `M/undo-core.ts` |
| ดาวน์โหลด ZIP/CSV | สมุดบัญชี ZIP · ชุดปิดบัญชี ZIP · CSV ช่วยยื่นแบบ · ไฟล์รายการโอน → ต้องใช้ share sheet / ที่เก็บไฟล์ของเครื่อง | `@/export/books/route.ts` · `@/accountant/closing-pack/route.ts` · `@/tax/export/route.ts` |
| กันซ้ำตอนเน็ตหลุด | op เขียนต้องส่ง `Idempotency-Key` · การรับเงินมีคีย์กันซ้ำสองชั้น | `src/lib/api/idempotency.ts` · `O/payments-write.ts:1-30` |

---

## 7. รายการจอ native ที่เสนอ (ครอบการกระทำในข้อ 2 ทั้งหมด)

ขนาด: S ≈ รายการ/ฟอร์มสั้น · M ≈ หลายส่วน/มีแผ่นย่อย · L ≈ ฟอร์มซับซ้อนหรือหลายขั้น

| # | จอ | การกระทำที่อยู่ในจอ | ขนาด |
|---|---|---|---|
| N01 | หน้าหลักบัญชี (แดชบอร์ด + การ์ดเลขา + เลือกบัญชีที่ติดตาม) | A001–A010 | L |
| N02 | แผ่น "+ สร้างเอกสาร" / สร้างด่วน | A002 A003 A012 A109 | S |
| N03 | รายการเอกสาร (ตัวเดียวใช้ทุกชนิด ทั้งรับ/จ่าย · แท็บสถานะ · กรอง · เลือกหลายใบ) | A011 A013–A025 | L |
| N04 | ฟอร์มเอกสาร (หัว · ผู้ติดต่อ · บรรทัด · ยอดรวม · มัดจำ · แนบไฟล์ · แท็ก · คำเตือน) | A026–A037 A039 | L |
| N05 | แผ่นแก้บรรทัดรายการ (สินค้า · จำนวน · ราคา · ส่วนลด · VAT · WHT) | A031 A032 | M |
| N06 | ฟอร์มเอกสารกลุ่ม (ใบวางบิล / ใบรวมจ่าย) | A038 A024 A067 | M |
| N07 | หน้าเอกสาร 1 ใบ (สรุป · สถานะ · ประวัติ · เมนูทำรายการ) | A040–A042 A051–A067 A086 A087 | L |
| N08 | แผ่นรับชำระ / บันทึกจ่าย (เดี่ยว + กลุ่ม + สกุลต่างประเทศ) | A043–A045 A076 | L |
| N09 | แผ่นลิงก์ชำระเงิน / QR | A046–A048 | S |
| N10 | แผ่นคืน/ริบมัดจำ | A049 A050 | S |
| N11 | แผ่นพิมพ์ / PDF / แชร์ (ตัวดู PDF + share sheet + เลือกแม่แบบ) | A068 A069 A023 | M |
| N12 | แผ่นส่งเอกสาร / แชร์ลิงก์ / เตือนชำระ / พักตามหนี้ | A066 A070–A074 | M |
| N13 | แผงสายอนุมัติ + รอตรวจ + โครงการ/สกุลเงินของเอกสาร | A059–A061 A075 A077 A078 | M |
| N14 | แผงใบรับสินค้า (ของใบสั่งซื้อ) | A079–A082 | M |
| N15 | แผง e-Tax ของเอกสาร | A083–A085 | M |
| N16 | เอกสารประจำ (รายการ + ฟอร์มกฎ) | A088–A092 | M |
| N17 | ไฟล์รายการโอน | A093–A099 | M |
| N18 | ผู้ติดต่อ: รายการ + กลุ่ม | A100 A104–A108 A112 A113 | M |
| N19 | ผู้ติดต่อ: ฟอร์มเพิ่ม/แก้ (ค้นกรมพัฒน์ · เชื่อมสมาชิก/CRM · บัญชีรับเงิน) | A101–A103 A094 | L |
| N20 | ผู้ติดต่อ: โปรไฟล์ 360° + ภาพรวม | A110 A111 A116 | M |
| N21 | รวมผู้ติดต่อซ้ำ | A114 A115 | S |
| N22 | สินค้า: รายการ + ฟอร์ม 5 แท็บ + ยอดยกมา | A117–A124 | L |
| N23 | หน่วยนับและหมวดหมู่ | A125–A127 | S |
| N24 | ใบเบิก / ใบส่งคืน / ใบปรับต้นทุน (รายการ + ฟอร์ม) | A128–A130 | M |
| N25 | การเงิน: ช่องทาง + ฟอร์ม + ยอดยกมา + โอน + statement | A131–A137 A177 | M |
| N26 | ภาพรวมการเงิน + ปฏิทินเงินเข้า-ออก | A138 | M |
| N27 | เงินสดย่อย | A139 A140 | S |
| N28 | เช็ครับ/จ่าย | A141–A146 | M |
| N29 | กระทบยอดธนาคาร (นำเข้าไฟล์ + จับคู่ + ยืนยันเดือน) | A147–A159 | L |
| N30 | ตลาดออนไลน์ (นำเข้าไฟล์แพลตฟอร์ม) | A160–A164 | M |
| N31 | ภาษีหัก ณ ที่จ่าย + 50 ทวิ | A165 A166 A168–A170 | M |
| N32 | ภ.ง.ด. รายงวด (ดู · ทำเครื่องหมาย · ยื่นเพิ่ม · ส่งออก) | A167 A171–A174 | M |
| N33 | ผังบัญชี + ฟอร์มบัญชี + ผูกบัญชีอัตโนมัติ | A175–A180 | M |
| N34 | สมุดรายวัน (รายการ + ใบสำคัญ + ฟอร์ม JV มือ) | A181–A186 | L |
| N35 | บัญชีแยกประเภท + บัญชีย่อย | A187 A188 | M |
| N36 | ตัวดูรายงานกลาง (งบ 6 แบบ + อายุหนี้ + รายงานอ่านอย่างเดียว · เลือกช่วง · drill-down · ส่งออก/แชร์) | A189–A194 A210 A214 A223 A230 A231 | L |
| N37 | หนี้สูญและค่าเผื่อ | A195–A198 | M |
| N38 | ภ.พ.30 (ดู · ยื่น · ยื่นเพิ่ม · เครดิตยกมา · ภาษีค้างพัก · ใบกำกับซื้อรอรับ) | A199–A206 | L |
| N39 | ปฏิทินภาษี + อากรแสตมป์ + วันประชุมอนุมัติงบ | A207–A209 | S |
| N40 | รายงานที่มีปุ่มทำรายการ (บวกกลับ · สาขา · สกุลต่างประเทศ · รายได้รับล่วงหน้า · สินค้า/ของเสีย · DBD) | A211–A213 A215–A222 | L |
| N41 | POS กับสมุดบัญชี + รายการลงบัญชีค้าง | A224–A229 | M |
| N42 | ปิดงวด + เช็กลิสต์ | A232–A234 | M |
| N43 | เลขาปิดเดือน + การ์ดชุดข้อเสนอ (ยืนยันทีละใบ/ทั้งชุด) | A235 A236 | M |
| N44 | ตรวจสมุดบัญชี | A237–A239 | M |
| N45 | พื้นที่นักบัญชี | A240–A245 | M |
| N46 | ทะเบียนสินทรัพย์ + ค่าเสื่อม | A246–A250 | M |
| N47 | คลังเอกสาร (ไฟล์ · โฟลเดอร์ · เลือกหลายไฟล์) | A251 A253–A258 | M |
| N48 | กล่องขาเข้า + กล้องถ่ายบิล + แผ่นสร้างรายจ่าย | A252 A259–A264 | L |
| N49 | ตัวช่วยนำเข้า CSV (4 ชนิด) | A265–A267 | M |
| N50 | ตั้งค่า: ข้อมูลกิจการ | A268 | M |
| N51 | ตั้งค่า: เอกสารและเลขที่ | A269–A276 | L |
| N52 | ตั้งค่า: นโยบายบัญชี + วิธีปัด VAT | A277 A278 | L |
| N53 | ตั้งค่า: อัตราภาษี / ค่ากฎหมาย / WHT / e-Tax | A279–A282 | M |
| N54 | ตั้งค่า: ขั้นสูง (สกุลเงิน · แม่แบบ · ตรา/ลายเซ็น · สายอนุมัติ · โครงการ · รับสินค้า · เตือนชำระ) | A283–A289 | L |
| N55 | ตั้งค่า: สิทธิ์ผู้ใช้งาน + วงเงินของเลขา | A290–A295 | L |
| N56 | ตั้งค่า: การเชื่อมต่อ + คีย์ API + MCP + webhook + ภาพรวม | A296–A303 | L |
| N57 | คู่มือ / อภิธานศัพท์ | A304 | S |

รวม 57 จอ (L 18 · M 31 · S 8) — หลายจอใช้ชิ้นส่วนร่วมกันได้ (ตัวเลือกผู้ติดต่อ/สินค้า/บัญชี · ช่องเงิน · ช่องวันที่ไทย · การ์ดคำเตือนกฎหมาย · แผ่นยืนยันสองชั้น · ตัวดูตารางกว้าง)

---

## 9. สิ่งที่ยืนยันจากโค้ด vs ที่อนุมาน / ยังไม่ได้ตรวจ

**ยืนยันจากการอ่านโค้ด**
- จำนวนหน้า 133 · route handler 6 · op 368 · tool 303 · VIA 10 · NOT_EXPOSED 55 (นับด้วยคำสั่ง)
- กลไก tool จากทะเบียน · อ่านทันที/เขียนเป็นข้อเสนอ · รั้ว 4 ข้อ · MCP สองปลายทาง · REST รับเฉพาะคีย์ API
- ไม่มีจอ native / `/api/mobile` ของบัญชี · วิธีเปิดเว็บผ่าน webview-session/exchange
- server action ทุกตัวในคอลัมน์ "เรียก" (file:line จากสคริปต์) และผู้เรียกฝั่ง UI

**อนุมาน (ระบุ "อนุมาน" ในตารางแล้ว)**
- การจับคู่บางแถวกับ op: A038 (เอกสารกลุ่มผ่าน `documents.create`) · A058 (`documents.receive`) · A076 (จ่ายสกุลต่างประเทศผ่าน `payments.record`) · A116 (`overview.get`) · A121 (เปิดใช้งานสินค้าคืน) · A229 (ลงบัญชีเงินเดือน) · A272 (แม่แบบพิมพ์ต่อชนิดเอกสาร)
- การส่งออก CSV ผ่าน REST (A025 A174 A192): ไม่ได้ตรวจทีละ op ว่าประกาศ `csv` ไหม
- ป้ายปุ่มบางแถวมาจากคอมเมนต์/ชื่อ op ไม่ใช่ข้อความบนจอ (แถวที่ไฟล์ UI ไม่มีข้อความไทยใกล้จุดเรียก เช่น ตั้งค่าเอกสาร · สิทธิ์ · การเชื่อมต่อ · เช็ค "เรียกเก็บได้")

**ยังไม่ได้ตรวจ**
- การกระทำที่เป็น client ล้วน (กรอง เรียง พับ สลับมุมมอง) ไม่ได้นับแยกทุกปุ่ม
- ปุ่มที่ render ตามเงื่อนไขสถานะเอกสารใน `C/DocDetailPage.tsx` (1,560 บรรทัด) ไล่จากรายการ label ไม่ได้อ่านทุกสาขา — อาจมีปุ่มย่อยตกหล่น
- `C/DocSettingsPanel.tsx` · `C/PolicyPanel.tsx` · `C/ConnectionsPanel.tsx` อ่านเฉพาะป้ายปุ่มและจุดเรียก ไม่ได้ไล่ทุกช่องของฟอร์ม
- 27 server action ที่ไม่พบผู้เรียกใน UI (เช่น `recordPaymentAction` · `sendPaymentReminderAction` · `pinFinanceAccountsAction` · `runRemindersNowAction`) — น่าจะเป็นของเก่าที่ถูกแทน ไม่ได้ยืนยันว่าตายจริง
- เนื้อหา `docs/modules/12-account.md` (1,210 บรรทัด) และ `docs/api/ACCOUNT-API.md` ไม่ได้อ่านเทียบทั้งเล่ม — ใช้โค้ดเป็นหลัก
- ไม่ได้รันอะไรเลย จึงไม่ได้ยืนยันพฤติกรรมจริงของ MCP/REST (อ่านจากโค้ดและคอมเมนต์เท่านั้น)
