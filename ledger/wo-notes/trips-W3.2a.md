# W3.2a ยืนยันเจ้าของโดเมนฝัง — บันทึกผู้สร้าง r1 (เลน l3 · wip/trips-w3.2 · 8 ธ.ค. 2569)

ใบ `ledger/trips-briefs/W3.2.md` + มติผู้คุม รอบ 1 (S1–S11) + รอบ 2 (OC-1…OC-12) · ข้อสอบ `scripts/qc-trips-w3.2a.mts` (67 ข้อ) · log `/root/trips-runs/l3-w32a-b1/`

## ที่สร้าง
- migration `20270205000000_trips_w32_embed_domains` (เพิ่มอย่างเดียว · ไม่คัดลอก SettingValue) + `model TripEmbedDomain` (trips.prisma) + back-relation `BusinessUnit.tripEmbedDomains` (core.prisma 1 บรรทัด — ให้ FK CASCADE ที่ MG-4 ตรึงไม่เป็น drift) + `core/scope.ts` `TripEmbedDomain: unit`
- `trips/embed-domains-core.ts` (บริสุทธิ์): รูปโดเมน S5 (`PLATFORM_DOMAINS` ค่าคงที่เดียว + host ของ APP_URL/NEXT_PUBLIC_APP_URL ตอนเรียก) · token 22 ตัว · ตัวหา meta เชิงเส้น (indexOf · ไม่มี regex ตัดแท็ก F16) · TXT · จัดรหัสข้อผิดพลาด · ตารางเวลา S4/OC-5 (`embedNextStateOf`) · ช่วงวันของตัวนับ
- `trips/embed-domains.ts`: add/remove/requestCheck (tripsUnitGate + `trips.settings.edit` · advisory lock ต่อหน่วย · เพดาน 20 · อัตรา 30/วัน 20/ชม. นับจาก AuditLog · audit add/remove/check) · `verifyEmbedHost` (TXT ก่อน → Resolver c-ares → ตรวจ IP ภายใน → `outboundFetch(..., { transport: "pinned", lookup, fetchFn })` → อ่าน body ≤ 2 MB เก็บ 256 KB)
- `trips/jobs.ts` `runEmbedDomainChecks` (lease ทีละแถว UPDATE…FOR UPDATE SKIP LOCKED +10 นาที · ≤ 3 แถว · เหลือ ≥ 10 วิ · ยิงนอกธุรกรรม · CAS (id, token, status) ผ่าน tenantDb · audit verified/expired SYSTEM) · `platform/minute-jobs.ts` `trips.embedDomainVerify` ท้ายราง (ownBudgetMs 12000 · vpsOnly)
- `platform/trips-public.ts` `bookFramePolicy` อ่าน VERIFIED ของตาราง (ลบ EMBED_KEY) · `trips/channels.ts` `loadTripsChannelsVM` · `trips/channel-actions.ts` (server action 3 ตัว · assertCan) · facade `trips/index.ts`

## ต่างจากใบ/มติ (เหตุผล)
- คอลัมน์นอกใบ 2 ตัว: `pendingSince` (J-4 ต้องเริ่มนับ 48 ชม. ใหม่หลังขอตรวจจาก FAILED — createdAt ใช้ไม่ได้) · `softFails` (OC-5 นับผลชั่วคราวติดกัน — คำนวณจากแถวเดิมไม่ได้) · ทั้งคู่ว่างได้/มีค่าเริ่ม
- CHECK เพิ่ม: token รูป OC-1 · VERIFIED ⇒ method ไม่ว่าง · lastError ∈ รหัส · softFails ≥ 0
- ผลชั่วคราว (OC-5) = TIMEOUT · DNS_FAIL · HTTP 5xx · OTHER · พลาดจริงทันที = TLS · BLOCKED_ADDRESS · REDIRECT · NOT_HTML · TOO_LARGE · META_MISSING · TOKEN_MISMATCH · HTTP 4xx
- TOO_LARGE บนตัวส่งตรึง IP จับจากข้อความ "ใหญ่เกินกำหนด" ของ pinnedFetch (ไม่มีรหัส · ไฟล์ห้ามแก้)
- VERIFIED ตรวจผ่านซ้ำ ⇒ คง verifiedAt เดิม (ครั้งแรกที่ผ่าน) · EXPIRED เก็บ verifiedAt/method เดิม · EXPIRED ⇒ ขอตรวจ: token ใหม่ + ล้าง verifiedAt/method/lastError
- scriptUrl = `${appOrigin()}/embed.js` (origin ว่าง ⇒ "/embed.js") · shopUrl/products.url = null เมื่อ origin ว่าง (S11)
- ไม่ทำ `embedSnippetOf` (โค้ดฝังสำเร็จรูป = รอบ b ตามขอบเขต)

