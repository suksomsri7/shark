# 04c · ประตูเข้าพอร์ทัลเอเจนซี่ + ทะเบียนเอเจนซี่ฝั่งร้าน — ภาพร่างของ A1.2b รอบ b และ c

ภาพ: `04c-agent-auth.html` (ฝั่งเอเจนซี่ ฉากหลัก C1–C14) · `04c-agent-auth-states.html` (ฉากสถานะ C15–C27) · `04c-shop-agents.html` (ฝั่งร้าน C28–C34) · PNG เต็มหน้า `<ไฟล์>-390.png` `-1024.png` `-1440.png` (scale 1)
ที่มา: ใบ `ledger/trips-briefs/A1.2b.md` + มติผู้คุม รอบ 1 (S1–S4 · m1–m12) + `reviews/A1.2b-brief-review.md` · `A1.2.md` §3.1 ผังสถานะ · §6 AgentApplication · §7 facade ฝั่งร้าน · §19 · โค้ด `platform/agent-auth.ts` (`AGENT_AUTH_LIMITS` · `maskEmail` · `myAgentAccounts`) · `agency/accounts-core.ts` (จดหมายรหัส) · `agency/identity-core.ts` (`AGENT_ROLES` · รหัส AG- 6 ตัว) · เปลือกจอร้าน = ภาพ 04b/06b + `components/trips/AgentLinks.tsx` (แถบย่อย "ลิงก์ขาย | บัญชีและสัญญา")
ตัวอย่าง: นภัสรา วงศ์ทอง เจ้าของเอเจนซี่ "ภูเก็ตทราเวลเดสก์" `AG-7KQ2MX` · อีเมล `napat@ptdesk.example` → แสดง `n•••@p•••.example` (รูปของ `maskEmail`) · ร้าน อันดามันไดฟ์ (`andaman-dive`) · ต้นทาง `app.example` (ไม่ฝังโดเมนแพลตฟอร์ม) · ดู ณ 10 ธ.ค. 2569
CSS: ฝังในไฟล์ · โทเคนสีชุด design-trips เดิม ไม่เพิ่มสี · ไม่มีทรัพยากรภายนอก · ต้นฉบับประกอบ `/root/trips-runs/design-a12b/src/` (`build.cjs` → ทรี · `shot.cjs` ถ่ายภาพ)

## 1. ฉาก → ไฟล์/ตำแหน่ง
| ฉาก | อะไร | เส้นทาง / เงื่อนไข | ไฟล์ · ส่วน |
|---|---|---|---|
| C1 | ใส่อีเมล | `/agent/login` | auth · "เข้าสู่ระบบ" แถว 1 |
| C2 | ใส่รหัส 6 หลัก + นับถอยหลังส่งใหม่ | ขั้นที่ 2 · ข้อความเหมือนกันทุกกรณี | auth · แถว 1 |
| C3 | ส่งรหัสใหม่แล้ว | หลังนับครบ 60 วิ | auth · แถว 1 |
| C4 | ยังไม่มีบัญชี → สมัครตัวตน (ชื่อเอเจนซี่ + ชื่อเจ้าของ + รับทราบประกาศแพลตฟอร์ม) | หลังพิสูจน์รหัสเท่านั้น (`LOGIN_UNAVAILABLE`) | auth · แถว 2 |
| C5 | สมัครกับร้าน (ฟิลด์ AgentApplication + ประกาศของร้าน + รับทราบ) | `/agent/[ร้าน]/apply` · OWNER/ADMIN | auth · แถว 2 |
| C6 | รับคำเชิญร้าน — ยังไม่เข้าระบบ (เข้าระบบในหน้าเดียวกัน) | `/agent/[ร้าน]/invite#…` เปลือกสาธารณะ (S4) | auth · แถว 2 |
| C7 | รับคำเชิญร้าน — กดตอบรับเอง | เข้าระบบแล้ว | auth · แถว 3 |
| C8 | ตอบรับสำเร็จ 2 ผล (ACTIVE / PENDING เพราะอีเมลไม่ตรง) | | auth · แถว 3 |
| C9 | รับคำเชิญเพื่อนร่วมทีม — อีเมล | `/agent/join#…` | auth · แถว 3 |
| C10 | รับคำเชิญเพื่อนร่วมทีม — ใส่ชื่อ + รับทราบ + เข้าร่วม | หลังยืนยันรหัส | auth · แถว 4 |
| C11 | เลือกร้าน (ใช้งานได้ / ร้านเชิญ / รอร้านอนุมัติ + ถอน / ร้านระงับ) + สมัครร้านอื่น + รหัส AG- | `/agent` | auth · "หลังเข้าระบบ" |
| C12 | บัญชีของฉัน (ออกเครื่องนี้ · ออกทุกเครื่อง · ลบ/ปิด) | `/agent/me` | auth · "หลังเข้าระบบ" |
| C13 | ทีม + เชิญเพื่อนร่วมทีม (4 บทบาท) + ผลหลังส่ง | `/agent/me/team` | auth · "หลังเข้าระบบ" |
| C14 | กล่องยืนยัน ออกทุกเครื่อง · ลบผู้ใช้ · ปิดเอเจนซี่ (2 ชั้น) | | auth · ท้ายไฟล์ |
| C15 | รหัสผิด | `INVALID_CODE` | states · "รหัสและการขอรหัส" |
| C16 | รหัสหมดอายุ | นาฬิกาในหน้า ครบ 10 นาที | states |
| C17 | ลองมากเกิน "ลองใหม่ในอีก N นาที" + ระบบไม่ว่าง | `RATE_LIMITED` / `BUSY` | states |
| C18 | ลิงก์เชิญร้านใช้ไม่ได้/หมดอายุ/ถูกใช้แล้ว | `INVITE_INVALID` | states · "ลิงก์เชิญ" |
| C19 | ลิงก์เชิญทีมใช้ไม่ได้ | `INVITE_INVALID` (join) | states |
| C20 | มีบัญชีกับร้านแล้ว / สิทธิ์ไม่พอ (ฝ่ายขาย) | `ALREADY_LINKED` `ALREADY_REGISTERED` / `FORBIDDEN` | states |
| C21 | บัญชีรออนุมัติ | `/agent/[ร้าน]` PENDING | states · "บัญชีกับร้าน" |
| C22 | เปิดหน้าร้านไม่ได้ (ระงับ · ไม่มีร้าน · ไม่มีบัญชี) | 404 เดียวกันทุกไบต์ | states |
| C23 | ถูกระงับระหว่างใช้งาน | action คืน NOT_FOUND/FORBIDDEN | states |
| C24 | ไม่มีร้านให้เลือก | `myAgentAccounts` ว่าง | states |
| C25 | หมดเวลาเข้าระบบ → หน้าเข้าสู่ระบบ | ไม่มี/หมด session · ถูกออกทุกเครื่อง | states |
| C26 | เปิดจากโดเมนผิด | `WRONG_HOST` | states |
| C27 | ระบบยังไม่พร้อม | 503 (S3) | states |
| C28 | ทะเบียน มีรายการ + ตัวกรองสถานะ + ค้นหา (ตาราง 1440 · 1024 ซ่อน 3 คอลัมน์ · การ์ด 390) | `/app/u/<หน่วย>/trips/agents/accounts` | shop · บนสุด (เปลือกจอเต็ม) |
| C29 | ว่าง (3 ทางที่เอเจนซี่เข้ามา + ลิงก์สมัครของร้าน) | | shop |
| C30 | เชิญเอเจนซี่ (อีเมล / รหัส AG-) + ผลหลังส่ง (คัดลอกลิงก์เชิญ) | `.invite` | shop |
| C31 | ตรวจใบสมัคร → อนุมัติ (รหัสย่อ ระดับ หน่วย) / ปฏิเสธ / บล็อกผู้สมัคร | `.approve` · `.suspend` | shop |
| C32 | กล่องยืนยัน ปฏิเสธ · ระงับ · เปิดใช้อีกครั้ง · ปิดบัญชี · ยกเลิกคำเชิญ (+ ผลแข่งกัน) · บล็อกผู้สมัคร | | shop |
| C33 | ดู/แก้ข้อมูล (ช่องภาษี/ธนาคารล็อกเมื่อไม่มี `.money` · STALE · CODE_TAKEN) + ทีมของเอเจนซี่ | `.edit` `.money` | shop |
| C34 | ดูได้อย่างเดียว | มีแค่ `.view` | shop · ท้ายไฟล์ |

