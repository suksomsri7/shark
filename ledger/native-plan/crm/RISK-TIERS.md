# ชั้นความเสี่ยงของคำสั่ง CRM (ใบ C2a ข้อ ค · 25 ธ.ค. 2569)

เกณฑ์: CONTRACT ข้อ 3 + `RISK-TIERS-HOWTO.md` ของฐาน (ข้อแรกที่ตรงชนะ · ไม่แน่ใจ = ชั้นสูงกว่า) · **เอกสารเท่านั้น** — โค้ด `risk-tiers.ts` ของ CRM ยังอยู่บนสาขาฐาน
`undo` = คำสั่งย้อนคู่ในทะเบียนเดียวกัน (ชื่อตัวเอง = ส่งค่าเดิมกลับ) · `byState` ต้องให้ฐานเขียนตัวตรวจ

| ชั้น | จำนวน |
|---|---|
| 1 | 61 |
| 2 | 17 |
| 3 | 33 |
| 4 | 30 |
| รวม | 141 |

## ลูกค้า

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `contacts.list` | 1 | อ่าน | — | — |
| `contacts.search` | 1 | อ่าน | — | — |
| `contacts.brief` | 1 | อ่าน | — | — |
| `contacts.byParty` | 1 | อ่าน | — | — |
| `contacts.get` | 1 | อ่าน | — | — |
| `search` | 1 | อ่าน | — | — |
| `ping` | 1 | อ่าน | — | — |
| `scoring.explain` | 1 | อ่าน | — | — |
| `contacts.duplicates.list` | 1 | อ่าน · คู่ที่คนเรียกเห็นเท่านั้น | — | — |
| `contacts.create` | 2 | รายชื่อใหม่ เก็บถาวรได้ | `contacts.archive` | — |
| `contacts.update` | 2 | ส่งค่าเดิมกลับได้ | `contacts.update` | `byInput` moveOpenDeals = true → 3 (ย้ายดีลที่เปิดทั้งหมด ไม่มีคำสั่งเดียวที่ย้อน) |
| `contacts.setTags` | 2 | สลับ add/remove กลับ | `contacts.setTags` | — |
| `contacts.setLeadStatus` | 2 | ตั้งค่าเดิมกลับ | `contacts.setLeadStatus` | — |
| `contacts.assign` | 3 | เปลี่ยนว่าใครเห็นลูกค้าคนนี้ · คนโอนอาจมองไม่เห็นแล้วจึงโอนกลับเองไม่ได้ · แจ้งเตือนผู้รับ | — | — |
| `contacts.setOptOut` | 3 | ความยินยอม · ถอนฝั่งสมาชิกด้วยและไม่คืนให้เมื่อย้อน | — | `byInput` optOut = false → 4 (กลับไปส่งข่าวสารหาคนที่เคยขอไม่รับ) |
| `contacts.setTrackingOptOut` | 3 | ความยินยอมเรื่องการติดตาม | — | `byInput` optOut = false → 4 |
| `contacts.consents.set` | 4 | ความยินยอม PDPA รายช่องทาง เป็นหลักฐานที่เพิ่มแถวอย่างเดียว · ใช้ตัดสินว่าส่งหาลูกค้าได้ไหม | — | — |
| `contacts.convert` | 4 | ย้อนไม่ได้ (แปลงแล้วแปลงซ้ำไม่ได้) · อาจสร้างสมาชิก บริษัท ดีล พร้อมกัน | — | — |
| `contacts.archive` | 3 | ชนิด danger = ต่ำสุด 3 · กู้คืนได้แล้ว | `contacts.restore` | — |
| `contacts.restore` | 3 | ชนิด danger | `contacts.archive` | — |
| `contacts.merge` | 4 | รวมแล้วแยกไม่ได้ | — | — |
| `contacts.import.start` | 4 | นำเข้าทั้งชุด ย้อนไม่ได้ · ข้อมูลส่วนบุคคล | — | — |
| `contacts.export` | 4 | ส่งออกข้อมูลส่วนบุคคล | — | — |

