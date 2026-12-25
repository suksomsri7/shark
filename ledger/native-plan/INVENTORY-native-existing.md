# INVENTORY — จอ native ที่มีอยู่แล้วของแอปมือถือ: การกระทำของผู้ใช้ ↔ REST op ↔ เครื่องมือ MCP/AI

> สำรวจแบบอ่านอย่างเดียวจาก `/root/projects/shark-native-plan` (23 ธ.ค. 2026) · ไม่ได้รัน build / typecheck / test / install
> ขอบเขต: ทุกจอใต้ `apps/mobile/app/**` ยกเว้นจอ WebView (`apps/mobile/app/(app)/index.tsx`) และไฟล์ที่ไม่ใช่จอ (`_layout` · `_gallery` · `_loader`)
> ตัวเลขทุกตัวนับจากแถวของตารางในไฟล์นี้ด้วยสคริปต์ (ไม่ได้ประมาณ) · แถว = การกระทำ 1 อย่างที่ผู้ใช้ทำแล้วมีการเรียกเซิร์ฟเวอร์หรือเปลี่ยนสถานะบนเครื่อง · ปุ่มนำทางล้วน ๆ และการเปิด/ปิดแผ่นไม่นับ · การกระทำเดียวกันที่โผล่หลายจอนับครั้งเดียว
> ตัวย่อ: `L/` = `src/lib/` · เส้นที่ไม่ขึ้นต้นด้วย `/api` = อยู่ใต้ `/api/mobile/` · เครื่องหมาย **[อ่านโค้ด]** ยืนยันจากซอร์ส · **[อนุมาน]** สรุปจากหลักฐานแวดล้อม · **[ไม่ทราบ]** หาไม่ได้ในรอบนี้

## 0. ยอดรวม

| รายการ | จำนวน |
|---|---:|
| จอ native ในขอบเขต | 48 |
| การกระทำทั้งหมด | 157 |
| การกระทำที่เปลี่ยนข้อมูลบนเซิร์ฟเวอร์ | 119 (+ 2 ที่เปลี่ยนเฉพาะบนเครื่อง) |
| มี REST op / เส้น `/api/v1` ทำสิ่งเดียวกัน | 18 ครบ + 4 บางส่วน |
| มีเครื่องมือ MCP/AI ที่ผู้ช่วยภายนอกเรียกได้วันนี้ | 22 ครบ + 6 บางส่วน |
| ผล: มีแล้ว | 22 |
| ผล: ไม่ควรเปิด (ต้องเป็นคน/เครื่องเท่านั้น) | 90 |
| ผล: ช่องว่างจริง | 45 |

| กลุ่ม | จอ | การกระทำ | เปลี่ยนข้อมูล | REST ครบ/บางส่วน | MCP ครบ/บางส่วน | มีแล้ว | ไม่ควรเปิด | ช่องว่าง |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| G1 เลขา | 10 | 37 | 28 | 1/0 | 2/2 | 2 | 26 | 9 |
| G2 ตั้งค่าเลขา | 11 | 22 | 15 | 1/0 | 1/0 | 1 | 15 | 6 |
| G3 ปฏิทิน + เตือนความจำ | 4 | 20 | 15 | 2/0 | 5/0 | 5 | 8 | 7 |
| G4 แชทลูกค้า | 3 | 18 | 14 | 6/2 | 6/2 | 6 | 5 | 7 |
| G5 แชททีม + พนักงาน | 6 | 22 | 18 | 0/0 | 0/0 | 0 | 12 | 10 |
| G6 กิจการ | 2 | 13 | 10 | 1/1 | 1/1 | 1 | 8 | 4 |
| G7 บัญชีผู้ใช้ / เข้าสู่ระบบ | 5 | 13 | 13 | 0/0 | 0/0 | 0 | 13 | 0 |
| G8 CRM native + สมาชิก native | 7 | 12 | 6 | 7/1 | 7/1 | 7 | 3 | 2 |
| **รวม** | 48 | 157 | 119 | 18/4 | 22/6 | 22 | 90 | 45 |

### หลักที่ใช้ตัดสิน [อ่านโค้ด]

- **REST op** = มี op ในทะเบียน (`defineOp`) หรือเส้นใต้ `/api/v1` ที่ทำสิ่งเดียวกัน · เครื่องมือ AI ที่เขียนมือไม่มี op ของตัวเอง แต่คีย์ API เรียกได้ผ่านประตู `POST /api/v1/ai/tools/<name>` (`src/app/api/v1/ai/tools/[name]/route.ts`) — งานอ่านทำทันที งานเขียนกลายเป็นข้อเสนอ — แถวแบบนี้เขียนว่า "มี (ประตู …)" [การที่คีย์กลางผ่านด่าน scope ของเครื่องมือแชทลูกค้าได้จริง = **[อนุมาน]** จาก `gatewayVerdict` `L/mcp/tools.ts:95` + คู่มือ ไม่ได้ยิงจริง]
- **ไม่มี REST ของกลุ่มเลขาเลย**: `docs/api/SECRETARY-API.md` บรรยายเฉพาะ `/api/mobile/*` (ค้นคำ `/api/v1` ในไฟล์ได้ 0 ครั้ง) · ใต้ `src/app/api/v1` ไม่มีโฟลเดอร์ของ secretary · calendar · team-chat · support · staff · business
- **`/api/v1/chat/*` (9 เส้น) เป็นฝั่งลูกค้า/widget/ระบบคู่ค้า** ไม่ใช่กล่องแชทของพนักงาน: `chat/messages` = ลูกค้าส่งเข้า · `chat/thread` = อ่านห้องของลูกค้าคนเดียวด้วย externalUserId · `chat/replies` = สะท้อนคำตอบที่ระบบนอกส่งถึงลูกค้าไปแล้ว (หัวไฟล์ระบุว่าไม่ยิงออกช่องทางซ้ำ)
- **`/api/v1/teams` คือทีมขายของ CRM** (หัวไฟล์ `src/app/api/v1/teams/route.ts`) ไม่เกี่ยวกับแชททีมของแอป
- **แชททีมของแอป ≠ ระบบ Meeting**: แอปใช้ `L/team-chat/service.ts` (ตาราง `TeamThread`/`TeamMessage`) · เครื่องมือ `meeting_*` 8 ตัวทำงานกับ `MeetingChannel` ของระบบ MEETING (`L/ai/tools-meeting.ts`) ⇒ ไม่มีเครื่องมือใดแตะแชททีมของแอป
- **ปฏิทินส่วนตัว**: `calendar_list` · `calendar_agenda` เป็น `memberOnly` (`L/ai/tool-access.ts:115-116`) ⇒ ใช้ได้เฉพาะการเชื่อม OAuth ของคน คีย์ API ถูกปฏิเสธ · `calendar_add/update/cancel` เป็น `writesNow` (`:112-114`) ⇒ ถูกตัดจาก MCP ทั้งสองทาง (`toolWritesNow` `L/mcp/tools.ts:175` · `personSurfaceVerdict` `:192`) — ผู้ช่วยภายนอก **อ่านปฏิทินได้แต่สร้างเตือนไม่ได้**
- **ความจำ/เปิดเรื่อง**: `remember_fact` · `forget_fact` · `kb_auto_save` · `support_open_case` เป็น `writesNow` เช่นกัน · `list_memories` · `open_system` · `propose_plan` · `ask_clarify` อยู่ใน `MCP_EXCLUDED_TOOLS` (`L/mcp/tools.ts:67`) · MCP มีตัวแทนเฉพาะเรื่องแจ้งทีมงาน: `leka_report_problem` · `leka_request_feature` · `leka_case_status` (`L/mcp/feedback.ts:39-74`)
- **ไม่ควรเปิด** ใช้กับ: การเข้าสู่ระบบ/OTP/ออกจากระบบ/โทเคนเครื่อง · การอนุมัติ/ปฏิเสธ/แก้/ย้อน ข้อเสนอของ AI และการยืนยันสิ่งที่ AI เรียนรู้ (ต้องเป็นคนตามหลักของระบบ) · การตั้งขอบเขตอำนาจของ AI · การให้/ถอนสิทธิ์คน · การลบ/ส่งออกทั้งกิจการ · ความชอบส่วนตัว (ธีม · แจ้งเตือน · ลำดับไอคอน · ปิดเสียง · สถานะอ่าน · เข้ากะ) · สิทธิ์ของเครื่อง (ปฏิทินในเครื่อง · สมุดโทรศัพท์ · บัญชี Google) · และการคุยกับเลขาในแอป (ผู้ช่วยภายนอกเป็นผู้ช่วยอีกตัว ไม่ใช่ผู้ใช้ของเลขา — ข้อนี้เป็นการตัดสินเชิงออกแบบ **[อนุมาน]** ถ้าต้องการให้ผู้ช่วยภายนอกมอบงานต่อให้เลขาได้ 12 แถวของห้องงานจะย้ายไปเป็นช่องว่าง)

## G1. เลขา (หน้าแรก · ห้องงาน · กล่องรออนุมัติ · งานประจำ · เริ่มต้นใช้งาน · ช่วยเหลือ)

จอ (10): `secretary/index.tsx` · `secretary/new.tsx` · `secretary/room/[id].tsx` (ห่อ `RoomView`) · `secretary/inbox.tsx` · `secretary/scheduled.tsx` · `secretary/onboarding/name.tsx` · `secretary/help/index.tsx` · `secretary/help/[caseId].tsx` · `chat/[id].tsx` (จอแชทรุ่น 1.0) · `sessions.tsx` (รายการบทสนทนารุ่น 1.0 — ไม่ใช่รายการอุปกรณ์ที่เข้าสู่ระบบ)

คอมโพเนนต์ร่วม: `lekaa/LekaaFab` + `LekaaSheet` (ปุ่มลอย: รายการห้อง · ห้องใหม่ · ปัดลบ) · `secretary/RoomView` · `SecAttach` · `AddMemberSheet` · `ApprovalCard` · `FullCardSheet` · `EditSheet` · `RejectSheet` · `ScheduleSheet`

การกระทำ 37 · เปลี่ยนข้อมูล 28 · มีแล้ว 2 · ไม่ควรเปิด 26 · ช่องว่าง 9

