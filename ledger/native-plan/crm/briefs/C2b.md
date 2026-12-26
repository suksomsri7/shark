# ใบงาน C2b — คำสั่งชุดสองของ CRM (ที่จอแอปและ MCP ใช้)

สถานะ: **ร่างใบงาน · ยังไม่เปิดผู้สร้าง** (รอเจ้าของสั่งในห้อง CRM) · ผู้สร้าง = `native-opus56` · ผู้ตรวจอิสระ = `native-opus56` คนละตัว

## ฐานของสาขา
`wip/native-crm-c2b` — **แตกจาก `origin/wip/hideai-crm-integrate` ที่ commit ซึ่งฐานแจ้งว่าใช้ได้** (ฐานตอบ 26 ธ.ค.: = main `759a73226` + จอดีล + C4 + ข้อแก้ความปลอดภัยของฐาน + จุดชน 6 จุดกับซ่อน AI ที่แก้แล้ว · รอรหัส commit หลังผ่านผู้ตรวจของฐาน) · **ห้าม CRM รวม origin/main เอง** (จะแก้ 6 จุดซ้ำ) · C5 แตกจากจุดเดียวกัน
- **สัญญาซ่อน AI ที่ต้องเดินตาม:** `summarize` ใน `crm/api/tools.ts` คืนรูป `{ text, publicHead }` — ชื่อแถวที่ผู้เรียกมองไม่เห็นห้ามถึง AI ภายนอก · เครื่องมือเขียนตัวใหม่ของ C2b ต้องเดินทางเดียวกัน (ฐานจะแนบสรุปสัญญาพร้อมรหัส commit)
- `qc-crm-c3.8` / `c3.4` แดง = ของเดิมบน main (ฐานพิสูจน์แล้ว ดูกล่องจดหมาย)

## เขต
แก้ได้: `src/lib/modules/crm/api/**` (op · `app-access.ts` · `app-view.ts` · `assistant-coverage.ts` · `risk-tiers.ts` ถ้ามีบนฐาน) · บริการ CRM `src/lib/modules/crm/*.ts` **แบบเพิ่ม/จัดโครงเท่านั้น ผลของเว็บ/REST เดิมต้องเท่าเดิม** · `scripts/qc-crm-native-c2b.mts` (ใหม่) · เอกสาร `ledger/native-plan/crm/**` · ไฟล์สร้างอัตโนมัติ `docs/api/CRM-API.md` `ledger/wo-notes/CRM-AI-coverage.md`
ห้าม: ไฟล์กลาง (`src/lib/api/**` `src/lib/mcp/**` `src/lib/ai/tools.ts` `skills.ts` `src/lib/core/**` `prisma/schema` `package.json` ไฟล์ภาษากลาง `src/lib/systems.ts`) · หน้าเว็บ · โมดูลอื่น (บัญชี/สมาชิก) · จอแอป · migration (ถ้าข้อใดต้องมี ⇒ หยุดข้อนั้นแล้วรายงาน)

## งาน (เรียงตามที่จอรออยู่)
ทุกข้อ: ทำที่ทะเบียนคำสั่ง (`defineCrmOp`) ⇒ ได้ทั้ง REST · ประตูแอป · เครื่องมือ MCP · ระบุชั้นความเสี่ยง 1–4 ใน `RISK-TIERS.md` · แถว `app-access.ts` ที่ `open` ต้องมีหลักฐาน `web:` · ข้อมูลส่วนบุคคลผ่านตัวปิดใน `app-view.ts` เหมือน C2a (คนไม่มีสิทธิ์เห็นเบอร์/อีเมล ต้องไม่ได้ค่าจริงทุกเส้นใหม่)

1. **ธงสิทธิ์ในคำตอบ (`viewerCan`)** — คำนวณจากตัวตัดสินสิทธิ์ตัวเดียวกับที่คำสั่งเขียนใช้ (ห้ามเขียนกฎซ้ำ) · ต้องตรงกับผลจริง: ธง `true` ⇒ คำสั่งนั้นไม่ตอบ 403 ด้วยเหตุสิทธิ์ · `false` ⇒ ตอบ 403
   - `deals.board`: `{ move, create, seesOthers }` · `deals.get`: `{ move, completeTask, note, edit, reopen }`
   - `contacts.get`: `{ update, setLeadStatus, setConsents, archive, restore, setOwner }` · `companies.get`: `{ update, archive, restore, setOwner, setParent }`
   - `contacts.list` / `companies.list`: `seesOthers` · `activities.list`: `{ complete, create }` · `activities.calls.prompt`: `canUpdateContact`
