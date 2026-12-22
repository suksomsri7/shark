# TRIPS A2.4 c1 — webhook ขาออกของเอเจนซี่ (บริการ + งานส่ง) + หนี้ฝั่งบริการจากรอบ b-จอ · ระดับเต็ม

22 ธ.ค. 2569 · กิ่ง `wip/trips-a2.4c` · ใบ `trips-briefs/A2.4.md` §4 · ผลตรวจใบ `A2.4c-review.md` · มติ OQ280 OQ287 · ข้อสอบ `scripts/qc-trips-a2.4c.mts`

## 1. ทำอะไร
| ไฟล์ | เนื้อหา |
|---|---|
| `agency/agent-webhooks.ts` (ใหม่) | บริการฮุค 6 ตัว · ตัวรับเหตุ `onAgentWebhookEvent` (จองแถวอย่างเดียว) · งานส่ง `runAgentWebhookDeliveries` · จุดต่อเครือข่ายจุดเดียว `sendOnce` (pinned เสมอ) |
| `agency/entry.ts` | `agentDevAccountOf` `agentDevSwitchesOf` (ย้ายจาก api-keys · ใช้ร่วมคีย์/ฮุค/portalDesk) · `agentDevCreatorsOf` · คิวข้ามร้าน `agentWebhookDueOf` · ล้างประวัติ `purgeAgentWebhookDeliveries` |
| `agency/api-keys.ts` | คีย์ยังไม่เพิกถอนมาก่อน · `usable` `whyNot` · ใช้ตัวอ่านบัญชี/สวิตช์จาก entry (ตรรกะเดิม) |
| `agency/agent-portal.ts` | `portalDesk.dev` · export `readGate`/`writeGate` (ไม่แก้ตรรกะ) |
| `trips/agency-portal-read.ts` `trips/index.ts` | `agentWebhookFactsOf` (การจอง · hold · คำขอ) — ไม่ select ชื่อ/เงิน |
| `outbox-consumers.ts` | 9 เหตุ + `onAgentWebhookEvent` ใต้ compose ชั้นนอก (ผู้รับเดิมคงครบ) |
| `platform/agent-auth.ts` · `minute-jobs.ts` | ตัวห่อ 6 ตัว · งาน `agency.webhookDeliver` |
| `core/settings/defs/agency.ts` · `TRIPS-DEFAULTS.md` | A40 `agency.webhook.enabled` (ปิด) |

## 2. ตัดสินเอง
1. งานส่งเป็น `vpsOnly: true` — route `/api/cron/outbox` มี `maxDuration` 60 วิ (งบเดิมเกือบเต็ม) และไม่มีตัวตั้งเวลา · จอง CAS ยังกันซ้อนได้ถ้าเปิดทีหลัง
2. ล้มครั้งแรกของรอบ ⇒ นอกจากข้ามแถวที่เหลือของฮุค ยังเลื่อนเวลา 2 นาที (ไม่นับครั้ง) · ลำดับหยิบ = ฮุคที่ไม่มีแถวล้มค้างก่อน → สลับทีละแถวต่อฮุค → เก่าก่อน · บัญชีเดียวถือช่องส่ง ≤ 2 จาก 5 — กันฮุคที่ล่มจำนวนมากดันฮุคดีออกจาก 100 แถว/งบ 12 วิ
3. ก่อนส่งตรวจซ้ำว่าการจองยังเป็นของบัญชีเจ้าของฮุค (ไม่ตรง = DEAD `CLOSED`)
4. ปุ่มทดสอบ: ผล `CONNECT` ตอบไม่เร็วกว่า 2 วิ ทุกสาเหตุ (เวลาตอบแยก "ภายใน/ปฏิเสธ/ไม่มีชื่อ" ไม่ได้) · ไม่คืนเวลาที่ใช้ · `TIMEOUT` เกิดได้เฉพาะปลายทางสาธารณะ (ภายในถูกกันก่อนต่อ)
5. ไม่มีช่องฉีด `deps` ในงานส่ง (ใบเผื่อไว้) — ตัวส่งฉีดได้ = ทางหลบ pinned
6. จองครบ 5 แล้วผู้ส่งตายก่อนบันทึก ⇒ แถว DEAD ไม่นับ `failCount` (ไม่รู้ผลจริง)
7. `cancel_choice_offered` ไม่มี `data.status` (เหตุไม่ได้เปลี่ยนสถานะ · payload ไม่มี) · คำขอที่อนุมัติมี `holdExpiresAt` ของ hold ที่ยัง ACTIVE
8. กุญแจกล่องลับไม่ตรง: ERROR 1 แถวต่อร้านต่อรอบ · แถวที่ถึงเวลาทั้งหมดของฮุคเลื่อน 5 นาที
9. ปิดเอง (`active:false`) ไม่ตั้ง `disabledAt` ⇒ `disabledAt` มีค่า = ระบบปิดให้

