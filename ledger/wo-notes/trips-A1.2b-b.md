# trips-A1.2b รอบ b — จอฝั่งเอเจนซี่ของพอร์ทัล (รายงานผู้สร้าง · 10 ธ.ค. 2569 · ทรี shark-trips-l4 · กิ่ง wip/trips-a1.2b-b)

## ไฟล์
- ใหม่ `src/app/agent/`: `layout.tsx` (เปลือกคงที่ + css) · `not-found.tsx` (C22) · `error.tsx` (C27) · `page.tsx` (/agent C11/C24) · `join/page.tsx` · `me/page.tsx` · `me/team/page.tsx` · `[shop]/page.tsx` · `[shop]/apply/page.tsx` · `[shop]/invite/page.tsx`
  · `_lib/meta.ts` (metadata ร่วม noindex/no-referrer) · `_lib/need.ts` (needAgent = ทางกลับ C25 · portalLoginHref · shopSlugOf)
  · `_ui/` (client เว้น agent-top/shop-home): `kit.tsx` (หัวจอสาธารณะ+สวิตช์ภาษา · ช่องรหัส 6 หลัก · ปุ่มคัดลอก · กล่องยืนยัน · ด่านผลล้มร่วม useGate/GateBody) · `sign-in.tsx` (useEmailCode + EmailStep/CodeStep/SignupStep/PlatformNotice) · `login-screen.tsx` · `invite.tsx` · `join.tsx` · `shops.tsx` · `pending.tsx` · `apply.tsx` · `me.tsx` · `team.tsx` · `agent-top.tsx` · `shop-home.tsx`