| # | จอ/คอมโพเนนต์ | การกระทำ | เส้น mobile | ฟังก์ชันเซิร์ฟเวอร์ (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | REST op | เครื่องมือ MCP | ผล | หมายเหตุ |
|---|---|---|---|---|---|---|---|---|---|
| G1-01 | secretary/index · LekaaSheet | ดูรายการห้องงาน + กรองสถานะ + ดึงรีเฟรช | GET secretary/rooms | L/ai/secretary/rooms.ts:326 `listRooms` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ห้องงาน = บทสนทนาคน↔เลขาในแอป · agent ภายนอกเป็นผู้ช่วยอีกตัว ไม่ใช่ผู้ใช้ของเลขา |
| G1-02 | secretary/index · secretary/new | ดูคำแนะนำ / คำสั่งที่ใช้บ่อย แล้วแตะเติมลงช่องพิมพ์ | GET secretary/suggestions · secretary/frequent | L/ai/secretary/suggest.ts:102 `suggestions` · :127 `frequentInstructions` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ตัวช่วยพิมพ์ของจอ ไม่มีความหมายนอกแอป |
| G1-03 | secretary/new · LekaaSheet | เริ่มห้องงานใหม่ด้วยคำสั่ง (ส่ง pageContext ของจอที่เปิดอยู่) | POST secretary/rooms | L/ai/secretary/rooms.ts:155 `startRoom` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | agent ซ้อน agent — ผู้ช่วยภายนอกเรียกเครื่องมือตรงได้อยู่แล้ว |
| G1-04 | SecAttach (new · room · help) | แนบรูป/ไฟล์จากกล้อง·คลังรูป·ไฟล์ ไปกับคำสั่ง | POST secretary/attachments · secretary/support/attachments | L/storage/service.ts:209 `uploadFile` (+ L/ai/secretary/attachments.ts:55 `classifyUpload`) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ไฟล์จากเครื่องของผู้ใช้ ประกอบบทสนทนาในแอป |
| G1-05 | secretary/room/[id] (RoomView) | เปิดห้อง: อ่านข้อความ · สถานะ · การ์ดข้อเสนอ | GET secretary/rooms/[id] · …/messages · …/proposals | L/ai/secretary/rooms.ts:404 `getRoom` · L/ai/service.ts:118 `listMessages` · L/ai/secretary/views.ts:39 `pendingItemsFor` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | บทสนทนาส่วนตัวของคนในร้านกับเลขา |
| G1-06 | RoomView | ส่งข้อความ/คำสั่งต่อในห้อง | POST secretary/rooms/[id]/send | L/ai/secretary/worker.ts:169 `sendRoomMessage` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกับเริ่มห้อง |
| G1-07 | RoomView | ลองใหม่งานที่ล้ม | POST secretary/rooms/[id]/retry | L/ai/secretary/worker.ts:214 `retryRoomJob` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ควบคุมงานของเลขาในแอป |
| G1-08 | RoomView (ContextConfirm) | ตอบ ใช่/ไม่ใช่ ว่าเลขาเข้าใจหน้าที่เปิดอยู่ถูกไหม | POST secretary/rooms/[id]/page-context | L/ai/secretary/page-context.ts:292 `answerPageContext` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ผูกกับจอของผู้ใช้ |
| G1-09 | RoomView | ปิดห้อง | POST secretary/rooms/[id]/close | L/ai/secretary/rooms.ts:444 `closeRoom` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | จัดการบทสนทนาของตัวเอง |
| G1-10 | LekaaSheet (ปัดลบ) | ลบ (ซ่อน) ห้องออกจากรายการ | DELETE secretary/rooms/[id] | L/ai/secretary/rooms.ts:431 `hideRoom` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | จัดการบทสนทนาของตัวเอง |
| G1-11 | AddMemberSheet | เพิ่มคนในร้านเข้าห้อง (เลือกให้เห็นประวัติหรือไม่) | POST secretary/rooms/[id]/members | L/ai/secretary/members.ts:176 `addMember` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ให้สิทธิ์เห็นบทสนทนา = คนตัดสิน |
| G1-12 | AddMemberSheet | เอาคนออกจากห้อง | DELETE secretary/rooms/[id]/members/[userId] | L/ai/secretary/members.ts:254 `removeMember` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |
| G1-13 | RoomView · settings/log | ย้อนการกระทำของเลขา (ภายใน 24 ชม.) | POST secretary/log/[id]/undo | L/ai/secretary/actions.ts:303 `undoAction` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | กลไกที่คนใช้คุม AI — AI ย้อนเองไม่ได้ |
| G1-14 | secretary/inbox · RoomView | ดูกล่องรออนุมัติ (แท็บ) + เปิดใบเต็มของข้อเสนอ/แผน | GET secretary/inbox · secretary/proposals/[id] · secretary/plans/[id] · GET /api/mobile/proposals | L/ai/secretary/inbox.ts:364 `inboxForUser` · :169 `inboxProposalFull` · :202 `inboxPlanFull` | ไม่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | agent ไม่มีทางรู้ว่าข้อเสนอที่ตัวเองสร้าง ค้าง/อนุมัติแล้ว/ถูกปฏิเสธ/หมดอายุ — ควรเปิดแบบอ่านอย่างเดียวเฉพาะข้อเสนอของการเชื่อมนั้น |
| G1-15 | secretary/inbox · RoomView · chat/[id] | อนุมัติข้อเสนอ (ยืนยัน 2 ชั้นเมื่ออันตราย) | POST secretary/proposals/[id]/approve · (จอเก่า) POST /api/mobile/proposals/confirm | L/ai/proposals.ts:321 `executeProposal` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | การอนุมัติข้อเสนอของ AI ต้องเป็นคนเสมอ (หลักของระบบ) |
| G1-16 | secretary/inbox · RoomView · chat/[id] | ปฏิเสธข้อเสนอ (+ ให้เลขาจำเหตุผล) | POST secretary/proposals/[id]/reject | L/ai/secretary/teach.ts:90 `rejectFor` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | คู่ของการอนุมัติ |
| G1-17 | RoomView (EditSheet) | แก้ข้อเสนอก่อนอนุมัติ | POST secretary/proposals/[id]/edit | L/ai/secretary/teach.ts:246 `editProposal` (ด่าน L/ai/secretary/views.ts:163) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เฉพาะผู้อนุมัติ |
| G1-18 | secretary/inbox · RoomView | อนุมัติแผนหลายขั้น | POST secretary/plans/[id]/approve | L/ai/plans.ts:133 `executePlan` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหมือนอนุมัติข้อเสนอ |
| G1-19 | secretary/inbox · RoomView | ปฏิเสธแผน | POST secretary/plans/[id]/reject | L/ai/plans.ts:265 `rejectPlan` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหมือนปฏิเสธข้อเสนอ |
| G1-20 | secretary/scheduled | ดูงานประจำที่ตั้งไว้ | GET secretary/scheduled | L/ai/scheduled.ts:211 `listTasks` | ไม่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ตั้งได้แต่ดูไม่ได้ ⇒ agent ตั้งซ้ำได้โดยไม่รู้ |
| G1-21 | secretary/scheduled (ScheduleSheet) | ตั้งงานประจำใหม่ (คำสั่ง · เวลา · ความถี่ · ช่องทาง) | POST secretary/scheduled | L/ai/scheduled.ts:56 `createTask` | ใช่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `schedule_task` (ข้อเสนอ kind `ai_schedule_task`) | **มีแล้ว** |  |
| G1-22 | secretary/scheduled | แก้งานประจำ | POST secretary/scheduled + DELETE secretary/scheduled/[id] (แอปทำเป็น ตั้งใหม่แล้วลบของเดิม) | L/ai/scheduled.ts:56 `createTask` · :222 `deleteTask` (มี :148 `updateTask` แต่จอใช้แค่ active) | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G1-23 | secretary/scheduled | หยุด/เปิด งานประจำ | PUT secretary/scheduled/[id] {active} | L/ai/scheduled.ts:148 `updateTask` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G1-24 | secretary/scheduled | ลบงานประจำ | DELETE secretary/scheduled/[id] | L/ai/scheduled.ts:222 `deleteTask` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G1-25 | secretary/onboarding/name | ตั้งชื่อ · คำลงท้าย · น้ำเสียง ของเลขา (ครั้งแรก · ข้ามได้) | PUT secretary/secretary | L/ai/secretary/secretary.ts:48 `updateSecretary` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ตัวตนของผู้ช่วยในแอป = เจ้าของกิจการตั้ง |
| G1-26 | secretary/help/index | ดูรายการเรื่องที่แจ้งทีมงาน + ค้น/กรอง | GET secretary/support/cases | L/support/service.ts:239 `listCasesForUser` | ไม่ | ไม่มี | บางส่วน `leka_case_status` (เฉพาะเรื่องที่การเชื่อมนั้นแจ้งเอง) | **ช่องว่าง** | ดูเรื่องที่คนในร้านเปิดจากแอปไม่ได้ |
| G1-27 | secretary/help/index | เปิดเรื่องใหม่ (หัวข้อ+รายละเอียด · แนบรูป · ผูกห้องงาน) | POST secretary/support/cases (+ secretary/support/attachments) | L/support/service.ts:187 `openCaseFromApp` | ใช่ | ไม่มี | ได้ `leka_report_problem` · `leka_request_feature` (เขียนทันที · ไม่มีไฟล์แนบ) | **มีแล้ว** |  |
| G1-28 | secretary/help/[caseId] | อ่านเรื่อง + ข้อความโต้ตอบ + ขั้นความคืบหน้า | GET secretary/support/cases/[id] | L/support/service.ts:370 `listCaseMessages` · :270 `listCaseStageEvents` | ไม่ | ไม่มี | บางส่วน `leka_case_status` (สถานะ ไม่ใช่ข้อความ) | **ช่องว่าง** |  |
| G1-29 | secretary/help/[caseId] | ตอบกลับทีมงานในเรื่อง (+ไฟล์) | POST secretary/support/cases/[id]/reply | L/support/service.ts:382 `addShopMessage` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | agent แจ้งปัญหาได้แต่ตอบคำถามที่ทีมงานถามกลับไม่ได้ |
| G1-30 | secretary/help/[caseId] | ยืนยันว่า แก้แล้ว / ยังไม่หาย | POST secretary/support/cases/[id]/resolve | L/support/service.ts:289 `setResolvedByShop` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G1-31 | sessions (จอรุ่น 1.0) | ดูรายการบทสนทนากับผู้ช่วย | GET /api/mobile/conversations | L/mobile/conversations.ts:17 `listConversations` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | บทสนทนาส่วนตัวกับผู้ช่วยในแอป |
| G1-32 | sessions | สร้างบทสนทนาใหม่ | POST /api/mobile/conversations | L/mobile/conversations.ts:45 `createConversation` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |
| G1-33 | sessions | เปลี่ยนชื่อบทสนทนา | PATCH /api/mobile/conversations/[id] | L/mobile/conversations.ts:53 `renameConversation` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |
| G1-34 | sessions | ลบบทสนทนา | DELETE /api/mobile/conversations/[id] | L/mobile/conversations.ts:64 `deleteConversation` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |
| G1-35 | sessions | ทำเครื่องหมายอ่านแล้วเมื่อเปิด | POST /api/mobile/conversations/[id]/read | L/mobile/conversations.ts:75 `markRead` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | สถานะอ่านของตัวคน |
| G1-36 | chat/[id] (จอรุ่น 1.0) | อ่านข้อความ + ข้อเสนอค้างของบทสนทนา | GET /api/mobile/conversations/[id]/messages · GET /api/mobile/proposals | L/ai/service.ts:118 `listMessages` · L/ai/proposals.ts:291 `listPendingProposals` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |
| G1-37 | chat/[id] | ส่งข้อความถึงผู้ช่วย (สตรีม · แนบรูป · ชิปตัวเลือก) | POST /api/mobile/chat/send | L/ai/service.ts:158 `sendMessage` (ผ่าน src/app/api/mobile/chat/send/route.ts) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |

