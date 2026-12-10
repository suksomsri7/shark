# trips-A1.2b รอบ a — ชั้นเว็บของการยืนยันตัวตนพอร์ทัลเอเจนซี่ (รายงานผู้สร้าง · 10 ธ.ค. 2569 · ทรี shark-trips-l4 · กิ่ง wip/trips-a1.2b)

- ไฟล์ใหม่: `src/lib/platform/agent-web.ts` · `src/app/agent/actions.ts` · `src/app/agent/logout/route.ts` · `src/app/agent/login/page.tsx` · `src/app/agent/login/login-shell.tsx` (client) · `scripts/fitness-agent.mts`
- แตะ: `scripts/fitness.mts` +4 บรรทัด (import + `runAgentFitness(chk, ROOT)` ต่อจาก `runPosFitness` — ไม่แตะตรรกะเดิม)
- ไม่แตะ: proxy · next.config · package.json/lockfile · core/session · app/logout · agent-auth.ts · prisma · ข้อสอบ · .env*

## แย้งข้อสอบ (ผู้คุมตัดสิน · ORACLE-EDIT)
- **CK-6 ทำฟิกซ์เจอร์ X ตาย ⇒ HO-1 · SE-2 · XS-1 · XS-3 · IV-1 · TK-1 แดงตาม (และ HX-4 · HX-8 ในโหมดเซิร์ฟเวอร์จะแดงด้วยเหตุเดียวกัน)**
  CK-6 เรียก `agentLogoutAllAction` ด้วย session ของ **X (ฟิกซ์เจอร์ร่วม)** ⇒ `logoutAllAgentSessions` เพิกถอน session ทุกใบของ X รวม `X.token` (ตั้งใจตามบริการ `agent-auth.ts:477` และตามความหมาย "ออกทุกเครื่อง")
  ข้อหลังจากนั้นที่ใช้ `x.token` จึงได้ FORBIDDEN SESSION / redirect login — ไม่ใช่พฤติกรรมผิดของชั้นเว็บ
  พิสูจน์: สำเนาชั่วคราวที่เปลี่ยนเฉพาะบรรทัดแรกของ CK-6 เป็น `const x = await mkAgent("ck6diag");` ⇒ **54/54 ข้อโหมดไม่มีเซิร์ฟเวอร์เขียวทั้งหมด** (log `/root/trips-runs/a12b/builder-diag-ck6.log` · ลบสำเนาแล้ว)
  เสนอแก้: CK-6 ใช้เอเจนซี่ใหม่ (`mkAgent("ck6")`) แทน `needFx().X`
  ข้อสังเกตเพิ่ม: X ถูกสร้าง session เพิ่มหลายใบตลอดชุด (moreSession/webVerify) — เพดาน 20 ใบ/ผู้ใช้ (`openSessionInTx`) จะปิด `X.token` (ใบเก่าสุด) ถ้าเกิน · ตอนนี้ยังไม่ถึง แต่ถ้าเพิ่มข้อควรใช้ผู้ใช้ใหม่

