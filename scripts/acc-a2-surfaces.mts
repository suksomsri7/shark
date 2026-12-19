// acc-a2-surfaces.mts — audit 1214 A2 ข้อ 1: ทางเข้าผู้ติดต่อ/สินค้า × ข้อกำหนดสิทธิ์ "เดิม/ใหม่" (ใช้ร่วม: ภาพก่อน/หลังของฐาน QC + ข้อสอบ migration CV5)
type Req = readonly string[]; // ผ่านเมื่อมีคีย์ใดคีย์หนึ่ง
const CREATE_ANY = ["account.doc.create", "account.expense.create"] as const;
/** ทางเข้า → [ข้อกำหนดเดิม, ข้อกำหนดใหม่] */
export const SURFACES: Record<string, [Req, Req]> = {
  "page.contacts(list/profile/overview)": [["account.contact.manage"], ["account.contact.view"]],
  "page.contacts.merge": [["account.contact.merge"], ["account.contact.merge"]],
  "page.products": [["account.product.manage"], ["account.product.view"]],
  "page.stock(units/goods-issue/cost-adjustment)": [["account.product.manage"], ["account.product.manage"]],
  "action.contact.profile-tabs": [["account.contact.manage"], ["account.contact.view"]],
  "action.contact.write(save/archive/groups/link/dbd/bank/opt-out)": [["account.contact.manage"], ["account.contact.manage"]],
  "action.contact.merge": [["account.contact.merge"], ["account.contact.merge"]],
  "action.product.write(save/archive/units/categories/opening/stock)": [["account.product.manage"], ["account.product.manage"]],
  "editor.picker.contact": [[...CREATE_ANY], ["account.contact.view", ...CREATE_ANY]],
  "editor.picker.product": [[...CREATE_ANY], ["account.product.view", ...CREATE_ANY]],
  "editor.inline-create.contact": [["account.contact.manage"], ["account.contact.manage"]],
  "rest.contacts.list": [["account.doc.view"], ["account.contact.view", ...CREATE_ANY]],
  "rest.contacts.get/documents/groups": [["account.doc.view"], ["account.contact.view"]],
  "rest.contacts.link-suggestions/lookup-tax-id": [["account.contact.manage"], ["account.contact.manage"]],
  "rest.contacts.write": [["account.contact.manage"], ["account.contact.manage"]],
  "rest.contacts.merge(+candidates)": [["account.contact.merge"], ["account.contact.merge"]],
  "rest.products.list/units/categories/warehouses": [["account.doc.view"], ["account.product.view", ...CREATE_ANY]],
  "rest.products.get/movements/bundle/opening-lots": [["account.doc.view"], ["account.product.view"]],
  "rest.products.write": [["account.product.manage"], ["account.product.manage"]],
};