## 2. ถ้อยคำ ไทย / อังกฤษ
### 2.1 ปุ่มและป้าย (ฝั่งเอเจนซี่)
| key (เสนอ · `agent.json`) | ไทย | English |
|---|---|---|
| brand.title / brand.sub | พอร์ทัลเอเจนซี่ / สำหรับเอเจนซี่และตัวแทนขายทัวร์ | Agency portal / For travel agencies and resellers |
| login.title | เข้าสู่ระบบเอเจนซี่ | Agency sign-in |
| login.lead | ใส่อีเมลของคุณ เราจะส่งรหัส 6 หลักไปให้ ใช้รหัสนั้นเข้าระบบได้เลย ไม่ต้องมีรหัสผ่าน | Enter your email and we'll send you a 6-digit code. Use it to sign in — no password needed. |
| login.email | อีเมล | Email |
| login.send | ส่งรหัส | Send code |
| login.noAccount | ยังไม่มีบัญชี? ใส่อีเมลแล้วกดส่งรหัสได้เหมือนกัน — ยืนยันรหัสแล้วเราจะพาไปสมัคร | No account yet? Enter your email and send a code anyway — after you confirm it we'll take you to sign-up. |
| login.staffHint | พนักงานร้านเข้าระบบที่หน้าเข้าสู่ระบบของร้าน ไม่ใช่หน้านี้ | Shop staff sign in on the shop sign-in page, not here. |
| privacy.link | ประกาศความเป็นส่วนตัว | Privacy notice |
| code.title | ใส่รหัสจากอีเมล | Enter the code from your email |
| code.sent | ถ้าอีเมลนี้ใช้ได้ เราส่งรหัสไปที่ {masked} แล้ว | If this email can be used, we've sent a code to {masked}. |
| code.label | รหัส 6 หลัก | 6-digit code |
| code.help | รหัสใช้ได้ 10 นาที และใช้ได้ครั้งเดียว | The code works for 10 minutes, once. |
| code.verify | ยืนยันรหัส | Confirm code |
| code.changeEmail | เปลี่ยนอีเมล | Change email |
| code.notReceived | ไม่ได้รับอีเมล? | Didn't get the email? |
| code.resendIn | ส่งรหัสใหม่ได้ในอีก {m:ss} | Send a new code in {m:ss} |
| code.resend | ส่งรหัสใหม่ | Send a new code |
| code.resent | ส่งรหัสใหม่แล้ว — ใช้รหัสจากอีเมลฉบับล่าสุด | New code sent — use the code from the latest email. |
| code.tip | ดูในกล่องจดหมายขยะหรือแท็บโปรโมชันด้วย · หัวเรื่องอีเมล "รหัสเข้าระบบเอเจนซี่" · อย่าบอกรหัสนี้กับใคร ร้านค้าจะไม่ขอรหัสนี้จากคุณ | Check spam or the Promotions tab · subject "Agency sign-in code" · Never share this code — shops will never ask for it. |
| signup.title | ยังไม่มีบัญชีเอเจนซี่กับอีเมลนี้ | There's no agency account for this email yet |
| signup.lead | สมัครใหม่ได้เลย ใช้เวลาไม่ถึงนาที — คุณจะเป็นเจ้าของบัญชี และเชิญเพื่อนร่วมทีมได้ภายหลัง | Create one now — it takes under a minute. You'll be the owner and can invite teammates later. |
| signup.verifiedEmail / agencyName / yourName | อีเมลที่ยืนยันแล้ว / ชื่อเอเจนซี่ (ร้านค้าจะเห็นชื่อนี้) / ชื่อของคุณ | Verified email / Agency name (shops will see this) / Your name |
| signup.ack | ฉันอ่านและรับทราบประกาศความเป็นส่วนตัวแล้ว | I have read the privacy notice |
| signup.submit / otherEmail | สร้างบัญชีเอเจนซี่ / ใช้อีเมลอื่น | Create agency account / Use another email |
| apply.title / sub | สมัครเป็นเอเจนซี่ของ {shop} / ร้านจะตรวจและอนุมัติก่อนคุณเริ่มขาย | Apply to sell for {shop} / The shop reviews your application before you can sell |
| apply.legalName | ชื่อตามทะเบียน / ชื่อผู้รับเงิน | Registered name / payee name |
| apply.payeeType + 4 ค่า | ประเภทผู้รับเงิน: นิติบุคคลไทย · บุคคลธรรมดาไทย · มูลนิธิ/สมาคม · ต่างประเทศ | Payee type: Thai company · Thai individual · Thai foundation/association · Foreign |
| apply.taxId / branch / vat | เลขผู้เสียภาษี / สาขา (5 หลัก) / จดทะเบียนภาษีมูลค่าเพิ่ม (VAT) | Tax ID / Branch (5 digits) / VAT registered |
| apply.contact / phone / lineId / email | ผู้ติดต่อ / โทรศัพท์ / LINE ID / อีเมลติดต่อ (ไม่บังคับ) | Contact person / Phone / LINE ID / Contact email (optional) |
| apply.licenceNo / licenceExpiry | เลขใบอนุญาตนำเที่ยว (ถ้ามี) / วันหมดอายุ | Tour operator licence no. (if any) / Expiry date |
| apply.ack / submit | ฉันอ่านและรับทราบประกาศของร้านแล้ว / ส่งใบสมัคร | I have read the shop's notice / Send application |
| invite.title | {shop} เชิญคุณเป็นเอเจนซี่ | {shop} invited you to be an agent |
| invite.step1 / step2 | เข้าระบบ / ตอบรับ | Sign in / Accept |
| invite.emailHelp | ใช้อีเมลที่ได้รับคำเชิญจะเร็วที่สุด — ถ้าใช้อีเมลอื่น ร้านต้องอนุมัติอีกครั้ง | Using the invited email is fastest — with another email the shop must approve again. |
| invite.noRefresh | อย่ารีเฟรชหน้านี้ระหว่างเข้าระบบ — ถ้ารีเฟรช ให้เปิดลิงก์จากอีเมลของร้านใหม่อีกครั้ง | Don't refresh while signing in — if you do, open the link from the shop's email again. |
| invite.as / code / signedInAs | ตอบรับในนาม / รหัสเอเจนซี่ / เข้าระบบด้วย | Accepting as / Agency code / Signed in as |
| invite.whatShopSees | ตอบรับแล้ว ร้านจะเห็นชื่อเอเจนซี่ รหัส และรายชื่อทีมของคุณที่ใช้ร้านนี้ — ราคาและค่าคอมฯ ร้านเป็นผู้ตั้ง | Once accepted, the shop sees your agency name, code and the teammates who use this shop. The shop sets prices and commission. |
| invite.accept / later | ตอบรับคำเชิญ / ไม่ใช่ตอนนี้ | Accept invitation / Not now |
| invite.doneActive / cta | เป็นเอเจนซี่ของ {shop} แล้ว · เริ่มดูที่ว่างและราคาของคุณได้เลย / เข้าพอร์ทัล {shop} | You're now an agent of {shop} · See availability and your prices / Open {shop} portal |
| invite.donePending | ส่งคำตอบรับแล้ว รอร้านอนุมัติ — อีเมลที่คุณใช้เข้าระบบไม่ใช่อีเมลที่ร้านเชิญ ร้านจึงต้องยืนยันอีกครั้ง เราจะส่งอีเมลแจ้งเมื่อร้านอนุมัติ | Accepted — waiting for the shop. You signed in with a different email from the one invited, so the shop must confirm. We'll email you when it does. |
| join.title / lead | เข้าร่วมทีมเอเจนซี่ / ใส่อีเมลที่ได้รับคำเชิญ เราจะส่งรหัส 6 หลักไปให้ | Join an agency team / Enter the email that was invited and we'll send a 6-digit code |
| join.steps | อีเมล · รหัส · ชื่อของคุณ | Email · Code · Your name |
| join.help | ลิงก์เชิญใช้ได้ 48 ชั่วโมงและใช้ได้ครั้งเดียว · อย่ารีเฟรชหน้านี้ระหว่างเข้าระบบ | The invite link works for 48 hours, once · Don't refresh while signing in |
| join.titleNamed / role / invitedBy / name | เข้าร่วมทีม {agency} / บทบาท / เชิญโดย / ชื่อของคุณ (ทีมและร้านจะเห็น) | Join {agency} / Role / Invited by / Your name (your team and shops will see it) |
| join.submit | เข้าร่วมทีม | Join team |
| shops.title | ร้านของฉัน | My shops |
| shops.status.ACTIVE / INVITED / PENDING / SUSPENDED | ใช้งานได้ / ร้านเชิญ / รอร้านอนุมัติ / ร้านระงับ | Active / Invited / Waiting for approval / Suspended by shop |
| shops.open / viewInvite / withdraw | เข้าพอร์ทัล / ดูคำเชิญและตอบรับ / ถอนใบสมัคร | Open portal / View and accept / Withdraw application |
| shops.pendingWhy | ร้านกำลังตรวจใบสมัคร เราจะแจ้งทางอีเมลเมื่อร้านตอบ | The shop is reviewing your application. We'll email you when it replies. |
| shops.suspendedWhy | ร้านระงับการขายของคุณชั่วคราว ใช้พอร์ทัลของร้านนี้ไม่ได้ — ติดต่อร้านโดยตรงเพื่อสอบถาม | This shop has paused your selling. You can't use its portal — contact the shop directly. |
| shops.applyOther / linkOrSlug / goApply / orCode / copy | สมัครกับร้านอื่น / ลิงก์หรือชื่อย่อของร้าน / ไปหน้าสมัคร / หรือส่งรหัสเอเจนซี่ของคุณให้ร้านเชิญ / คัดลอก | Apply to another shop / Shop link or short name / Go to application / Or send your agency code so the shop can invite you / Copy |
| me.title + ป้าย | บัญชีของฉัน · ชื่อ · อีเมลเข้าระบบ · บทบาท · เอเจนซี่ · รหัสเอเจนซี่ · แก้ | My account · Name · Sign-in email · Role · Agency · Agency code · Edit |
| me.team / teamCta | ทีมของฉัน / จัดการทีม และเชิญเพื่อนร่วมทีม | My team / Manage team and invite teammates |
| me.sessions | การเข้าระบบ · เข้าระบบค้างไว้ได้ถึง 30 วัน · ออกเองอัตโนมัติถ้าไม่ได้ใช้ 3 วัน | Sign-in · You stay signed in up to 30 days · signed out after 3 days unused |
| me.logout / logoutAll / logoutAllHelp | ออกจากระบบเครื่องนี้ / ออกจากระบบทุกเครื่อง / ใช้เมื่อทำโทรศัพท์หาย หรือเคยเข้าระบบในเครื่องคนอื่น | Sign out on this device / Sign out everywhere / Use this if you lost your phone or signed in on someone else's device |
| me.danger / erase / close | ลบหรือปิด / ลบบัญชีผู้ใช้ของฉัน (เอเจนซี่และทีมยังอยู่) / ปิดเอเจนซี่ {agency} (ทุกคนในทีมใช้งานไม่ได้ ทุกร้าน) | Delete or close / Delete my user account (agency and team stay) / Close {agency} (nobody in the team can use it, at any shop) |
| team.title / invite / role | ทีม {agency} / เชิญเพื่อนร่วมทีม / บทบาท | {agency} team / Invite a teammate / Role |
| roles OWNER / ADMIN / SALES / ACCOUNTING | เจ้าของ / ผู้ดูแล / ฝ่ายขาย / ฝ่ายบัญชี | Owner / Admin / Sales / Accounting |
| roles help | ผู้ดูแล: ทำได้ทุกอย่าง ยกเว้นปิดเอเจนซี่และเชิญเจ้าของ · ฝ่ายขาย: จองและส่งลิงก์ขาย ไม่เห็นใบแจ้งยอด · ฝ่ายบัญชี: ดูใบแจ้งยอดและจ่ายเงิน ไม่จอง · เจ้าของ: เฉพาะเจ้าของเชิญได้ | Admin: everything except closing the agency and inviting owners · Sales: book and share sales links, no statements · Accounting: statements and payments, no booking · Owner: only owners can invite |
| team.send / sent | ส่งคำเชิญ / ส่งคำเชิญไปที่ {masked} แล้ว ลิงก์ใช้ได้ 48 ชั่วโมง ใช้ได้ครั้งเดียว | Send invitation / Invitation sent to {masked}. The link works for 48 hours, once. |
| team.members / menu | สมาชิก {n} คน / เปลี่ยนบทบาท · ปิดการใช้งาน · ลบ (ลดบทบาทมีผลทุกร้าน) | {n} members / Change role · Disable · Remove (lowering a role applies at every shop) |
| dlg.logoutAll | ออกจากระบบทุกเครื่อง? · ทุกเครื่องที่เข้าระบบด้วยบัญชีนี้ (รวมเครื่องนี้) จะออกทันที · เข้าระบบใหม่ได้ด้วยรหัสจากอีเมลตามปกติ · [ยกเลิก] [ออกทุกเครื่อง] | Sign out everywhere? · Every device signed in with this account (including this one) is signed out now · Sign in again with an email code · [Cancel] [Sign out everywhere] |
| dlg.erase | ลบบัญชีผู้ใช้ของคุณ? · คุณจะเข้าระบบด้วย {email} ไม่ได้อีก · เอเจนซี่และทีมยังใช้งานต่อได้ · ร้านที่คุณทำงานด้วยยังเก็บสำเนาข้อมูลที่เคยให้ร้านไว้ (ชื่อ ข้อมูลติดต่อ เอกสารภาษี) ตามกฎหมาย · ถ้าคุณเป็นเจ้าของคนเดียว ต้องตั้งเจ้าของคนใหม่ก่อน · [ลบบัญชีของฉัน] | Delete your user account? · You can no longer sign in with {email} · The agency and team keep working · Shops you worked with keep copies of what you gave them (name, contact, tax documents) as the law requires · If you're the only owner, appoint another owner first · [Delete my account] |
| dlg.close | ปิดเอเจนซี่ {agency} ถาวร · ทุกคนในทีม {n} คนใช้งานไม่ได้ ทุกร้าน ({s} ร้าน) · ลิงก์ขายทั้งหมดหยุด การจองที่ทำไปแล้วไม่ถูกยกเลิก · ร้านยังเก็บข้อมูลและเอกสารที่เคยได้รับ · พิมพ์ชื่อเอเจนซี่เพื่อยืนยัน · [ปิดเอเจนซี่] | Close {agency} permanently · All {n} teammates lose access at every shop ({s}) · All sales links stop; existing bookings are not cancelled · Shops keep the data and documents they received · Type the agency name to confirm · [Close agency] |