## บริษัท

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `companies.list` | 1 | อ่าน | — | — |
| `companies.get` | 1 | อ่าน | — | — |
| `companies.duplicates.list` | 1 | อ่าน | — | — |
| `companies.create` | 2 | เก็บถาวรได้ | `companies.archive` | — |
| `companies.update` | 2 | ส่งค่าเดิมกลับ | `companies.update` | `byInput` taxId ส่งมา → 3 (ชื่อ/เลขภาษีบนเอกสารบัญชีใบถัดไป) |
| `companies.setOwner` | 3 | เปลี่ยนว่าใครเห็นบริษัท · คนโอนอาจโอนกลับเองไม่ได้ | — | — |
| `companies.setParent` | 2 | ตั้งค่าเดิมกลับ | `companies.setParent` | — |
| `companies.contacts.add` | 3 | คนเดิมที่เคยออก: สิทธิ์พอร์ทัลรอบเก่าถูกถอน · มีผลกับบริษัทหลักของลูกค้า | — | — |
| `companies.contacts.remove` | 4 | ถอนสิทธิ์พอร์ทัลและปิดการเข้าสู่ระบบของคนนั้นทันที เพิ่มกลับแล้วไม่ฟื้น | — | — |
| `companies.archive` | 3 | ชนิด danger = ต่ำสุด 3 · กู้คืนได้แล้ว | `companies.restore` | — |
| `companies.restore` | 3 | ชนิด danger | `companies.archive` | — |
| `companies.merge` | 4 | รวมแล้วแยกไม่ได้ | — | — |

## ดีล

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `deals.list` | 1 | อ่าน | — | — |
| `deals.board` | 1 | อ่าน | — | — |
| `deals.get` | 1 | อ่าน | — | — |
| `deals.stale.list` | 1 | อ่าน | — | — |
| `deals.atRisk.list` | 1 | อ่าน | — | — |
| `deals.forecast` | 1 | อ่าน | — | — |
| `pipelines.list` | 1 | อ่าน | — | — |
| `deals.lostReasons.list` | 1 | อ่าน | — | — |
| `deals.stageFields.list` | 1 | อ่าน | — | — |
| `deals.owners.list` | 1 | อ่าน | — | — |
| `deals.create` | 3 | ย้อนได้ด้วยการลบถาวรเท่านั้น (ชั้น 4) · ปลุกกฎอัตโนมัติ | — | — |
| `deals.update` | 2 | ค่าเดิมอยู่ในบันทึก ส่งกลับได้ | `deals.update` | `byInput` valueSatang ส่งมา → 3 (ยอดที่ใช้คิดโควตาและออกเอกสาร) |
| `deals.nextStep.set` | 2 | ค่าเดิมอยู่ในบันทึก | `deals.nextStep.set` | — |
| `deals.move` | 2 | ย้ายกลับขั้นเดิมได้ | `deals.move` | `byState` ปลายทางเป็นขั้นชนะ/แพ้ → 3 (คอมมิชชัน · โควตา · สถานะลูกค้า · หยุดลำดับติดตาม) · `byState` ดีลปิดอยู่แล้ว → 3 · `byInput` requireFieldsValues ส่งมา → 3 (เขียนช่องอื่นพร้อมกัน ย้ายกลับไม่คืนค่า) |
| `deals.reopen` | 3 | ชนิด danger · ถอนคอมมิชชันของการชนะครั้งก่อน | `deals.move` | — |
| `deals.pipeline.set` | 3 | ไปขั้นแรกของสายงานใหม่ — ย้ายกลับแล้วไม่ได้ขั้นเดิม | — | — |
| `deals.reassign` | 3 | เปลี่ยนว่าใครเห็นดีล · คนโอนอาจโอนกลับเองไม่ได้ · นับเพดานโอนต่อวัน | — | — |
| `deals.lines.set` | 3 | เงิน — แทนรายการทั้งชุด | — | — |
| `deals.quote` | 3 | ออกใบเสนอราคาในสมุดบัญชี | — | — |
| `deals.invoice` | 3 | ออกใบแจ้งหนี้ในสมุดบัญชี (เอกสารภาษี) | — | — |
| `deals.delete` | 4 | ลบถาวร | — | — |
| `pipelines.create` | 3 | ยังไม่มีคำสั่งเก็บสายงานในทะเบียน | — | — |
| `pipelines.update` | 2 | ส่งค่าเดิมกลับ | `pipelines.update` | `byInput` stageOnQuoteAcceptedId / stageOnQuoteRejectedId ส่งมา → 4 (กฎย้ายดีลอัตโนมัติเมื่อลูกค้าตอบใบเสนอราคา) |
| `stages.add` | 3 | ยังไม่มีคำสั่งลบขั้นในทะเบียน | — | — |
| `stages.update` | 2 | ส่งค่าเดิมกลับ | `stages.update` | `byInput` kind / probability ส่งมา → 3 (ความหมายชนะ/แพ้และยอดพยากรณ์ของทุกดีลในขั้น) |
| `stages.reorder` | 2 | ส่งลำดับเดิมกลับ | `stages.reorder` | — |

