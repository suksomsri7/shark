# C2a — บันทึกงาน (25 ธ.ค. 2569)

ใบงาน: `C2a.md` · ข้อสอบ: `scripts/qc-crm-native-c2a.mts` · แบ่ง 2 ชุด: ชุด 1 = จอดีล + ดีลรายตัว · ชุด 2 = ที่เหลือ

## สิ่งที่เปลี่ยนสำหรับผู้เขียนจอ (รอบแก้ R1)
ตารางสัญญาด้านล่างแก้ตามนี้แล้ว
1. **`companies.setOwner`** ตอบ `{ companyId, ownerUserId, visible: true }` · โอนแล้วตัวเองมองไม่เห็น = **200** `{ companyId, visible: false }` (ไม่มี `ownerUserId` · เดิม 404) ⇒ `visible: false` = บอกว่าโอนแล้ว ปิดแผง โหลดรายการใหม่ · 404 ยังแปลว่ามองไม่เห็นตั้งแต่แรก
2. **`contacts.setLeadStatus` · `contacts.assign`**: `contact` ไม่มี `lineUserId` และ `partyId` แล้ว (`contacts.list/get/create/update` ยังมี — รอฐาน · จออย่าใช้)
3. **`contacts.create`**: `ownerUserId` เป็นคนที่ใช้ CRM ไม่ได้ = **422 `validation`** (เดิมรับ) · ใช้รายชื่อจาก `deals.owners.list` · `"auto"` ยังส่งได้
4. **ค้นหา** (`contacts.search` `contacts.list?q=` `search`): คนที่ดูเบอร์/อีเมลไม่ได้ ค้นเจอจาก**ชื่อที่ตาเห็น**เท่านั้น ค้นเบอร์/อีเมล = ผลว่าง (200) ไม่ใช่ error · หน้าไม่สั้นผิดปกติอีก และ `nextCursor` เชื่อถือได้
5. **ที่มา**: ลูกค้าที่เพิ่มจากแอปโดยไม่ส่ง `sourceKind` = `CRM` ("เพิ่มใน CRM") · ดีล = `null` · จอไม่ต้องส่ง `sourceKind` เองแล้ว
6. ไม่เปลี่ยนแต่ต้องรู้: 409 `approval_required` (`deals.lines.set` `deals.reassign`) = **ยื่นคำขอไปแล้ว** ⇒ ห้ามมีปุ่ม "ลองอีกครั้ง" (รหัสใหม่ = คำขออนุมัติอีกใบ) · `contacts.consents.set` ของลูกค้าที่ผูกสมาชิก = 403 `forbidden` ถ้าไม่มีสิทธิ์แก้ความยินยอมของสมาชิก · `deals.quote` ปิดปุ่มระหว่างรอ (ยิงพร้อมกันคนละรหัสได้หลายใบ)
7. ตัวเลขบริษัท: หน้ารายบริษัทใช้ `kpis` (นับเฉพาะดีลที่คนเปิดเห็น) อย่าใช้ `company.openDealCount/wonValueSatang/outstandingSatang` (ยอดทั้งระบบ)

