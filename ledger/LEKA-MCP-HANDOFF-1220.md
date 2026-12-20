# Leka MCP — ใบส่งไม้ 20 ธ.ค. 2569

อ่านไฟล์นี้ก่อนทำงานต่อ ไม่ต้องสำรวจใหม่ · เจ้าของ = คนไม่ใช่สายเทคนิค ตอบเป็นภาษาไทย ภาษาคนทั่วไป

## 1. เป้าหมายของงาน

เปิดให้ผู้ใช้เอา AI ของตัวเอง (Claude · Claude Duet · Claude Code · ChatGPT) มาต่อระบบร้านผ่าน MCP แทนการรอทำโมเดลเอง
แบรนด์ = Leka / เลขา (ไม่ใช้คำว่า Shark ในข้อความใหม่) · โดเมนใหม่ที่เจ้าของกำลังจด = **Leka.plus** (ยังไม่ย้าย · ห้ามแก้โดเมนจนเจ้าของสั่ง)

## 2. สถานะ ณ ตอนส่งไม้

| ชิ้นงาน | ที่อยู่ | สถานะ |
|---|---|---|
| Production | `origin/main` = `4486ecc9f` | นิ่ง · ไม่มีอะไรค้างครึ่งทาง |
| เครื่องมือผู้ช่วย 55 ตัว + แก้ Meeting | อยู่ใน main แล้ว | เสร็จ |
| ตัว MCP ระยะ 1 (ต่อด้วยคีย์) `POST /api/v1/mcp` | อยู่ใน main แล้ว | เสร็จ · บน prod ตอบ 401 realm="leka" ถูกต้อง |
| **ระยะ 2 OAuth** | ทรี `/root/projects/shark-mcp` สาขา `wip/mcp-oauth-1220` ถึง `44a9a07e0` (+ ไฟล์นี้) | สร้าง + ผู้ตรวจความปลอดภัย + รอบแก้ เสร็จ · **ยังไม่ลองจริง · ยังไม่ push** |
| **แก้กล่องงานเข้าแอปมือถือ** | ทรี `/root/projects/shark-mcp-mobile` สาขา `wip/mcp-mobile-1220` | รอบแรก + รอบแก้เสร็จ ถึง `c15f8f9ae` (ดูข้อ 4) · รอผู้ตรวจรอบสอง + ภาพ 3 หน้า · **ยังไม่ push · ห้าม build/OTA จนเจ้าของสั่ง** |

## 3. สาขา OAuth — เหลืออะไร

ของที่มี: `src/lib/oauth/*` · หน้า `/oauth/authorize` (ขออนุญาต + เลือกร้าน + เลือกระบบต่อการเชื่อมต่อ + อ่านอย่างเดียว) · `/oauth/connections` (ยกเลิกการเชื่อมต่อ เปิดในเบราว์เซอร์ทั่วไปได้) · `/.well-known/oauth-*` · `/api/oauth/{token,register,revoke,login}` · migration 2 ไฟล์ (`20270123100000_leka_mcp_oauth`, `20270124100000_leka_mcp_oauth_skills` — additive) · เอกสาร `docs/api/MCP.md` §9–10 · ข้อสอบ `scripts/qc-mcp-oauth.mts` **91/91** (รันซ้ำโดยผู้คุมแล้ว)

เหลือ:
1. **ลองจริงในเบราว์เซอร์ + Claude Code CLI** (ยังไม่เคยเปิดหน้าจอเลย) — รายการ 14 หน้าจอ/สถานะ:
   known client (Claude DCR callback `https://claude.ai/api/mcp/auth_callback`) · unknown client (กล่องแดง + ชื่อเลียนแบบ) · Claude Code (CIMD + loopback) · เปลี่ยนร้านแล้วรายการระบบโหลดใหม่ · ติ๊กกลุ่มบัญชี (ยอดรวม + เตือน >150) · อ่านอย่างเดียว · สลับบัญชีในอีกแท็บแล้วกดอนุญาต · unknown client + พารามิเตอร์ผิด ต้องไม่เด้งเอง (มีปุ่ม "กลับไปที่แอป") · known client + พารามิเตอร์ผิด เด้งกลับพร้อม error · หน้าข้อผิดพลาด (client ไม่รู้จัก / redirect ไม่ตรง / ถี่เกิน) · ยังไม่ล็อกอิน → login → กลับคำขอเดิม · `/oauth/connections` · `/app/settings/api` (แถว "แอปที่เชื่อมไว้") · หลังเขียนจาก Claude: การ์ด "จากผู้ช่วยภายนอก · Claude"
   Claude Code: `claude mcp add --transport http leka-local http://127.0.0.1:<port>/api/v1/mcp` **ไม่ใส่ header** → ต้องเปิดขั้นตอน OAuth (ใช้ `CLAUDE_CONFIG_DIR` แยก ห้ามแตะ config จริง)
