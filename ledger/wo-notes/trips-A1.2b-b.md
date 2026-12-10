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
- C25 แยก "เซสชันหมด" กับ "ไม่เคยเข้าระบบ" ไม่ได้ (หน้าอ่านคุกกี้ไม่ได้) ⇒ มติผู้คุม: ถ้อยคำกลาง "เข้าสู่ระบบเพื่อไปต่อ" เมื่อมี next
- not-found แสดงหัวจอกลาง (ไม่มีชื่อเอเจนซี่) · error.tsx ได้สถานะ 500 ไม่ใช่ 503
- ชื่อร้านก่อนมีบัญชีแสดงเป็น slug (C5/C6) — ต้องมีบริการ "ชื่อร้านสาธารณะจาก slug" ถ้าจะตรงภาพ (บอกว่าร้านมีจริงหลังเข้าระบบ/ในหน้าสาธารณะ — ต้องตัดสินด้าน oracle ก่อน)
- จดหมายรหัสเข้าระบบ (`agentLoginCodeMail`) ยังมีคำว่า "SHARK" (นอกขอบเขตที่แตะได้ :425/:433) · root layout ยังให้ appleWebApp/description ของแอปหลัก — แทนแล้วใน metadata ของ /agent
- ช่องวันหมดอายุใบอนุญาตใช้ `<input type=date>` ของเบราว์เซอร์ (รูปแบบวันตามเครื่อง)
- ข้อความประกาศความเป็นส่วนตัวเป็นร่าง + ช่องผู้ควบคุม/ระยะเก็บ/ช่องทางติดต่อเป็น "[… — รอเจ้าของ]"
- ผลตรวจ: qc-trips-a1.2bb 20/20 (--base) · 9/9 + 11 SKIP (ปกติ) · qc-trips-a1.2b 70/70 (--base, G ข้าม) · 64/64 + HX SKIP (ปกติ · G-1 a1.2 ผ่าน · G-2 w3.1 ผ่าน) · fitness 73/73 · typecheck 0 · build rc=0 · log `/root/trips-runs/a12bb/`

## รอบแก้เดียวของ b (ผู้ตรวจความปลอดภัย MERGE WITH DEBTS · BLOCKER 0 · MAJOR 0)
1. `agentTeamMemberAction`: ลายนิ้วมือ (ชื่อ+บทบาท+สถานะ) ของแถวเป้าหมายซ้ำกับแถวอื่นในรายชื่อสด ⇒ `STALE` reason `AMBIGUOUS` ไม่ทำอะไร · จอ: "รายชื่อเปลี่ยนไปหรือมีชื่อซ้ำกัน — โหลดหน้าใหม่แล้วลองอีกครั้ง" · ข้อสอบ H-12 (ตัวบวก: ชื่อไม่ซ้ำปิดได้)
2. `agentEraseMeAction`: เซิร์ฟเวอร์เทียบคำที่พิมพ์ (`ลบ` / `DELETE`) ด้วย — ไม่ตรง ⇒ VALIDATION `CONFIRM_WORD` · ข้อสอบ H-10
3. `agentVerifyCodeAction` / `agentAcceptInviteAction`: ผลล้มผ่าน `pass()` (code · reason · retryAfterSec — ไม่มี message ดิบ) · `INVITE_INVALID` รูปเดียวไม่มี reason · qc-trips-a1.2b ไม่แดงจากการเปลี่ยนรูปผล
4. C25 (มติผู้คุม): ถ้อยคำกลาง "เข้าสู่ระบบเพื่อไปต่อ" (ไม่บอกว่าเคยมีเซสชัน)
### หนี้ที่จดไว้ (รับได้)
- `agentApplyAction` ใช้ตรวจได้ว่ามี slug ร้านจริงไหม (NOT_FOUND vs VALIDATION) — ต้องเข้าระบบ + ถังจำกัดอัตราของบริการ (applyPerClient/ต่อตัวตน)
- คำเชิญร้าน/ทีม: รีเฟรชแล้วกุญแจหาย (เก็บใน ref ไม่ใช้ sessionStorage — เข้มกว่าใบ) ⇒ ต้องเปิดลิงก์จากอีเมลใหม่ (จอเตือนแล้ว)

