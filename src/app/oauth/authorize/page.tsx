// /oauth/authorize — หน้าความยินยอมของ OAuth ของ Leka MCP: คนในร้านอนุญาตให้ผู้ช่วยภายนอก (Claude · ChatGPT · Claude Code ฯลฯ) ใช้เลขาในนามตัวเอง
//   ตรวจคำขอก่อน (client/redirect ผิด = แสดงข้อผิดพลาดที่หน้านี้ ไม่ส่งไปไหน · อื่น ๆ ผิด = ส่งกลับแอปพร้อม error เฉพาะแอปที่รู้จัก ·
//   แอปอื่น = แสดงบนหน้า + โฮสต์ปลายทาง + ปุ่ม "กลับไปที่แอป" ให้คนกดเอง — รอบแก้ 20 ธ.ค. A1)
//   ยังไม่ล็อกอิน ⇒ /api/oauth/login จำคำขอทั้งก้อน → /login → กลับมาที่นี่ (src/lib/oauth/return-to.ts)
//   ทุกการเชื่อมใหม่ต้องกด "อนุญาต" เอง (GET ไม่ออกรหัสเลย) · หน้านี้ฝัง iframe ไม่ได้ + ไม่แคช (proxy.ts)
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { ipKey } from "@/lib/oauth/clients";
import { LIMITS } from "@/lib/oauth/config";
import type { Metadata } from "next";
import { getAuth } from "@/lib/core/context";
import { evaluate } from "@/lib/core/rbac";
import { AUTHORIZE_PARAMS, checkAuthorizeRequest, readAuthorizeParams } from "@/lib/oauth/authorize";
import { ConsentForm, type ShopOption } from "./ConsentForm";
import { skillChoicesFor } from "@/lib/oauth/skill-choice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "เชื่อมผู้ช่วยภายนอกกับเลขา", robots: { index: false, follow: false } };

const muted = "text-sm text-[color:var(--color-muted)]";

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-12">{children}</main>;
}

/** รายละเอียดทางเทคนิค (ตัวเล็ก) — ให้คนทำแอปใช้แก้ปัญหา ไม่ปนกับประโยคหลัก */
function TechLine({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <p className="break-words text-xs text-[color:var(--color-muted)]" data-testid="oauth-error-tech">
      สำหรับนักพัฒนาแอป: <code>{text}</code>
    </p>
  );
}