2. แก้ข้อที่การลองจริงพบ (รอบเดียว)
3. รัน `qc-sec-s1.11` `qc-sec-s0.3` `qc-sec-s1.4` `qc-sec-s1.2` — **รันบนฐานห้องเลขาไม่ได้** เพราะสาขานี้มี migration ที่ฐานนั้นไม่มี → รันหลังรวมสาขา บนฐานในเครื่อง ถ้าสคริปต์ยอม หรือระบุว่าไม่ได้รัน
4. ยังไม่ได้รันจริง (อ่านโค้ดอย่างเดียว): จุดเรียก `revokeUserGrants` ใน `hr/lifecycle.ts` (กลืน error ทั้งหมด จึงไม่ทำงานหลักล้ม)

ก่อนขึ้น production:
- ค่า `APP_URL` (หรือ `LEKA_OAUTH_ORIGIN`) บน Vercel ต้อง = `https://shark.in.th` ไม่งั้น OAuth ปิดตัวเอง (metadata ตอบ 503) — หลัง deploy เช็ก `GET /.well-known/oauth-authorization-server`
- ย้ายโดเมนภายหลัง = ทุกคนต้องเชื่อมใหม่ (อธิบายใน MCP.md §9)

## 4. สาขาแอปมือถือ — เหลืออะไร

รอบแรก (3 commit): ข้อความยาวต้องเปิดอ่านเต็มก่อนอนุมัติ (แอป + ด่าน `seenFull` ที่ `POST /api/mobile/secretary/proposals/[id]/approve`) · เส้นทางใหม่ `GET /api/mobile/secretary/proposals/[id]` · DTO เพิ่ม `summaryTruncated` `summaryLength` `origin{kind,label,name}` `kindLabel` `moduleLabel` · ป้ายไทย 26 ชนิด (`src/lib/ai/kind-labels.ts`) · กันปุ่มเลขาลอยบัง · การ์ด "รอคุณอนุมัติ N" บนหน้าแรกเลขา · JS ล้วน (OTA ได้)

**รอบแก้เสร็จแล้ว (ตัวแทนรายงานกลับก่อนส่งไม้)** — สาขาถึง `c15f8f9ae` (6 commit · working tree สะอาด): แผนหลายขั้นเปิดแผ่นแสดงทุกขั้นก่อนอนุมัติ + เส้นทาง `GET /api/mobile/secretary/plans/[id]` + ด่าน `seenFull` ที่ plan approve (ตรวจหลังด่านมองเห็น) · ข้อความปฏิเสธกลาง ๆ สำหรับแอปรุ่นเก่า · แผ่นข้อความดึงจากเซิร์ฟเวอร์ทุกครั้ง · ส่งข้อความเข้าห้อง `k~`/`s~` = 409 (มือถือ + เว็บ + ผู้ช่วยสมาชิก) · WORKING# = 404 · ไม่มีไทยฝังในไฟล์ที่สาขานี้แตะ · ป้าย archive
ผล: mobile tsc ผ่าน · typecheck ผ่าน · `qc-mobile-inbox-mcp` 30/30 · authz-hotfix 12/12 · push-badge 48/48 · mcp-platform 76/76 · proposals 16/16 · plan 7/7 · fitness 57/57 · qc-sec 10 ชุด: ไม่มีข้อล้มใหม่ (s1.14 R-2 เดิม · s2.1 เหลือ T-1/I-1/I-2/E-1/U-1 เดิม · U-1 พิสูจน์แล้วว่า main ล้มไฟล์เดียวกัน `SecAttach.tsx` `BusinessSwitcherSheet.tsx`)
**ยังไม่ผ่านผู้ตรวจอิสระรอบสอง** (รอบแรกตรวจแค่ 3 commit แรก) → ควรให้ผู้ตรวจอ่าน `ac7db24eb..c15f8f9ae` ก่อนรวม
ยังไม่ได้ยืนยันด้วยภาพ: หน้าแรกเลขา + หน้าแรกภาษาอังกฤษ + หน้าตั้งค่าสิทธิ์ (ภาพ `r2-home` `r2-en-home` `r2-access` ถ่ายตอนกำลังโหลด เพราะดิสก์เต็มจน dev server ถูกหยุด) · บรรทัด "แตะเพื่อดูทุกขั้นก่อนอนุมัติ" บนแถวแผน · การปฏิเสธฝั่งเว็บของข้อ k~ ไม่มีข้อสอบ · เครื่องจริง
ต้องให้เจ้าของรู้/ตัดสิน: (1) แอปรุ่นเก่าอนุมัติ "แผน" ไม่ได้เลยทั้งกล่องงานเข้าและในห้อง (ได้ข้อความให้ปรับรุ่น/ใช้เว็บ) (2) ข้อเสนอจากคีย์ที่ถูกเพิกถอนแล้วยังอนุมัติได้ (ไม่มีใครตรวจ `revokedAt`) (3) หน้า "ดู" ของห้องคีย์ยังมีปุ่มยืนยันแบบเก่า (เส้น `/api/mobile/proposals/confirm` ไม่มีด่าน seenFull แต่แสดงข้อความเต็ม)
ภาพ: `/tmp/shark-mcp-mobilefix/shots/r2-*.png`