# รอบ c — จอทะเบียนเอเจนซี่ฝั่งร้าน (C28–C34)
## ไฟล์
- ใหม่ `src/app/app/u/[unitSlug]/trips/agents/accounts/page.tsx` (หน้าบาง: ด่านแท็บ → listAgentAccounts ≤ 500 แถว + getAgentAccount ของ `?a=` + listAgentTiers → คอมโพเนนต์ · action `.bind(null, unitSlug)`)
- ใหม่ `src/lib/actions/agent-accounts.ts` ("use server" · ctxOf = requireUnit + assertCan ชั้นแรก แบบ link-actions · F6.1 สแกนโฟลเดอร์นี้): `inviteAgentAction` · `lookupAgentCodeAction` · `agentAccountTransitionAction` (approve/reject/block/suspend/reinstate/close/revoke/reissue) · `updateAgentProfileAction` · `removeAgentMemberAction`
  — ไม่อยู่ใต้ `modules/agency/` เพราะ qc-trips-a1.2b SN-6 ห้ามแตะ agency/** (ยกเว้น accounts-core)
- ใหม่ `src/components/trips/AgentsAccounts.tsx` (รายการ/ตัวกรอง/การ์ด · แผงเชิญ · แผงตรวจใบสมัคร · ดู/แก้ · ทีม · กล่องยืนยัน) · `AgentsSubNav.tsx` (แถบย่อยร่วม ลิงก์ขาย | บัญชีและสัญญา)
- แตะ `src/components/trips/AgentLinks.tsx` เฉพาะแถบย่อย (ใช้ AgentsSubNav — "บัญชีและสัญญา" เปิดเป็นลิงก์แทนป้าย "เร็ว ๆ นี้") · `src/messages/{th,en}/trips.json` ต่อท้ายส่วน `agentAccounts` (ไม่จัดรูปส่วนเดิม)
- ไม่แตะ `trips/agents/page.tsx` (ยังพาไปลิงก์ขายเหมือนเดิม)
## การตัดสินใจ
- เส้นทาง `/trips/agents/accounts` (Q2 ของภาพ) · ปุ่มตามสิทธิ์ของหน้า (เขียน = สิทธิ์ + ไม่จำกัดสาขา ตาม §7.1) · บริการตรวจซ้ำทุกครั้ง
- ตัวกรองสถานะ/ค้นหาทำในจอ (โหลดทุกแถวครั้งเดียว ≤ 500 · นับต่อสถานะได้) · เรียง รออนุมัติ → ใช้งาน → เชิญ → ระงับ → ปิด
- แผงขวาเปิด ⇒ ตารางซ่อนคอลัมน์ผู้รับเงิน/ใบอนุญาต/ทีม (แบบ 1024) · ≤ 760 = การ์ด · 761–1199 = แผงใต้รายการ
- "ขายได้ในหน่วย" = ทุกหน่วย / เฉพาะหน่วยของหน้า (ไม่มีรายการหน่วยใน facade ที่หน้าใช้ได้โดยไม่แตะ db)
- ระดับตอนอนุมัติ: approve แล้วตามด้วย `setAgentAccountTier` (อ่าน updatedAt สด) — ล้ม ⇒ อนุมัติแล้วแต่แจ้ง "ตั้งระดับไม่สำเร็จ"
- บล็อกผู้สมัคร = `suspendAgentAccount` จาก PENDING (มติ R1 ข้อ 6)
- ลิงก์เชิญเต็มคืนจาก action ให้ผู้มีสิทธิ์เชิญเท่านั้น (คัดลอกส่งเองได้ · มติผู้คุม) · จอแสดง `…/invite#••••` · เลขภาษี/บัญชีแสดง 4 ตัวท้ายจาก DTO · ช่องเงินแก้ได้เมื่อมี `.money` (ใส่ใหม่ทั้งเลข) ไม่งั้นล็อก
- action ไม่รับ now/opts/deps/tenantId/unitId (ข้อสอบ C-1)
## จุดต่างจากภาพร่าง (ยึดบริการ)
- รายการไม่มีระดับ/ค่าคอมฯ ("ระดับ B · คอมฯ 15%") · วันหมดอายุใบอนุญาต · อีเมลที่เชิญ · "ลิงก์ใช้ได้ถึง" — `ShopAgentListItem` ไม่มีช่องเหล่านี้ ⇒ แสดงในแผงรายละเอียดแทน (invite.expiresAt) / ไม่แสดง
- ระงับ "2 ธ.ค. · นภา ศรีสุข" (ผู้ทำ) — DTO ไม่มีชื่อผู้ทำ ⇒ แสดงผลกระทบแทน
- C33 ลิงก์ CRM "เปลี่ยน" ไม่ทำ (นอกขอบเขต — แสดงชื่อบริษัทที่ผูกอย่างเดียว)
- เมนูหน่วยเป็น 2 ตัวเลือก (ทุกหน่วย / หน่วยนี้) ไม่ใช่รายการหน่วยทั้งหมด
## สิ่งที่ A2.1b/ภายหลังต้องรู้
- หน้าใหม่ใต้ `/trips/agents/` ใช้ `<AgentsSubNav unitSlug active=…/>` (เพิ่มแท็บได้ที่ไฟล์เดียว)
## ผลตรวจ (รอบแก้ b + รอบ c · build 10:57)
- qc-trips-a1.2bb 27/27 (--base) · 11/11 + 16 SKIP (ปกติ) · qc-trips-a1.2b 70/70 (--base) · 64/64 ปกติ (G-1 a1.2 · G-2 w3.1 ผ่าน) — ไม่มีข้อแดงจากรูปผลล้มที่เปลี่ยน
- qc-trips-a1.2 173/173 · qc-trips-a1.8a 91/91 · qc-trips-a1.8b 22/22 (--base) · fitness 73/73 · build rc=0
- ระหว่างทาง: qc-trips-a1.2b SN-6 แดงเมื่อ action ฝั่งร้านอยู่ใต้ `modules/agency/` ⇒ ย้ายไป `src/lib/actions/agent-accounts.ts` (F6.1 สแกนที่นี่ด้วย) ⇒ เขียว
- ภาพ C28–C34: `/root/trips-runs/view-a12bb/c28-*` … `c34-*` (1440/1024/390 · ไม่มีธาตุล้นจอ) · log shoot-6.log
## ยังไม่ดีพอ (รอบ c)
- ไม่ได้ถ่ายฉากช่องเงินถูกล็อก (เจ้าของมี `.money` เสมอ — ล็อกเกิดกับ STAFF ที่มี edit แต่ไม่มี money) · จอทำแล้ว
- รายการไม่มีระดับ/คอมฯ/อีเมลที่เชิญ/วันหมดอายุคำเชิญ (DTO รายการไม่มีช่อง) · ตัวเลือกหน่วยมีแค่ ทุกหน่วย/หน่วยนี้
- วันที่ใน input type=date ตามรูปแบบเบราว์เซอร์

## รอบแก้เดียวของ c (ผู้ตรวจโค้ด MERGE WITH DEBTS · MINOR 6)
1. บล็อกผู้สมัคร: จอส่ง `expectedUpdatedAt` · action อ่าน `getAgentAccount` ก่อน — ไม่ใช่ PENDING หรือเวลาไม่ตรง ⇒ STALE (ไม่ระงับบัญชีที่เพิ่งอนุมัติ) · ข้อสอบ C-5
2. รายการ: PENDING โหลดแยกครบเสมอ (ตัวกรองสถานะ · ≤ 5,000) + ทุกสถานะถึงเพดาน 500 · เหลือ ⇒ `truncated` แถบ "แสดง N รายการล่าสุด…" · ตัวนับสถานะอื่นซ่อนเลข · "ทั้งหมด" แสดง N+
3. ช่องระดับตอนอนุมัติแสดงเฉพาะผู้มี `agency.rate.edit` แบบไม่จำกัดสาขา (ด่านเดียวกับ setAgentAccountTier) · ไม่มี ⇒ "ตั้งระดับได้ที่หน้าราคาเอเจนซี่โดยผู้มีสิทธิ์"
4. อนุมัติ "ทุกหน่วย" ⇒ `unitIds: []` — ยืนยันจากโค้ดบริการ: `unitsValid([])` = true · `approveAgentAccount` เขียน `[]` ตรงตัว · การมองเห็น/ขาย ถือ `unitIds.length === 0` = ไม่จำกัด (`accounts.ts visible` · `links-vm.ts:260–261,334` · `allotment.ts:193` · `agent-money.ts:134`) · ข้อสอบ C-7 (ตัวบวก "หน่วยนี้" ⇒ [unitId])
5. ค้นรหัส AG-: คืนเฉพาะตัวตน ACTIVE · อื่น = เหมือนไม่พบ · ข้อสอบ C-4
6. แก้ข้อมูล: ช่องข้อความยาวเกินเพดานของบริการ ⇒ VALIDATION `FIELD:<ช่อง>` ไม่ส่ง patch (ค่าเดิมไม่ถูกล้าง) · จอทำเครื่องหมายช่อง + maxLength · ข้อสอบ C-8
- หนี้ (รับได้): ระงับ/ปิด/ยกเลิกคำเชิญ ไม่มี CAS — กดซ้ำผลเท่าเดิม (บริการตอบ replayed/BAD_STATE)
- ภาพ: `c33-money-locked-*` (STAFF มี edit ไม่มี money) · ไม่ได้ถ่ายแถบ truncated (ต้องมี > 500 แถว)

## รอบแก้หลังนักล่าเบราว์เซอร์ (FIX FIRST H1 H2 + เล็ก)
- **H2 สาเหตุจริง (ยืนยันด้วยข้อสอบ H-13 ที่แดงก่อนแก้):** effect ของคอมโพเนนต์ลูก (invite/join) ทำงาน**ก่อน** effect ของ AppRouter ที่ติดตั้งตัว patch ของ `history.replaceState` (`next/dist/client/components/app-router.js` · ACTION_RESTORE) ⇒ การลบ hash ตอนโหลดเป็น replaceState ดิบ — router ไม่รู้ canonicalUrl ยังมีกุญแจ แล้ว HistoryUpdater เขียน URL นั้นกลับหลังคำตอบ action แรก (ส่งรหัส) · เดิมยังส่ง `history.state` (มี `__NA`) ซึ่งทำให้ตัว patch ข้ามการซิงก์ด้วย (ลองแก้แค่ state null แล้ว H-13 ยังแดง)
  **แก้:** `dropHash()` = ลบทันที (กันกุญแจค้างในแถบระหว่างโหลด) + เรียกซ้ำใน `setTimeout(0)` หลัง patch ติดตั้ง ด้วย `replaceState(null, "", pathname)` ตามคู่มือ Next ⇒ router ซิงก์ URL ไม่มี hash · ใช้ทั้ง invite และ join (join เป็นบั๊กเดียวกันแต่ไม่โผล่เพราะไม่มี refresh ระหว่างทาง) · ข้อสอบ H-13 [browser] เขียว (โหลด/ส่งรหัส/ยืนยัน/สมัคร/ตอบรับ ไม่มี # และไม่มีกุญแจ)
- **H1:** ทิ้งกุญแจเฉพาะเมื่อสำเร็จหรือผลล้มสิ้นสุด (INVITE_INVALID · NOT_FOUND · BAD_STATE · ALREADY_* · FORBIDDEN) · RATE_LIMITED/BUSY/เครือข่ายล้ม ⇒ เก็บกุญแจ ลองใหม่ได้ · join เก็บกุญแจไว้ตลอดอยู่แล้ว · ขั้นอีเมล/รหัสจับข้อผิดพลาดเครือข่าย ⇒ "ระบบไม่ว่าง"
- H3 แผงรายละเอียด/เชิญ เลื่อนเข้าจอ + โฟกัสเมื่อจอ < 1200 · H4 (จอ) อีเมลเชิญ trim + ตัวเล็ก · H6 ผู้ติดต่อ/ชื่อตามทะเบียน ว่างหรือช่องว่างล้วน ⇒ VALIDATION FIELD · H8 ฟอร์มสมัครตัวตนโฟกัสช่องแรก · H10 ตอบรับสำเร็จ ⇒ router.refresh ได้ชื่อร้านจริง · H11 overflow-wrap:anywhere หัวข้อ/ข้อความในพอร์ทัล
### หนี้ (ไม่แก้รอบนี้)
- H4 เชิญอีเมลเดิมซ้ำได้สองแถว (ต้องแก้ที่บริการ inviteAgent)
- H5 เอเจนซี่ที่ถูกปฏิเสธไม่เห็นสถานะใน "ร้านของฉัน" (myAgentAccounts ไม่คืน CLOSED + จอซ่อน CLOSED) · ต้องยืนยันว่ามีอีเมลแจ้งผลจริง
- H7 GET /agent/logout = 405 ดิบ · H9 กด back หลังร้านระงับเห็นหน้าเก่าจากแคชเบราว์เซอร์
- สมาชิกทีมที่ปิดแล้วเปิดคืนไม่ได้ (ไม่มีบริการ)