## G2. ตั้งค่าเลขา

จอ (11): `secretary/settings/index.tsx` (เมนู · นำทางอย่างเดียว) · `settings/access.tsx` · `settings/account.tsx` · `settings/customers.tsx` · `settings/knowledge.tsx` · `settings/log.tsx` · `settings/quota.tsx` · `settings/rules.tsx` · `settings/secretary.tsx` · `settings/theme.tsx` · `settings/theme-edit.tsx`

จอ knowledge ไม่มีปุ่ม เพิ่มความรู้ — มีแต่ยืนยัน/ไม่ใช้สิ่งที่เลขาเรียนรู้เอง

การกระทำ 22 · เปลี่ยนข้อมูล 15 · มีแล้ว 1 · ไม่ควรเปิด 15 · ช่องว่าง 6

| # | จอ/คอมโพเนนต์ | การกระทำ | เส้น mobile | ฟังก์ชันเซิร์ฟเวอร์ (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | REST op | เครื่องมือ MCP | ผล | หมายเหตุ |
|---|---|---|---|---|---|---|---|---|---|
| G2-01 | settings/access | ดูระดับที่เลขาเข้าถึงได้ต่อระบบ | GET secretary/access | L/ai/secretary/access.ts:36 `getAccess` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ขอบเขตอำนาจของ AI — เจ้าของเท่านั้น |
| G2-02 | settings/access | เปลี่ยนระดับต่อระบบ (ปิด / ดูอย่างเดียว / ร่างได้) | PUT secretary/access | L/ai/secretary/access.ts:65 `setAccess` (OWNER) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | AI ต้องขยายอำนาจตัวเองไม่ได้ |
| G2-03 | settings/rules | ดูกฎอนุมัติ | GET secretary/rules | L/ai/secretary/approval-gate.ts:34 `listRules` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | กติกาคุม AI |
| G2-04 | settings/rules | เปิด/ปิดกฎ + ตั้งเพดานเงิน | PUT secretary/rules | L/ai/secretary/approval-gate.ts:45 `setRule` (OWNER) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | กติกาคุม AI |
| G2-05 | settings/secretary | แก้ชื่อ · คำลงท้าย · น้ำเสียง · ภาษา ของเลขา | GET/PUT secretary/secretary | L/ai/secretary/secretary.ts:43 `secretaryOf` · :48 `updateSecretary` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ตัวตนของผู้ช่วยในแอป |
| G2-06 | settings/quota · QuotaBar | ดูโควตาการใช้เลขา | GET secretary/quota · GET /api/mobile/usage | L/ai/secretary/quota.ts:34 `quotaStatus` · L/ai/credit.ts:97 `walletPeek` | ไม่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ประโยชน์ต่ำ (agent ภายนอกไม่กินโควตาโมเดลของร้าน — [อนุมาน]) |
| G2-07 | settings/log | ดูบันทึกสิ่งที่เลขาทำ + กรองตามคน/ระบบ | GET secretary/log (+ GET secretary/staff) | L/ai/secretary/actions.ts:463 `listLog` · L/ai/secretary/views.ts:95 `logItemsFor` | ไม่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | agent ตรวจผลงานที่ถูกอนุมัติ/ถูกย้อนไม่ได้ |
| G2-08 | settings/knowledge | ดูสิ่งที่เลขาเรียนรู้ (สรุป · บทเรียน · ความจำรอยืนยัน) | GET secretary/digest · secretary/lessons · secretary/memories/pending | L/ai/secretary/digest.ts:415 `viewerDigest` · L/ai/secretary/learn.ts:151 `listLessons` · L/ai/secretary/teach.ts:305 `pendingMemories` | ไม่ | ไม่มี | ไม่ได้ (`list_memories` มีแต่ถูกตัดออกจาก MCP — L/mcp/tools.ts:67) | **ช่องว่าง** | agent ไม่เห็นข้อเท็จจริงที่ร้านสอนเลขาไว้ |
| G2-09 | settings/knowledge | ยืนยันบทเรียน | POST secretary/lessons/[id]/confirm | L/ai/secretary/learn.ts:169 `confirmLesson` (OWNER) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันสิ่งที่ AI เรียนรู้ = คน |
| G2-10 | settings/knowledge | ไม่ใช้บทเรียน | DELETE secretary/lessons/[id] | L/ai/secretary/learn.ts:176 `rejectLesson` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |
| G2-11 | settings/knowledge | ยืนยันความจำ | POST secretary/memories/[id]/confirm | L/ai/secretary/teach.ts:318 `confirmMemory` (OWNER) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |
| G2-12 | settings/knowledge | ไม่ใช้ความจำ | DELETE secretary/memories/[id] | L/ai/secretary/teach.ts:325 `rejectMemory` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เหตุผลเดียวกัน |
| G2-13 | settings/customers | ตั้งการตอบลูกค้านอกเวลา (ตอบอัตโนมัติ · ส่งต่อคน · ข้อความเปิดเผยว่าเป็น AI) | GET/PUT secretary/after-hours | L/modules/chat/after-hours.ts:76 `afterHoursSettings` · :90 `setAfterHours` (OWNER) | ใช่ | ไม่มี | ไม่ได้ (อ่านเวลาทำการได้ด้วย `chat_business_hours`) | **ไม่ควรเปิด** | กำหนดว่า AI คุยกับลูกค้าเองได้หรือไม่ = เจ้าของ |
| G2-14 | settings/customers | เปิด/ปิด AI แนะนำคำตอบ · แปลภาษา · ภาษาของพนักงาน | GET/PUT inbox/ai-settings | L/modules/chat/ai-settings.ts:30 `readChatAiSettings` · :42 `writeChatAiSettings` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ประโยชน์ต่ำ |
| G2-15 | settings/customers | ดูช่องทางแชทที่เชื่อมไว้ | GET inbox/connections · inbox/systems | L/modules/chat/service.ts:89 `listConnections` | ไม่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `chat_channels` | **มีแล้ว** |  |
| G2-16 | settings/customers | ดูข้อความตอบด่วน | GET inbox/quick-replies | L/modules/chat/quick-reply.ts:283 `listQuickReplies` | ไม่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ดูข้อ G4 ใช้ข้อความตอบด่วน |
| G2-17 | settings/customers | แก้กฎรับเรื่อง (เพิ่ม · ลบ · เรียง · เปิดปิด · ช่องทาง) | GET/PUT inbox/routing | L/modules/chat/routing.ts:135 `setRules` (OWNER/MANAGER) | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ประโยชน์ต่ำ |
| G2-18 | settings/account · settings/customers | ตั้งโหมดแจ้งเตือนต่อชนิด (ทั้งหมด / เฉพาะของฉัน / ปิด) | GET/PUT secretary/notify | L/ai/secretary/notify.ts:76 `getNotifyPrefs` · :110 `setNotifyPref` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ความชอบส่วนตัวของเครื่อง/คน |
| G2-19 | settings/account · settings/customers | เข้ากะ / ออกกะ รับแชทลูกค้า | GET/POST inbox/shift | L/modules/chat/routing.ts:438 `setShift` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | สถานะตัวคน (ฉันพร้อมรับงานไหม) |
| G2-20 | settings/account | ลบบัญชีผู้ใช้ (ดูผลกระทบ → ขอรหัส → ยืนยัน) | GET secretary/account/delete/preview · POST secretary/account/delete | L/platform/account-deletion.ts:37 `previewAccountDeletion` · :84 `verifyDeletionStepUp` · :130 `deleteAccount` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ทำลายบัญชี + ยืนยันตัวสองชั้น |
| G2-21 | settings/theme | เลือกโหมด สว่าง/มืด · เลือกธีม · ธีมแยกตามระบบ | PUT /api/mobile/secretary/theme | L/core/user-preferences.ts:183 `setAppTheme` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | หน้าตาแอปของคนนั้น |
| G2-22 | settings/theme · settings/theme-edit | สร้าง · ทำสำเนา · แก้สี · ลบ ธีมที่ปรับเอง | PUT /api/mobile/secretary/theme | L/core/user-preferences.ts:183 `setAppTheme` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | หน้าตาแอปของคนนั้น |

## G3. ปฏิทิน + เตือนความจำ

จอ (4): `secretary/calendar/index.tsx` · `calendar/settings.tsx` · `calendar/google.tsx` · `calendar/device.tsx`

คอมโพเนนต์ร่วม: `calendar/AddCalSheet` · `RemindList` · `TodayCard` · `RoomCalCard` · `ConflictCard` · `TravelCard` · ปุ่มในแจ้งเตือน `src/lib/cal-notify.ts`

การกระทำ 20 · เปลี่ยนข้อมูล 15 · มีแล้ว 5 · ไม่ควรเปิด 8 · ช่องว่าง 7