2. `contacts.setLeadStatus` รับ `expected` (ค่าเดิมที่คาดไว้ · ไม่ตรง ⇒ 409 พร้อมค่าปัจจุบัน) — ไม่ส่ง = พฤติกรรมเดิม
3. `companies.list`: จำนวนคนในบริษัท + ยอดดีลเปิดอยู่ **ที่คนเปิดเห็น** · `companies.get.kpis.openValueSatang` · `companies.get.contacts[]` เบอร์ที่คนเปิดมีสิทธิ์เห็น
4. `activities.list`: `contactPhone` ที่คนเปิดมีสิทธิ์เห็น · `deals.get`: เบอร์ผู้ติดต่อหลักแบบเดียวกัน
5. รายการที่เก็บเข้าคลัง: `contacts.list`/`companies.list` `includeArchived`/`archivedOnly` ทางแอป (ตรวจว่าใครเห็นได้เท่าเว็บ)
6. `companies.create`: `force` + `candidates` ส่งชื่อ (เท่าที่คนเปิดเห็น) · แก้ `summary` ให้ตรงโค้ด
7. ความยินยอม: `contacts.get.consent` ส่งแถว MARKETING ล่าสุด (มี/ไม่มี · ที่มา · เวลา) + เวลาที่กดของแต่ละช่องทาง · `contacts.consents.set` รับ `expected` (กันคำขอค้างในเครือข่ายมาทับคำสั่งใหม่กว่า)
8. `deals.board`: ยอดรวมดีลเปิดทั้งสาย · ยอดชนะเดือนนี้ · `DealCard`: `closedAt` · งานนัดถัดไป · โหลดต่อของขั้นที่เกิน 60 ใบ (`deals.list?stage=` ทางแอป)
9. ที่มาของดีล/ลูกค้าจากแอป: ตรวจว่า C2a-R1 ปิดแล้วทุกเส้น (ถ้าปิดแล้ว = จดว่าตรวจแล้ว)
10. **ยังไม่ทำในใบนี้ (ต้องมติเจ้าของ/ของกลาง):** ลบข้อมูลส่วนบุคคล (ชั้น 4) · ไฟล์แนบ (ต้องของกลางเรื่องที่เก็บไฟล์) — สำรวจแล้วเขียนข้อเสนอสั้นใน notes เท่านั้น

## ข้อสอบ + ด่าน
- `scripts/qc-crm-native-c2b.mts` รันผ่าน `bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c2b` บนฐาน QC เท่านั้น: ทุกธงสิทธิ์เทียบกับผลของคำสั่งจริง (เจ้าของ · ผู้จัดการ · พนักงานมี/ไม่มีสิทธิ์ · คนนอกทีม) · ตัวปิดข้อมูลส่วนบุคคลของช่องใหม่ทุกช่อง · `expected` ไม่ตรง = 409 ไม่เขียน · ยอด/จำนวนตาม "ที่คนเปิดเห็น" ไม่รั่วของทีมอื่น
- ชุดเดิมต้องเท่าเดิม: `qc-crm-native-c2a` 73/73 · `qc-crm-c1.10` · `qc-crm-c2.11` · `qc-crm-ai-coverage` · `qc-app-gateway` · ตรวจชนิด · fitness
- ฐาน QC ใช้ร่วม: สร้างข้อมูลของตัวเอง (ชื่อขึ้นต้น "C2bทดสอบ") ลบเฉพาะของตัวเอง · ห้ามรัน seed ทับร้านของ session อื่น

## ส่งมอบ
commit บน `wip/native-crm-c2b` (ไม่ push) · `briefs/C2b-notes.md`: สัญญาของช่อง/คำสั่งใหม่สำหรับผู้เขียนจอ · ตารางหลักฐาน `web:` · ชั้นความเสี่ยง · เครื่องมือ MCP ที่ยังรอฐานลงทะเบียน · สิ่งที่ไม่ได้ตรวจ

## ข้อห้ามประจำ
ห้าม push/build แอป/OTA/แตะฐานจริง/คีย์ · ห้าม cat/grep ค่าในไฟล์ env · งานหนักผ่าน `studio-run.sh` เท่านั้น (รหัสออก 75 = ไม่ได้รัน) · ห้าม `rm` ที่พาธมีตัวแปร และ `rm` ใน `bash -c` · ห้ามหยุด unit `iso-*` แบบ wildcard · `git add` ระบุไฟล์ · ห้าม bare `git stash` · ไม่เขียนชื่อรุ่นโมเดลใน commit/โค้ด · ไม่ใช้คำว่า Shark ในข้อความใหม่ · ไม่สร้างเครื่องมือที่ "คิดแทน"