## 3. หนี้
- ฐานล่มตอนจองแถว ⇒ เหตุนั้นหาย (CQ7 · มี ops ERROR) — ตัวกวาดย้อนหลังเทียบ OutboxEvent
- แถวที่เปิดกล่องลับไม่ได้ค้างไม่มีกำหนด (ตั้งใจ: ไม่ DEAD) — คืนกุญแจแล้วข่าวเก่าจะออกหมด · ผู้รับดู `occurredAt`
- ล้างประวัติ/หาแถวล้มค้าง ไม่มีดัชนีตรง (`createdAt` · `webhookId+status`) — ตารางโตมากต้อง migration
- เหตุของ `trips.hold.expired` ไม่มีรหัสอ้างอิง (มีแค่วัน/สินค้า/จำนวน/เวลาหมด)
- แถวทดสอบไม่มีเพดานรวมนอกจาก 10/ชม. + 30 วัน
- ⚖️ `agentRef` อาจมีชื่อลูกค้า (CQ2 · ยังไม่ให้นักกฎหมายยืนยัน) — จอ c2 ต้องมีคำเตือน

## 4. ส่งต่อ c2 (จอ)
ทุกตัวเรียกจาก `@/lib/platform/agent-auth` แบบ `(token, { shopSlug, … })` · OWNER/ADMIN เท่านั้น (อื่น `FORBIDDEN` ไม่มี reason) · ประตูไม่ผ่าน/ไม่ใช่ของบัญชี = `NOT_FOUND` · เกินถัง = `RATE_LIMITED` + `retryAfterSec`
| ฟังก์ชัน | อินพุตเพิ่ม | ผล | ล้มเฉพาะ |
|---|---|---|---|
| `portalWebhooks` | — | `{ ok, enabled, max: 3, events: [9 ชนิด], hooks: [{ id url events active failCount disabledAt lastDeliveredAt createdAt }] }` (เก่าก่อน) | |
| `portalCreateWebhook` | `url events[] formKey` (22 ตัว แบบคีย์ API) | `{ ok, id, url, events, createdAt, secret }` ครั้งเดียว · formKey ซ้ำ `{ …, replayed: true }` ไม่มี secret | `VALIDATION`/`URL` · `FORBIDDEN`/`WEBHOOK_DISABLED` · `BAD_STATE`/`HOOK_LIMIT` · `BAD_STATE`/`SECRET_KEY` |
| `portalUpdateWebhook` | `id` + `events?` `active?` (อย่างน้อยหนึ่ง) | `{ ok }` · `active:true` ล้าง failCount+disabledAt | เปิดใหม่ตอนสวิตช์ปิด `FORBIDDEN`/`WEBHOOK_DISABLED` |
| `portalDeleteWebhook` | `id` | `{ ok }` (ลบประวัติด้วย · ได้แม้สวิตช์ปิด) | |
| `portalTestWebhook` | `id` | `{ ok, delivered, responseCode, error }` — ใช้เวลาได้ถึง ~7 วิ (จอต้องมีสถานะกำลังส่ง) | `FORBIDDEN`/`WEBHOOK_DISABLED` · `RATE_LIMITED` (10/ชม. ต่อบัญชี) · `BUSY`/`SECRET_KEY` |
| `portalWebhookDeliveries` | `id` | `{ ok, items: [{ eventId type status attempts responseCode error at }] }` 20 ล่าสุด · `status` PENDING/OK/FAILED/DEAD · `type` มี `agency.webhook.test` ด้วย | |
| `portalDesk` | | + `dev: { api, webhook } \| null` (null = บทบาทอื่น) | |
| `portalApiKeys` | | แถว + `usable` `whyNot: REVOKED \| EXPIRED \| CREATOR \| null` (ไม่นับสวิตช์ — ดู `enabled`) | |