| # | จอ/คอมโพเนนต์ | การกระทำ | เส้น mobile | ฟังก์ชันเซิร์ฟเวอร์ (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | REST op | เครื่องมือ MCP | ผล | หมายเหตุ |
|---|---|---|---|---|---|---|---|---|---|
| G3-01 | calendar/index | ดูวาระรายวัน · แถบสัปดาห์ · ตารางเดือน (รวมงานจากระบบอื่น) | GET secretary/calendar/agenda · …/month | L/modules/calendar/agenda.ts:815 `agendaFor` · :873 `monthDots` | ไม่ | ไม่มี | ได้ `calendar_agenda` (เฉพาะ OAuth ของคน · คีย์ API ถูกปฏิเสธ `memberOnly`) | **มีแล้ว** |  |
| G3-02 | TodayCard (หน้าเลขา) | ดูการ์ดสรุปวันนี้ | GET secretary/calendar/today | L/modules/calendar/agenda.ts:815 `agendaFor` · L/modules/calendar/summary.ts:24 `briefLines` | ไม่ | ไม่มี | ได้ `calendar_agenda` (เฉพาะ OAuth ของคน · คีย์ API ถูกปฏิเสธ `memberOnly`) | **มีแล้ว** |  |
| G3-03 | RemindList (แท็บเตือนฉัน) · RoomCalCard | ดูรายการเตือน/นัดของฉัน (วันนี้ · ถัดไป · เสร็จแล้ว) | GET secretary/calendar/items | L/modules/calendar/items.ts:335 `listItems` | ไม่ | ไม่มี | ได้ `calendar_list` (เฉพาะ OAuth ของคน) | **มีแล้ว** |  |
| G3-04 | AddCalSheet | เพิ่มเตือน/นัด (ชื่อ · เวลา · ทำซ้ำ · เตือนล่วงหน้า · ผูกดีล/ผู้ติดต่อ) | POST secretary/calendar/items | L/modules/calendar/items.ts:159 `createItem` | ใช่ | ไม่มี | ไม่ได้ — มี `calendar_add` ในแอป แต่เป็นเครื่องมือเขียนทันที ⇒ ถูกตัดจาก MCP ทั้งทางคีย์และ OAuth (L/mcp/tools.ts:175,192) | **ช่องว่าง** |  |
| G3-05 | AddCalSheet · RoomCalCard | แก้เตือน/นัด | PATCH secretary/calendar/items/[id] | L/modules/calendar/items.ts:203 `updateItem` | ใช่ | ไม่มี | ไม่ได้ — มี `calendar_update` ในแอป แต่เป็นเครื่องมือเขียนทันที ⇒ ถูกตัดจาก MCP ทั้งทางคีย์และ OAuth (L/mcp/tools.ts:175,192) | **ช่องว่าง** |  |
| G3-06 | RemindList · RoomView | ลบ/ยกเลิกเตือน | DELETE secretary/calendar/items/[id] | L/modules/calendar/items.ts:263 `cancelItem` | ใช่ | ไม่มี | ไม่ได้ — มี `calendar_cancel` ในแอป แต่เป็นเครื่องมือเขียนทันที ⇒ ถูกตัดจาก MCP ทั้งทางคีย์และ OAuth (L/mcp/tools.ts:175,192) | **ช่องว่าง** |  |
| G3-07 | calendar/index · RemindList · ปุ่มในแจ้งเตือน | ติ๊กว่าเสร็จแล้ว | POST secretary/calendar/items/[id]/done | L/modules/calendar/items.ts:271 `markDone` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G3-08 | calendar/index · RemindList | เปิดกลับ (ยังไม่เสร็จ) | POST secretary/calendar/items/[id]/reopen | L/modules/calendar/items.ts:299 `reopen` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G3-09 | ปุ่มในแจ้งเตือน (cal-notify) | เลื่อนเตือน 1 ชม. / พรุ่งนี้ 9 โมง | POST secretary/calendar/items/[id]/snooze | L/modules/calendar/items.ts:310 `snooze` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G3-10 | RoomView (ReminderCard) | ยืนยันเตือนฉบับร่างที่เลขาเสนอในห้อง | POST secretary/calendar/items/[id]/confirm | L/modules/calendar/items.ts:250 `confirmItem` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันร่างของ AI = คน |
| G3-11 | calendar/index (AgendaRow) | ติ๊กเสร็จงานที่มาจากระบบอื่น (การ์ดบอร์ดงาน · งาน CRM) | POST secretary/calendar/source-done | L/modules/calendar/agenda.ts:977 `completeSourceItem` | ใช่ | มี (op `activities.complete` ของ CRM · op ปิดการ์ดของ kanban) | ได้ `crm_complete_activity` · `kanban_complete_card` (ข้อเสนอ) | **มีแล้ว** |  |
| G3-12 | calendar/index · RoomCalCard (ConflictCard · TravelCard) | รับ/ข้าม คำแนะนำ เตือนออกเดินทาง เมื่อนัดชนหรือต้องเดินทาง (+จำเวลาเดินทาง) | POST secretary/calendar/items {origin:conflict} · POST …/travel/confirm · …/travel/dismiss | L/modules/calendar/items.ts:159 `createItem` · L/modules/calendar/travel-svc.ts:91 `confirmTravel` · :110 `dismissTravel` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ประโยชน์ต่ำ — ปิดได้พร้อมข้อ เพิ่มเตือน |
| G3-13 | calendar/settings | ตั้งสรุปเช้า/เย็น + เลือกแหล่งข้อมูลที่แสดงในปฏิทิน | GET/PUT secretary/calendar/prefs | L/modules/calendar/prefs.ts:54 `getPrefs` · :82 `setPrefs` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ความชอบส่วนตัว |
| G3-14 | calendar/settings | แก้/ลบ กฎเวลาเดินทางที่จำไว้ | GET …/travel/rules · PUT/DELETE …/travel/rules/[typeKey] | L/modules/calendar/travel-svc.ts:120 `putTravelRule` · :127 `deleteTravelRule` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ความชอบส่วนตัว |
| G3-15 | calendar/google | เชื่อม Google Calendar (ยินยอมผ่าน Google Sign-In) | POST secretary/calendar/google/connect | L/modules/calendar/google.ts:281 `connectGoogle` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | การยินยอมบัญชี Google ของตัวคน |
| G3-16 | calendar/google | เลือกปฏิทินที่นำเข้า · ชนิดที่ส่งออก · ปฏิทินปลายทาง | GET/PUT secretary/calendar/google | L/modules/calendar/google.ts:147 `googleStatus` · :337 `updateGoogle` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | บัญชี Google ของตัวคน |
| G3-17 | calendar/google · calendar/index | ซิงก์ Google ตอนนี้ | POST secretary/calendar/google/sync | L/modules/calendar/google.ts:774 `syncGoogle` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | บัญชี Google ของตัวคน |
| G3-18 | calendar/google | ตัดการเชื่อม Google | DELETE secretary/calendar/google | L/modules/calendar/google.ts:834 `disconnectGoogle` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | บัญชี Google ของตัวคน |
| G3-19 | calendar/device | ขอสิทธิ์ปฏิทินในเครื่อง · เลือกปฏิทินที่อ่าน · ส่งออกนัดลงเครื่อง · ยกเลิก | ไม่มีเส้น (expo-calendar ในเครื่อง · อ่าน GET secretary/calendar/items เพื่อส่งออก) | apps/mobile/src/lib/device-sync.ts:8 `runDeviceExportSync` | ในเครื่อง | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | สิทธิ์ของระบบปฏิบัติการบนเครื่อง ข้อมูลไม่ขึ้นเซิร์ฟเวอร์ |
| G3-20 | AddCalSheet | เลือกดีล/ผู้ติดต่อที่จะผูกกับเตือน | GET /api/mobile/crm/deals | L/modules/crm/mobile.ts:121 `myDeals` | ไม่ | มี (op `deals.list`) | ได้ `crm_list_deals` | **มีแล้ว** |  |

## G4. แชทลูกค้า (กล่องแชทของระบบ CHAT)

จอ (3): `customers/index.tsx` · `customers/[id]/index.tsx` · `customers/[id]/info.tsx`

ไม่นับ: โทรออก/เปิดลิงก์/เปิดไฟล์เสียงด้วย `Linking` (ทำบนเครื่อง ไม่มีเส้น)

การกระทำ 18 · เปลี่ยนข้อมูล 14 · มีแล้ว 6 · ไม่ควรเปิด 5 · ช่องว่าง 7

| # | จอ/คอมโพเนนต์ | การกระทำ | เส้น mobile | ฟังก์ชันเซิร์ฟเวอร์ (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | REST op | เครื่องมือ MCP | ผล | หมายเหตุ |
|---|---|---|---|---|---|---|---|---|---|
| G4-01 | customers/index | ดูรายการแชทลูกค้า · แท็บ · กรองช่องทาง · ค้นหา · โหลดเพิ่ม | GET inbox/conversations · inbox/systems · inbox/routing | L/modules/chat/service.ts:2107 `listConversations` | ไม่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `chat_list_conversations` · `chat_unread_conversations` | **มีแล้ว** |  |
| G4-02 | customers/index (ปัดลบ) | ลบ (ซ่อน) แชทออกจากรายการ | DELETE inbox/conversations/[id] | L/modules/chat/service.ts:2269 `hideConversation` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ประโยชน์ต่ำ |
| G4-03 | customers/[id] | เปิดห้อง: อ่านข้อความ + โหลดข้อความเก่า + ข้อมูลลูกค้า | GET inbox/conversations/[id] | L/modules/chat/service.ts:2160 `getThread` | ไม่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `chat_get_thread` | **มีแล้ว** |  |
| G4-04 | customers/[id] | ทำเครื่องหมายอ่านแล้ว | POST inbox/conversations/[id]/read | L/modules/chat/service.ts:2358 `markRead` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | สถานะอ่านของพนักงาน — agent อ่านแล้วไม่ควรล้างตัวเลขค้างของคน |
| G4-05 | customers/[id] (Composer) | ตอบลูกค้าด้วยข้อความ | POST inbox/conversations/[id]/reply | L/modules/chat/service.ts:1533 `sendReply` | ใช่ | บางส่วน (ประตู `send_customer_message` = ข้อเสนอ · `/api/v1/chat/replies` แค่สะท้อนคำตอบจากระบบนอก ไม่ส่งออกช่องทาง) | บางส่วน `send_customer_message`: ต้องตั้งระดับ chat เป็น DRAFT (ค่าเริ่มต้น READ) · เฉพาะลูกค้าที่ผูกสมาชิก/CRM แล้ว · ห้องที่ปิดแล้วส่งไม่ได้ | **ช่องว่าง** |  |
| G4-06 | customers/[id] (Composer) | ส่งรูป/ไฟล์ให้ลูกค้า | POST inbox/attachments + …/reply {attachments} | L/storage/service.ts:209 `uploadFile` · L/modules/chat/service.ts:1533 `sendReply` | ใช่ | ไม่มี (`/api/v1/chat/attachments` เป็นฝั่งลูกค้า/widget) | ไม่ได้ | **ช่องว่าง** |  |
| G4-07 | customers/[id] (Composer) | เขียนบันทึกภายใน (ลูกค้าไม่เห็น) | POST inbox/conversations/[id]/reply {isInternal} | L/modules/chat/service.ts:1533 `sendReply` | ใช่ | บางส่วน (`/api/v1/chat/replies` รับ `isInternal` แต่ใช้กุญแจลับของแชทและอ้างลูกค้าด้วย externalUserId) | ไม่ได้ | **ช่องว่าง** |  |
| G4-08 | customers/[id] · customers/[id]/info | รับเรื่องเอง / มอบหมายให้พนักงาน | POST inbox/conversations/[id]/assign (+ GET inbox/staff) | L/modules/chat/service.ts:2302 `assign` · L/modules/chat/routing.ts:111 `eligibleResponders` | ใช่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `chat_assign_conversation` (ข้อเสนอ · รับชื่อพนักงานได้) | **มีแล้ว** |  |
| G4-09 | customers/[id]/info | เปลี่ยนสถานะ (เปิด / รอ / ปิดเรื่อง / เปิดใหม่) | POST inbox/conversations/[id]/status | L/modules/chat/service.ts:2210 `setStatus` | ใช่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `chat_set_conversation_status` (ข้อเสนอ) | **มีแล้ว** |  |
| G4-10 | customers/[id]/info | ผูกลูกค้ากับสมาชิก (ค้นสมาชิกแล้วเลือก) / เลิกผูก | POST inbox/conversations/[id]/contact · GET /api/mobile/member/search | L/modules/chat/service.ts:2430 `linkCustomer` · L/modules/member/staff-app.ts:100 `staffSearch` | ใช่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `chat_link_customer` (ผูกด้วยเบอร์โทร · ไม่มีเลิกผูก) + `member_search` | **มีแล้ว** | เลิกผูกยังทำไม่ได้ |
| G4-11 | customers/[id]/info | ส่งต่อเรื่องให้คนอื่น (พร้อมโน้ต) | POST inbox/conversations/[id]/handoff | L/modules/chat/routing.ts:371 `handoff` | ใช่ | ไม่มี | บางส่วน (ใช้ `chat_assign_conversation` แทนได้ แต่ไม่มีโน้ตส่งต่อ/แจ้งเตือนแบบ handoff) | **ช่องว่าง** |  |
| G4-12 | customers/[id] · info | เรียกคนช่วยเข้าห้อง | POST inbox/conversations/[id]/helpers | L/modules/chat/routing.ts:332 `callHelper` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G4-13 | customers/[id] | ขอให้ AI ร่างคำตอบ แล้วกดใช้/แก้ร่าง | POST inbox/conversations/[id]/ai-suggest | L/modules/chat/ai-suggest.ts:336 `suggestReply` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ซ้ำซ้อน — agent ภายนอกเป็นผู้ร่างเอง |
| G4-14 | customers/[id] | แปลข้อความของลูกค้า | POST inbox/conversations/[id]/messages/[mid]/translate | L/modules/chat/translate.ts:160 `translateMessage` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ซ้ำซ้อน — agent แปลเองได้ |
| G4-15 | customers/[id] (Composer) | แปลร่างก่อนส่ง | POST inbox/conversations/[id]/translate-draft | L/modules/chat/translate.ts:245 `translateDraft` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ซ้ำซ้อน — agent แปลเองได้ |
| G4-16 | customers/[id] (Composer) | เลือกข้อความตอบด่วนมาใส่ช่องพิมพ์ | GET inbox/quick-replies · POST inbox/quick-replies/[id]/apply | L/modules/chat/quick-reply.ts:283 `listQuickReplies` · :527 `applyQuickReply` | ไม่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | agent ควรใช้ถ้อยคำมาตรฐานของร้านได้ |
| G4-17 | customers/[id]/info | สร้างงาน (การ์ดบอร์ดงาน) จากแชทนี้ | POST inbox/conversations/[id]/task | L/modules/chat/task-from-chat.ts:338 `createTaskFromChat` | ใช่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `kanban_card_from_chat` (ข้อเสนอ · ไม่มี op REST ของ kanban) | **มีแล้ว** |  |
| G4-18 | customers/[id]/info | สั่งเลขาเรื่องลูกค้ารายนี้ (เปิดห้องงานพร้อมบริบทแชท) | POST secretary/rooms {context} | L/ai/secretary/rooms.ts:155 `startRoom` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | agent ซ้อน agent |