### 2.2 ข้อความผิด/สถานะ (ฝั่งเอเจนซี่)
| รหัส/เหตุ | ไทย | English |
|---|---|---|
| `INVALID_CODE` (C15) | รหัสไม่ถูกต้อง ตรวจตัวเลขในอีเมลฉบับล่าสุดแล้วลองใหม่ — ถ้ายังไม่ได้ ขอรหัสใหม่ | That code didn't work. Check the digits in the latest email and try again — or request a new code. |
| หมดอายุ (นาฬิกาในหน้า · C16) | รหัสหมดอายุแล้ว · รหัสใช้ได้ 10 นาที รหัสที่ส่งไปที่ {masked} หมดเวลาแล้ว ขอรหัสใหม่เพื่อเข้าระบบ · [ส่งรหัสใหม่] | Code expired · Codes work for 10 minutes. The code sent to {masked} has expired — request a new one. · [Send a new code] |
| `RATE_LIMITED` + retryAfterSec (C17) | ลองหลายครั้งเกินไป ลองใหม่ในอีก {n} นาที · เพื่อป้องกันคนอื่นเดารหัส เราพักการขอรหัสไว้ชั่วคราว · ถ้าคุณเข้าระบบอยู่แล้วในเครื่องอื่น ยังใช้งานได้ตามปกติ · ปุ่ม: ส่งรหัส · ลองได้ในอีก {n} นาที | Too many attempts. Try again in {n} min · To stop others guessing codes we've paused new codes for a while · If you're signed in on another device it keeps working · Button: Send code · available in {n} min |
| `BUSY` / `NO_CLIENT` (C17) | ระบบไม่ว่างชั่วคราว เราไม่สามารถส่งรหัสได้ตอนนี้ ลองใหม่ในอีก 1 นาที · ถ้ายังไม่ได้ ลองเปลี่ยนจาก Wi-Fi เป็นเน็ตมือถือ | We can't send a code right now. Try again in 1 minute · If it still fails, switch from Wi-Fi to mobile data. |
| `VALIDATION` อีเมล | อีเมลนี้ไม่ถูกต้อง ตรวจอีกครั้ง | That email doesn't look right. Please check it. |
| `VALIDATION` เลขภาษี (C5) | เลขไม่ถูกต้อง ตรวจอีกครั้ง | That number isn't valid. Please check it. |
| ยังไม่ติ๊กรับทราบ | ติ๊กรับทราบประกาศก่อนส่ง | Please confirm you've read the notice. |
| `INVITE_INVALID` ร้าน (C18) | ลิงก์เชิญนี้ใช้ไม่ได้ · ลิงก์อาจหมดอายุ (ใช้ได้ 14 วัน) ถูกใช้ไปแล้ว ร้านยกเลิกคำเชิญ หรือคัดลอกลิงก์มาไม่ครบ · ไปต่อได้ 2 ทาง: 1. ขอให้ร้านส่งลิงก์เชิญใหม่ 2. ส่งรหัสเอเจนซี่ของคุณให้ร้านเชิญ · [ไปที่ร้านของฉัน] | This invite link can't be used · It may have expired (14 days), been used, been cancelled by the shop, or be incomplete · Two ways forward: 1. ask the shop for a new link 2. send the shop your agency code · [Go to my shops] |
| `INVITE_INVALID` ทีม (C19) | คำเชิญเข้าทีมนี้ใช้ไม่ได้ · ลิงก์อาจเกิน 48 ชั่วโมง ถูกใช้ไปแล้ว หรือคุณเข้าระบบด้วยอีเมลที่ไม่ใช่อีเมลที่ได้รับคำเชิญ · ขอให้เจ้าของหรือผู้ดูแลทีมส่งคำเชิญใหม่ไปที่อีเมลของคุณ แล้วเปิดลิงก์ใหม่จากอีเมลนั้น · [ลองด้วยอีเมลอื่น] | This team invite can't be used · It may be older than 48 hours, already used, or you signed in with a different email · Ask an owner or admin to send a new invite to your email and open that link · [Try another email] |
| `ALREADY_LINKED` / `ALREADY_REGISTERED` (C20) | เอเจนซี่ของคุณมีบัญชีกับ {shop} อยู่แล้ว · ไม่ต้องตอบรับซ้ำ — ดูสถานะได้ที่ร้านของฉัน | Your agency already has an account with {shop} · No need to accept again — see its status in My shops |
| `FORBIDDEN` บทบาท (C20) | เฉพาะเจ้าของหรือผู้ดูแลทำได้ · คุณเป็น{role}ของ {agency} — ส่งลิงก์นี้ให้เจ้าของหรือผู้ดูแลทีมเป็นคนสมัครหรือตอบรับคำเชิญ | Only owners or admins can do this · You're {role} at {agency} — send this link to an owner or admin |
| `BAD_STATE` สมัครซ้ำช่วงรอ/ถูกระงับ | ตอนนี้สมัครกับร้านนี้ไม่ได้ — ติดต่อร้านโดยตรง | You can't apply to this shop right now — contact the shop directly. |
| PENDING (C21) | รอ {shop} อนุมัติ · ส่งใบสมัครเมื่อ {date} · ร้านจะตรวจข้อมูลก่อนเปิดให้คุณขาย · ระหว่างรอ: เราจะส่งอีเมลแจ้งเมื่อร้านอนุมัติหรือปฏิเสธ · ถ้ารอนาน ติดต่อร้านโดยตรงได้ · ยังดูราคาหรือจองกับร้านนี้ไม่ได้จนกว่าจะอนุมัติ · [กลับไปที่ร้านของฉัน] [ถอนใบสมัคร] | Waiting for {shop} to approve · Sent {date} · The shop checks your details before you can sell · We'll email you either way · If it takes long, contact the shop · You can't see prices or book until approved |
| 404 หน้าร้าน (C22) | เปิดหน้านี้ไม่ได้ · ที่อยู่อาจพิมพ์ผิด ร้านยังไม่ได้เปิดให้เอเจนซี่ของคุณ หรือร้านระงับการใช้งานของคุณ · ดูสถานะกับแต่ละร้านได้ที่ "ร้านของฉัน" · ถ้าร้านระงับ ติดต่อร้านโดยตรงเพื่อสอบถาม · [ไปที่ร้านของฉัน] | This page isn't available · The address may be wrong, the shop hasn't opened it to your agency, or the shop has paused your access · See each shop's status in My shops · [Go to my shops] |
| ถูกระงับระหว่างทำ (C23) | ทำรายการกับ {shop} ไม่สำเร็จ · ร้านระงับการขายของคุณ การจองที่ทำไว้แล้วไม่เปลี่ยน — ติดต่อร้านเพื่อสอบถาม | Couldn't complete this with {shop} · The shop has paused your selling. Existing bookings are unchanged — contact the shop. |
| ไม่มีร้าน (C24) | ยังไม่มีร้านที่คุณเป็นเอเจนซี่ · เริ่มได้ 2 ทาง · 1. สมัครกับร้าน — ขอลิงก์สมัครจากร้าน หรือใส่ชื่อย่อของร้าน · 2. ให้ร้านเชิญคุณ — ส่งรหัสนี้ให้ร้าน ร้านจะเชิญคุณจากหลังบ้านของร้าน แล้วคำเชิญจะขึ้นที่หน้านี้ | You're not an agent of any shop yet · Two ways to start · 1. Apply — get the shop's apply link or enter its short name · 2. Get invited — send this code to the shop; the invite will appear here |
| หมดเวลา (C25) | กรุณาเข้าสู่ระบบอีกครั้ง · คุณออกจากระบบแล้ว เพราะไม่ได้ใช้งานนาน หรือมีการออกจากระบบทุกเครื่อง — เข้าแล้วเราจะพากลับหน้าที่คุณเปิดไว้ | Please sign in again · You were signed out after a period of inactivity or a sign-out everywhere — we'll bring you back afterwards |
| `WRONG_HOST` (C26) | หน้านี้ไม่ได้เปิดจากพอร์ทัลเอเจนซี่ · เพื่อความปลอดภัยของบัญชีคุณ เราไม่รับอีเมลหรือรหัสจากหน้านี้ · อย่ากรอกรหัสบนเว็บอื่น — เข้าพอร์ทัลเอเจนซี่จากปุ่มด้านล่าง หรือพิมพ์ที่อยู่เองเท่านั้น ร้านค้าจะไม่ขอรหัสของคุณ · [ไปที่พอร์ทัลเอเจนซี่] | This page wasn't opened from the agency portal · To protect your account we don't accept emails or codes here · Never type your code on another site — use the button below or type the address yourself. Shops will never ask for your code · [Go to the agency portal] |
| 503 (C27) | พอร์ทัลเอเจนซี่ยังไม่พร้อมใช้งาน · เรากำลังแก้ไขอยู่ ลองใหม่ภายหลัง · การจองที่ทำไว้แล้วไม่ได้รับผลกระทบ · ถ้าต้องจองด่วน ติดต่อร้านโดยตรง | The agency portal isn't available right now · We're fixing it — try again later · Existing bookings aren't affected · For urgent bookings contact the shop |