### เพิ่มในรอบแก้ R2
8. **`deals.quote` มี 422 ใหม่** (`validation` · "ดีลนี้ออกใบแจ้งหนี้แล้ว ออกใบเสนอราคาเพิ่มไม่ได้"): ดีลมีใบแจ้งหนี้ที่ยังไม่ยกเลิก แต่ไม่มีใบเสนอราคา · ไม่มีอะไรถูกเขียน · หลังยกเลิกใบแจ้งหนี้แล้วออกใบเสนอราคาได้ แต่ต้องใช้รหัสกันกดซ้ำใหม่ (422 ถูกจำกับรหัสเดิม) · จอรู้ล่วงหน้าได้จาก `deals.get` → `docs`: มี `docType: "INVOICE"` ที่ `status` ไม่ใช่ `VOIDED`/`CANCELLED` และไม่มี `docType: "QUOTATION"` = ซ่อนหรือปิดปุ่มออกใบเสนอราคา (ดูจาก `docs` อย่าดูจาก `deal.quotationDocId` — ดีลที่ปุ่มเว็บเคยทำพังอาจชี้ใบแจ้งหนี้) · ถ้ามีใบเสนอราคาอยู่แล้ว กดซ้ำยังได้ใบเดิม
9. **จอค้นลูกค้าต้องหน่วงขณะพิมพ์** (รอหยุดพิมพ์ก่อนยิง และทิ้งคำตอบของคำค้นเก่า): เพดานอ่านของ CRM 600 ครั้ง/นาทีต่อคน และการค้นชื่อของคนที่ดูเบอร์ไม่ได้หนักสุดราว 2 วินาทีต่อครั้ง (ผู้ตรวจวัดด้วยชื่อสังเคราะห์ 50,000 แถว)
10. **ทางตันของใบเสนอราคา** (WEB-BUGS #8): แก้รายการหลังออกใบเสนอราคาแล้ว `deals.invoice` ตอบ 422 ให้ "ออกใบเสนอราคาใหม่ก่อน" แต่ `deals.quote` คืนใบเดิมเสมอ ⇒ จออย่าชวนให้กดออกใบเสนอราคาซ้ำ ให้บอกว่าแก้รายการกลับให้ตรงใบเสนอราคา หรือจัดการต่อในระบบบัญชี (`deals.get` → `quotationDiffers: true` บอกล่วงหน้าได้)

## สัญญาสำหรับผู้เขียนจอ

### ใช้ร่วมกันทุกคำสั่ง
- เส้น: `/api/mobile/v1/crm<path>` · เงินเป็น **สตางค์ จำนวนเต็ม** · เวลาเป็น ISO-8601 UTC · วันที่ล้วนเป็น `YYYY-MM-DD` (วันไทย ค.ศ.)
- header: `Authorization: Bearer <session ของแอป>` · `X-Tenant-Id: <ร้าน>` · `X-Shark-System: <id ของระบบ CRM>` (บังคับ) · คำสั่งเขียนเพิ่ม `Idempotency-Key` + `Content-Type: application/json`
- สำเร็จ = 200 `{ data, requestId }` · ล้มเหลว = `{ error: { code, message_th, message_en, hint? }, requestId }` — จอแสดง `message_th` ได้ตรง ๆ
- **รหัสกันกดซ้ำ**: สร้างใหม่ต่อ "การกดหนึ่งครั้ง" ใช้ค่าเดิมเฉพาะตอนเน็ตหลุดแล้วส่งซ้ำเนื้อเดิม · แก้ค่าในฟอร์มแล้วส่งใหม่ = ค่าใหม่ (ค่าเดิม + เนื้อต่าง = 409 `idempotency_conflict`) · 422/403/404 ถูกจำไว้กับค่านั้น 24 ชม. · 409 `stage_requirements` / `confirm_required` ไม่ถูกจำ ใช้ค่าเดิมต่อได้
- `null` นับว่า "ส่งช่องนั้นมา" — ช่องที่ไม่ใช้ **อย่าส่ง** (ช่องที่ต้องมีสิทธิ์เพิ่มจะถูกปฏิเสธแม้เป็น null)
- ช่องที่ไม่รู้จัก = 422 · รายการหน้าละไม่เกิน 100 (`take`) · หน้าถัดไปส่ง `cursor` = `nextCursor` ที่ได้

| รหัส | สถานะ | จอทำอะไร |
|---|---|---|
| `unauthorized` | 401 | เข้าสู่ระบบใหม่ |
| `scope_missing` · `forbidden` | 403 | บอกว่าไม่มีสิทธิ์ (`scope_missing` = ไม่มีสิทธิ์ของปุ่มนี้ · `forbidden` = เห็นรายการแต่ทำไม่ได้) |
| `not_found` | 404 | ของหาย/มองไม่เห็นแล้ว — ปิดแผงแล้วโหลดรายการใหม่ |
| `stage_requirements` | 409 | เปิดแผ่น "ขั้นนี้ต้องมีข้อมูลก่อน" · รายชื่อช่องอยู่ใน `hint` รูป `missing: expectedCloseAt, LINES` (**ไม่มี `details`** — ดูคำขอถึงฐาน) |
| `confirm_required` | 409 | ย้ายดีลที่ปิดแล้วกลับไปขั้นเปิด ⇒ เปิดแผ่นยืนยัน + เหตุผล แล้วเรียก `deals.reopen` |
| `approval_required` | 409 | โอนข้ามทีมเกินเพดานต่อวัน หรือส่วนลดเกินเพดาน — ส่งคำขออนุมัติแล้ว ดีลยังไม่เปลี่ยน · อย่าให้กดซ้ำด้วยรหัสใหม่ (ได้คำขออีกใบ) |
| `state_conflict` · `idempotency_in_progress` · `idempotency_outcome_unknown` | 409 | โหลดข้อมูลใหม่ก่อนให้ลองอีกครั้ง |
| `crm_v2_disabled` | 409 | ระบบนี้ยังเป็น CRM รุ่นเดิม |
| `validation` | 422 | แสดง `message_th` ในฟอร์ม |
| `rate_limited` | 429 | รอตาม header `Retry-After` |

### รูปข้อมูลที่ใช้ซ้ำ
- **DealCard** (การ์ดในรายการ/กระดาน): `id title companyId companyName contactName valueSatang ownerUserId ownerName expectedCloseAt stale stalledAt score nextActivityAt nextStep kind(OPEN|WON|LOST) stageId probability tags[]` · ผู้ติดต่อที่คนเปิดมองไม่เห็น `contactName` = "ผู้ติดต่อที่มองไม่เห็น"
- **Deal** (คำตอบของคำสั่งเขียน): `id systemId title contactId companyId pipelineId stageId kind valueSatang wonValueSatang paidSatang discountBp currency expectedCloseAt closedAt ownerUserId teamId collaboratorUserIds[] forecastCategory(PIPELINE|BEST_CASE|COMMIT|OMITTED) probabilityOverride nextStep lostReasonId lostNote tags[] stageEnteredAt stalledAt reopenedCount quotationDocId invoiceDocId pendingApprovalRequestId hasPendingLines sourceKind createdAt updatedAt`
- **Stage**: `id name kind probability sortOrder staleDays requireFields[] requireLines requireQuotation color description`
- **Activity**: `id systemId type title body direction channel contactId companyId dealId customRecordId startAt endAt durationSec dueAt remindAt doneAt outcome attendees location priority(LOW|NORMAL|HIGH) pinned mentions[] ownerUserId completedById kanbanCardId source createdAt hasRecording` · ในรายการมีเพิ่ม `contactName companyName dealTitle ownerName` (มองไม่เห็น = null) และบางแถว `unverifiedFrom: true`

### อ่าน
| op | เส้น | ส่ง (query · ไม่บังคับทุกช่อง) | ได้ (`data`) |
|---|---|---|---|
| `deals.board` | `GET /deals/board` | `pipelineId` (ไม่ส่ง = สายงานหลัก) `owner` (id คน หรือ `none`) `team` `q` | `{ pipeline: { id name isDefault archivedAt stages: Stage[] }, columns: [{ stageId name kind probability count sumSatang weightedSatang cards: DealCard[] }] }` · การ์ดไม่เกิน 60 ใบต่อขั้น ใหม่สุดก่อน (`count` คือจำนวนจริง — เกิน 60 ใช้ `deals.list?stage=`) · ยอดนับเฉพาะดีลที่คนเปิดเห็น |
| `deals.list` | `GET /deals` | `take cursor pipelineId owner team stage closeFrom closeTo stale(true/false) tag q companyId contactId kind sort(-createdAt createdAt -valueSatang expectedCloseAt -stageEnteredAt title)` · `q` ค้นเฉพาะชื่อดีล | `{ items: (DealCard + pipelineId stageName forecastCategory)[], nextCursor }` |
| `deals.get` | `GET /deals/{id}` | — | `{ deal: Deal, pipeline: { id name }, stages: (Stage + current)[], lines: [{ id productId name qty unitPriceSatang discountBp vatRateBp note amountSatang priceChanged currentPriceSatang }], subtotalSatang, discountSatang, history: [{ id fromStageId fromStageName toStageId toStageName byUserId byName bySource enteredAt leftAt durationSec }], company: { id name }\|null, contact: { id name }, owner: { id name }\|null, collaborators: [{ id name }], lostReason: { id label }\|null, docs: [{ id docType docNo status grandTotal paidTotal }], timeline: [{ at kind(STAGE\|ACTIVITY\|DOC\|CREATED) title detail }], quotationDiffers, documentVoided, paidSatang, daysInStage, kanbanCards: [{ cardId cardNo title boardId boardName columnName status dueAt }] }` · **ไม่มีเบอร์ลูกค้า** (ปุ่มโทรใช้ `contacts.get` ด้วย `contact.id` · 404 = ซ่อนปุ่ม) |
| `pipelines.list` | `GET /pipelines` | `includeArchived=true` (เฉพาะคนตั้งค่าได้) | `{ items: [{ id name isDefault archivedAt stages: Stage[] openDeals }] }` |
| `deals.lostReasons.list` (ใหม่) | `GET /deals/lost-reasons` | — | `{ items: [{ id label }] }` เฉพาะที่ยังใช้อยู่ |
| `deals.stageFields.list` (ใหม่) | `GET /deals/stage-fields` | — | `{ items: [{ key label type choices: [{ value label }] fillable }] }` · `fillable: true` = ให้กรอกในแผ่นแล้วส่งใน `requireFieldsValues` · `false` (`LINES` `QUOTATION` `companyId` `valueSatang` `ownerUserId` `tags` + ช่องไฟล์/ลิงก์) = พาไปแก้ที่ดีลก่อน (`type` ของช่องระบบกลุ่มนี้ = null) |
| `deals.owners.list` (ใหม่) | `GET /deals/owners` | — | `{ items: [{ id name me }] }` เฉพาะคนที่รับเป็นผู้ดูแลได้จริง · `me: true` = ตัวเอง (ใช้ทำตัวกรอง "ของฉัน" → `owner=<id>`) · ไม่มีเบอร์/อีเมล |
| `activities.list` | `GET /activities` | `take cursor scope(mine\|team) status(pending\|today\|week\|overdue\|done) type contactId companyId dealId customRecordId from to` | `{ items: Activity[], nextCursor }` · มี `status` = เรียงตามกำหนด · ไม่มี = ใหม่สุดก่อน · พนักงานเห็นเฉพาะงานของตัวเอง หัวหน้าทีมเห็นทั้งทีม |
| `activities.due.list` | `GET /activities/due` | `take cursor status` (ไม่ส่ง = `pending`) `type scope contactId dealId` | เหมือนบน |
| `contacts.search` | `GET /contacts/search?q=` | `q` (บังคับ) `take` (≤ 20) | `{ items: [{ id name firstName lastName phone email jobTitle companyId companyName lifecycleStage leadStatus scoreBand ownerUserId ownerName tags marketingOptOut lastActivityAt createdAt }], nextCursor: null }` |

### เขียน
| op | เส้น | body | ได้ | ข้อที่จอต้องรับ |
|---|---|---|---|---|
| `deals.create` | `POST /deals` | `pipelineId* title* contactId*` `stageId` (ไม่ส่ง = ขั้นแรก) `valueSatang expectedCloseAt ownerUserId companyId forecastCategory nextStep` · มีสิทธิ์เพิ่มเท่านั้น: `lines discountBp` (รายการสินค้า) `tags fields probabilityOverride` (แก้ดีล) | `{ dealId, deal }` | ไม่ส่ง `companyId` = บริษัทหลักของลูกค้า · 404 = ลูกค้า/บริษัท/สายงานใช้ไม่ได้ · 422 = ผู้ดูแลใช้ CRM ไม่ได้ |
| `deals.update` | `PATCH /deals/{id}` | เฉพาะช่องที่แก้: `title valueSatang expectedCloseAt nextStep tags probabilityOverride fields` · `forecastCategory` (ต้องมีสิทธิ์พยากรณ์) | `{ dealId, deal }` | มีรายการสินค้าแล้วแก้ `valueSatang` ไม่ได้ (422) · ดีลที่ปิดแล้วแก้มูลค่าไม่ได้ (422) |
| `deals.move` | `PUT /deals/{id}/stage` | `stageId*` `note` · ขั้นแพ้: `lostReasonId*` `lostNote` · หลังได้ `stage_requirements`: `requireFieldsValues: { key: ค่า }` | `{ dealId, deal }` | แพ้ไม่มีเหตุผล 422 · `stage_requirements` 409 · ดีลที่ปิดแล้ว: พนักงาน 403 / ผู้จัดการ → ขั้นเปิด 409 `confirm_required` · ลากแล้วพลาด = คืนการ์ดที่เดิม + แสดง `message_th` |
| `deals.reopen` (ใหม่) | `POST /deals/{id}/reopen` | `confirm: true* reason*` (≥ 5 ตัวอักษร) `stageId` (ขั้นเปิด · ไม่ส่ง = ขั้นแรก) | `{ dealId, deal }` | เฉพาะผู้จัดการ/เจ้าของ (403) · **ใช้กับ "ย้อนกลับ" หลังย้ายเข้าชนะ/แพ้ด้วย** — พนักงานย้อนเองไม่ได้ |
| `deals.reassign` | `PUT /deals/{id}/owner` | `ownerUserId*` (null = เอาออก) | `{ dealId, deal }` | 422 = คนนั้นใช้ CRM ไม่ได้ หรืออยู่หลายทีม (ข้อความบอก) · โอนแล้วตัวเองอาจมองไม่เห็นดีล ⇒ ปิดแผงเมื่อโหลดซ้ำได้ 404 |
| `deals.nextStep.set` | `PUT /deals/{id}/next-step` | `nextStep` (≤ 300 · ว่าง/null = ล้าง) | `{ dealId, nextStep, deal }` | |
| `activities.log` | `POST /activities` | `type* title*` + อย่างน้อยหนึ่ง `dealId contactId companyId` · `body dueAt remindAt startAt endAt priority location outcome direction durationSec pinned(NOTE) mentions(NOTE) nextTask: { title dueAt type } done` | `{ activityId, activity: Activity + nextTask nextTaskId, nextTaskId }` | โน้ต = `type: "NOTE"` (บันทึกเป็นเสร็จเลย) · งาน = `type: "TASK"` + `dueAt` |
| `activities.complete` | `POST /activities/{id}/complete` | `{}` หรือ `outcome` | `{ activityId, activity }` | เสร็จอยู่แล้ว = 200 ไม่มีผลเพิ่ม · **ย้อนกลับไม่ได้** (ดูข้อ ข.2) |
| `activities.reschedule` | `PUT /activities/{id}/schedule` | `dueAt` หรือ `startAt`/`endAt` | `{ activityId, activity }` | เลื่อนได้เฉพาะเจ้าของงานหรือผู้จัดการ (403) |

ประตูไม่บอกล่วงหน้าว่าคนนี้มีสิทธิ์ปุ่มไหน — จอแสดงปุ่มแล้วรับ 403 หรือขอคำสั่งใหม่จากผู้คุม

## ชุด 2 — สัญญาสำหรับผู้เขียนจอ (กติกาส่งคำขอเหมือนชุด 1)

คำสั่งชนิด danger (⚠) ต้องส่ง `confirm: true` + `reason` (≥ 5 ตัวอักษร) — ไม่ครบ = 409 `confirm_required` / 422

### เงินของดีล
| op | เส้น | body | ได้ | ข้อที่จอต้องรับ |
|---|---|---|---|---|
| `deals.lines.set` | `PUT /deals/{id}/lines` | `lines*: [{ name* qty* unitPriceSatang* discountBp productId vatRateBp(−1 = ยกเว้นภาษี) note }]` (ส่งทั้งชุด) `discountBp` (ท้ายดีล · 100 = 1%) | `{ dealId, status: "APPLIED", deal }` | ยอดคิดที่เซิร์ฟเวอร์ · ส่งยอดรวมมา = 422 · ส่วนลดเกินเพดาน = 409 `approval_required` (ส่งขออนุมัติแล้ว รายการเดิมยังอยู่ `hasPendingLines: true`) · ดีลปิดแล้ว 422 |
| `deals.quote` | `POST /deals/{id}/quotation` | `validDays(1–365) note` | `{ dealId, documentId, created }` | กดซ้ำ = ใบเดิม `created: false` · ยังไม่เชื่อมระบบบัญชี / ดีลไม่มีมูลค่า / **มีใบแจ้งหนี้แล้วแต่ไม่มีใบเสนอราคา** = 422 |
| `deals.invoice` | `POST /deals/{id}/invoice` | `{}` | `{ dealId, documentId, created }` | ต้องมีสิทธิ์สร้างเอกสารในสมุดบัญชีด้วย (403 — เข้มกว่าปุ่มเว็บ) · รายการเปลี่ยนหลังออกใบเสนอราคา = 422 |
| `deals.delete` ⚠ | `DELETE /deals/{id}` | — | `{ dealId, deleted }` | ชนะแล้ว / มีเอกสาร / มีรายการผูก = 409 |
| `deals.pipeline.set` (ใหม่) | `PUT /deals/{id}/pipeline` | `pipelineId*` | `{ dealId, deal }` | ผู้จัดการขึ้นไป (403) · ไปขั้นแรกเสมอ · ดีลปิดแล้ว 422 |
| `deals.stale.list` | `GET /deals/stale` | query `take cursor pipelineId owner team` | เหมือน `deals.list` | |

### งาน · บันทึกสาย
| op | เส้น | ส่ง | ได้ | ข้อที่จอต้องรับ |
|---|---|---|---|---|
| `activities.calls.prompt` (ใหม่) | `GET /activities/calls/prompt` | query `contactId* dealId` | `{ contact: { id name }, deal: { id title }\|null, outcomes: string[], directions: ["OUT","IN"] }` | 404 = มองไม่เห็นลูกค้า/ดีล (ดีลที่ลูกค้าเป็นของทีมอื่น: ใช้ `activities.log` ชนิด CALL ด้วย `dealId`) |
| `activities.calls.log` (ใหม่) | `POST /activities/calls` | `direction*(IN\|OUT) outcome*` + อย่างน้อยหนึ่ง `contactId dealId companyId` · `durationSec startAt body remindAt nextTask: { title* dueAt* type }` | `{ activityId, activity, nextTaskId }` | ไม่ส่ง `startAt` = เพิ่งวางสาย (ตอนนี้ − ความยาว) · ผลสายนอกรายการ 422 · **สร้างรหัสกันกดซ้ำตอนเปิดแผ่น** ส่งซ้ำข้ามวันก็ยังแถวเดียว · ไม่รับไฟล์เสียง |
| `activities.get` | `GET /activities/{id}` | — | Activity | |
| `activities.update` | `PATCH /activities/{id}` | เฉพาะที่แก้: `title body outcome pinned mentions` | `{ activityId, activity }` | **ปักหมุด/เลิกปักหมุด = `{ pinned: true/false }`** (โน้ตเท่านั้น) · แก้ได้เฉพาะเจ้าของหรือผู้จัดการ |
| `activities.delete` ⚠ | `DELETE /activities/{id}` | — | `{ activityId, deleted }` | |
| `activities.taskCard.open` | `POST /activities/{id}/task-card` | `boardId*` (รายชื่อบอร์ดใช้ `kanban` `GET /boards` ด้วย header ระบบบอร์ดงาน) | `{ activityId, cardId, created }` | บอร์ดที่มองไม่เห็น 404 · ไม่ใช่ผู้แก้ไขบอร์ด = ปฏิเสธโดยบอร์ดงาน |

### ลูกค้า · ค้นหา
| op | เส้น | ส่ง | ได้ | ข้อที่จอต้องรับ |
|---|---|---|---|---|
| `search` | `GET /search?q=` | `q* take(≤10)` | `{ contacts: [{ id name companyName leadStatus lifecycleStage ownerName }], companies: [{ id name industry openDealCount }], deals: [{ id title stageName kind valueSatang contactName }] }` | ชนิดที่ไม่มีสิทธิ์อ่าน = [] |
| `contacts.brief` | `GET /contacts/brief?ids=a,b` | ≤ 50 id | `{ items: [{ contactId name lifecycleStage leadStatus scoreBand ownerUserId companyId companyName memberCustomerId openDealCount }] }` | ที่มองไม่เห็นหายไปเงียบ ๆ |
| `contacts.setLeadStatus` | `PUT /contacts/{id}/lead-status` | `leadStatus*(NEW CONTACTED QUALIFIED UNQUALIFIED NURTURE)` | `{ contactId, contact }` | |
| `contacts.assign` | `PUT /contacts/{id}/owner` | `userId*` (null = เอาออก) | `{ contactId, contact }` | รายชื่อจาก `deals.owners.list` · คนนอกรายชื่อ 422 |
| `contacts.setOptOut` · `contacts.setTrackingOptOut` | `PUT /contacts/{id}/opt-out` · `/tracking-opt-out` | `optOut* source: "STAFF"*` | `{ contactId, marketingOptOut }` · `{ contactId, trackingOptOut }` | **ต้องส่ง `source: "STAFF"`** ค่าอื่น/ไม่ส่ง = 422 |
| `contacts.consents.set` (ใหม่) | `PUT /contacts/{id}/consents` | `channel*(EMAIL LINE SMS …) granted*` | `{ contactId, channel, granted }` | สถานะปัจจุบันอยู่ใน `contacts.get` → `consent` · ลูกค้าที่ผูกสมาชิก: ต้องมีสิทธิ์แก้ความยินยอมของสมาชิก (403) |
| `contacts.convert` | `POST /contacts/{id}/convert` | อย่างน้อยหนึ่ง: `member: { systemId } · company: { id role } หรือ { new: { name taxId } role } · deal: { pipelineId title stageId valueSatang }` | `{ contactId customerId companyId dealId replayed reusedCompany }` | พนักงานค่าเริ่มต้นไม่มีสิทธิ์ (403) · แปลงไปแล้ว 409 · **ยังไม่มีคำสั่งอ่านรายชื่อระบบสมาชิก** |
| `contacts.restore` ⚠ (ใหม่) | `POST /contacts/{id}/restore` | — | `{ contactId, archivedAt: null }` | ผู้จัดการ (สิทธิ์ลบลูกค้า) |

### บริษัท
**Company**: `id systemId name legalName taxId branchCode industry size website emailDomain phone email lifecycleStage score ownerUserId teamId parentCompanyId note tags[] lastActivityAt openDealCount wonValueSatang outstandingSatang mergedIntoId archivedAt createdAt updatedAt`
| op | เส้น | ส่ง | ได้ | ข้อที่จอต้องรับ |
|---|---|---|---|---|
| `companies.list` | `GET /companies` | query `take cursor q owner team industry size hasOpenDeals includeArchived sort(name -name createdAt lastActivityAt openDealCount wonValueSatang และมี − นำหน้า)` | `{ items: Company[], total, nextCursor }` | |
| `companies.get` | `GET /companies/{id}` | — | `{ company, owner, team, kpis: { openDealCount wonDealCount wonValueSatang outstandingSatang lastActivityAt }, contacts: [{ contactId name role roleLabel jobTitle isPrimary channel startedAt }], deals: [{ id title stageName kind valueSatang wonValueSatang expectedCloseAt closedAt }], documents: [{ id docNo docType docLabel status statusLabel totalSatang issuedAt href }], timeline: [{ id at type title source contactId contactName dealId }], parent, subsidiaries: [{ id name }], objectTabs, accountLinked }` |(เพิ่ม C4-R1) `contacts[].channel` = ช่องทางเดียวที่ดีที่สุดตามลำดับ LINE > EMAIL > PHONE (`null` = ไม่มีเลย) — **ไม่ใช่** "มีเบอร์ไหม": คนที่เป็น `LINE`/`EMAIL` ก็มีเบอร์ได้ ⇒ แสดงปุ่มโทรเมื่อไม่เป็น `null` แล้วขอเบอร์ด้วย `contacts.get` ตอนกด · `timeline` ไม่เกิน 50 แถวล่าสุด |
| `companies.create` | `POST /companies` | `name*` `legalName taxId branchCode industry size website emailDomain phone email note ownerUserId parentCompanyId fields` | `{ companyId, created, company, duplicateOf, candidates: [{ companyId reason }] }` | (แก้ C4-R1 ตามโค้ด `companies.ts` `createCompany`) **ชื่อ/โดเมนอีเมลคล้ายกัน = เพิ่มแล้ว** `created: true` + `candidates` ไม่ว่าง ⇒ เตือนและให้เปิดดู (ไม่มีชื่อใน `candidates`) · **`created: false` = ไม่ได้เพิ่ม** เพราะเป็นรายเดียวกัน (เลขภาษีตรง) ⇒ ใช้ `duplicateOf` · `candidates` เป็น [] เสมอในกรณีนี้ · เลขภาษีชนบริษัทที่มองไม่เห็น 409 `duplicate` · ช่องที่ร้านบังคับเอง (custom) ไม่ส่ง = 422 `ช่อง "…" เป็นข้อมูลที่ต้องกรอก` |
| `companies.update` | `PATCH /companies/{id}` | เฉพาะที่แก้ | `{ companyId, company }` | |
| `companies.setOwner` · `companies.setParent` (ใหม่) | `PUT /companies/{id}/owner` · `/parent` | `userId*` · `parentCompanyId*` (null = เอาออก) | `{ companyId, ownerUserId, visible: true }` หรือ `{ companyId, visible: false }` (โอนแล้วตัวเองมองไม่เห็น) · `{ companyId, parentCompanyId }` | ใช้ไม่ได้/วนกลับ = 422 |
| `companies.contacts.add` · `.remove` | `POST /companies/{id}/contacts` · `DELETE /companies/{id}/contacts/{contactId}` | `contactId* role(DECISION_MAKER INFLUENCER COORDINATOR BILLING TECHNICAL END_USER OTHER) jobTitle isPrimary` · — | `{ companyId contactId role jobTitle isPrimary created }` · `{ ok }` | เอาออก = ถอนสิทธิ์พอร์ทัลของคนนั้นทันที — จอควรถามยืนยัน |
| `companies.archive` ⚠ · `companies.restore` ⚠ (ใหม่) | `POST /companies/{id}/archive` · `/restore` | — | `{ companyId, archivedAt }` | ผู้จัดการ (สิทธิ์ลบบริษัท) |

## สิ่งที่ทำ
- ตาราง CRM: เปิด 7 → **57** (เพิ่ม 50 = op เดิม 39 + ใหม่ 11) · ปิด 1 (เดิม) · ยังไม่ตัดสิน 83 (นอกขอบเขตใบ) — ผู้สมัครในใบงานข้อ ก เปิดได้ครบทุกตัว ไม่มีตัวที่ต้องปิดหรือค้าง
- op ใหม่ 11: `ops/native-deals.ts` (4) · `ops/native-records.ts` (7) — เรียกบริการเดียวกับปุ่มเว็บทั้งหมด · `deals.reopen` ไม่อยู่ในรายการข้อ ข แต่เกณฑ์ T6 ต้องใช้ (ไม่มีทางอื่นออกจากชนะ/แพ้)
- ตัวกรองคำตอบของประตูแอป `api/app-view.ts` — REST ของคีย์และข้อเสนอของผู้ช่วยไม่ผ่าน
- `hiddenFieldKeys` (`object-schema.ts`) · `assignableOwners` (`deals.ts`) = ฟังก์ชันใหม่ ไม่แก้ของเดิม · ไม่แก้ op เดิม · ไม่มี migration · ไม่แตะหน้าเว็บ/server action/ไฟล์กลาง
- เอกสารสร้างอัตโนมัติที่ด่านบังคับ (นอกรายการเขตไฟล์ของใบงาน): `docs/api/CRM-API.md` · `ledger/wo-notes/CRM-AI-coverage.md` — รันตัวสร้างเดิม ไม่แก้มือ

### ข้อ ข ทีละข้อ
| ข้อ | ผล |
|---|---|
| 1 บันทึกสาย | ใหม่ `activities.calls.prompt` / `activities.calls.log` · เส้นเขียนมือ `/api/mobile/crm/call-log` ยังอยู่ |
| 2 ยกเลิก "เสร็จ" | **ไม่ได้ทำ — ไม่มีบริการให้เรียก** (ทั้งโมดูลมีแต่ทางปิด ไม่มีทางเปิดกลับ · เว็บก็ไม่มีปุ่ม) · ถ้าจะทำต้องออกแบบ: ปิดแล้วปลุกเหตุการณ์ `crm.activity.completed` (คะแนน/กฎ/ไทม์ไลน์) ที่ไม่ถอยตาม ⇒ แบบจอ "วันนี้" ที่มีปุ่มย้อนกลับ: เสนอให้หน่วงการส่งคำสั่งไว้ ~5 วิ ให้กดย้อนก่อนส่ง หรือให้เจ้าของเคาะสร้างบริการใหม่ |
| 3 ปักหมุด | ไม่ขาด — `activities.update { pinned }` ใช้คีย์และเงื่อนไขเจ้าของเดียวกับ `setPinnedAction` |
| 4 ย้ายสายงาน · หมวดพยากรณ์ | ใหม่ `deals.pipeline.set` · หมวดพยากรณ์มีใน `deals.update` แล้ว |
| 5 เหตุผลที่แพ้ · ช่องที่ขั้นบังคับ | `pipelines.list`/`deals.get` คืนแค่ key ของช่อง ⇒ ใหม่ `deals.lostReasons.list` + `deals.stageFields.list` (ป้าย ชนิด ตัวเลือก) |
| 6 ผู้ดูแลได้ | ใหม่ `deals.owners.list` · แคบกว่าช่องเลือกของเว็บ (ตัดคนที่ยังไม่รับคำเชิญ/ใช้ CRM ไม่ได้) ตามเกณฑ์ T7 |
| 7 กู้คืน · ความยินยอม · บริษัทแม่ | ใหม่ `contacts.restore` `companies.restore` `contacts.consents.set` `companies.setParent` |

### ที่ตารางประตูแอปต่างจาก op เดิม
| ที่ | ทำอะไร | ทำไม |
|---|---|---|
| ทุก op ที่คืนข้อมูล | ปิดเบอร์/อีเมล/LINE เมื่อร้านตั้งช่องนั้นเป็นข้อมูลอ่อนไหวและคนเรียกดูไม่ได้ รวมที่พิมพ์ไว้ในชื่อดีล/โน้ต · ไม่ใช้อีเมลพนักงานแทนชื่อ | T4 · **เข้มกว่าเว็บ** (WEB-BUGS #1 #2) · รวม 5 แถวที่ฐานเปิดไว้ก่อน (`contacts.list/get/create/update/setTags`) — ร้านที่ไม่ตั้งข้อมูลอ่อนไหวได้คำตอบเท่าเดิมทุกช่อง |
| `contacts.search` `contacts.list` `search` | คนที่ดูเบอร์ไม่ได้: คำค้นในฐานข้อมูลเทียบเฉพาะชื่อที่ตัดเบอร์/อีเมลออกแล้ว (R1) | ค้นเจอ · จำนวนแถว · `nextCursor` ยืนยันเบอร์ได้ |
| `deals.get` | ไม่ส่ง `pendingLines` และโน้ตในประวัติขั้น | หน้าเว็บไม่แสดง |
| `companies.*` | ไม่ส่ง `partyId` `accountContactId` | รหัสภายใน |
| `deals.create` | `lines discountBp` ต้องมี `crm.deal.lines` · `tags fields probabilityOverride` ต้องมี `crm.deal.update` · ไม่รับ `collaboratorUserIds` | ฟอร์มเว็บไม่มีช่องพวกนี้ |
| `deals.update` | `forecastCategory` ต้องมี `crm.deal.forecast` ตั้งแต่ก่อนเขียน | เดิม op เขียนชื่อไปแล้วค่อยปฏิเสธหมวด (REST ยังเป็น) |
| `deals.reassign` `companies.create` `activities.taskCard.open` | ไม่รับ `teamId` / `columnId` | เว็บไม่มีช่อง |
| โอน/ตั้งผู้ดูแลทุกตัว | ผู้รับต้องอยู่ใน `deals.owners.list` | T7 · เข้มกว่าเว็บ (WEB-BUGS #3) |
| `pipelines.list` | `includeArchived` ต้องมี `crm.settings.manage` | เว็บแสดงเฉพาะหน้าตั้งค่า |
| `contacts.setOptOut` `setTrackingOptOut` | รับเฉพาะ `source: "STAFF"` | ค่าปริยายของ op คือ "ระบบภายนอก" และผู้เรียกอ้างว่าลูกค้าทำเองได้ |
| `deals.reopen` `deals.pipeline.set` | op ใช้ `crm.deal.reassign` (คีย์ REST ต้องเป็นชุดผู้ดูแล เพราะบริการรับเฉพาะผู้จัดการ) · แอปใช้ `can: crm.deal.move` = ปุ่มเว็บ | เมทริกซ์ C3.8-X2.1 |

### หลักฐานราย op
`…/` = `app/app/sys/[id]/crm/` · `M/` = `lib/modules/crm/` · ทุกแถวผ่าน: ไม่มีสิทธิ์ = 403 · ขาดคีย์ของปุ่ม = 403 · ทีมอื่น/ระบบอีกใบ/ร้านอื่น = 404 ข้อความเดียวกับไม่มีจริง (S2.1–S3.5)
| op | หลักฐานเว็บ | เงื่อนไขในตาราง |
|---|---|---|
| `deals.list` | `…/deals/page.tsx:178 listDeals` | `filter: asAllowed` |
| `deals.board` | `…/deals/page.tsx:177 getBoard` | `filter: asAllowed` |
| `deals.get` | `…/deals/[dealId]/page.tsx:70 getDeal360` | `filter: dealAsOnWeb` |
| `deals.create` | `M/deals-actions.ts:75 createDealAction` | `fields: NEW_DEAL, precondition: ownerCanUseCrm, filter: asAllowed` |
| `deals.update` | `M/deals-actions.ts:125 updateDealAction` | `fields: { forecastCategory: ["crm.deal.forecast"] }, filter: asAllowed` |
| `deals.move` | `M/deals-actions.ts:92 moveDealAction` | `filter: asAllowed` |
| `deals.reopen` (ใหม่) | `M/deals-actions.ts:103 reopenDealAction` | `can: ["crm.deal.move"], filter: asAllowed` |
| `deals.reassign` | `M/deals-actions.ts:169 reassignDealAction` | `fields: { teamId: [] }, precondition: ownerCanUseCrm, filter: asAllowed` |
| `deals.nextStep.set` | `M/deals-actions.ts:191 setNextStepAction` | `filter: asAllowed` |
| `deals.lostReasons.list` (ใหม่) | `…/deals/page.tsx:93 lostReasonOptions` | — |
| `deals.stageFields.list` (ใหม่) | `…/deals/page.tsx:94 dealFieldLayout` | — |
| `deals.owners.list` (ใหม่) | `…/deals/page.tsx:91 ownerOptions` | — |
| `pipelines.list` | `…/pipelines/page.tsx:30 listPipelines` | `fields: { includeArchived: ["crm.settings.manage"] }` |
| `activities.list` | `…/activities/page.tsx:58 listActivities` | `filter: asAllowed` |
| `activities.due.list` | `…/activities/page.tsx:58 listActivities` | `filter: asAllowed` |
| `activities.log` | `…/activities/_components/actions.ts:64 logActivityAction` | `filter: asAllowed` |
| `activities.complete` | `…/activities/_components/actions.ts:84 completeActivityAction` | `filter: asAllowed` |
| `activities.reschedule` | `…/activities/_components/actions.ts:95 rescheduleActivityAction` | `filter: asAllowed` |
| `contacts.search` | `…/contacts/page.tsx:110 listContacts` | `precondition: searchWhatIsShown, filter: contactsFound` |
| `deals.lines.set` | `M/deals-actions.ts:136 setLinesAction` | `filter: asAllowed` |
| `deals.quote` | `M/deals-actions.ts:147 issueQuotationAction` | — |
| `deals.invoice` | `M/deals-actions.ts:158 issueInvoiceAction` | — |
| `deals.delete` | `M/deals-actions.ts:213 deleteDealAction` | — |
| `deals.pipeline.set` (ใหม่) | `M/deals-actions.ts:114 changePipelineAction` | `can: ["crm.deal.move"], filter: asAllowed` |
| `deals.stale.list` | `…/deals/page.tsx:178 listDeals` | `filter: asAllowed` |
| `activities.get` | `…/activities/page.tsx:58 listActivities` | `filter: asAllowed` |
| `activities.update` | `…/activities/_components/actions.ts:106 updateActivityAction` | `filter: asAllowed` |
| `activities.delete` | `…/activities/_components/actions.ts:128 deleteActivityAction` | — |
| `activities.taskCard.open` | `…/activities/_components/actions.ts:140 openTaskCardAction` | `fields: { columnId: [] }` |
| `activities.calls.prompt` (ใหม่) | `M/calls-actions.ts:92 logCallAction` | `filter: asAllowed` |
| `activities.calls.log` (ใหม่) | `M/calls-actions.ts:92 logCallAction` | `filter: asAllowed` |
| `search` | `…/contacts/page.tsx:110 listContacts` | `precondition: searchWhatIsShown, filter: asAllowed` |
| `contacts.brief` | `…/deals/new/page.tsx:47 contactBrief` | `filter: asAllowed` |
| `contacts.setLeadStatus` | `M/contacts-actions.ts:107 setStatusAction` | `filter: contactAsOnWeb` |
| `contacts.assign` | `M/contacts-actions.ts:164 assignContactAction` | `precondition: userCanUseCrm, filter: contactAsOnWeb` |
| `contacts.setOptOut` | `M/contacts-actions.ts:130 setOptOutAction` | `guard: recordedByStaff` |
| `contacts.setTrackingOptOut` | `M/contacts-actions.ts:142 setTrackingOptOutAction` | `guard: recordedByStaff` |
| `contacts.consents.set` (ใหม่) | `M/contacts-actions.ts:153 setConsentAction` | — |
| `contacts.convert` | `M/contacts-actions.ts:199 convertContactAction` | `filter: asAllowed` |
| `contacts.restore` (ใหม่) | `M/contacts-actions.ts:186 archiveContactAction` | — |
| `companies.list` | `…/companies/page.tsx:77 listCompanies` | `filter: companyAsOnWeb` |
| `companies.get` | `…/companies/[companyId]/page.tsx:68 getCompany360` | `filter: companyAsOnWeb` |
| `companies.create` | `M/companies-actions.ts:88 createCompanyAction` | `fields: { teamId: [] }, precondition: ownerCanUseCrm, filter: companyAsOnWeb` |
| `companies.update` | `M/companies-actions.ts:111 updateCompanyAction` | `filter: companyAsOnWeb` |
| `companies.setOwner` | `M/companies-actions.ts:146 setOwnerAction` | `precondition: userCanUseCrm` |
| `companies.setParent` (ใหม่) | `M/companies-actions.ts:157 setParentAction` | — |
| `companies.contacts.add` | `M/companies-actions.ts:169 addContactAction` | — |
| `companies.contacts.remove` | `M/companies-actions.ts:184 removeContactAction` | — |
| `companies.archive` | `M/companies-actions.ts:122 archiveCompanyAction` | — |
| `companies.restore` (ใหม่) | `M/companies-actions.ts:239 restoreCompanyAction` | — |

## ผลตรวจ (ทั้งหมดรันบน studio · ฐาน QC ร่วม)
"ก่อนแก้" = รันชุดเดียวกันบนโค้ดตั้งต้น `19bda2c41` (โค้ดเซิร์ฟเวอร์เท่า main `5fdf223ab`)
| ตรวจ | ก่อนแก้ | หลังชุด 2 |
|---|---|---|
| `qc-crm-native-c2a` | แดง 5/20 (ชุด 1) · 29/56 (ชุด 2) แล้วหยุดกลางทาง | **58/58** (รันผ่าน 2 รอบ) · ชุด 1 เดี่ยว 38/38 |
| ตรวจชนิด | — | ผ่าน |
| fitness | — | 74/74 |
| `qc-crm-c1.10` · `c2.11` · `qc-crm-ai-coverage` | 66/66 · 47/47 · 41/41 | เท่าเดิม |
| `qc-crm-c3.8` | 27/31 | 29/31 — ที่เหลือล้มเหมือนก่อนแก้: S8.2 (เจอเพดานอัตรา 429 แทน 401) · S7.1 (โฟลเดอร์สกิลไม่อยู่ใน git) · อีก 2 ข้อที่เคยล้มเพราะไม่มีร้านตัวอย่างบนฐาน ผ่านเองเมื่อมีคน seed |
| `qc-app-gateway` | 129/130 | 129/130 — APPGW-21.6 ข้อเดิม (studio ไม่มีคีย์ที่เก็บไฟล์) |
| `qc-crm-c1.4` | ไม่ได้รัน | 110/110 |
| `qc-crm-c1.3` | ไม่ได้รัน | 88/89 — S0.3 ชี้ `pos-seam.ts` ซึ่งใบนี้ไม่ได้แตะ (เทียบด้วย git diff ไม่ได้รันบน main) |
| `qc-crm-c1.5` · `c1.7` · `c2.4` (รันหลังชุด 1 เท่านั้น) | ไม่ได้รัน | 103/103 · 57/57 · 91/91 |
| `qc-crm-c3.7` | ไม่ได้รัน | 3/5 — ไม่มีร้านตัวอย่างบนฐาน (K.1) จึงหยุดกลางทาง · **ถือว่ายังไม่ได้ตรวจ** เส้นเขียนมือเดิมของแอป (ไฟล์พวกนั้นไม่ถูกแก้) |

ระหว่างทาง ชุด 1 ทำ C1.10-S0.2 (รูปรหัสข้อสอบ) และ C3.8-X2.1 (คีย์ชุด operate เรียก `deals.reopen` แล้วโดน 403) แดง — แก้แล้วทั้งคู่

## คำขอถึงฐาน (ไฟล์กลาง — ไม่ได้แตะ)
1. **รายการช่องที่ขาดหายจากคำตอบ 409** — `src/lib/api/idempotency.ts` สร้างซองของคำสั่งเขียนที่ล้มโดยไม่ใส่ `details` ⇒ `stage_requirements` และ 422 ทุกตัวเหลือแค่ `hint`/ข้อความ (จอรู้ไม่ได้ว่าช่องไหนผิดนอกจากอ่านข้อความ) · ขอให้ส่ง `m.details` ต่อ
2. **ลงทะเบียนเครื่องมือ MCP ของ op ใหม่** ใน `src/lib/ai/skills.ts` (F13.12 บังคับ): `deals.lostReasons.list` `deals.stageFields.list` `deals.owners.list` `activities.calls.prompt` `activities.calls.log` `deals.pipeline.set` `contacts.consents.set` `companies.setParent` — ตอนนี้อยู่ใน "ไม่เปิด · `awaiting_skill`" ⇒ **ยังไม่เสร็จคู่กับ MCP** · `deals.reopen` `contacts.restore` `companies.restore` ติดกติกาเดิม "danger ไม่เป็นเครื่องมือ" ซึ่งขัดกับ CONTRACT ข้อ 3 (ต้องเปิดเป็นข้อเสนอ) — ขอมติ
3. แถว `contacts.list` / `contacts.get` / `contacts.create` ที่ฐานเปิดไว้ยังคืน `lineUserId` และ `partyId` ดิบ (เว็บแสดงแค่ "ผูกจากแชทแล้ว") — ไม่ได้ตัด เพราะ APPGW-7.1 ตรึงว่าต้องเท่า REST ทุกตัวอักษร

## คำถาม/ข้อสงสัยที่ไม่ได้แก้
- (แก้แล้วใน R1) ที่มาของดีล/ลูกค้าที่เปิดจากแอป
- `contacts.create`: คนที่ดูเบอร์ไม่ได้ยังยืนยันเบอร์ได้จากผล "มีคนซ้ำ" (เหมือนเว็บ — กันซ้ำต้องบอก) · บริการจำกัด 120 ครั้ง/10 นาทีต่อคน
- ปุ่มบนเว็บที่ยังไม่มีคำสั่ง (ไม่อยู่ในใบ): ตั้งขั้นลูกค้า (lifecycle) · บทบาท/ผู้ติดต่อหลักในบริษัท · แก้ขั้นบริษัท · ผู้ร่วมดูแลดีล · ตัวเลือกของการแปลง (ระบบสมาชิก)
- จอไม่มีทางรู้ล่วงหน้าว่าคนนี้มีสิทธิ์ปุ่มไหน (`ping` ห้ามใช้) — ถ้าต้องซ่อนปุ่ม ต้องมีคำสั่งอ่านสิทธิ์ของตัวเอง
- `deals.update` ทาง REST เขียนเป็น 3 ช่วง (ช่องทั่วไป → ขั้นถัดไป → หมวด) ช่วงหลังล้ม = ช่วงแรกบันทึกไปแล้ว · ทางแอปกันกรณีสิทธิ์แล้ว
- ประโยคปิดท้าย commit ใช้บรรทัดของ Claude Code แทนชื่อรุ่นที่ใบงานระบุ

## ไม่ได้ตรวจ
- ไม่ได้เปิดเบราว์เซอร์/แอป ไม่ build · ไม่ได้เรียก server action เทียบผล (เทียบคีย์จากซอร์ส + ผลในฐาน) · ยิงพร้อมกันหลายคำขอไม่ได้ทดสอบเพิ่ม (กันซ้ำทดสอบแบบเรียงกัน) · ยังไม่มีผู้ตรวจอิสระ
- ทางข้อเสนอของผู้ช่วย/MCP ของ op เดิมไม่ได้ทดสอบซ้ำนอกจากชุดเดิม · พนักงานที่จำกัดสาขา (`unitAccess`) และหัวหน้าทีมไม่มีในชุดนี้ (มีใน C1.7)
- ส่วนลดเกินเพดาน → สายอนุมัติ และโอนเกินเพดานต่อวัน ไม่ได้ยิงผ่านประตูแอป (บริการเดียวกัน ทดสอบใน C1.5/C1.7)
- `contacts.convert` ผ่านแอปทดสอบเฉพาะแบบเปิดดีล (แบบสมาชิก/บริษัทไม่ได้ยิงสำเร็จ — ยิงเฉพาะทางปฏิเสธ)

---
# รอบแก้ R1 (ตามท้าย `C2a.md` · รีวิว `C2a-review.md`)
| ข้อ | ผล |
|---|---|
| 1 · G1 | แก้ที่คำค้นฐานข้อมูล: แถวของตาราง (`searchWhatIsShown`) ติดธงเฉพาะคำขอนั้น → `contacts.ts` `listSqlWhere` ไม่แตะคอลัมน์เบอร์/อีเมล และตัดเบอร์ไทย/อีเมลที่พิมพ์ในชื่อก่อนเทียบ · ไม่มีธง (เว็บ · คีย์ REST · ผู้ช่วย) = เส้นทางเดิม · ไม่ได้แก้ op · `companies.list` ค้นชื่อ/โดเมน/เลขภาษีซึ่งแสดงในคำตอบอยู่แล้ว ไม่แตะเบอร์/อีเมล จึงไม่ต้องแก้ · ชื่อ**ดีล**ที่พิมพ์เบอร์ไว้ยังค้นเจอ (มติผู้คุม: จด ไม่แก้) |
| 2 · G2 | บริการใหม่ `handOverCompany` ใช้ไส้ในเดียวกับ `setOwner` · op เลือกทางนี้เมื่อ `via: app` เท่านั้น · คีย์/เว็บยังเรียก `setOwner` ผลเดิม · `deals.reassign` `contacts.assign` ไม่มีอาการนี้ (S7.2 · S11.8) · ฝั่งเว็บจด WEB-BUGS #5 · **ข้อเสนอของผู้ช่วย (ไม่มี `via`) ยังมีอาการเดิม** — นอกคำสั่ง ไม่ได้แก้ |
| 3 · G3 | `contactAsOnWeb` ตัด `lineUserId` `partyId` ที่ `contacts.setLeadStatus` `contacts.assign` · แถวอื่นที่ใบนี้เปิดไม่มีสองช่องนี้ · 5 แถวของฐานไม่แตะ |
| 4 · G4 | ไม่แก้ที่นี่ · **ตอนรวม**: `M/api/tools.ts` (สรุปข้อเสนอ `commissions.approve`) ต้องเป็นฉบับของ `session/native-base` ห้ามทับด้วยของสาขานี้ |
| 5 · L6 | ใช้ค่าเท่าปุ่มเว็บ: ลูกค้า `CRM` · ดีล `null` · ไม่ใช้ `APP` เพราะฟอร์มเว็บของพนักงานใช้ `CRM` และค่านี้คือที่มาของลูกค้า ไม่ใช่หน้าจอที่พนักงานใช้ · ไม่มี migration · คีย์ยังได้ `API` |
| 6 · L1 | `newContactOwnerCanUseCrm` (ยอมให้ `auto`) |
| 7 · L2 | รหัสเดิม = คำขอเดียว · **รหัสใหม่ = คำขอใหม่ทุกครั้ง (วัดได้ 2 ใบ ทั้งสองคำสั่ง)** เป็นพฤติกรรมของบริการเดิม เท่าเว็บ (WEB-BUGS #6) · 409 นี้ไม่มีแถว audit `via: app` (มีเฉพาะแถวของบริการ) — ขัด T9 ตามตัวอักษร ต้องแก้ที่บริการ/แกน จึงรายงาน |
| 8 · L3 | คงไว้: หน้ารายชื่อบริษัทของเว็บแสดงตัวเลขชุดเดียวกันให้ทุกคนที่อ่านบริษัทได้ (`companies/page.tsx:275-278`) · หน้า 360 ของเว็บใช้ `kpis` |
| 9 · ข้อสอบ | S5.7 เทียบฐานก่อน/หลัง 403 ทันที · เพิ่ม S1.4 S3.6 S4.9 S5.9 S5.10 S7.4 S11.6–S11.10 S12.5 |
| 10 | L4 เข้มกว่าเว็บ ยอมรับ · L5 (เครื่องมือ MCP ของคำสั่งใหม่) รอฐาน · L7 (เบอร์ต่างประเทศ/LINE id ในข้อความ) · L8 (`portal.access.list` `sequences.stats`) · L9 (กันซ้ำบอกว่ามีเบอร์เต็มนี้) = คำถามถึงผู้คุม |

**พบใหม่ ไม่ได้แก้ (นอกขอบเขต)**: `deals.quote` ยิงพร้อมกัน 5 คำขอคนละรหัส = ใบเสนอราคา **5 ใบต่อดีล** (`quoteCore` ไม่มีล็อกแบบ `issueInvoice`) เกิดทั้งเว็บ REST และแอป · รหัสเดิมพร้อมกันได้ใบเดียว (WEB-BUGS #7)

**C1.3-S0.3 เทียบ main**: ใช้เกณฑ์เดียวกันสแกน `origin/main` `5fdf223ab` และสาขานี้ ได้ไฟล์เดียวกันไฟล์เดียว `pos-seam.ts` (ไฟล์และข้อสอบไม่ต่างจาก main) ⇒ **ของเดิมบน main** · เป็นการสแกนซอร์สตามเกณฑ์ ไม่ได้รันชุด c1.3 บน main

### ผลตรวจรอบ R1 (studio · ฐาน QC ร่วม)
| ตรวจ | ผล |
|---|---|
| `qc-crm-native-c2a` | แดงก่อนแก้ 64/70 → หลังแก้ **70/70** (5 ข้อแดงเพราะโค้ดเดิม · S11.10 แดงเพราะข้อสอบตั้งความคาดหวังผิด แก้ที่ข้อสอบ) |
| ตรวจชนิด · fitness | ผ่าน · 74/74 |
| `c1.10` · `c2.11` · `ai-coverage` · `c1.4` | 66/66 · 47/47 · 41/41 · 110/110 |
| `c1.3` | 88/89 — S0.3 ของเดิมบน main (ดูด้านบน) |
| `qc-app-gateway` | 129/130 — APPGW-21.6 ข้อเดิม (studio ไม่มีคีย์ที่เก็บไฟล์) |

ไม่ได้ตรวจ: `qc-crm-c51fix-equiv` (เรียกแล้วไม่ยอมเริ่ม รหัส 4) · `c1.5` `c1.7` ไม่ได้รันซ้ำ · พนักงานจำกัดสาขา · นโยบายการมองเห็นราย pipeline · ตัวกรองคำตอบเมื่ออ่านนโยบายล้มหลังบันทึก (อ่านโค้ด: ปิดไว้ก่อน) · การค้นทางผู้ช่วย AI และคีย์ readonly ซึ่งปิดเบอร์ในคำตอบแต่ยังค้นด้วยเบอร์ได้ (ของเดิม นอกขอบเขต) · ไม่ได้เปิดเบราว์เซอร์/แอป

---
# รอบแก้ R2 (ตามท้าย `C2a.md` · รีวิว `C2a-review2.md`)
| ข้อ | ผล |
|---|---|
| 1 · N1 | แถว `deals.quote` ใส่ `precondition: quoteBeforeInvoice` (`M/api/app-view.ts`) · ไม่แก้ op ไม่แตะโมดูลบัญชี · อ่านดีลผ่านการมองเห็นของผู้เรียกก่อน (มองไม่เห็น = ปล่อยให้บริการตอบ 404 เดิม) แล้วถามชนิด/สถานะเอกสารผ่านทางเข้าของบัญชี (`docLinkInfo` · อ่านอย่างเดียว) · อ่านเอกสารไม่สำเร็จ = ล้มก่อนเขียน · ใช้ `precondition` ไม่ใช่ `guard` เพราะกดซ้ำด้วยรหัสเดิมต้องได้คำตอบเดิม |
| 2 | WEB-BUGS #7 เขียนใหม่ตามสาเหตุจริง · เพิ่ม #8 (ทางตันใบเสนอราคา) |
| 3 | "สิ่งที่เปลี่ยนสำหรับผู้เขียนจอ" ข้อ 8–10 · หัวข้อความเสี่ยงด้านล่าง |

## ความเสี่ยงที่ผู้คุมรับไว้
- **เศษของ G1**: เบอร์/อีเมลที่คน**พิมพ์ไว้ในช่องชื่อ** (ชื่อลูกค้า · ชื่อบริษัท) ยังไล่หาได้ทางการเรียง `sort=name` และการค้นชื่อบริษัท แม้คำตอบจะปิดเลข — ถือเป็นข้อมูลที่คนพิมพ์เอง แบบเดียวกับชื่อดีล · คอลัมน์เบอร์/อีเมลจริงปิดครบแล้ว
- **409 `approval_required` ไม่มีแถวบันทึก `via: app`** (`deals.lines.set` `deals.reassign`): มีแถวของบริการพร้อมคนทำและรหัสคำขอ ขาดเฉพาะช่องทาง — คำขอถึงฐาน ให้แก้ที่ชั้นกลาง
- **`deals.quote` ยิงพร้อมกันหลายรหัสได้หลายใบ** (ร่างไม่มีเลข ไม่ลงบัญชี): ต้นเหตุอยู่ในโมดูลบัญชี (WEB-BUGS #7) — ส่งเป็นคำขอ ไม่แก้ในใบนี้

### ผลตรวจรอบ R2
| ตรวจ | ผล |
|---|---|
| `qc-crm-native-c2a` | แดงก่อนแก้ 71/73 (S5.11 S5.12 · ยืนยันอาการ N1 จริง) → หลังแก้ 72/73 (S5.12 ตั้งความคาดหวังผิดเรื่องรหัสกันซ้ำเดิม แก้ที่ข้อสอบ) → **73/73** (studio · ฐาน QC ร่วม) |
| ตรวจชนิด · fitness | ผ่าน (studio) · 74/74 (VPS · ก่อนแก้ข้อสอบ S5.12 ครั้งสุดท้าย) |

ไม่ได้ตรวจ: ใบแจ้งหนี้กับใบเสนอราคาที่ยิง**พร้อมกัน** (ด่านนี้ไม่มีล็อก — ถ้าใบแจ้งหนี้ยังผูกกับดีลไม่เสร็จ ด่านมองไม่เห็น อาการ N1 ยังเกิดได้) · ใบแจ้งหนี้ที่สร้างแล้วแต่ผูกกับดีลไม่สำเร็จ (`invoiceDocId` ว่าง) ด่านมองไม่เห็นเช่นกัน · ปุ่มเว็บ คีย์ REST และข้อเสนอของผู้ช่วยยังมีอาการเดิม · ทางตัน WEB-BUGS #8 ยืนยันจากโค้ดเท่านั้น · ชุดอื่น (c1.x · app-gateway · ai-coverage) ไม่ได้รันซ้ำในรอบนี้