## G5. แชททีม + พนักงาน

จอ (6): `secretary/staff/index.tsx` (รายการแชททีม) · `secretary/staff/[membershipId].tsx` · `secretary/team/[id]/index.tsx` · `secretary/team/[id]/settings.tsx` · `secretary/team/add.tsx` · `secretary/team/new-group.tsx`

คอมโพเนนต์ร่วม: `secretary/InviteRow` · `team/GroupPhoto`

การกระทำ 22 · เปลี่ยนข้อมูล 18 · มีแล้ว 0 · ไม่ควรเปิด 12 · ช่องว่าง 10

| # | จอ/คอมโพเนนต์ | การกระทำ | เส้น mobile | ฟังก์ชันเซิร์ฟเวอร์ (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | REST op | เครื่องมือ MCP | ผล | หมายเหตุ |
|---|---|---|---|---|---|---|---|---|---|
| G5-01 | staff/index | ดูรายการแชททีม · คนในร้าน · คำเชิญที่ค้าง | GET secretary/team | L/team-chat/service.ts:152 `listThreads` | ไม่ | ไม่มี (`/api/v1/teams` คือทีมขายของ CRM ไม่ใช่แชททีม) | ไม่ได้ (`meeting_*` เป็นของระบบ Meeting — ตาราง MeetingChannel คนละชุดกับ TeamThread) | **ช่องว่าง** |  |
| G5-02 | staff/index | เปิดแชท 1:1 กับคนในร้าน | POST secretary/team/direct | L/team-chat/service.ts:229 `openDirect` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G5-03 | team/[id] | อ่านข้อความในห้อง + โหลดเก่า/ใหม่ (poll) | GET secretary/team/threads/[id] · …/messages | L/team-chat/service.ts:329 `getThread` · :387 `listMessages` | ไม่ | ไม่มี | ไม่ได้ (`meeting_*` เป็นของระบบ Meeting — ตาราง MeetingChannel คนละชุดกับ TeamThread) | **ช่องว่าง** |  |
| G5-04 | team/[id] | ส่งข้อความ / รูป / ไฟล์ ในแชททีม | POST secretary/team/threads/[id]/messages (+ secretary/team/attachments) | L/team-chat/service.ts:444 `sendMessage` · :435 `rememberUpload` | ใช่ | ไม่มี | ไม่ได้ (`meeting_*` เป็นของระบบ Meeting — ตาราง MeetingChannel คนละชุดกับ TeamThread) | **ช่องว่าง** |  |
| G5-05 | team/[id] | ทำเครื่องหมายอ่านแล้ว | POST secretary/team/threads/[id]/read | L/team-chat/service.ts:511 `markRead` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | สถานะอ่านของตัวคน |
| G5-06 | team/[id] | ลบข้อความของตัวเอง | DELETE secretary/team/threads/[id]/messages/[messageId] | L/team-chat/service.ts:500 `deleteMessage` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ประโยชน์ต่ำ |
| G5-07 | team/[id] · team/[id]/settings | ปิด/เปิดเสียงห้อง | PATCH secretary/team/threads/[id] {muted} | L/team-chat/service.ts:521 `setMuted` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ความชอบส่วนตัว |
| G5-08 | team/new-group | สร้างกลุ่ม (ชื่อ · สมาชิก · รูป) | POST secretary/team/threads (+ team/attachments) | L/team-chat/service.ts:285 `createGroup` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G5-09 | team/[id]/settings | เปลี่ยนชื่อ/รูปกลุ่ม | PATCH secretary/team/threads/[id] | L/team-chat/service.ts:550 `updateGroup` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ประโยชน์ต่ำ |
| G5-10 | team/[id]/settings | เพิ่มสมาชิกเข้ากลุ่ม | POST secretary/team/threads/[id]/members | L/team-chat/service.ts:572 `addGroupMembers` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G5-11 | team/[id]/settings | เอาสมาชิกออกจากกลุ่ม | DELETE secretary/team/threads/[id]/members/[userId] | L/team-chat/service.ts:604 `removeGroupMember` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G5-12 | team/[id]/settings | ตั้ง/ถอด ผู้ดูแลกลุ่ม | PUT secretary/team/threads/[id]/members/[userId] | L/team-chat/service.ts:619 `setGroupAdmin` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | มอบอำนาจในกลุ่ม = คน |
| G5-13 | team/[id]/settings | ออกจากกลุ่ม | POST secretary/team/threads/[id]/leave | L/team-chat/service.ts:631 `leaveGroup` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | การตัดสินใจของตัวคน |
| G5-14 | team/add | ค้นผู้ใช้ด้วยเบอร์โทร (เลือกจากสมุดโทรศัพท์ได้) | POST secretary/team/lookup | L/team-chat/service.ts:680 `lookupPhone` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | กันการไล่เดาเบอร์ (มีเพดานต่อคน/ร้าน/วัน + audit) |
| G5-15 | team/add | เพิ่มคนเข้าทีมด้วยเบอร์ (ส่งคำเชิญในแอป) · แชร์ลิงก์ชวนติดตั้ง | POST secretary/team/members | L/team-chat/service.ts:700 `addByPhone` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | รับคนใหม่เข้ากิจการ = เปิดสิทธิ์เข้าถึง |
| G5-16 | staff/index | ยกเลิกคำเชิญที่ค้าง | DELETE secretary/staff/invites/[id] | L/staff/invite.ts:338 `cancelInvite` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | จัดการสิทธิ์เข้ากิจการ |
| G5-17 | InviteRow (หน้าเลขา) | กดรับคำเชิญเข้ากิจการ | GET secretary/invites/pending · POST secretary/invites/accept | L/staff/invite.ts:512 `pendingInvitesForUser` · :526 `acceptInvite` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ผู้ถูกเชิญต้องกดรับเอง |
| G5-18 | staff/[membershipId] · settings/log | ดูรายชื่อพนักงาน + บทบาท/สาขา/ระดับสิทธิ์ | GET secretary/staff (+ secretary/access · inbox/staff) | L/staff/service.ts:285 `listStaffAccess` · L/staff/levels.ts:150 `staffViewOf` | ไม่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | agent ไม่รู้ว่าในร้านมีใครบ้าง (จำเป็นต่อการมอบหมาย/ส่งข้อความ) |
| G5-19 | staff/[membershipId] | แก้บทบาท · สาขา · ระดับต่อระบบ · ระดับแชทลูกค้า | PUT secretary/staff/[membershipId] | L/staff/levels.ts:186 `setStaffLevels` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | จัดการสิทธิ์ |
| G5-20 | staff/[membershipId] | ตั้งเป็น คุยอย่างเดียว | PUT secretary/team/members/[membershipId]/chat-only | L/staff/service.ts:565 `updateStaffAccess` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | จัดการสิทธิ์ |
| G5-21 | staff/[membershipId] | ระงับพนักงาน | POST secretary/staff/[membershipId]/suspend | L/staff/levels.ts:240 `suspendStaff` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | จัดการสิทธิ์ |
| G5-22 | staff/[membershipId] | เอาพนักงานออกจากกิจการ | POST secretary/staff/[membershipId]/remove | L/staff/levels.ts:248 `removeStaff` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | จัดการสิทธิ์ |

## G6. กิจการ

จอ (2): `business/new.tsx` · `business/[tenantId]/settings.tsx`

คอมโพเนนต์ร่วม: `secretary/BusinessSwitcherSheet` · `SystemCatalogGrid` · `SysStrip` · `SecTopBar`

การกระทำ 13 · เปลี่ยนข้อมูล 10 · มีแล้ว 1 · ไม่ควรเปิด 8 · ช่องว่าง 4