## ตัดสินเองเมื่อใบ/สัญญาเงียบ
- `agentLogoutAction` = `agentPublicAction` (ไม่ใช่ `agentAction`): คุกกี้ค้าง (session ตาย) ก็ต้องลบได้ — ถ้าใช้ agentAction จะตอบ FORBIDDEN แล้วคุกกี้ค้าง · ด่าน Host/Origin เหมือนกัน · ตรงกับตัวอย่างใน BASE_FILES ของข้อสอบ FT
- `agentLogoutAllAction` = `agentAction` (ต้องมี session ที่ใช้ได้) · session ตายระหว่างทาง ⇒ เพิกถอนใบของคุกกี้ + ลบคุกกี้ + คืนผลล้มของบริการ
- หมุน session ทำใน `setAgentSession` (agent-web) ไม่ใช่ใน action: อ่านคุกกี้เดิมเอง → `logoutAgentSession(เดิม)` → ตั้งคุกกี้ใหม่ ⇒ action ไม่เห็นโทเค็นเดิม และลืมหมุนไม่ได้
- โทเค็นใหม่จาก `verifyAgentLoginCode` ผ่านตัวแปรใน `actions.ts` ไปยัง `setAgentSession` ทันที (เลี่ยงไม่ได้เพราะ F-AG1 ให้ action เรียกบริการ) — ไม่อยู่ในผล/ไม่ log
- `agentAcceptInviteAction` คืน `{ ok, status, replayed }` — **ตัด `agentAccountId` ออก** (ไม่ส่ง id ภายในถึงลูกข่าย · §4.1) · ผลล้มผ่านตรงตัว
- `agentSelectShopAction`: ผลล้มทุกแบบ ⇒ `NOT_FOUND` รูปเดียว ยกเว้น `FORBIDDEN` (session ตาย) และ `BUSY` ที่ผ่านตรงตัว (ไม่บอกว่ามีร้าน/บัญชี)
- อินพุตของ action เลือกเฉพาะคีย์ที่รู้จัก + จำกัดความยาว (อีเมล 320 · codeId 64 · ชื่อ 200 · token เชิญ 1024 · slug 80) ⇒ `now`/`deps`/`clientKey`/คีย์อื่นจากคำขอไม่ถึงบริการ
- `requireAgentShop`: `agentScope` (สด) ⇒ null = `notFound()` · ชื่อร้านจาก `myAgentAccounts` (แถว ACTIVE ที่ slug ตรงตัว) — ไม่เรียก `selectAgentAccount` (หน้า GET ไม่เขียน · m6) · ผลมีแค่ `{ slug, name }` + `{ role }`
- `agentRoute`: เมธอด GET/HEAD ได้ meta แต่ **ไม่ตั้งคุกกี้เครื่อง** (ค่าเครื่องชั่วคราว) — GET ไม่เปลี่ยนอะไร · เมธอดที่เขียนตั้งคุกกี้เครื่องตามปกติ · body > 4 KB ⇒ 413 · body JSON ผิดรูป (logout) ⇒ 400 ไม่ลบคุกกี้
- `agentPage` host ผิด ⇒ 307 ไป `<origin>/agent` เสมอ (ตัวห่อไม่รู้ path ของหน้า · OC-3 ยอม) · ไม่ public + ไม่มี session ⇒ `/agent/login`
- `agentPlatformOrigin` บน production: นอกจาก https/localhost/IP/*.vercel.app แล้ว ปฏิเสธชื่อไม่มีจุด และ URL ที่มี user:pass ด้วย
- `safeNext`: นอกจาก m3 แล้ว ตรวจซ้ำหลังถอด `%` (อักขระควบคุม · `\` · `//`) และปฏิเสธ `/agent/logout` ด้วย
- `AgentReq`: `#token` + `toJSON()` คืนแค่ `{ me }` + `Object.freeze` · `withAgentToken` ตรวจ `instanceof AgentReq` (ของปลอมโยน)
- หน้าเปลือก `/agent/login` มีฟอร์มขั้นต่ำ (client `login-shell.tsx`: อีเมล → รหัส → ไม่มีบัญชี ⇒ ชื่อเอเจนซี่/เจ้าของ) เพื่อให้ action อยู่ใน manifest และนักล่ายิงได้จริง · ไม่มีแบบ/ข้อความ i18n (รอบ b แทนทั้งไฟล์)
- F-AG5 สแกนข้อความดิบ (รวมคอมเมนต์ — เข้มกว่า) · F-AG6(ค) route ห้าม export อื่นทุกชนิด · F-AG9 ห้าม `next/script` เพิ่ม · F-AG10 มองทะลุ `(group)`/`@slot` และข้าม `[dyn]`/`_private`

## ยังไม่มั่นใจ / ต้องให้ด่านยืนยัน
- **`export const X = agentAction(…)` ในไฟล์ "use server"**: โค้ดเดิมในรีโปไม่มีแบบนี้ · ตามที่รู้ Next ตรวจตอนรันว่าเป็นฟังก์ชัน (ไม่ต้องเป็น `async function` ตามตัวอักษร) แต่ยังไม่ได้ build — ถ้า build ล้มด้วย "Only async functions are allowed…" ต้องกลับมาแก้ (HX ของผู้คุมจะเห็น)
- ด่าน Origin ของ Next เองกับ `x-forwarded-host` บน Vercel (OQ28) · ค่า `APP_URL` ของ production (OQ237) — ตัวห่อ fail closed ถ้าค่าไม่เข้าเกณฑ์ S3 แต่ถ้าค่าเป็นโดเมนเก่าที่ https ถูกรูป จะทำงานบนโดเมนเก่า
- `agentWebMeta` เชื่อหัว `x-real-ip`/`x-vercel-forwarded-for`/`x-forwarded-for` ตามลำดับใบ — นอก Vercel ลูกข่ายปลอมได้ (ถังต่อ IP อ่อน · พึ่งถังต่ออีเมล) · ถังต่อเครื่องเลี่ยงได้ด้วยการทิ้งคุกกี้ (หนี้ที่ผู้คุมรับแล้ว)
- `resolveAgentSession` ในหน้า GET เลื่อน idle ในฐาน (พฤติกรรมบริการเดิม) — ไม่ใช่การเขียนจากชั้นเว็บ

## รอบแก้เดียว r1 (10 ธ.ค. · ผู้ตรวจความปลอดภัย MERGE WITH DEBTS · ข้อสอบ r1 `48efedefa` — CK-6 แก้แล้วฝั่งข้อสอบ)
1. `safeNext`: ถอด % ซ้ำจนนิ่ง (≤4 ชั้น · ลึกกว่านั้น ⇒ /agent) และตรวจทุกชั้น: อักขระควบคุม · `\` · `//` · dot-segment · pathname ที่ถอดแล้วชน `/agent/(login|logout)` (ตัวพิมพ์เล็กตรงตัว — `/agent/%4cOGIN` = slug LOGIN ผ่านได้ตามข้อสอบ NX-3)
2. `requireAgent` (และ `requireAgentShop` ผ่านมัน) ตรวจ Host เองด้วย `pageHostGate()` ตัวเดียวกับ `agentPage`: ไม่พร้อม ⇒ โยน · host ผิด ⇒ 307 ไป `<origin>/agent` ก่อนอ่านคุกกี้
3. fitness: **ทางที่เลือก = ไฟล์พิเศษเป็น "เปลือกคงที่" (F-AG11) ไม่ใช่ตัวห่อ `agentLayout`** — layout/template/not-found/default/error/loading/opengraph-image … ใต้ /agent ห้าม import agent-web/agent-auth · ห้าม requireAgent*/withAgentToken · ห้าม async/await · ห้าม cookies()/headers() ⇒ รอบ b ทำ layout ของพอร์ทัล (โครง/เมนูคงที่ + children · client component เรียก action ได้) โดยข้อมูลผู้ใช้อยู่ในหน้าที่ผ่าน agentPage · page.* ส่งออกได้แค่ default + metadata (F-AG6) · next/headers อยู่นอก allowlist ของ F-AG1 · ตัวควบคุม F-AG0 (`agentFitnessControl`) 9 ตัวอย่างผิด + ชุดดี
4. F-AG1 = allowlist: ไฟล์ใต้ src/app/agent · platform/agent-web · platform/agent-auth · components/agent/** · next / next/* (ยกเว้น next/headers) · react · react-dom · next-intl(/*) · src/messages/** · src/i18n/**
5. `agentRouteJson` อ่าน body แบบ stream นับไบต์ · เกิน 4 KB ⇒ cancel reader + 413 (ไม่พึ่ง content-length) · UTF-8 ผิด/JSON ผิด ⇒ 400 · route logout แปลผลเป็น 413/400
6. `agentLogoutAllAction` เปลี่ยนเป็น `agentPublicAction`: ไม่มี session ที่ใช้ได้ ⇒ เพิกถอนใบของคุกกี้ (ถ้ามี) + ลบคุกกี้ค้าง แล้วตอบ `{ ok:false, code:"FORBIDDEN", reason:"SESSION" }` · มี session ⇒ ออกทุกเครื่องตามเดิม

### หนี้ (ผู้คุมสั่งไม่แก้รอบนี้)
- F-AG6/F-AG11 ใช้ regex ไม่ใช่ AST (เลี่ยงได้ด้วยรูปเขียนแปลก เช่น export หลายบรรทัด) — ควรย้ายเป็น TypeScript AST แบบ fitness-pos
- `withAgentToken` ยัง export ให้ src/app/agent (รอบ b ผู้ตรวจดูเจาะจงว่าโทเค็นไม่หลุดจาก callback)
- ถังจำกัดอัตราต่อเครื่องเลี่ยงได้ด้วยการทิ้งคุกกี้เครื่อง ⇒ พึ่งถังต่อ IP/ต่ออีเมล (ผูก OQ28)