- ใหม่ `src/components/agent/`: `agent.css` (ทุกกฎใต้ `.agp` · โทเคนสีภาพ 04c) · `ui.tsx` (ชิ้นแสดงผลล้วน) · `format.ts` (ตัวช่วยบริสุทธิ์ · ตรวจเลขภาษีตรงกับ normTaxId ของบริการ)
- ใหม่ `src/messages/{th,en}/agent.json` · แตะ `src/i18n/request.ts` +2 บรรทัด (namespace `agent`)
- แตะ `src/app/agent/actions.ts` (+7 action) · `login/page.tsx` (จอจริง) · ลบ `login/login-shell.tsx`
- แตะ `src/lib/modules/agency/accounts-core.ts` เฉพาะ `agentShopInviteMail` / `agentTeammateInviteMail` (ข้อความฉบับจริง ไทย+อังกฤษ · ไม่มีชื่อแบรนด์ · เตือนห้ามส่งต่อลิงก์)
- ใหม่ `scripts/qc-trips-a1.2bb.mts` (20 ข้อ: B-1…B-9 [code] · H-1…H-11 [http])
- ไม่แตะ: agent-web · agent-auth · fitness* · proxy · next.config · package.json · core/** · prisma · ข้อสอบอื่น · .env*

## action ใหม่ (ทุกตัว = agentAction/agentPublicAction · withAgentToken รูป `(t) => fn(t, …)` เท่านั้น)
`agentApplyAction` (ack ต้อง true · รุ่นประกาศใส่ที่เซิร์ฟเวอร์ · ช่องว่างไม่ส่ง) · `agentWithdrawAction` · `agentTeamInviteAction` (ไม่คืน teammateToken) ·
`agentTeamMemberAction` (เปลี่ยนบทบาท/ปิด/ลบ — **จออ้าง "ลำดับ + ชื่อ + บทบาท + สถานะ" ไม่มี id ผู้ใช้ในจอ** · เซิร์ฟเวอร์อ่านทีมสดแล้วต้องตรงทุกช่อง ไม่ตรง ⇒ STALE · ทำกับตัวเองไม่ได้) ·
`agentEraseMeAction` (confirm:true) · `agentCloseAgencyAction` (ชื่อที่พิมพ์ต้องตรง identity.displayName ที่เซิร์ฟเวอร์) · `agentSetLocaleAction` (public · เรียก setUiLocaleAction เดิม)
ผลทุกตัว: `{ ok:true, … }` ไม่มี id ภายใน / ผลล้มตัดเหลือ code · reason · retryAfterSec

## การตัดสินใจ
- ทุกจอเป็นคอลัมน์ 420 px บนพื้นขาว (ภาพ 04c: "จอใหญ่ = คอลัมน์กลาง") · หัวจอก่อนเข้าระบบ = เครื่องหมาย AG + "พอร์ทัลเอเจนซี่" + สวิตช์ ไทย/EN · หลังเข้าระบบ = ชื่อเอเจนซี่ + "ชื่อ · บทบาท" + วงกลมไป /agent/me (สวิตช์ภาษาอยู่ในบัญชีของฉัน)
- ช่องรหัส 6 หลัก = input จริงช่องเดียว (inputmode numeric · autocomplete one-time-code · ไม่มี maxLength ⇒ วาง "481 207"/"481-207" ได้ ตัดเหลือ 6 ตัว) ซ้อนบนกล่อง 6 ช่อง · ครบ 6 หลักส่งเอง · นับถอยหลังส่งใหม่ 60 วิ · หมดอายุ (C16) จากนาฬิกาในหน้า 10 นาทีนับจากกดส่ง
- ข้อความหลังขอรหัสรูปเดียว · C4 ออกเฉพาะ LOGIN_UNAVAILABLE หลังพิสูจน์รหัส · ไม่มีปุ่มสมัครแยก
- **หน้าที่ต้องเข้าระบบใช้ `agentPage(…, { public: true })` + `needAgent(req, ทางนี้)` = `req ?? requireAgent({ next })`** — เพราะ agentPage แบบไม่ public redirect ไป /agent/login โดยไม่มี next (ทางกลับหาย · C25 ทำไม่ได้) · ด่าน Host ยังอยู่ใน agentPage + requireAgent เหมือนเดิม · /agent เองใช้แบบไม่ public
- C25 แสดงเมื่อ /agent/login มี `next` ที่ผ่าน safeNext (หน้ารู้ไม่ได้ว่าเซสชัน "หมด" หรือ "ไม่เคยมี" เพราะอ่านคุกกี้ไม่ได้) ⇒ คนที่เปิดลิงก์ลึกครั้งแรกก็เห็นข้อความ "เข้าสู่ระบบอีกครั้ง"
- /agent/login ที่เข้าระบบอยู่แล้ว ⇒ redirect ไป next (หรือ /agent)
- /agent/[shop]: สถานะจาก myAgentAccounts ของตัวเอง · ACTIVE ⇒ requireAgentShop (agentScope สด) ⇒ หน้าแรกว่าง "เร็ว ๆ นี้" · PENDING ⇒ C21 (+ถอน เจ้าของ/ผู้ดูแล) · INVITED (เชิญด้วยรหัส) ⇒ C7 ตอบรับไม่มีกุญแจ · อื่นทั้งหมด ⇒ notFound() (C22 จอเดียว)
- จอเลือกร้าน: ซ่อน CLOSED · เรียง ใช้งานได้ → ร้านเชิญ → รอ → ระงับ · "เข้าพอร์ทัล"/"ดูคำเชิญ" = agentSelectShopAction แล้วค่อยเปิดหน้า · NOT_FOUND ⇒ C23 + โหลดรายการใหม่
- คำเชิญร้าน/ทีม: อ่าน fragment ใน useEffect → `history.replaceState` ลบทันที → เก็บใน useRef (หน่วยความจำ) · เข้าระบบในหน้าเดียวกันแล้ว router.refresh (สถานะคอมโพเนนต์/กุญแจคงอยู่) · ผู้ใช้กดตอบรับเอง · หลังส่งตอบรับ (สำเร็จ/ล้ม) ทิ้งกุญแจ
- join: ทีม "ลองด้วยอีเมลอื่น" (C19) ยังเก็บกุญแจไว้ในหน่วยความจำเพื่อให้ลองอีเมลอื่นได้ (ไม่ถึงเซิร์ฟเวอร์จนกด "เข้าร่วมทีม")
- join: ขั้นรหัสไม่ยิงเซิร์ฟเวอร์ — ตรวจครั้งเดียวตอน "เข้าร่วมทีม" (verify + teammateInvite + teammateName) · รหัสผิด ⇒ กลับขั้นรหัส (C15)
- join C10: บทบาทอ่านจากส่วนข้อมูลของกุญแจ (base64 JSON `r`) เพื่อแสดงผลเท่านั้น · ไม่มี "เชิญโดย"/ชื่อทีมก่อนเข้าร่วม
- ลบบัญชีผู้ใช้ 2 ชั้น (มติ): ผลที่เกิด+ร้านยังเก็บสำเนา → พิมพ์ "ลบ"/"DELETE" · ปิดเอเจนซี่ 2 ชั้น: ผล → พิมพ์ชื่อเอเจนซี่ (เซิร์ฟเวอร์เทียบซ้ำ)
- ประกาศความเป็นส่วนตัว: ร่าง 04c §3 เป็นข้อความ `privacy.platform.*` / `privacy.shop.*` + ป้าย "ร่าง · ยังไม่ยืนยันกับทนาย" · ย่อ 2–3 บรรทัด + "อ่านทั้งหมด" (details ไม่ใช้สคริปต์) · **ผู้ควบคุมข้อมูล/ระยะเก็บ/ช่องทางติดต่อ = คีย์เดียว `privacy.controller` · `privacy.retention` · `privacy.contact`** (ไม่พบค่าตั้งของแพลตฟอร์ม — ค่าเป็น "[… — รอเจ้าของ]")
- รุ่นประกาศของร้าน `agency-apply-v1` ใส่ใน action (ไม่ใช่จากลูกข่าย) · ไม่ตรงกับบริการ ⇒ บริการตอบ VALIDATION
- ฟอร์มสมัคร: ตรวจเลขภาษีตามประเภทผู้รับเงิน (checksum เดียวกับบริการ) · สาขาเฉพาะนิติบุคคล/มูลนิธิ · ประเทศ (รหัส 2 ตัว) เมื่อ "ต่างประเทศ" (ภาพไม่ได้วาด — ทำตาม .md) · VAT ซ่อนเมื่อต่างประเทศ · ช่องเลขภาษี autocomplete=off · บริการคืน VALIDATION ไม่บอกช่อง ⇒ ข้อความรวมใต้ปุ่ม
- เมนู ⋯ ของสมาชิกทีม (ภาพไม่ได้วาด): เปลี่ยนเป็น<บทบาท> · ปิดการใช้งาน · ลบออกจากทีม (เจ้าของเท่านั้น) · แสดงตามกติกา canManageAgentRole · ทุกข้อมีกล่องยืนยัน
- ภาษา: คุกกี้ LOCALE เดิมของแอป (สลับได้ก่อน/หลังเข้าระบบ)

## จุดที่ภาพขัดบริการ (ยึดบริการ)
1. "อีเมลเข้าระบบ" ใน C12 และ "{email}" ในกล่องลบ (C14) — บริการไม่คืนอีเมลของผู้ใช้ (resolveAgentSession/agentTeam ไม่มี) ⇒ ตัดแถว · กล่องลบใช้ "อีเมลของบัญชีนี้"
2. "แก้" ชื่อใน C12 — ไม่มีฟังก์ชันแก้ชื่อตัวเองใน agent-auth ⇒ ไม่มีปุ่ม
3. ทีม C13 "napat@… · เข้าระบบล่าสุดวันนี้" — agentTeam คืนแค่ชื่อ/บทบาท/สถานะ ⇒ แสดง "ใช้งานอยู่/ปิดการใช้งานแล้ว"
4. วันที่ในรายการร้าน/C21 ("ส่งใบสมัคร 8 ธ.ค." · "ระงับเมื่อ" · "ตอบรับได้ถึง") — myAgentAccounts ไม่มีวันที่ ⇒ แสดงบทบาทของคุณแทน
5. ชื่อร้านในหน้าสมัคร (C5) และคำเชิญก่อนเข้าระบบ (C6) — ไม่มีบริการอ่านชื่อร้านจาก slug ให้คนที่ยังไม่มีบัญชี ⇒ แสดง slug ของ URL (ถ้ามีแถวกับร้านอยู่แล้วใช้ชื่อจริง)
6. C22 หัวจอมีชื่อเอเจนซี่ในภาพ — not-found เป็นเปลือกคงที่ (F-AG11 ห้ามอ่านเซสชัน) ⇒ หัวจอแบบกลาง "พอร์ทัลเอเจนซี่"
7. C27 = 503 ในภาพ — agentPage โยน error ⇒ error.tsx (สถานะ 500 · หน้า RSC ตั้ง 503 เองไม่ได้ ตาม OC-2) · ฝั่ง action UNAVAILABLE ⇒ จอเดียวกันในหน้า
8. C26 — หน้าเปิดจากโดเมนผิดถูก redirect 307 ก่อนเห็นจอ (S1) ⇒ จอ C26 เกิดเมื่อ action คืน WRONG_HOST (เช่น Origin หาย) · ปุ่มไปที่ `<APP_URL>/agent/login`
9. C10 "เชิญโดย" — ไม่มีชื่อผู้เชิญก่อนเข้าร่วม (กุญแจมีแค่ id) ⇒ ไม่แสดง
10. C20 ALREADY_LINKED — ถ่ายภาพไม่ได้ (inviteAgent ไม่ออกคำเชิญให้ตัวตนที่มีบัญชีกับร้านแล้ว) แต่จอทำแล้ว

## สิ่งที่รอบ c / A2.1b ต้องรู้
- **โครง layout**: `src/app/agent/layout.tsx` = `<div className="agp">{children}</div>` + `agent.css` (เปลือกคงที่ — ห้ามอ่านเซสชัน) · หัวจอวาดในแต่ละหน้า: `<AgentTop me={req.me} />` (หลังเข้าระบบ) / `<PublicTop />` (ก่อนเข้าระบบ) · เนื้อใน `<main className="pg">` (คอลัมน์ 420)
  — A2.1b ถ้าต้องการจอกว้าง (ตาราง/ปฏิทิน) ใช้คลาสใหม่แทน `.pg` (เช่น max-width 1200) ในหน้าของตัวเอง ไม่ต้องแก้ layout
- **component ร่วม**: `@/components/agent/ui` (AgentTopBar · Note · Pill · ShopMark · Steps · StateBox · PrivacyNotice) · `@/components/agent/format` · `src/app/agent/_ui/kit` (useGate/GateBody = จัดการ WRONG_HOST/UNAVAILABLE/เซสชันหลุด ครั้งเดียว · OtpInput · CopyButton · Dialog · LangSwitch)
- **เพิ่มหน้าใต้ /agent/[shop]** (A2.1b): `src/app/agent/[shop]/<x>/page.tsx` =
  ```tsx
  export const metadata = AGENT_METADATA;
  export default agentPage(async ({ req: maybe, params }) => {
    const slug = shopSlugOf((await params).shop); if (!slug) notFound();
    const req = await needAgent(maybe, `/agent/${slug}/<x>`);
    const g = await requireAgentShop(slug);           // notFound เดียวกันทุกกรณี
    const data = await withAgentToken(g.req, (t) => portalX(t, { shopSlug: slug }));
    return <><AgentTop me={req.me} /><main className="pg">…</main></>;
  }, { public: true });
  ```
  ห้ามส่ง token/id ภายในเป็น prop · action ใหม่ลงใน `src/app/agent/actions.ts` แบบ `agentAction(async (req, input) => withAgentToken(req, (t) => portalX(t, …)))` · หน้าแรกพอร์ทัลอยู่ที่ `_ui/shop-home.tsx` (แทนกล่อง `.soon`)
- คำสงวนโฟลเดอร์คงที่ยังเป็น login/join/me/logout เท่านั้น (`_lib` `_ui` เป็นโฟลเดอร์ส่วนตัว ไม่เป็น route)
- ฝั่งร้าน (c): ข้อความใน `trips.json` ส่วน agentAccounts · ลิงก์สมัครของร้าน = `<APP_URL>/agent/<slug>/apply` · ลิงก์เชิญ = `/agent/<slug>/invite#<กุญแจ>`

## ภาพจริง
`/root/trips-runs/view-a12bb/<ฉาก>-{390,1024,1440}.png` (42 ฉาก × 3 = 126 ภาพ · ไม่มีธาตุล้นจอ) · เครื่องมือ `/root/trips-runs/view-a12bb/shoot.mts` (พร็อกซีในโพรเซสเขียน Host/Origin = APP_URL · ฟิกซ์เจอร์ฐาน QC ลบท้ายรัน · log shoot-2.log)
- C26 ถ่ายโดยให้พร็อกซีตัดหัว Origin ของ action · C27 ถ่ายโดยพร็อกซีแปลงผล WRONG_HOST เป็น UNAVAILABLE (จอเดียวกับ error.tsx) — ของจริงต้องตั้ง APP_URL ผิดบน production
- ไม่ได้ถ่าย: C20 แบบ ALREADY_LINKED (ข้อ 10 ข้างบน)

## ข้อสอบเดิม
- qc-trips-a1.2b SN-4 ไม่แดง (ตรวจแค่ agentPage public + metadata + มีหน้าที่อ้าง action ขอรหัส/ยืนยัน — จอจริงยังผ่าน)

## ยังไม่ดีพอ / ข้อจำกัด
- C25 แยก "เซสชันหมด" กับ "ไม่เคยเข้าระบบ" ไม่ได้ (หน้าอ่านคุกกี้ไม่ได้) ⇒ ข้อความ "เข้าสู่ระบบอีกครั้ง" ขึ้นทุกครั้งที่มี next
- not-found แสดงหัวจอกลาง (ไม่มีชื่อเอเจนซี่) · error.tsx ได้สถานะ 500 ไม่ใช่ 503
- ชื่อร้านก่อนมีบัญชีแสดงเป็น slug (C5/C6) — ต้องมีบริการ "ชื่อร้านสาธารณะจาก slug" ถ้าจะตรงภาพ (บอกว่าร้านมีจริงหลังเข้าระบบ/ในหน้าสาธารณะ — ต้องตัดสินด้าน oracle ก่อน)
- จดหมายรหัสเข้าระบบ (`agentLoginCodeMail`) ยังมีคำว่า "SHARK" (นอกขอบเขตที่แตะได้ :425/:433) · root layout ยังให้ appleWebApp/description ของแอปหลัก — แทนแล้วใน metadata ของ /agent
- ช่องวันหมดอายุใบอนุญาตใช้ `<input type=date>` ของเบราว์เซอร์ (รูปแบบวันตามเครื่อง)
- ข้อความประกาศความเป็นส่วนตัวเป็นร่าง + ช่องผู้ควบคุม/ระยะเก็บ/ช่องทางติดต่อเป็น "[… — รอเจ้าของ]"
- ผลตรวจ: qc-trips-a1.2bb 20/20 (--base) · 9/9 + 11 SKIP (ปกติ) · qc-trips-a1.2b 70/70 (--base, G ข้าม) · 64/64 + HX SKIP (ปกติ · G-1 a1.2 ผ่าน · G-2 w3.1 ผ่าน) · fitness 73/73 · typecheck 0 · build rc=0 · log `/root/trips-runs/a12bb/`