| # | จอ/คอมโพเนนต์ | การกระทำ | เส้น mobile | ฟังก์ชันเซิร์ฟเวอร์ (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | REST op | เครื่องมือ MCP | ผล | หมายเหตุ |
|---|---|---|---|---|---|---|---|---|---|
| G6-01 | business/new | สร้างกิจการใหม่ (ชื่อ · ประเภท · ระบบเริ่มต้น) | POST secretary/tenants/create | L/mobile/tenants.ts:58 `createTenantFromApp` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | สร้างกิจการ/ความเป็นเจ้าของใหม่ — การเชื่อม MCP ผูกกับร้านเดียว |
| G6-02 | BusinessSwitcherSheet · business/[tenantId]/settings | สลับกิจการที่ใช้งาน | ไม่มีเส้น (เปลี่ยน X-Tenant-Id ในเครื่อง → GET /api/mobile/me) | apps/mobile/src/lib/auth-context.tsx `switchTenant` | ในเครื่อง | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | สถานะของแอปบนเครื่อง · คีย์/การเชื่อมผูกร้านอยู่แล้ว |
| G6-03 | business/[tenantId]/settings | ดูโปรไฟล์กิจการ (ชื่อ · ประเภท · ข้อมูลเอกสาร · เวลาทำการ) | GET secretary/business | L/mobile/business-profile.ts:109 `getBusinessProfile` | ไม่ | บางส่วน (`GET /api/v1/me` คืนแค่ id · name · slug) | บางส่วน (`chat_business_hours` เฉพาะเวลาทำการของแชท) | **ช่องว่าง** |  |
| G6-04 | business/[tenantId]/settings | แก้ข้อมูลพื้นฐาน · ที่อยู่/เบอร์/เลขผู้เสียภาษี/สาขา · เวลาทำการ | PATCH secretary/business | L/mobile/business-profile.ts:152 `updateBusinessProfile` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** |  |
| G6-05 | business/[tenantId]/settings | เปลี่ยน / เอาโลโก้ออก | POST/DELETE secretary/business/logo | L/mobile/business-profile.ts:238 `setBusinessLogo` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | ประโยชน์ต่ำ |
| G6-06 | business/[tenantId]/settings | เปิด/ปิด ให้ส่งออกนัดลูกค้าไปปฏิทินส่วนตัว | PATCH secretary/business {calendar} | L/modules/calendar/shop-policy.ts:31 `setShopPolicy` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | นโยบายข้อมูลส่วนบุคคลของร้าน = เจ้าของ |
| G6-07 | business/[tenantId]/settings | ขอลบกิจการ (พิมพ์ชื่อยืนยัน) | POST secretary/business/deletion | L/mobile/business-danger.ts:40 `requestBusinessDeletion` (OWNER) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ทำลายข้อมูลทั้งร้าน |
| G6-08 | business/[tenantId]/settings | ยกเลิกการลบกิจการ | DELETE secretary/business/deletion | L/mobile/business-danger.ts:52 `cancelBusinessDeletion` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | คู่ของการลบ |
| G6-09 | business/[tenantId]/settings | ส่งออกข้อมูลทั้งกิจการ (ลิงก์ดาวน์โหลดครั้งเดียว) | POST secretary/business/export | L/mobile/business-danger.ts:61 `issueExportToken` (OWNER) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ข้อมูลส่วนบุคคลทั้งร้านออกนอกระบบ |
| G6-10 | SecTopBar · SysStrip | ดูระบบที่ร้านเปิด แล้วแตะเปิดระบบ (ไป WebView) | GET secretary/systems | src/app/api/mobile/secretary/systems/route.ts (L/core/nav-systems.ts:85 `orderNavKeys`) | ไม่ | มี (ประตู `/api/v1/ai/tools/<name>`) | ได้ `list_systems` | **มีแล้ว** |  |
| G6-11 | BusinessSwitcherSheet (โหมดจัดเรียง) | จัดลำดับไอคอนระบบ | PUT secretary/systems/order | L/core/user-preferences.ts:121 `setSystemOrder` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ความชอบส่วนตัวของคน |
| G6-12 | BusinessSwitcherSheet (SystemCatalogGrid) | ดูแคตตาล็อกระบบ + เปิดใช้ระบบใหม่ | GET/POST secretary/systems/catalog {on:true} | L/mobile/system-catalog.ts:25 `systemCatalog` · :40 `setSystemOn` | ใช่ | ไม่มี | ไม่ได้ (`open_system` เสนอเปิดระบบได้ในแอป แต่ถูกตัดออกจาก MCP — L/mcp/tools.ts:67) | **ช่องว่าง** |  |
| G6-13 | BusinessSwitcherSheet | ปิดระบบ (ยืนยัน) | POST secretary/systems/catalog {on:false} | L/mobile/system-catalog.ts:40 `setSystemOn` (OWNER) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ตัดการใช้งานทั้งระบบของร้าน = เจ้าของ |

## G7. บัญชีผู้ใช้ / เข้าสู่ระบบ

จอ (5): `login.tsx` · `signup.tsx` · `otp.tsx` · `phone.tsx` · `dna.tsx`

`sessions.tsx` ถูกนับในกลุ่ม G1 เพราะเนื้อหาจริงคือรายการบทสนทนา (`/api/mobile/conversations`) ไม่ใช่เซสชันการเข้าสู่ระบบ

การกระทำ 13 · เปลี่ยนข้อมูล 13 · มีแล้ว 0 · ไม่ควรเปิด 13 · ช่องว่าง 0

| # | จอ/คอมโพเนนต์ | การกระทำ | เส้น mobile | ฟังก์ชันเซิร์ฟเวอร์ (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | REST op | เครื่องมือ MCP | ผล | หมายเหตุ |
|---|---|---|---|---|---|---|---|---|---|
| G7-01 | login | ขอรหัส OTP ทางอีเมล | POST /api/mobile/auth/otp | L/core/auth.ts:21 `requestLogin` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันตัวตนของคนบนเครื่อง |
| G7-02 | login · otp | ยืนยันรหัส OTP อีเมล → ได้โทเคน | POST /api/mobile/auth/verify | L/core/auth.ts:73 `verifyOtp` · L/mobile/auth.ts:23 `issueMobileToken` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันตัวตนของคนบนเครื่อง |
| G7-03 | login | เข้าด้วย Apple | POST /api/mobile/auth/apple | L/mobile/auth.ts:23 `issueMobileToken` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันตัวตนของคนบนเครื่อง |
| G7-04 | login | เข้าด้วย Google | POST /api/mobile/auth/google | L/mobile/auth.ts:23 `issueMobileToken` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันตัวตนของคนบนเครื่อง |
| G7-05 | login (ลิงก์เข้าแอป) | แลกรหัสเข้าสู่ระบบครั้งเดียว | POST /api/mobile/auth/exchange | L/mobile/auth.ts:146 `consumeLoginCode` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันตัวตนของคนบนเครื่อง |
| G7-06 | signup · login | ขอรหัส SMS | POST /api/mobile/auth/sms/request | L/core/phone-auth.ts:199 `requestPhoneOtp` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันตัวตนของคนบนเครื่อง |
| G7-07 | otp | ยืนยันรหัส SMS → เข้า/สมัคร | POST /api/mobile/auth/sms/verify | L/core/phone-auth.ts:262 `verifyPhoneOtp` · :308 `signupWithPhone` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันตัวตนของคนบนเครื่อง |
| G7-08 | phone · settings/account | ผูกเบอร์โทรกับบัญชี | POST /api/mobile/auth/phone/link | L/core/phone-auth.ts:349 `linkPhoneToUser` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันตัวตนของคนบนเครื่อง |
| G7-09 | settings/account · BusinessSwitcherSheet · phone · business/new | ออกจากระบบ | POST /api/mobile/auth/logout | L/mobile/auth.ts:44 `revokeMobileToken` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | เพิกถอนเซสชันของเครื่อง |
| G7-10 | (app)/_layout (อัตโนมัติหลังเข้าสู่ระบบ) | ลงทะเบียนรับแจ้งเตือน (push token) | POST /api/mobile/push/register | src/app/api/mobile/push/register/route.ts:19 (upsert `PushDevice`) | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | โทเคนของเครื่อง |
| G7-11 | dna | ตั้งชื่อกิจการแรก | POST /api/mobile/tenants | L/mobile/tenants.ts:23 `createTenantForUser` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ขั้นตั้งต้นบัญชีของเจ้าของ |
| G7-12 | dna | ตอบคำถามธุรกิจ → ได้แผนระบบที่แนะนำ | GET /api/mobile/dna/questions · POST /api/mobile/dna/answers | L/dna/apply.ts:29 `saveDnaFacts` · :42 `proposeBlueprint` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ขั้นตั้งต้นบัญชีของเจ้าของ |
| G7-13 | dna | ยืนยันใช้แผน (เปิดระบบตามแผน) | POST /api/mobile/dna/apply | L/dna/apply.ts:175 `applyBlueprint` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ขั้นตั้งต้นบัญชีของเจ้าของ |

## G8. CRM native + สมาชิก native (สรุปจาก INVENTORY-crm.md §5 และ INVENTORY-member.md §5 — ไม่ได้สำรวจซ้ำ)

จอ (7): `crm/index.tsx` · `crm/tasks.tsx` · `crm/call-log.tsx` · `crm/scan-card.tsx` · `member/index.tsx` · `member/[customerId].tsx` · `member/stamp.tsx`

คอลัมน์ REST/MCP ยกมาจากตารางความครอบคลุมของสองไฟล์นั้น (CRM A009/A010/A038/A058/A070–A072 · สมาชิก members.search/summary · stamps.progress/add) · การตัดสิน ไม่ควรเปิด ของ 3 แถวเป็นของรอบนี้

การกระทำ 12 · เปลี่ยนข้อมูล 6 · มีแล้ว 7 · ไม่ควรเปิด 3 · ช่องว่าง 2