## ข้อสอบที่น่าจะผิด
- F-3 (คิวรีตารางล้ม ⇒ none): ตัวฉีดของข้อสอบแทน `client.query` ด้วยฟังก์ชันที่ `return Promise.reject(...)` — คำสั่งนอกธุรกรรมของ adapter-pg วิ่งผ่าน `pool.query` ซึ่งเรียก `client.query(text, values, callback)` แบบ callback ⇒ callback ไม่ถูกเรียก + unhandled rejection ⇒ **ทั้งโพรเซสตาย** (ข้อ F-4…Z ไม่ได้รัน · ไม่ลบฟิกซ์เจอร์ · แถว SettingValue ของร้าน seed ค้าง ⇒ รอบถัดไป PC-3/Z-3 แดง ต้องลบมือ)
  - ทางที่ทำให้ F-3 เขียว = ห่อการอ่านด้วย `prisma.$transaction([...])` (ลองแล้ว: 66/67) แต่ชนกับ qc-trips-w1.1 S-6 ("trips-public.ts ห้ามมี $transaction") ⇒ **ถอยกลับเป็นอ่านธรรมดา** (S-6 เขียว) · ทางที่ซ่อน $transaction ไว้ไฟล์อื่นเพื่อหลบข้อตรวจซอร์ส = ไม่ทำ
  - เสนอแก้ข้อสอบ: ตัวฉีดรองรับรูป callback (`const cb = a.find((x) => typeof x === "function"); if (cb) { process.nextTick(() => cb(err)); return undefined; }`) — ผู้คุมเลือกได้ว่าจะยอม $transaction แบบชุดใน trips-public (ORACLE-EDIT w1.1 S-6) แทน
- Z-2 "≤ 20 แถว/หน่วย": ฟิกซ์เจอร์กลุ่ม J ใส่แถวตรงฐาน (insertDomain ข้ามบริการ) ในหน่วย J รวม 26 แถว ⇒ แดงจากฟิกซ์เจอร์เอง ไม่ใช่จากบริการ (บริการคุม 20 ที่ S-6 เขียว)
- คอมเมนต์ OC ท้ายไฟล์ข้อสอบที่ใบสั่งอ้าง — ไม่มีในไฟล์ (1254 บรรทัด จบที่ JSON_SUMMARY) · ใช้ตัวข้อสอบเป็นสัญญาแทน

## ยังไม่ยืนยัน
- ทางยิงจริง: pinnedFetch แปลงชื่อซ้ำด้วย dns.lookup (getaddrinfo · threadpool) ตอนต่อ socket — Resolver ของเรากันชื่อที่ไม่ตอบได้ก่อน แต่ชื่อที่ c-ares ตอบได้ getaddrinfo ยังวิ่ง (MAJOR-3 ปิดไม่หมดถ้า /etc/hosts หรือ nsswitch ต่างจาก c-ares) · TLS/SNI จริง · body ใหญ่จริง · `dns/promises` Resolver บน runtime ของ crm-cron จริง
- แจ้งร้านเมื่อ EXPIRED = รอบ b (ป้ายบนจอ)

## ผลรัน (log `/root/trips-runs/l3-w32a-b1/`)
- qc-trips-w3.2a: แบบห่อ $transaction 66/67 (แดง Z-2 = ฟิกซ์เจอร์) · แบบส่งจริง (อ่านธรรมดา) ตายที่ F-3 หลังผ่าน 55/55 ข้อก่อนหน้า (PC MG H S V J ครบ · F-1 F-2 ผ่าน)
- qc-trips-w3.1 30/51 (ข้าม 17 ไม่มี --base) · แดง P-1 M-1 M-4 M-7 = ฟิกซ์เจอร์ตั้งโดเมนด้วย SettingValue ["shop.example"] ทั้งหมด
- qc-trips-w1.1 82/84 · แดง EM-1 EM-2 = ฟิกซ์เจอร์ค่าตั้งเดิม
- qc-trips-t0.1 95/96 · แดง G-1 = qc-trips-p0.1 C-5 (Party ร้าน seed 10 ≠ 9 — แถว PERSON ที่สร้าง 2026-12-08T18:41Z ก่อนงานนี้ · ไม่ใช่ของใบนี้ · ไม่ลบ)
- fitness 57/57 · typecheck rc 0 · drift (migrate diff ฐาน QC → schema) ไม่มีบรรทัดของ TripEmbedDomain