baseline ข้อสอบห้องเลขา (รันบน `.env.qc-sec` ได้ เพราะสาขานี้ไม่มี migration): ผ่านหมด **ยกเว้น** ของเดิม: `qc-sec-s1.14` R-2 (เส้นทางปฏิทิน 6 เส้นไม่มี rate limit) · `qc-sec-s2.1` T-1/E-1/I-1/I-2/U-1/M-1 (I-2 ห้ามมีไทยฝังในจอ secretary — รอบแก้ต้องไม่เพิ่ม · M-1 ต้องมี node_modules) → หลังรอบแก้ต้องไม่มีข้อล้มใหม่

## 5. ขั้นถัดไปตามลำดับ

1. แอปมือถือ: ผู้ตรวจอิสระอ่านรอบแก้ (`ac7db24eb..c15f8f9ae`) + ถ่ายภาพ 3 หน้าที่ยังไม่ได้ยืนยัน (qc-sec รันซ้ำแล้ว ไม่มีข้อล้มใหม่)
2. ลอง OAuth จริง (ข้อ 3.1) → แก้
3. **รวมสองสาขา** (ชนกันที่ `src/lib/ai/secretary/inbox.ts` `dto.ts`): origin รูปเดียว `{kind:"external_key"|"external_app",label,name}` · รวม `keyRoomOrigins` (ไฟล์ `key-room-pending.ts`) ∪ `grantRoomOrigins` (ไฟล์ `grant-room-origins.ts`) · ฝั่ง mobile `inboxProposalFull` และ `api/mobile/proposals/route.ts` ต้องเรียก `grantRoomOrigins` ด้วย
4. รันซ้ำ: typecheck · `qc-mcp-oauth` · `qc-mcp-platform` · `qc-mobile-inbox-mcp` · `qc-ai-proposals` · `qc-ai-plan` · `qc-mobile-authz-hotfix` · `qc-chat-push-badge` · fitness
5. **ถามเจ้าของก่อน push main** (= production) — ต้องตรวจให้ครบก่อนถาม (เจ้าของติงมาแล้ว 2 ครั้ง: ลองหน้าจอจริง · รันทุกชุด · พิสูจน์ข้อที่ล้มว่าไม่ใช่ของเราด้วยการเทียบ main)
6. เซิร์ฟเวอร์ + OTA แอปควรปล่อยพร้อมกัน (แอปรุ่นเก่าจะอนุมัติข้อเสนอยาว/แผนจากกล่องงานเข้าไม่ได้ ได้ข้อความให้ปรับรุ่น) · **OTA/EAS ต้องรอเจ้าของสั่ง** · OTA ต้อง 2 ที่: iOS production + Android preview
7. เจ้าของลองต่อ Claude / Claude Duet กับ production (ต้องใช้บัญชี Claude ของเจ้าของ) — เขียนขั้นตอนให้

งานในแผนที่ยังไม่เริ่ม: ยื่นขึ้นรายการปลั๊กอิน (`claude.ai/directory/manage` · ต้องมีนโยบายความเป็นส่วนตัว เอกสาร ร้านตัวอย่าง · มาตรฐาน MCP รุ่น 2026-07-28 ยังไม่รองรับ) · ย้ายโดเมน Leka.plus · เจ้าของร้านอ่านคำตอบทีมบนเว็บ · ยืนยัน 3 ระดับ (งานเขียนเสี่ยงต่ำทำทันที)