| # | จอ/คอมโพเนนต์ | การกระทำ | เส้น mobile | ฟังก์ชันเซิร์ฟเวอร์ (ไฟล์:บรรทัด) | เปลี่ยนข้อมูล | REST op | เครื่องมือ MCP | ผล | หมายเหตุ |
|---|---|---|---|---|---|---|---|---|---|
| G8-01 | crm/index | ดูดีลของฉัน + กรองขั้น + เปิดดีลเดียว (โทรออกด้วย tel:) | GET /api/mobile/crm/deals · …/deals/[id] | L/modules/crm/mobile.ts:121 `myDeals` · :143 `dealDetail` | ไม่ | มี (op `deals.list` · `deals.get`) | ได้ `crm_list_deals` · `crm_deal_360` | **มีแล้ว** |  |
| G8-02 | crm/tasks | ดูงานวันนี้ / เลยกำหนด / เสร็จแล้ว | GET /api/mobile/crm/tasks | L/modules/crm/mobile.ts:180 `todayTasks` | ไม่ | มี (op `activities.list`) | ได้ `crm_list_activities` | **มีแล้ว** |  |
| G8-03 | crm/tasks | ติ๊กงานเสร็จ | POST /api/mobile/crm/tasks/[id]/complete | L/modules/crm/mobile.ts:220 `completeTask` | ใช่ | มี (op `activities.complete`) | ได้ `crm_complete_activity` (ข้อเสนอ) | **มีแล้ว** |  |
| G8-04 | crm/call-log | บันทึกสาย (ผล · ทิศทาง · ระยะเวลา · โน้ต · งานถัดไป) | GET/POST /api/mobile/crm/call-log | L/modules/crm/mobile.ts:234 `callPrompt` · :267 `callOnce` | ใช่ | บางส่วน (op `activities.log` — บันทึกเป็นกิจกรรม CALL) | บางส่วน `crm_log_activity` (ข้อเสนอ) | **ช่องว่าง** | สรุปจาก INVENTORY-crm.md A038 |
| G8-05 | crm/scan-card | สแกนนามบัตร (รูป) → ร่างผู้ติดต่อ | POST /api/mobile/crm/scan-card | L/mobile/crm-routes.ts:51 `runMobileCrm` | ใช่ | ไม่มี | ไม่ได้ | **ช่องว่าง** | สรุปจาก INVENTORY-crm.md A070 (N11) |
| G8-06 | crm/scan-card | รับร่างเป็นผู้ติดต่อ | POST /api/mobile/crm/scan-card/[proposalId]/accept | L/mobile/crm-routes.ts:51 `runMobileCrm` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | ยืนยันร่างที่ AI อ่านจากรูป = คน (agent สร้างผู้ติดต่อผ่านเครื่องมือ CRM ได้อยู่แล้ว) |
| G8-07 | crm/scan-card | ทิ้งร่าง | POST /api/mobile/crm/scan-card/[proposalId]/reject | L/mobile/crm-routes.ts:51 `runMobileCrm` | ใช่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | คู่ของการรับร่าง |
| G8-08 | member/index | ค้นสมาชิก | GET /api/mobile/member/search | L/modules/member/staff-app.ts:100 `staffSearch` | ไม่ | มี (op `members.search`) | ได้ `member_search` | **มีแล้ว** |  |
| G8-09 | member/index | สแกน QR / พิมพ์รหัสบัตรสมาชิก → เปิดการ์ด | POST /api/mobile/member/scan | L/modules/member/staff-app.ts:113 `staffScan` | ไม่ | ไม่มี | ไม่ได้ | **ไม่ควรเปิด** | งานหน้าร้านที่ต้องเห็นบัตรจริง (token อายุ 24 ชม.) — ค้นด้วยชื่อ/เบอร์แทนได้ |
| G8-10 | member/[customerId] | ดูการ์ดสรุปสมาชิก (แต้ม · voucher · สแตมป์ · ประวัติ) | GET /api/mobile/member/summary | L/modules/member/staff-app.ts:166 `staffSummary` | ไม่ | มี (op `members.summary`) | ได้ `member_summary` | **มีแล้ว** |  |
| G8-11 | member/stamp | ดูการ์ดสแตมป์ของสมาชิก | GET /api/mobile/member/stamp | L/modules/member/staff-app.ts:142 `staffStampCards` | ไม่ | มี (op `stamps.progress`) | ได้ `member_stamp_progress` | **มีแล้ว** |  |
| G8-12 | member/stamp | ประทับสแตมป์ (+PIN พนักงาน) | POST /api/mobile/member/stamp | L/modules/member/staff-app.ts:211 `staffStamp` | ใช่ | มี (op `stamps.add`) | ได้ `member_stamps_add` (ข้อเสนอ) | **มีแล้ว** |  |

## 9. รายการช่องว่างรวม — เรียงตามประโยชน์ต่อผู้ช่วยภายนอก

หลักเรียง: งานที่เจ้าของร้านน่าจะสั่งผู้ช่วยภายนอกบ่อยและทำแทนคนได้จริงขึ้นก่อน · งานอ่านที่ทำให้ผู้ช่วยไม่ทำซ้ำ/ไม่หลงทางตามมา · งานตั้งค่าที่นาน ๆ ครั้งอยู่ท้าย (ลำดับเป็นความเห็นของรอบนี้ **[อนุมาน]**) · ทุกข้อ: งานเขียนต้องเป็นข้อเสนอให้คนยืนยันตามทางเดิม (`createProposal` `L/ai/proposals.ts:243`) ยกเว้นที่ระบุ

| ลำดับ | ช่องว่าง | แถวที่เกี่ยว | ต้องเพิ่มอะไร | เพิ่มที่ไหน |
|---:|---|---|---|---|
| 1 | **ตอบแชทลูกค้า** ให้ครบ (ลูกค้าที่ยังไม่ผูกสมาชิก · ไฟล์แนบ · บันทึกภายใน) | G4-05 · G4-06 · G4-07 | ขยาย `send_customer_message` หรือเพิ่มเครื่องมือ `chat_send_reply` (รับ `attachments` · `isInternal`) ลง kind `chat.send` · บันทึกภายในไม่ถึงลูกค้า จึงพิจารณาให้เขียนได้โดยความเสี่ยงต่ำกว่า · ข้อจำกัด "ต้องผูกสมาชิก/CRM ก่อน" (R-K15) เป็นมติเดิม ต้องให้เจ้าของตัดสินก่อนคลาย · ค่าเริ่มต้นระดับ chat = READ ทำให้เครื่องมือนี้ไม่ถูกยื่นจนกว่าเจ้าของจะตั้ง DRAFT | `L/ai/tools.ts:1509` · `L/ai/tools-write-chat.ts` · `dispatchChatSend` ใน `L/ai/proposals.ts` · บริการ `sendReply` `L/modules/chat/service.ts:1533` · ทางยาว: สร้างทะเบียน op ของ chat (`src/lib/modules/chat/api/**`) |
| 2 | **สร้าง/แก้/ยกเลิก เตือนความจำและนัด** | G3-04 · G3-05 · G3-06 | มีเครื่องมือครบแล้วแต่เป็นแบบเขียนทันที จึงถูกตัดจาก MCP — เพิ่มคู่แบบข้อเสนอ (เช่น kind `calendar.item.create/update/cancel`) หรือยอมให้การเชื่อม OAuth ของคนเขียนปฏิทินของตัวเองได้ (ต้องตัดสินเชิงนโยบาย — ขัดกับกติกา "ผู้ช่วยภายนอกเปลี่ยนข้อมูลเองไม่ได้เลย" ที่หัว `L/mcp/tools.ts:157-159`) | `L/ai/tools-calendar.ts:40-83` · `L/ai/tool-access.ts:112-114` · `L/ai/kind-tables.ts` · บริการ `L/modules/calendar/items.ts:159,203,263` |
| 3 | **ติ๊กเสร็จ / เปิดกลับ / เลื่อน เตือน** | G3-07 · G3-08 · G3-09 | เครื่องมือใหม่ `calendar_done` · `calendar_reopen` · `calendar_snooze` (ยังไม่มีแม้ในแอป) | `L/ai/tools-calendar.ts` + `L/ai/skills.ts:796` (สกิล `calendar`) · บริการ `items.ts:271,299,310` |
| 4 | **แชททีม: ดูห้อง · อ่าน · ส่งข้อความ · เปิดแชท 1:1** | G5-01 – G5-04 | ชุดเครื่องมือใหม่ `team_list_threads` · `team_messages` · `team_open_direct` · `team_send_message` (เขียน = ข้อเสนอ) + สกิลใหม่ · ต้องเพิ่มโมดูลในตารางระดับต่อระบบ (แบบ `meeting: OFF` เป็นค่าเริ่มต้น) เพราะเป็นบทสนทนาภายในของคน | ไฟล์ใหม่ `L/ai/tools-team.ts` · `L/ai/skills.ts` · `L/ai/tool-access.ts` (`memberOnly`) · `L/ai/secretary/access-rules.ts:17,35` · บริการ `L/team-chat/service.ts:152,229,387,444` |
| 5 | **ดูสถานะข้อเสนอที่ตัวเองสร้าง** (ค้าง · อนุมัติ · ปฏิเสธ · หมดอายุ) และบันทึกผล | G1-14 · G2-07 | เครื่องมืออ่าน `leka_proposal_status` / `leka_my_proposals` จำกัดเฉพาะห้องของการเชื่อมนั้น (`k~…` / `u~<userId>~…`) — ไม่เปิดข้อเสนอของคนอื่น | `L/mcp/feedback.ts` (แบบเดียวกับ `leka_case_status`) · อ่านจาก `L/ai/proposals.ts:291` · `L/ai/secretary/actions.ts:463` |
| 6 | **งานประจำ: ดู · แก้ · หยุด/เปิด · ลบ** | G1-20 · G1-22 · G1-23 · G1-24 | มีแต่ `schedule_task` (สร้าง) — เพิ่ม `scheduled_list` (อ่าน) · `scheduled_update` · `scheduled_delete` (ข้อเสนอ) | `L/ai/tools.ts:878` ข้าง ๆ · สกิล `automation` `L/ai/skills.ts:789` · บริการ `L/ai/scheduled.ts:148,211,222` |
| 7 | **รายชื่อคนในร้าน + บทบาท** (อ่าน) | G5-18 | เครื่องมืออ่าน `staff_list` (ชื่อ · บทบาท · สาขา — ไม่คืนเบอร์/อีเมล) ใช้คู่กับมอบหมายแชท/งาน/ส่งข้อความทีม | `L/staff/service.ts:285` · จัดเข้า CORE หรือสกิลใหม่ใน `L/ai/skills.ts` |
| 8 | **ข้อความตอบด่วนของร้าน** (อ่าน + หยิบใช้) | G2-16 · G4-16 | เครื่องมืออ่าน `chat_quick_replies` + ตัวเลือก `quickReplyId` ใน `send_customer_message` | `L/ai/tools-chat.ts` · บริการ `L/modules/chat/quick-reply.ts:283,527` |
| 9 | **ส่งต่อเรื่อง / เรียกคนช่วย ในแชทลูกค้า** | G4-11 · G4-12 | `chat_handoff` · `chat_call_helper` (ข้อเสนอ) | `L/ai/tools-write-chat.ts` · บริการ `L/modules/chat/routing.ts:332,371` |
| 10 | **เรื่องแจ้งทีมงาน: อ่านข้อความ · ตอบ · ยืนยันผล** | G1-26 · G1-28 · G1-29 · G1-30 | ขยาย `leka_case_status` ให้คืนข้อความล่าสุด + เพิ่ม `leka_case_reply` · `leka_case_resolve` (เฉพาะเรื่องที่การเชื่อมนั้นเปิด) | `L/mcp/feedback.ts:39-74` · บริการ `L/support/service.ts:289,370,382` |
| 11 | **จัดกลุ่มแชททีม** (สร้าง · เปลี่ยนชื่อ · เพิ่ม/เอาสมาชิกออก · ลบข้อความ) | G5-06 · G5-08 – G5-11 | ต่อจากข้อ 4: `team_create_group` · `team_update_group` · `team_add_members` · `team_remove_member` · `team_delete_message` | `L/ai/tools-team.ts` (ใหม่) · บริการ `L/team-chat/service.ts:285,500,550,572,604` |
| 12 | **โปรไฟล์กิจการ: อ่าน + แก้** | G6-03 · G6-04 · G6-05 | `business_profile` (อ่าน) · `business_update_profile` (ข้อเสนอ · เลขผู้เสียภาษี/ที่อยู่กระทบเอกสารบัญชี) · ขยาย `GET /api/v1/me` ให้คืนประเภท/เวลาทำการ | `L/mobile/business-profile.ts:109,152,238` · `src/app/api/v1/me/route.ts` |
| 13 | **เปิดใช้ระบบใหม่ให้ร้าน** | G6-12 | มี `open_system` (ข้อเสนอ) อยู่แล้วแต่อยู่ใน `MCP_EXCLUDED_TOOLS` — ถอดออกจากรายการตัด หรือทำตัวแทน MCP | `L/mcp/tools.ts:67` · `L/ai/tools.ts:629` |
| 14 | **ความจำ/สิ่งที่ร้านสอนเลขา** (อ่าน) และ **เพิ่มความรู้** | G2-08 | อ่าน: ถอด `list_memories` ออกจากรายการตัด หรือทำ `leka_memories` · เพิ่มความรู้: วันนี้ผู้ช่วยภายนอกใช้ `kb_create_article` (ข้อเสนอ) ได้ แต่ `remember_fact` / `kb_auto_save` ใช้ไม่ได้ (เขียนทันที) — จอแอปเองไม่มีปุ่มเพิ่มความรู้ จึงไม่นับเป็นแถว | `L/mcp/tools.ts:67` · `L/ai/tools.ts:2481,2566` · `L/ai/tool-access.ts:84-85,118` |
| 15 | **CRM: บันทึกสายให้ครบ · สแกนนามบัตร** | G8-04 · G8-05 | ตาม INVENTORY-crm.md (A038 · A070 / N11): เพิ่ม op บันทึกสายเต็มรูป + op/เครื่องมือรับรูปนามบัตร | `src/lib/modules/crm/api/ops/**` |
| 16 | คำแนะนำเตือนออกเดินทาง (รับ/ข้าม) | G3-12 | ปิดได้เองเมื่อข้อ 2 เสร็จ (สร้างเตือนตรง ๆ) · ถ้าต้องการครบ: `calendar_travel_confirm` | `L/modules/calendar/travel-svc.ts:91,110` |
| 17 | ตั้งค่าแชทลูกค้า (AI แนะนำ/แปล · กฎรับเรื่อง) · ซ่อนแชท · โควตา | G2-14 · G2-17 · G4-02 · G2-06 | ประโยชน์ต่ำ — เลื่อนได้ · ถ้าทำ: `chat_settings_get/update` · `chat_routing_update` (ข้อเสนอ) · `chat_hide_conversation` · `leka_quota` (อ่าน) | `L/modules/chat/ai-settings.ts:30,42` · `routing.ts:135` · `service.ts:2269` · `L/ai/secretary/quota.ts:34` |