## เพิ่ม 26 ธ.ค. (ค่ำ) — จุดเริ่ม + สัญญาจากฐาน + คำขอจากจอชุดสาม
- **จุดเริ่มยืนยันแล้ว:** `origin/wip/hideai-crm-integrate` `9f26e1f95` (ฐาน: ผ่านผู้ตรวจ + ด่านครบ · ยังไม่ขึ้น main) → `wip/native-crm-c2b` ที่ `/root/projects/shark-native-crm-c2`
- **ของที่ฐานแก้ในเขต CRM — ห้ามทับ ต้องเดินตาม:** `crm/api/tools.ts` `summarize(p, tenantId, systemId, viewers, targets) → { text, publicHead }` · ชื่อจากรหัสใช้ `nameFor(key, id)` + `bound` · `NAMED_TARGET_OPS` (ลำดับการ์ด: หัวจากเซิร์ฟเวอร์ → บรรทัดเป้าหมาย → ค่าที่ผู้เรียกพิมพ์ผ่าน `cardBody` → ที่เหลือ) · `CrmToolOutcome` ไม่มี `reply` ใช้ `publicHead` · `proposal-targets.ts` (`targetsOf` · `ACTIVITY_NO_TARGET_MSG`) · **เครื่องมือเขียนตัวใหม่:** เข้า `NAMED_TARGET_OPS` + `targetsOf` ถ้ามีเป้าหมายรายคน · ห้ามใส่ชื่อที่ค้นจากฐานลง `parts` (= `publicHead`) · มีข้อสอบแบบ RF.M1 / S8.10 / S8.12–S8.15 ใน `scripts/qc-crm-ai-coverage.mts` (60/60 ที่จุดเริ่ม ต้องคงเขียว)
- **ข้อสอบเก่าที่อ้างปุ่มที่ลบแล้ว:** `scripts/qc-crm-c3.7.mts` S2.3 + `apps/mobile/qc/shoot-crm.mjs` ยังอ้าง `crm-scan-card-open` — แก้ข้อคาดหวังให้ตรงมติเจ้าของ (ปุ่มถูกซ่อน)
- **คำขอจากจอชุดสาม (รายละเอียด: `ledger/native-plan/crm/briefs/C5-notes.md` หัวข้อ "รอบแก้ R2" บนสาขา `wip/native-crm-c5` — อ่านด้วย `git show origin/wip/native-crm-c5:ledger/native-plan/crm/briefs/C5-notes.md`)** — เพิ่มเข้าลำดับงาน ต่อจากข้อ 1–9 เดิม:
  11. `deals.lines.set` รับ `expected` (กันทับของคนอื่น) · `deals.get` บอกคำขอโอน/ส่วนลดที่ค้าง (ถึงใคร · รอ/ไม่ผ่าน)
  12. `deals.reassign`: ยื่นคำขออนุมัติแล้วล้ม ⇒ ครั้งถัดไปคืนคำขอใบเดิม ไม่สร้างใบที่สอง
  13. `activities.list?contactId/dealId` ของที่ผู้เรียกมองไม่เห็น ⇒ 404 (ตอนนี้ 200 ว่าง) — ตรวจว่าไม่ทำเว็บ/REST เดิมเปลี่ยน (ถ้าเปลี่ยน ทำเฉพาะทางแอป)
  14. ข้อความเซิร์ฟเวอร์ที่มีคำว่า "pipeline" ในคำตอบถึงผู้ใช้ → "สายงานขาย" (เฉพาะข้อความของ op CRM)
  15. `deals.quote`/`deals.invoice` คืนใบเดิมแม้ถูกยกเลิก (`findDocByRef` ไม่ดูสถานะ) — **อยู่ในโมดูลบัญชี = นอกเขต** จดเป็นคำขอถึงฐาน/บัญชี ไม่แก้
- **งานตามหลังที่ผู้ตรวจของฐานชี้ (ของเดิมบน main ในเขต CRM · ฐานจะเสนอเจ้าของเป็นใบแยก — ไม่ทำในใบนี้):** คำสั่งรุ่นเดิมพิมพ์ค่าผู้เรียกก่อนเป้าหมายบนการ์ด · คีย์ API แยกรหัสมีจริง/ไม่มีใน 4 เครื่องมือใหม่ · บันทึกการกระทำของ 4 คำสั่งไม่มีชื่อเป้าหมาย/ช่องทางความยินยอม
- **ลำดับถ้าเวลาไม่พอ:** 1 (ธงสิทธิ์) → 2 → 4 → 3 → 5 → 7 → 11 → 12 → 13 → 6 → 8 → 14 → 9 · ส่งเป็นชุดที่จบในตัว (ชุด ก = 1,2,4,13 · ชุด ข = ที่เหลือ) รายงานสิ่งที่ยังไม่ได้ทำ
