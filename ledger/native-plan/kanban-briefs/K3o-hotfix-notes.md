# K3o — ปิดช่องค้นชื่อผู้ติดต่อทั้งร้านด้วยสิทธิ์บอร์ดงานอย่างเดียว
- สาขา hotfix/kanban-contact-search-gate (ตั้งจาก origin/main ec5e3fba3 · ยังไม่ push)
- แก้: src/lib/modules/kanban/links.ts `searchPartiesForLink` ตรวจ LINK_TYPES.PARTY.canView(ผู้เรียก, null) ก่อนค้น · actions.ts ไม่ต้องแก้ (จับข้อผิดพลาดเป็น {ok:false,message} อยู่แล้ว)
- ข้อสอบ scripts/qc-kanban-party-search-gate.mts: ก่อนแก้ 13/25 (แดง 12) · หลังแก้ 25/25 · qc-crm-c1.6 79/79 · ตรวจชนิดผ่าน 0 error (VPS)
- node_modules = ลิงก์ไป shark-native-base (แบบเดียวกับ shark-native-hotfix-g1) · log: red.log green.log crm-c1.6.log typecheck.log
## ข้อค้าง (ของเดิม ไม่ได้แก้)
1. ประวัติการ์ด/บอร์ด: data.label ดิบของ LINK_ADDED/LINK_REMOVED มีชื่อผู้ติดต่อ (ป๊อปอัปส่งชื่อเป็น label) → activity.ts ส่งออกให้ทุกคนที่เห็นบอร์ด (เว็บ/REST/ประตูแอป) แม้ข้อความบนจอไม่แสดง
2. แถวลิงก์ที่ไม่มีสิทธิ์ยังคืน linkId → เปิด /app/party/{id} ด้วยสิทธิ์ kanban.* เห็นชื่อ (หน้านั้นตั้งใจไว้ตามมติ D23 แต่ขัดกับด่าน PARTY)
3. addLink ไม่ตรวจ canView ตอนผูก (ต้องรู้ id · ชื่อไม่ออกทางผลลัพธ์)
4. ป๊อปอัปไม่แสดง message เมื่อค้นล้ม → ขึ้น "ไม่พบผู้ติดต่อชื่อนี้ในร้าน"
5. คนที่มีสิทธิ์ครบยังค้นได้ทั้งร้าน ไม่กรองตามขอบเขตการมองเห็นของ CRM (OWN/TEAM)