รวมแถวช่องว่างที่อ้างในตาราง = 45 (ตรงกับยอดรวม)

### ทางเลือกเชิงโครงสร้าง [อนุมาน]

ช่องว่างข้อ 1–11 เกือบทั้งหมดอยู่ใน 4 พื้นที่ที่ **ยังไม่มีทะเบียน op**: chat · calendar · team-chat · secretary/support ถ้าแผน native ต้องการ "1 ปุ่ม = 1 op = 1 เครื่องมือ" ทางที่สอดคล้องกับ INVENTORY-platform.md §G.2 คือสร้างทะเบียน op ของ 4 พื้นที่นี้ (`defineOp` + `tool:`) แล้วให้ทั้ง `/api/mobile/*` และเครื่องมือ AI วิ่งผ่าน op เดียวกัน แทนการเขียนเครื่องมือมือเพิ่มทีละตัว

## 10. ข้อสังเกตที่ไม่คาดคิด

1. **[อ่านโค้ด] ผู้ช่วยภายนอกอ่านปฏิทินได้แต่สร้างเตือนไม่ได้เลย** — `calendar_add/update/cancel` มีในทะเบียนเครื่องมือและใช้ได้ในแอป แต่เพราะเขียนทันทีจึงถูกตัดทั้งทางคีย์ (`toolVerdict`) และทาง OAuth (`personSurfaceVerdict` `L/mcp/tools.ts:192`) ⇒ ตัวอย่าง "create a reminder" ของโจทย์ทำไม่ได้วันนี้
2. **[อ่านโค้ด] แชททีมของแอปกับระบบ Meeting เป็นข้อมูลคนละชุด** — สกิล `meeting` (8 เครื่องมือ รวม `meeting_post_message`) ทำให้ดูเหมือนผู้ช่วยโพสต์แชททีมได้ แต่จริง ๆ โพสต์ลง `MeetingChannel` ของหน้าเว็บ `/app/sys/[id]/meeting` ไม่ใช่ห้องที่พนักงานเห็นในแอป (`TeamThread`)
3. **[อ่านโค้ด] แก้งานประจำในแอป = ตั้งใหม่แล้วลบของเดิม** (`apps/mobile/app/(app)/secretary/scheduled.tsx:169-185`) ทั้งที่เซิร์ฟเวอร์มี `PUT secretary/scheduled/[id]` รับ `instruction/hourBkk/frequency/days/channels` อยู่แล้ว (`src/app/api/mobile/secretary/scheduled/[id]/route.ts:2`) — ไม่อะตอมมิก: ถ้าลบของเดิมแล้วตั้งใหม่ไม่ผ่านและตั้งคืนก็ล้ม งานหายเงียบ (มี `.catch(() => {})`) และ id/ประวัติ `lastRunDay` ของงานเปลี่ยนทุกครั้งที่แก้
4. **[อ่านโค้ด] มีสองทางอนุมัติข้อเสนอ** — จอแชทรุ่น 1.0 (`chat/[id].tsx:279`) ยังยิง `/api/mobile/proposals/confirm` ส่วนห้องงาน/กล่องรออนุมัติใช้ `secretary/proposals/[id]/approve` ทั้งสองลง `executeProposal` ตัวเดียวกัน แต่ด่านหน้าเป็นคนละไฟล์ (`requireMobile` ตรง กับ `gate()` ของ secretary) — การแก้กติกาอนุมัติต้องแก้สองที่
5. **[อ่านโค้ด] เส้นที่มีบนเซิร์ฟเวอร์แต่ไม่มีจอเรียก** (ค้นชื่อเส้นใน `apps/mobile/app` + `src/components` + `src/lib` ไม่พบจุดเรียก): `secretary/staff/invite` · `secretary/staff/invites` (GET) · `secretary/staff/invites/[id]/resend` · `secretary/rooms/[id]/title` (เปลี่ยนชื่อห้อง) · `secretary/support/upload` · `secretary/me` (ไฟล์ route 2 บรรทัด ไม่ export method) · คอมเมนต์หัว `SecTopBar.tsx:5` ยังอ้างจอ `/secretary/staff/invite` ที่ไม่มีไฟล์แล้ว
6. **[อ่านโค้ด] ด่านสิทธิ์ของหลายเส้นอยู่ในชั้นบริการ ไม่ใช่ที่ route** — เช่น `PUT inbox/routing` ผ่านด่านแค่ "อ่านแชทได้" แล้วให้ `setRules` โยน `ForbiddenError` เอง · `PUT secretary/access` · `PUT secretary/after-hours` · `POST secretary/lessons/[id]/confirm` ใช้ `gate()` ทั่วไปแล้วตรวจ OWNER ในบริการ — สุ่มตรวจ 20 ฟังก์ชัน **ไม่พบจุดที่ขาดการตรวจ** ในรอบนี้ แต่ไม่ได้ไล่ครบทุกเส้น (ดูข้อ 11)
7. **[อ่านโค้ด] `send_customer_message` แคบกว่าปุ่มตอบในแอปมาก** — ต้องระดับ chat = DRAFT (ค่าเริ่มต้น READ) · ลูกค้าต้องผูกสมาชิก/CRM · ห้องต้องไม่ปิด · ไม่มีไฟล์แนบ ⇒ ร้านที่เพิ่งเปิดระบบแชทและยังไม่ได้ตั้งค่าอะไร ผู้ช่วยภายนอกตอบลูกค้าไม่ได้แม้แต่ห้องเดียว
8. **[อ่านโค้ด] จอ "ความรู้" ของแอปไม่มีทางเพิ่มความรู้ด้วยมือ** — มีแต่ยืนยัน/ไม่ใช้สิ่งที่เลขาเรียนรู้เอง การเพิ่มความรู้เกิดได้ทางคุยกับเลขา (`remember_fact`) หรือหน้าเว็บ `/app/kb`

## 11. สิ่งที่หาไม่ได้ / ไม่ได้ยืนยัน [ไม่ทราบ]

- จำนวนเครื่องมือที่คีย์กลางเห็นจริงผ่าน `tools/list` สำหรับสกิล chat/knowledge/automation (ไม่ได้รันเซิร์ฟเวอร์) — คอลัมน์ "มี (ประตู …)" ของเครื่องมือเขียนมืออิงจากการอ่าน `gatewayVerdict` เท่านั้น
- ด่านสิทธิ์ในชั้นบริการของทุกเส้น (สุ่มตรวจ 20 จาก 150+ ฟังก์ชัน) — ไม่ใช่การตรวจความปลอดภัยเต็มรูป
- ไม่ได้นับปุ่มนำทาง/ปุ่มเปิดแผ่น และไม่ได้เทียบกับทะเบียนปุ่ม `apps/mobile/qc/buttons-sec.json` (617 แถว รวมแถวแสดงผล) ทีละแถว — จำนวน "การกระทำ" ในไฟล์นี้จึงน้อยกว่าจำนวนปุ่ม
- `chat_link_customer` เลิกผูกลูกค้าได้หรือไม่ (พารามิเตอร์ที่เห็นมีแค่ `conversationId` + `phone`) — ตีความว่าไม่ได้
- op ของ kanban ที่ตรงกับ `kanban_complete_card` (แถว G3-11 อ้างชื่อเครื่องมือจาก `L/ai/skills.ts` ไม่ได้เปิดดู op)
- แถว G8 ทั้งหมดยกมาจาก INVENTORY-crm.md / INVENTORY-member.md โดยไม่ได้ตรวจซ้ำ ยกเว้นยืนยันว่าไม่มี op รับ token บัตรสมาชิกใต้ `src/lib/modules/member/api` (ค้น `SHARK-MC|cardToken|staffScan` ไม่พบ)
- ผู้ช่วยภายนอกกินโควตาเลขาของร้านหรือไม่ (เกี่ยวกับแถว G2-06)
