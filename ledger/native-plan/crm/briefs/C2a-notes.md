# C2a — บันทึกงาน (25 ธ.ค. 2569)

ใบงาน: `C2a.md` · ข้อสอบ: `scripts/qc-crm-native-c2a.mts` · แบ่ง 2 ชุด: ชุด 1 = จอดีล + ดีลรายตัว · ชุด 2 = ที่เหลือ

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
| `approval_required` | 409 | โอนข้ามทีมเกินเพดานต่อวัน — ส่งคำขออนุมัติแล้ว ดีลยังไม่เปลี่ยน |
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