export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  // เพดานต่อ IP (กันยิงหน้าอนุญาตถี่ ๆ — ทุกครั้งอาจดึงเอกสาร CIMD) · ตัวจำกัดล่ม = ปล่อยผ่าน
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const lim = await checkRateLimitDb(`oauth:az:ip:${ipKey(ip)}`, { limit: LIMITS.authorizePerIpPerMin, windowMs: 60_000 });
  if (!lim.ok) {
    return (
      <Shell>
        <h1 className="text-2xl font-semibold">มีคำขอถี่เกินไป</h1>
        <p className={muted}>รอสักครู่ แล้วเริ่มเชื่อมจากแอปผู้ช่วยอีกครั้ง</p>
      </Shell>
    );
  }
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) usp.append(k, x);
  const params = readAuthorizeParams(usp);
  const chk = await checkAuthorizeRequest(params, undefined, { ip });
  if (!chk.ok && chk.kind === "redirect") redirect(chk.url);
  if (!chk.ok && chk.kind === "confirm_redirect") {
    return (
      <Shell>
        <h1 className="text-2xl font-semibold" data-testid="oauth-error-title">{chk.title}</h1>
        <p className={muted} data-testid="oauth-error-detail">{chk.detail}</p>
        <p className="text-sm" data-testid="oauth-error-host">
          แอปที่ขอเชื่อมจะรับผลไปที่ <span className="font-semibold">{chk.host}</span> — ระบบยืนยันไม่ได้ว่าเป็นแอปที่คุณตั้งใจใช้ จึงไม่ส่งคุณไปที่นั่นเอง
        </p>
        <p className={muted}>ถ้าคุณเพิ่งกดเชื่อมจากแอปนั้นเอง กดปุ่มด้านล่างเพื่อกลับไปบอกแอปว่าเชื่อมไม่สำเร็จ · ถ้าไม่ได้เริ่มเชื่อมเอง ปิดหน้านี้ได้เลย</p>
        <a href={chk.url} rel="noreferrer noopener" className="btn btn-ghost min-h-[44px]" data-testid="oauth-error-back">
          กลับไปที่แอป
        </a>
        <TechLine text={chk.tech} />
      </Shell>
    );
  }
  if (!chk.ok) {
    return (
      <Shell>
        <h1 className="text-2xl font-semibold" data-testid="oauth-error-title">{chk.title}</h1>
        <p className={muted} data-testid="oauth-error-detail">{chk.detail}</p>
        <TechLine text={chk.tech} />
      </Shell>
    );
  }
  const r = chk.req;
  const auth = await getAuth();
  if (!auth) redirect(`/api/oauth/login?next=${encodeURIComponent(`/oauth/authorize?${usp.toString()}`)}`);

  const shops: ShopOption[] = auth.memberships.map((m) => {
    const suspended = m.tenant.status === "SUSPENDED" || m.tenant.status === "CLOSED";
    const can = evaluate({ role: m.role, unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [], permissions: (m.permissions ?? {}) as Record<string, unknown> }, { module: "ai", action: "ai.chat.send" });
    return { tenantId: m.tenantId, name: m.tenant.name, disabledReason: suspended ? "ร้านนี้ถูกระงับการใช้งาน" : can ? null : "ยังไม่มีสิทธิ์ใช้ผู้ช่วยเลขาในร้านนี้ — ขอเจ้าของร้านเปิดสิทธิ์ก่อน" };
  });
  const hidden: Record<string, string> = {};
  if (!("duplicate" in params)) for (const k of AUTHORIZE_PARAMS) if (params[k] !== undefined) hidden[k] = params[k]!;
  const defaultTenantId = auth.active && shops.some((s) => s.tenantId === auth.active!.tenantId && !s.disabledReason) ? auth.active.tenantId : (shops.find((s) => !s.disabledReason)?.tenantId ?? null);
  const initialChoices = defaultTenantId ? await skillChoicesFor(auth.user.id, defaultTenantId).catch(() => null) : null;

  return (
    <Shell>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold" data-testid="oauth-consent-title">
          อนุญาตให้ “{r.clientName}” ใช้เลขาในนามของคุณ?
        </h1>
        <p className={muted}>
          เข้าสู่ระบบเป็น <span className="font-medium text-[color:var(--color-ink)]">{auth.user.email}</span>
        </p>
      </div>

      <section className="card flex flex-col gap-2" data-testid="oauth-consent-app">
        <h2 className="text-sm font-medium">แอปที่ขอเชื่อม</h2>
        <p className="text-base font-semibold">{r.clientName}</p>
        {r.knownAs ? (
          <p className="text-sm" data-testid="oauth-consent-known">
            แอปนี้คือ {r.knownAs} ของ {r.knownVendor} (ระบบยืนยันจาก{r.loopback ? "เอกสารของแอปบนโดเมนของ " + r.knownVendor : "ที่อยู่เรียกกลับ"})
          </p>
        ) : (
          <p className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm font-medium text-[color:var(--color-danger)]" data-testid="oauth-consent-unknown">
            ระบบยืนยันไม่ได้ว่าแอปนี้คือใคร — ชื่อด้านบนเป็นชื่อที่แอปตั้งเอง และผลการเชื่อมจะถูกส่งไปที่ {r.redirectHost}
          </p>
        )}
        {r.impersonationRisk && (
          <p className="text-sm font-medium text-[color:var(--color-danger)]" data-testid="oauth-consent-impersonation">
            ระวัง: ชื่อนี้คล้ายแอปที่รู้จัก แต่ที่อยู่ส่งกลับไม่ใช่ของแอปนั้น
          </p>
        )}
        <p className="text-sm">
          ส่งกลับไปที่ <span className="font-semibold" data-testid="oauth-consent-host">{r.redirectHost}</span>
        </p>
        {r.loopback && (
          <p className={muted} data-testid="oauth-consent-loopback">
            เป็นโปรแกรมบนคอมพิวเตอร์เครื่องนี้ (เช่น Claude Code) — โปรแกรมใดในเครื่องก็รับที่อยู่นี้ได้ อนุญาตเฉพาะเมื่อคุณเพิ่งสั่งเชื่อมจากเครื่องนี้
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">แอปนี้จะทำอะไรได้</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>ทำงานในนามของคุณ ด้วยสิทธิ์เท่าที่คุณมีในร้านที่เลือกเท่านั้น — ไม่มากกว่าที่คุณทำได้เองในแอปเลขา</li>
          <li>อ่านข้อมูลที่คุณเห็นได้ในร้านนั้น</li>
          <li>เสนอการเปลี่ยนแปลง — ทุกอย่างเป็นแค่ข้อเสนอ คุณต้องเปิดแอปเลขาในมือถือ ไปที่กล่องรออนุมัติ แล้วกดอนุมัติเอง จึงจะเกิดขึ้นจริง</li>
          <li>แจ้งปัญหาหรือขอฟีเจอร์กับทีมเลขาแทนคุณ — ทำได้แม้เลือก &ldquo;อ่านอย่างเดียว&rdquo;</li>
          <li>ใช้ได้นานสุด 1 ปี แล้วต้องกดอนุญาตใหม่</li>
        </ul>
        <p className={muted}>
          ดูและตัดการเชื่อมได้ทุกเมื่อที่{" "}
          <a href="/oauth/connections" className="underline" data-testid="oauth-consent-manage-link">
            หน้าแอปที่เชื่อมไว้
          </a>{" "}
          (หรือในแอปเลขา: ตั้งค่า › API สำหรับนักพัฒนา › แอปที่เชื่อมไว้)
        </p>
      </section>

      {shops.length === 0 ? (
        <p className="text-sm" data-testid="oauth-consent-noshop">บัญชีนี้ยังไม่ได้อยู่ในร้านใด — สร้างหรือเข้าร่วมร้านในเลขาก่อน แล้วค่อยเชื่อมผู้ช่วย</p>
      ) : (
        <ConsentForm params={hidden} shops={shops} defaultTenantId={defaultTenantId} readOnlyLocked={r.readOnlyRequested} uid={auth.user.id} clientName={r.clientName} initialChoices={initialChoices} />
      )}
    </Shell>
  );
}