**รหัส `error` ทั้งชุด** (`status` อยู่คนละช่อง)
| รหัส | ความหมาย | ไทย | อังกฤษ |
|---|---|---|---|
| `null` | ส่งถึง (2xx) หรือยังไม่ได้ส่ง | — | — |
| `REDIRECT_<3xx>` | ถึงแล้ว (นับเป็น OK) แต่ปลายทางให้ไปที่อยู่อื่น ระบบไม่ตาม | ส่งถึงแล้ว แต่ปลายทางสั่งย้ายที่อยู่ — ใส่ที่อยู่สุดท้ายแทน | Delivered, but the server redirected. Use the final URL instead. |
| `HTTP_<รหัส>` | ปลายทางตอบไม่ใช่ 2xx/3xx | ปลายทางตอบรหัส {code} | The server responded with {code}. |
| `TIMEOUT` | ไม่ตอบใน 5 วิ | ปลายทางไม่ตอบภายใน 5 วินาที | No response within 5 seconds. |
| `CONNECT` | ต่อไม่ได้ (ชื่อโดเมน · ใบรับรอง · ปฏิเสธ · ที่อยู่ไม่อนุญาต · คำตอบเกิน 64 KB) — **ห้ามแยกสาเหตุบนจอ** | เชื่อมต่อปลายทางไม่ได้ — ตรวจโดเมนและใบรับรอง HTTPS | Could not connect. Check the domain and HTTPS certificate. |
| `CLOSED` | ไม่ส่งแล้ว: ฮุค/สวิตช์/บัญชีถูกปิดระหว่างรอ | ไม่ได้ส่ง เพราะ webhook ถูกปิดระหว่างรอ | Not sent: the webhook was turned off. |
| `EVENT_GONE` | ไม่พบเหตุหรือรายการต้นทางแล้ว | ไม่ได้ส่ง เพราะไม่พบรายการต้นทางแล้ว | Not sent: the source record no longer exists. |

ข้อความที่จอต้องมี: ฮุคทำงานต่อแม้ผู้สร้างออกจากทีม (CQ1) · `agentRef` ถูกส่งออก อย่าใส่ชื่อลูกค้า (CQ2) · ปลายทาง HTTPS พอร์ต 443 (CQ4) · อาจได้ซ้ำ/สลับลำดับ ⇒ กันซ้ำด้วย `X-Shark-Event-Id` เรียงด้วย `occurredAt` · ลองซ้ำที่ 2/5/15/60 นาที · ล้ม 3 เหตุติดกัน = ปิดให้ (`disabledAt` มีค่า)
ลายเซ็น: `X-Shark-Signature-V2` = hex(hmac-sha256(secret ทั้งสตริงรวม `whsec_`, `${X-Shark-Timestamp}.${body ดิบ}`)) · body `{ v:1, id, type, shop, occurredAt, data:{ bookingCode? agentRef? status? travelDate? productId? pax? holdExpiresAt? requestStatus? } }` · ข่าวทดสอบ `data: {}`

## 5. 🔴 ยืนยันบน prod ก่อนเปิดสวิตช์ให้ร้านจริง (ผู้สร้างไม่ได้เปิดดู env)
1. `INTEGRATIONS_CREDENTIALS_KEY` ค่าเดียวกันทั้ง Vercel (สร้าง/ทดสอบ) และ VPS (ส่ง) · ไม่ตรง = ไม่ส่งเลย + ops ERROR `agency.webhook` (ฮุคไม่ถูกปิด)
2. VPS `APP_ENV=production` · ไม่มี `WEBHOOK_ALLOW_PRIVATE` ทั้งสองที่
3. crontab `crm-cron.mts minute` บน VPS รันโค้ดรุ่นนี้ (มีงาน `agency.webhookDeliver`)

## 6. ข้อสอบ
- ORACLE-EDIT ที่ลง (ผู้คุมอนุมัติ): fitness F18.5 · fitness-agent F-AG4 (+ ตัวควบคุมใน F-AG0) · a2.4b I-6 · a1.1 A40 (สองข้อหลังรันเห็นแดงตรงเหตุก่อนแก้)
- แก้กลไก 1 จุด: a2.4c D-11 — ฟิกซ์เจอร์เดิมปักเหตุของการจอง X0 ให้ฮุคของบัญชี Y ⇒ ตัวตรวจบัญชีซ้ำก่อนส่งปฏิเสธถูกต้อง · เปลี่ยนให้ฮุค Y ใช้เหตุของการจอง Y (เกณฑ์เดิม)
- ข้อ [ชั่วคราว] ทั้ง 6 (N-3 E-7 P-2 D-3 D-7 D-12) ตรงกับมติ OQ287 แล้ว ⇒ พฤติกรรมเป็นของจริง · เหลือแค่ถอดป้ายในข้อสอบ (เสนอผู้คุม)
- ตัวกลายพันธุ์ไม่กัด 3 ตัว: (1) เอาเฉพาะเงื่อนไข `linkId` ออก — เทียบเท่าโค้ดเดิม เพราะ CHECK ของฐานบังคับแถวลิงก์ไม่มีบัญชี (แบบ "หาบัญชีจากลิงก์" กัดที่ E-5) (2) ถอด `onTripsNotifyEvent` ของ confirmed — S-3 ค้นข้อความรวมคอมเมนต์ท้ายบรรทัด (3) ไม่ตรวจบัญชีซ้ำก่อนส่ง — ไม่มีข้อใดครอบ
- เสนอ ORACLE-EDIT: S-3 ใช้ `strip()` กับซอร์สก่อนค้น · ข้อใหม่ D-13: แถวส่งของฮุค Y ที่อ้างเหตุของการจอง X ⇒ DEAD `CLOSED` 0 คำขอ