## งานและกิจกรรม

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `activities.list` | 1 | อ่าน | — | — |
| `activities.due.list` | 1 | อ่าน | — | — |
| `activities.get` | 1 | อ่าน | — | — |
| `calendar.list` | 1 | อ่าน | — | — |
| `activities.calls.prompt` | 1 | อ่าน | — | — |
| `activities.log` | 3 | ลงไทม์ไลน์และประวัติสมาชิก · ลบแถวแล้วของที่ส่งต่อไม่ถอย · อาจแจ้งเตือนคนที่ถูกกล่าวถึง | — | — |
| `activities.calls.log` | 3 | เหมือน activities.log | — | — |
| `activities.update` | 2 | ปักหมุด/เลิกปักหมุดสลับกลับได้ | `activities.update` | `byInput` title / body / outcome / mentions ส่งมา → 3 (ระบบไม่เก็บข้อความเดิม · กล่าวถึงคนใหม่ = แจ้งเตือน) |
| `activities.complete` | 3 | ไม่มีคำสั่งย้อน และปลุกระบบอื่น | — | — |
| `activities.reschedule` | 2 | ส่งเวลาเดิมกลับ | `activities.reschedule` | — |
| `activities.delete` | 4 | ลบถาวร | — | — |
| `activities.taskCard.open` | 3 | สร้างการ์ดในบอร์ดงานอีกระบบ ไม่มีคำสั่งย้อนใน CRM | — | — |

## อีเมล · ลำดับติดตาม

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `emails.threads.list` | 1 | อ่าน ไม่เขียนอะไร | — | — |
| `emails.thread.get` | 1 | อ่าน ไม่เขียนอะไร | — | — |
| `emails.templates.list` | 1 | อ่าน ไม่เขียนอะไร | — | — |
| `emails.draft` | 1 | อ่าน ไม่เขียนอะไร | — | — |
| `emails.userSettings.get` | 1 | อ่าน ไม่เขียนอะไร | — | — |
| `emails.routing.get` | 1 | อ่าน (ไม่คืนกุญแจกล่องรับ) | — | — |
| `sequences.list` | 1 | อ่าน ไม่เขียนอะไร | — | — |
| `sequences.get` | 1 | อ่าน ไม่เขียนอะไร | — | — |
| `sequences.stats` | 1 | อ่าน ไม่เขียนอะไร | — | — |
| `emails.send` | 3 | ส่งถึงลูกค้า | — | — |
| `emails.schedule` | 3 | ส่งถึงลูกค้า | — | — |
| `sequences.enroll` | 3 | ส่งถึงลูกค้า | — | — |
| `emails.sendBulk` | 4 | ส่งถึงลูกค้าหลายคน เรียกคืนไม่ได้ | — | — |
| `sequences.bulkEnroll` | 4 | ส่งถึงลูกค้าหลายคน เรียกคืนไม่ได้ | — | — |
| `emails.userSettings.set` | 3 | ชื่อ/ที่อยู่ผู้ส่งที่ลูกค้าเห็น | — | — |
| `emails.routing.set` | 4 | ที่อยู่ส่ง/รับของทั้งร้าน | — | — |
| `emails.inbound.rotate` | 4 | ที่อยู่ลับของกล่องรับ — ของเดิมใช้ไม่ได้ทันที | — | — |
| `emails.templates.upsert` | 3 | ข้อความที่ลำดับติดตามส่งจริง · ไม่เก็บฉบับเดิม | — | — |
| `emails.templates.delete` | 4 | ลบ | — | — |
| `sequences.create` | 4 | กฎส่งข้อความอัตโนมัติ | — | — |
| `sequences.stop` | 3 | หยุดแล้วเริ่มต่อจากเดิมไม่ได้ | — | — |