### 2.3 ฝั่งร้าน (`trips.json` ส่วน `agentAccounts`)
| key | ไทย | English |
|---|---|---|
| nav.accounts / title / sub | บัญชีและสัญญา / บัญชีเอเจนซี่ / เอเจนซี่ที่ขายทัวร์ของร้าน — เชิญ อนุมัติใบสมัคร ระงับ หรือแก้ข้อมูล | Accounts & terms / Agency accounts / Agencies selling your tours — invite, approve, suspend or edit |
| invite | + เชิญเอเจนซี่ | + Invite agency |
| pendingNote | มีใบสมัครรอคุณ {n} ใบ · ร้านตั้งให้อนุมัติเอเจนซี่ก่อนเริ่มขาย (ตั้งค่า › เอเจนซี่) — ใบสมัครที่ยังไม่อนุมัติยังขายไม่ได้ | {n} applications waiting · Your shop requires approval before agencies can sell (Settings › Agencies) |
| filter | รออนุมัติ · ใช้งาน · เชิญแล้ว · ระงับ · ปิดแล้ว · ทั้งหมด · ค้นชื่อ รหัสย่อ หรือรหัส AG- | Pending · Active · Invited · Suspended · Closed · All · Search name, short code or AG- code |
| cols | เอเจนซี่ · ผู้รับเงิน · สถานะ · ใบอนุญาตนำเที่ยว · ทีม · อัปเดต · จัดการ | Agency · Payee · Status · Licence · Team · Updated · Actions |
| row actions | ตรวจใบสมัคร · ดู/แก้ · ระงับ · ส่งใหม่ · ยกเลิกคำเชิญ · เปิดใช้อีกครั้ง · ปิดบัญชี · ดู | Review · View/edit · Suspend · Resend · Cancel invite · Reinstate · Close · View |
| row why | สมัครเอง {d} · ตอบรับคำเชิญด้วยอีเมลอื่น · ลิงก์ใช้ได้ถึง {d} · {d} · {ผู้ทำ} · ขายและเข้าพอร์ทัลร้านนี้ไม่ได้ · ร้านปฏิเสธใบสมัคร {d} · สมัครใหม่ได้ตั้งแต่ {d} · หมดอายุแล้ว · ไม่ได้แจ้ง | Applied {d} · Accepted invite with another email · Link valid until {d} · Can't sell or open this shop's portal · Rejected {d} · Can reapply from {d} · Expired · Not given |
| empty | ยังไม่มีเอเจนซี่ · เอเจนซี่เข้ามาขายทัวร์ของร้านได้ 3 ทาง · 1. เชิญทางอีเมล · 2. เชิญด้วยรหัส AG- · 3. ให้เอเจนซี่สมัครเอง [คัดลอกลิงก์สมัคร] | No agencies yet · 3 ways in: invite by email · invite by AG- code · let agencies apply [Copy apply link] |
| inviteForm | ทางอีเมล / ด้วยรหัส AG- · อีเมลของเอเจนซี่ (ถ้าเอเจนซี่ตอบรับด้วยอีเมลอื่น คุณต้องอนุมัติอีกครั้ง) · ชื่อตามทะเบียน · ประเภทผู้รับเงิน · รหัสย่อในร้าน (ไม่บังคับ) · ขายได้ในหน่วย · [ยกเลิก] [ส่งคำเชิญ] | By email / By AG- code · Agency email (if they accept with another email you must approve again) · Registered name · Payee type · Short code (optional) · Units · [Cancel] [Send invitation] |
| lookup | พบเอเจนซี่: {name} · คำเชิญจะขึ้นใน "ร้านของฉัน" ของเอเจนซี่ ไม่มีอีเมลส่งออก · ไม่พบ: ไม่พบรหัสนี้ ตรวจตัวอักษรอีกครั้ง | Found: {name} · The invite appears in their My shops; no email is sent · Not found: check the code |
| inviteDone | ส่งคำเชิญแล้ว · ส่งอีเมลถึง {masked} แล้ว · ส่งลิงก์นี้ทาง LINE หรือแชตได้ด้วย — ใช้ได้ถึง {date} ครั้งเดียว · [คัดลอกลิงก์เชิญ] [เสร็จ] · ลิงก์มีกุญแจเชิญ — ส่งให้เอเจนซี่คนนี้เท่านั้น | Invitation sent to {masked} · You can also share this link by chat — valid until {date}, once · [Copy invite link] [Done] · The link contains the invite key — share it only with this agency |
| review | ที่มา · ชื่อตามทะเบียน · รหัสเอเจนซี่ · ผู้รับเงิน · เลขผู้เสียภาษี (เอเจนซี่แจ้งเอง ยังไม่ได้ตรวจ) · ผู้ติดต่อ · อีเมลติดต่อ · ใบอนุญาต · ประกาศ (รับทราบ {version} · {time}) · ทีม | Source · Registered name · Agency code · Payee · Tax ID (self-declared, not verified) · Contact · Email · Licence · Notice (acknowledged {version} · {time}) · Team |
| licenceWarn | ใบอนุญาตนำเที่ยวที่แจ้งหมดอายุแล้ว · อนุมัติได้ — ระบบเตือนเท่านั้น ควรขอสำเนาใบใหม่จากเอเจนซี่ · (อีกแบบ) วันหมดอายุไกลเกิน 2 ปี ตรวจอีกครั้ง | The licence given has expired · You can still approve — ask for a copy of the new one · (other) Expiry is more than 2 years away — please check |
| approve | อนุมัติใบสมัคร · รหัสย่อในร้าน · ระดับ · ขายได้ในหน่วย · อนุมัติแล้ว เอเจนซี่เข้าพอร์ทัลของร้านและเริ่มขายได้ทันที — การอนุมัติคือการที่ร้านยืนยันตัวตนเอเจนซี่เอง ระบบไม่ได้ตรวจเลขภาษีกับหน่วยงานใด · [อนุมัติ] [ปฏิเสธ] [บล็อกผู้สมัคร] · ปฏิเสธ = สมัครใหม่ได้หลัง 7 วัน · บล็อก = สมัครใหม่ไม่ได้จนกว่าคุณจะปิดบัญชีนี้ | Approve application · Short code · Tier · Units · Once approved the agency can sell immediately — approval is your own identity check; tax IDs aren't verified with any authority · [Approve] [Reject] [Block applicant] · Reject = can reapply after 7 days · Block = can't reapply until you close this account |
| dlg.reject / suspend / reinstate / close / revokeInvite / block | ตามภาพ C32 (หัว + 2–4 บรรทัดผล + [ยกเลิก] [ปุ่มยืนยัน]) | as C32 |
| `BAD_STATE` ในกล่อง | {เหตุการณ์ล่าสุด} ก่อนคุณกด — โหลดหน้าใหม่เพื่อดูสถานะล่าสุด · [โหลดใหม่] | {What happened} before you clicked — reload to see the latest status · [Reload] |
| `STALE` | มีคนแก้ข้อมูลนี้ก่อนคุณ — โหลดใหม่แล้วแก้อีกครั้ง (สิ่งที่คุณพิมพ์ยังไม่ถูกบันทึก) | Someone else changed this first — reload and edit again (your changes weren't saved) |
| `CODE_TAKEN` | รหัสนี้มีเอเจนซี่อื่นใช้แล้ว | Another agency already uses this code |
| money lock | ภาษีและการรับเงิน · ต้องมีสิทธิ์ "แก้ข้อมูลภาษี/บัญชีธนาคารของเอเจนซี่" | Tax & payout · Requires "Edit agency tax/bank details" |
| readonly | ดูได้อย่างเดียว · คุณดูรายชื่อเอเจนซี่ได้ แต่เชิญ อนุมัติ ระงับ หรือแก้ข้อมูลไม่ได้ — ขอสิทธิ์จากเจ้าของร้าน · แสดงเฉพาะเอเจนซี่ในหน่วยที่คุณดูแล | View only · You can see agencies but not invite, approve, suspend or edit — ask the shop owner · Showing agencies in your units only |
| team (C33) | ทีมของเอเจนซี่ที่ใช้ร้านนี้ (เอเจนซี่จัดการเอง) · เอเจนซี่ปิดการใช้งานแล้ว · [ถอดออก] | Agency teammates using this shop (managed by the agency) · Disabled by agency · [Remove] |

## 3. ร่างประกาศความเป็นส่วนตัว — **ร่าง — ต้องให้เจ้าของ/ที่ปรึกษายืนยัน** (OQ-B6 · ยังไม่ยืนยันกับทนาย)
โครง 6 หัวข้อตาม PDPA ม.23 (`LEGAL-TRIPS-TH.md:273`) · ไม่ใช่ช่องยินยอม (ฐาน = สัญญา ม.24(3)) แต่ต้องกด "รับทราบ" · ในจอแสดง 2–3 บรรทัดย่อ + "อ่านทั้งหมด"

**ก. ประกาศของแพลตฟอร์ม — บัญชีเอเจนซี่ (C4 · C10)**
1. ผู้ควบคุมข้อมูล: ผู้ให้บริการพอร์ทัลเอเจนซี่ [ชื่อนิติบุคคล · ที่อยู่ · ช่องทางติดต่อ — รอเจ้าของ]
2. ข้อมูลที่เก็บ: อีเมลที่ใช้เข้าระบบ ชื่อของคุณ ชื่อเอเจนซี่ บทบาทในทีม และบันทึกการเข้าระบบ (เวลา และค่าที่แปลงแล้วของที่อยู่ IP และเบราว์เซอร์)
3. ใช้ทำอะไร: เปิดและดูแลบัญชี ส่งรหัสเข้าระบบ แจ้งเรื่องคำเชิญ/ใบสมัคร และป้องกันการใช้บัญชีโดยมิชอบ — ฐาน: การปฏิบัติตามสัญญาการใช้บริการ (ม.24(3)) และประโยชน์โดยชอบด้วยกฎหมายด้านความปลอดภัย (ม.24(5))
4. เก็บนานเท่าไร: ตลอดที่บัญชีเปิดอยู่ · เมื่อลบบัญชี เราลบข้อมูลเข้าระบบทันที และเก็บบันทึกความปลอดภัยไม่เกิน [ระยะเวลา — รอเจ้าของ]
5. ใครเห็นบ้าง: ร้านที่คุณสมัครหรือตอบรับคำเชิญเห็นชื่อเอเจนซี่ รหัส AG- และชื่อสมาชิกทีมที่ใช้ร้านนั้น (รหัส AG- เหมือนกันทุกร้าน) · ผู้ให้บริการส่งอีเมลของเรา
6. สิทธิ์ของคุณ: ขอดู แก้ ลบ หรือคัดค้าน ได้ที่ "บัญชีของฉัน" หรือ [ช่องทางติดต่อ] · ร้องเรียนต่อสำนักงานคณะกรรมการคุ้มครองข้อมูลส่วนบุคคลได้

**ข. ประกาศของร้าน — ใบสมัครเอเจนซี่ (C5 · รุ่น `agency-apply-v1`)**
1. ผู้ควบคุมข้อมูล: {ชื่อร้าน} [ที่อยู่/ช่องทางติดต่อของร้าน]
2. ข้อมูลที่เก็บ: ชื่อตามทะเบียน ประเภทผู้รับเงิน เลขผู้เสียภาษี สาขา สถานะ VAT ผู้ติดต่อ โทรศัพท์ LINE อีเมล เลข/วันหมดอายุใบอนุญาตนำเที่ยว
3. ใช้ทำอะไร: พิจารณาใบสมัคร ทำและปฏิบัติตามสัญญาเอเจนซี่ จ่ายค่าคอมมิชชัน และออกเอกสารบัญชี/ภาษี — ฐาน: สัญญา (ม.24(3)) และหน้าที่ตามกฎหมาย (ม.24(6))
4. เก็บนานเท่าไร: ระหว่างเป็นเอเจนซี่ของร้าน และหลังจากนั้นตามระยะที่กฎหมายบัญชีและภาษีกำหนด
5. **ถ้าคุณลบบัญชีเอเจนซี่บนพอร์ทัล ร้านยังเก็บสำเนาข้อมูลที่คุณให้ร้านไว้** (Q6 `A1.2.md:281` · §19 ข้อ 5)
6. สิทธิ์ของคุณ: ติดต่อร้านโดยตรงเพื่อขอดู แก้ หรือลบ (ภายใต้หน้าที่ตามกฎหมายของร้าน)

## 4. การตัดสินใจที่ทำเอง
1. **รหัสผิด vs หมดอายุ** — บริการคืน `INVALID_CODE` ข้อความเดียวทุกแบบ (`agent-auth.ts:343`) ⇒ C15 ใช้ข้อความรวม · C16 "หมดอายุ" ตัดสินจาก**นาฬิกาในหน้า** (10 นาทีนับจากกดส่ง) ไม่ใช่จากเซิร์ฟเวอร์ — ไม่สร้าง oracle ใหม่
2. ไม่แสดง "เหลืออีก N ครั้ง" (บริการไม่คืนค่า และจะบอกใบ้สถานะ)
3. นับถอยหลังส่งใหม่ 60 วินาที (ค่าฝั่งจอ · ถังบริการ 3 ครั้ง/15 นาทีต่ออีเมลยังเป็นผู้ตัดสิน → C17)
4. ข้อความ "ยังไม่มีบัญชี?" ในหน้าแรก (C1) บอกให้ใช้ทางเดียวกัน — ไม่มีปุ่ม/ทางสมัครแยก จึงไม่มีลำดับจอที่ต่างกันก่อนพิสูจน์รหัส
5. หัวจอก่อนเข้าระบบใช้ "พอร์ทัลเอเจนซี่" + เครื่องหมาย AG กลาง ๆ ไม่ใส่ชื่อแบรนด์แพลตฟอร์ม (แผนย้ายชื่อ/โดเมน) · หลังเข้าระบบใช้ชื่อ+อักษรย่อของเอเจนซี่ (เข้าชุดกับ 04/05)
6. สวิตช์ ไทย/EN อยู่หัวจอทุกหน้าก่อนเข้าระบบ (ใบ §7 "ภาษาเลือกจากอะไร" ยังไม่มีกติกา)
7. C22: `/agent/[ร้าน]` ที่ระงับ/ไม่มี/ไม่มีบัญชี = จอเดียว ข้อความรวม (H5 ไบต์เดียวกัน) · เหตุจริง "ร้านระงับ" แสดงที่ C11/C23 เท่านั้น (มาจาก `myAgentAccounts` ของตัวเอง)
8. C11 แสดงแถว SUSPENDED (โค้ด `myAgentAccounts` ไม่กรองสถานะของแถวสมาชิก) · ไม่แสดง CLOSED (เสนอกรองที่หน้า)
9. C9 ไม่แสดงชื่อทีมก่อนพิสูจน์รหัส (token อยู่ในหน่วยความจำ ยังไม่ส่งเซิร์ฟเวอร์) · ชื่อทีม/บทบาท/ผู้เชิญแสดงที่ C10
10. ลิงก์เชิญฝั่งร้าน (C30) แสดง `…/invite#••••` + ปุ่มคัดลอก ไม่แสดงกุญแจเต็มบนจอ
11. ปิดเอเจนซี่ = 2 ชั้น (ผล → พิมพ์ชื่อ) · ลบผู้ใช้ = 1 ชั้นที่บอกผลครบรวม "ร้านยังเก็บสำเนา" — ใบ §5 ขอ "ยืนยัน 2 ชั้น" ทั้งสองอย่าง ⇒ ดูคำถาม Q3
12. จอร้าน: เส้นทาง `/trips/agents/accounts` (แถบย่อยที่ 2 ของภาพ 04b) · บล็อกผู้สมัคร = SUSPEND จาก PENDING (มติ R1 ข้อ 6) อธิบายว่าเปิดใช้ภายหลังไม่ได้
13. ประเภทผู้รับเงิน 4 ค่าเป็นปุ่มเลือก (C5) · ช่องประเทศโผล่เมื่อเลือก "ต่างประเทศ" (ไม่ได้วาด)

## 5. คำถามให้ผู้คุม
- Q1 C11 ควรแสดงแถว CLOSED (เช่น "ร้านปฏิเสธ · สมัครใหม่ได้ตั้งแต่ …") ไหม — ภาพเลือกซ่อน
- Q2 เส้นทางจอร้าน `/trips/agents/accounts` ตรงกับที่ผู้คุมจะสั่งไหม (หรือหน้า `agents` เดิมเปลี่ยนจาก redirect ไปลิงก์ขาย)
- Q3 "ลบบัญชีผู้ใช้" ต้อง 2 ชั้นเหมือนปิดเอเจนซี่ไหม (ภาพ = 1 ชั้นที่บอกผลครบ)
- Q4 ชื่อผู้ควบคุมข้อมูลของแพลตฟอร์ม + ระยะเก็บบันทึกความปลอดภัย (ช่องว่างในร่าง §3 ก)
- Q5 ร้านแสดง/คัดลอกลิงก์เชิญเองได้ไหม (C30 — `inviteAgent` คืน `inviteToken`) หรือให้ส่งทางอีเมลอย่างเดียว

## 6. ที่ยังไม่พอใจ
- ที่ 1024 ตารางร้านซ่อน 3 คอลัมน์ ช่องว่างคอลัมน์ "อัปเดต" กว้างเกินไปเล็กน้อย
- ภาพไม่ได้วาด: ฟอร์ม C5 ตอนเลือก "ต่างประเทศ" (ช่องประเทศ) · เมนู ⋯ ของสมาชิกทีม (C13) · ไม่พบรหัส AG- ใน C30 (มีแค่ถ้อยคำ)
- ภาพถ่ายด้วย playwright-core จาก `/root/smilewatchshop-ops/tools` + chromium-1140 ในแคช (ไม่มีแพ็กเกจ `playwright` ที่ resolve ได้ และ headless-shell รุ่นที่ต้องการไม่ได้ติดตั้ง)