## รอบแก้ (มติผู้คุม รอบ 3 · K1–K7) — log `/root/trips-runs/l3-w32a-b2/`
- K1: ตัวจับเวลาของเราเองต่อขั้น (`guarded(signal, p, ms)` · TXT 3 วิ · A/AAAA 2 วิ ⇒ ETIMEOUT ⇒ DNS_FAIL/ชั่วคราว) · `EMBED_JOB_MIN_LEFT_MS` 11,000 · defer เขียน `lastError='ABORTED'` · ABORTED ซ้ำ ⇒ TIMEOUT (ใน `embedNextStateOf` · ไม่ต้องเพิ่มคอลัมน์) · lease `ORDER BY EXISTS(ร้านมีแถว lastCheckedAt ใน (now-5 นาที, now]) ASC, nextCheckAt ASC` · เพดาน PENDING ทั้งร้าน 20 ตอนเพิ่มและตอนขอตรวจที่ทำให้กลับเป็น PENDING (FAILED/EXPIRED) ⇒ `CAP_REACHED` · advisory lock เปลี่ยนเป็นต่อร้าน · `warnEmbedQueueLag` OpsEvent WARN (dedupe ด้วย OpsEvent ข้อความเดียวกันใน 1 ชม. เวลาจริง)
- K2 `embedRowViewOf` ⇒ `embedErrorForScreen` · K3 TXT ล้มที่ไม่ใช่ ENODATA/ENOTFOUND + meta ไม่ผ่าน (ไม่ใช่ ABORTED) ⇒ DNS_FAIL ชั่วคราว · K4 หยุดที่แท็กเปิดนอกชุด head (html head meta link title style script base noscript template) · `<!…>`/`<?…>` ข้ามถึง `>` · `<!-->` `<!--->` ปิดทันที · K5 `privateTargetsAllowed()` และไม่ได้ฉีด fetchFn ⇒ BLOCKED_ADDRESS ไม่ยิง · K6 `bookFramePolicy` กรอง `embedHostProblem` ตอนอ่าน (import ไฟล์บริสุทธิ์ `modules/trips/embed-domains-core`)
- K7: facade ไม่ส่งออก `verifyEmbedHost`/`EmbedVerifyDeps`/`EmbedDomainJobOpts` · `runEmbedDomainChecks` ของ facade มีชนิดแคบ `{signal?, deadline?}` (ฟังก์ชันตัวเดียวกัน) · + ตัวกันตอนรัน: APP_ENV/VERCEL_ENV = production ⇒ ทิ้ง fetchFn · ชุดตรวจควร import `verifyEmbedHost` จาก `@/lib/modules/trips/embed-domains` และ `runEmbedDomainChecks` (ที่รับ deps) จาก `@/lib/modules/trips/jobs`
- MINOR-9: แก้คอมเมนต์หัวไฟล์ embed-domains.ts ให้ตรง (socket ยังใช้ getaddrinfo ของ pinnedFetch)
- ข้อสอบ: รันสำเนาในทรี (ผู้เขียนข้อสอบยังไม่ commit · ไม่ได้แตะ) — แบบเพดาน PENDING ต่อหน่วย (บั๊กของผม) 78/79 แดง Q-9 · แบบถูก (ทั้งร้าน) 65/79: แดง 14 ข้อ S-6…S-12 J-2 J-3 J-4 J-7 J-10 J-16 Q-3 ทั้งหมดเป็น `CAP_REACHED` จากฟิกซ์เจอร์ร้าน tA ที่สะสม PENDING เกิน 20 ข้ามหน่วย (S-6 ใส่ 20 ในหน่วย CAP) ⇒ ฟิกซ์เจอร์ต้องแยกร้าน/ย้ายแถวไม่ให้ PENDING ทั้งร้านเกิน 20
- รอบสุดท้าย: oracle `7349f56b9` (+ Q-10) ⇒ Q-10 แดงเพราะผมวัดคิวค้าง "หลัง" หยิบแถว ⇒ ย้าย `warnEmbedQueueLag` ไปก่อนหยิบ · รันซ้ำกับสำเนาข้อสอบในทรี (7349f56b9 + การแก้ที่ผู้เขียนข้อสอบยังไม่ commit · sha1 fc7fc98d…) = **80/80** · fitness 57/57 · typecheck rc 0 (ก่อนย้ายบรรทัด WARN — การย้ายไม่เปลี่ยนชนิด)