## กฎ · คะแนน · ลิงก์ · แจ้งเตือน

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `assignment.rules.list` | 1 | อ่าน/ทดลอง ไม่เขียนอะไร | — | — |
| `assignment.simulate` | 1 | อ่าน/ทดลอง ไม่เขียนอะไร | — | — |
| `scoring.rules.list` | 1 | อ่าน/ทดลอง ไม่เขียนอะไร | — | — |
| `tracking.links.list` | 1 | อ่าน/ทดลอง ไม่เขียนอะไร | — | — |
| `tracking.links.stats` | 1 | อ่าน/ทดลอง ไม่เขียนอะไร | — | — |
| `notifications.prefs.get` | 1 | อ่าน/ทดลอง ไม่เขียนอะไร | — | — |
| `automation.dryRun` | 1 | อ่าน/ทดลอง ไม่เขียนอะไร | — | — |
| `automation.rules.list` | 1 | อ่าน · ที่อยู่เว็บฮุคถูกปิดบังให้ผู้ช่วยแล้ว | — | — |
| `assignment.rules.create` | 4 | กฎอัตโนมัติ | — | — |
| `scoring.rules.create` | 4 | กฎอัตโนมัติ | — | — |
| `scoring.recompute` | 4 | คิดคะแนนใหม่ทั้งร้านได้ | — | — |
| `tracking.links.create` | 3 | ลิงก์สาธารณะ ไม่มีคำสั่งลบในทะเบียน | — | — |
| `notifications.prefs.set` | 2 | ของตัวเอง ตั้งกลับได้ | `notifications.prefs.set` | — |

## ข้อมูลกำหนดเอง

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `objects.list` | 1 | อ่าน | — | — |
| `objects.schema.get` | 1 | อ่าน | — | — |
| `records.list` | 1 | อ่าน | — | — |
| `records.get` | 1 | อ่าน | — | — |
| `records.create` | 3 | เก็บถาวรได้แต่ยังไม่มีคำสั่งกู้คืน (การเก็บเป็นชั้น 4) | — | — |
| `records.update` | 2 | ส่งค่าเดิมกลับ | `records.update` | — |
| `records.archive` | 4 | ไม่มีคำสั่งกู้คืนในทะเบียน | — | — |
| `records.export` | 4 | ส่งออกข้อมูล | — | — |

## รายงาน · โควตา · คอมมิชชัน

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `reports.get` | 1 | อ่าน | — | — |
| `quotas.progress` | 1 | อ่าน | — | — |
| `quotas.list` | 1 | อ่าน | — | — |
| `quotas.board` | 1 | อ่าน | — | — |
| `commissions.mine` | 1 | อ่าน | — | — |
| `commissions.list` | 1 | อ่าน | — | — |
| `commissions.pending` | 1 | อ่าน | — | — |
| `reports.export.start` | 4 | ส่งออกข้อมูลเป็นไฟล์ | — | — |
| `reports.export.get` | 4 | อ่านที่คืนไฟล์ส่งออก | — | — |
| `quotas.set` | 3 | เป้ายอดขายที่ใช้คิดผลตอบแทน | — | — |
| `commissions.approve` | 3 | เงินของพนักงาน | — | — |
| `commissions.reject` | 3 | เงินของพนักงาน · ชนิด danger | — | — |