## 6. กติกาเครื่อง (พลาดแล้ว session ตาย)

- งานหนักทุกอย่าง (tsc / tsx / next dev / Playwright / expo) ผ่าน `bash scripts/iso.sh …` เท่านั้น
- typecheck: `NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm typecheck` (อย่าห่อ `timeout` · คิวรอได้ถึง 1 ชม.)
- ข้อสอบบนฐานในเครื่อง: `bash scripts/iso.sh bash -c "set -a; . ./.env.qc.local; set +a; SHARK_AI_MOCK=1 bash scripts/with-gate-lock.sh pnpm exec tsx scripts/<ไฟล์>.mts"`
- ฐานทดสอบ = docker `shark-mcp-qc` (Postgres ในหน่วยความจำ · 127.0.0.1:55439 · `.env.qc.local` อยู่ในทั้งสองทรี) — **รีสตาร์ตเครื่อง/คอนเทนเนอร์ = ข้อมูลหาย ต้อง `prisma migrate deploy` ใหม่** · ห้ามใช้ `.env.qc` (ฐานเก่าตกรุ่น)
- ฐานห้องเลขา: `bash scripts/iso.sh bash scripts/qc-sec.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-sec-*.mts` (เฉพาะสาขาที่ไม่มี migration ใหม่)
- **ดิสก์เหลือ ~7 GB (99%)** — `.next` ของ dev server โต 10–18 GB · เปิด dev server ทีละตัว · ลบ `.next` ทันทีเมื่อเสร็จ · ห้ามกวาดลบ /tmp
- ลองหน้าจอ: Playwright ใช้ `playwright-core` จาก `/root/smilewatchshop-ops/tools/node_modules` + Chromium ที่ติดตั้งไว้ · สคริปต์/ภาพของรอบก่อน: `/tmp/shark-mcp-uitest` `/tmp/shark-mcp-mcptest{,2,3}` `/tmp/shark-mcp-mobilefix` (เริ่ม dev server · seed ร้าน/ผู้ใช้/session · MCP SDK client จริง · แอปมือถือแบบ Expo web)
- บน prod หน้า `/app/*` เปิดได้เฉพาะใน WebView ของแอป (UA `SharkApp`) — การยืนยันข้อเสนอของผู้ใช้จริงทำในแอป
- บัญชีทดสอบ prod: เจ้าของอนุญาตให้สร้างเอง · กลไก = env `REVIEW_EMAIL` + `REVIEW_OTP` (6 หลัก) บน Vercel · ยังไม่ได้ตั้ง · ตัวจัดสิทธิ์ของเครื่องมือเคยปฏิเสธการอ่าน env ของ Vercel → ถ้าถูกปฏิเสธอีก ส่งค่าให้เจ้าของวางเอง แล้วลบหลังทดสอบ
- ทำงานแบบเบา: ผู้สร้าง (Opus) → ผู้ตรวจอิสระ → รอบแก้เดียว → ลองจริง · ห้ามขยายขอบเขตเอง · ช่องโหว่ของโมดูลอื่นให้รายงาน ไม่แก้เอง ยกเว้นเจ้าของสั่ง

## 7. ของที่รายงานเจ้าของไว้แล้ว ยังไม่ได้แก้ (ของโมดูลอื่น)

คีย์ CRM ไม่มีเครื่องมืออ่านผ่าน MCP · การ์ด `crm_move_deal` ไม่บอกชื่อดีล/ขั้น · ออกใบแจ้งหนี้แล้วออกใบกำกับภาษีตามโดยการ์ดไม่บอก · `low_stock` เปิดทุกคน · ข้อเสนอ `cancel_appointment`/`cancel_reservation`/`shop_*` ไม่ตรวจสาขาตอนยืนยัน · `archiveChannel` ไม่จำกัดแอดมิน · ไม่มี remove member ของ Meeting · ข้อสอบ `qc-systems` ข้อ hotel.checkIn ล้มบน main (ข้อสอบเก่า) · `qc-migrate-status` MS-2 drift ตาราง `DormUtilityRate` (ของเดิม) · `publicOrigin()` เชื่อ `x-forwarded-host` · Google callback ฝัง `https://shark.in.th`