## สิทธิ์ · ตั้งค่า · พอร์ทัล · การเชื่อมต่อ

| op | ชั้น | เหตุผล | undo | ยกชั้นเมื่อ |
|---|---|---|---|---|
| `teams.list` | 1 | อ่าน | — | — |
| `teams.get` | 1 | อ่าน | — | — |
| `settings.get` | 1 | อ่าน | — | — |
| `integrations.status` | 1 | อ่าน | — | — |
| `integrations.targets.get` | 1 | อ่าน | — | — |
| `portal.access.list` | 1 | อ่าน | — | — |
| `teams.create` | 4 | ทีมกำหนดว่าใครเห็นข้อมูลของใคร | — | — |
| `teams.update` | 4 | ทีมกำหนดว่าใครเห็นข้อมูลของใคร | — | — |
| `teams.members.set` | 4 | ทีมกำหนดว่าใครเห็นข้อมูลของใคร | — | — |
| `teams.archive` | 4 | ทีมกำหนดว่าใครเห็นข้อมูลของใคร | — | — |
| `settings.set` | 4 | เปิด/ปิดการรับลูกค้าใหม่จากแชทและสะพานระหว่างระบบทั้งร้าน | — | — |
| `integrations.targets.set` | 4 | เปลี่ยนสมุดบัญชี/ระบบสมาชิกปลายทางของทั้ง CRM | — | — |
| `portal.invite` | 4 | ให้สิทธิ์เข้าระบบแก่คนนอก + ส่งถึงลูกค้า | — | — |
| `portal.revoke` | 4 | ถอนสิทธิ์เข้าระบบ | — | — |

## เทียบกับ `risk-tiers.ts` ของฐาน (8 แถว) — แถวที่เห็นต่าง

| op | ฐาน | ใบนี้ | เหตุ |
|---|---|---|---|
| `contacts.archive` | 4 (ไม่มีคำสั่งกู้คืน) | 3 + undo `contacts.restore` | C2a เพิ่ม `contacts.restore` แล้ว · เหลือ 3 เพราะเป็นชนิด danger |

อีก 7 แถว (`ping` `contacts.list` `contacts.get` `contacts.create` `contacts.update` `contacts.setTags` `automation.rules.list`) ตรงกัน

## คำถามถึงผู้คุม/ฐาน

1. ขั้นของดีลปลุกกฎอัตโนมัติที่ร้านตั้งเองได้ (รวมกฎที่ส่งหาลูกค้า) — `deals.move` ธรรมดาควรเป็น 3 เมื่อสายงานนั้นมีกฎที่เปิดอยู่ไหม (`byState` อีกตัว) · ตอนนี้ให้ 2 ตามตัวอย่างในใบงาน
2. `contacts.create` ฐานให้ 2 แต่ก็ปลุกกฎ/คะแนน/แจกลูกค้าใหม่เหมือน `deals.create` ที่ใบนี้ให้ 3 — ควรใช้หลักเดียวกัน (ต่างกันตรงที่ลูกค้าเก็บถาวรได้ ดีลลบได้อย่างเดียว)
3. `deals.quote` / `deals.invoice` กดซ้ำได้ใบเดิม แต่ยกเลิกเอกสารต้องทำในระบบบัญชี ⇒ ไม่มี undo ในทะเบียน CRM
4. อ่านที่มีข้อมูลส่วนบุคคลจำนวนมาก (`contacts.list` หน้าละ 100) นับเป็นชั้น 1 ตามฐาน
