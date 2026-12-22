"use client";

// Leka MCP (19 ธ.ค.) ▸ การ์ด "ผู้ช่วย AI ภายนอก (MCP)" ใต้ ตั้งค่า › API สำหรับนักพัฒนา
//   เปิด/ปิด MCP ต่อคีย์ · ที่อยู่ปลายทางให้คัดลอก · วิธีต่อสั้น ๆ — แบบเดียวกับการ์ด MCP ของหน้าการเชื่อมต่อบัญชี (components/account-v2/McpCard.tsx)
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useInApp } from "@/lib/ui/use-in-app";

export type LekaMcpKeyView = { id: string; name: string; prefix: string; revoked: boolean; enabled: boolean; general: boolean; scopeLabel: string; accountManaged?: boolean };

const helpCls = "text-xs text-[color:var(--color-muted)]";

export function LekaMcpCard({
  endpoint,
  keys,
  setMcp,
  canManage = true,
  pendingCount = 0,
  oauthEndpoint = null,
}: {
  endpoint: string;
  keys: LekaMcpKeyView[];
  setMcp: (fd: FormData) => Promise<{ ok: true } | { ok: false; message: string }>;
  /** รอบแก้ MCP (A2) ▸ มีสิทธิ์ api.key.create ไหม — ไม่มี = เห็นสถานะอย่างเดียว ไม่มีปุ่มเปิด/ปิด ◂ */
  canManage?: boolean;
  /** รอบแก้ MCP (A1) ▸ ข้อเสนอจากผู้ช่วยภายนอกที่ผู้ใช้นี้ยืนยันได้ ◂ */
  pendingCount?: number;
  /** Leka MCP phase 2 ▸ ที่อยู่ปลายทางตามแบบสำหรับเชื่อมแบบล็อกอิน (OAuth) · null = ระบบยังไม่ได้ตั้ง origin ◂ */
  oauthEndpoint?: string | null;
}) {
  const router = useRouter();
  const inApp = useInApp(); // ในแอปไม่มีแผงผู้ช่วยของเว็บ (AppShell) และไม่มีข้อความไปกล่องรออนุมัติของแอป ⇒ บอกทางแทนปุ่ม
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const cli = `claude mcp add --transport http leka ${endpoint} --header "Authorization: Bearer <คีย์ API ของคุณ>"`;
  const config = JSON.stringify({ mcpServers: { leka: { type: "http", url: endpoint, headers: { Authorization: "Bearer <คีย์ API ของคุณ>" } } } }, null, 2);
  const toggle = (k: LekaMcpKeyView) =>
    start(async () => {
      const fd = new FormData();
      fd.set("id", k.id);
      fd.set("enabled", k.enabled ? "0" : "1");
      const r = await setMcp(fd);
      setMsg(r.ok ? { ok: true, text: k.enabled ? `ปิด MCP ของคีย์ "${k.name}" แล้ว` : `เปิด MCP ของคีย์ "${k.name}" แล้ว` } : { ok: false, text: r.message });
      router.refresh();
    });
  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setMsg({ ok: false, text: "คัดลอกไม่ได้ — เลือกข้อความแล้วคัดลอกเอง" });
    }
  };
  const live = keys.filter((k) => !k.revoked);
  return (
    <div className="flex flex-col gap-4" data-testid="leka-mcp-card">
      <p className={helpCls}>
        เชื่อมผู้ช่วย AI ที่คุณใช้อยู่ (เช่น Claude หรือ ChatGPT) เข้ากับเลขาของร้าน — ผู้ช่วยอ่านข้อมูลได้ตามสิทธิ์ที่คุณให้และระบบที่ร้านเปิดไว้
        ส่วนงานที่จะเปลี่ยนข้อมูลทุกอย่างเป็น &quot;ข้อเสนอ&quot; ที่คนในร้านต้องกดยืนยันในแอปเลขาก่อนเสมอ ผู้ช่วยภายนอกแก้ข้อมูลเองไม่ได้
      </p>
      {pendingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[color:var(--color-ink)] p-3 text-sm" data-testid="leka-mcp-pending">
          <span>ข้อเสนอจากผู้ช่วยภายนอก รอยืนยัน {pendingCount} รายการ</span>
          {inApp ? (
            <span className={helpCls} data-testid="leka-mcp-pending-inapp">ไปที่หน้าเลขาในแอป แล้วเปิดกล่องรออนุมัติเพื่อยืนยัน</span>
          ) : (
            <button type="button" className="btn btn-primary btn-sm min-h-[36px]" onClick={() => window.dispatchEvent(new CustomEvent("app:ai-open"))} data-testid="leka-mcp-pending-open">
              เปิดแผงผู้ช่วยเพื่อยืนยัน
            </button>
          )}
        </div>
      )}
      {msg && (
        <p className="text-sm" style={{ color: msg.ok ? "var(--color-ink)" : "var(--color-danger)" }} data-testid="leka-mcp-msg">
          {msg.text}
        </p>
      )}
      {oauthEndpoint && (
        <div className="flex flex-col gap-2 rounded-lg border p-3" data-testid="leka-mcp-oauth-howto">
          <h3 className="text-sm font-medium">เชื่อมกับ Claude แบบเข้าสู่ระบบ (ไม่ต้องใช้คีย์)</h3>
          <p className={helpCls}>
            วิธีนี้ผู้ช่วยทำงานในนามของคุณ ด้วยสิทธิ์เท่าที่คุณมีในร้านเท่านั้น — ทุกคนในร้านที่ใช้ผู้ช่วยเลขาได้ เชื่อมของตัวเองได้ ไม่ต้องขอคีย์จากเจ้าของร้าน
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium">ที่อยู่สำหรับวาง (URL ของ connector)</span>
            <button type="button" className="btn btn-ghost btn-sm min-h-[36px]" onClick={() => copy("oauth", oauthEndpoint)} data-testid="leka-mcp-oauth-copy">
              {copied === "oauth" ? "คัดลอกแล้ว" : "คัดลอก"}
            </button>
          </div>
          <code className="block break-all rounded-lg bg-[color:var(--color-surface-2)] p-3 text-xs" data-testid="leka-mcp-oauth-endpoint">
            {oauthEndpoint}
          </code>
          <ol className={`${helpCls} flex list-decimal flex-col gap-1 pl-4`}>
            <li>ใน Claude (เว็บ claude.ai แอปมือถือ หรือแอปบนคอมพิวเตอร์) ไปที่ ตั้งค่า › Connectors (ตัวเชื่อมต่อ) แล้วกด เพิ่ม › Add custom connector</li>
            <li>ตั้งชื่อว่า เลขา แล้ววางที่อยู่ด้านบน กด Add — ไม่ต้องใส่คีย์หรือรหัสใด ๆ</li>
            <li>กด Connect แล้ว Claude จะเปิดหน้าเลขาให้เข้าสู่ระบบ เลือกร้าน เลือกระบบที่ให้ใช้ แล้วกด อนุญาต</li>
            <li>Claude Code: รันคำสั่ง <code className="break-all">claude mcp add --transport http leka {oauthEndpoint}</code> แล้วพิมพ์ <code>/mcp</code> เพื่อเข้าสู่ระบบ</li>
          </ol>
          <p className={helpCls}>
            ตอนกดอนุญาต คุณเลือกได้ว่าให้แอปเข้าถึงระบบไหน (ค่าเริ่มต้นไม่รวมบัญชี เพราะเครื่องมือเยอะ) — ถ้าต้องการเปลี่ยนภายหลัง ให้ตัดการเชื่อมก่อน แล้วเชื่อมใหม่ · หรือวางที่อยู่แบบกรองเพิ่ม เช่น <code>{oauthEndpoint}?skills=booking,chat</code>
          </p>
          <p className={helpCls}>ตัดการเชื่อมได้ทุกเมื่อในหัวข้อ แอปที่เชื่อมไว้ ด้านล่าง (หรือจากเบราว์เซอร์ที่ /oauth/connections) · ข้อเสนอจากแอปที่คุณเชื่อมเป็นของคุณ — เปิดแอปเลขา ไปที่กล่องรออนุมัติ แล้วกดอนุมัติเอง</p>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{oauthEndpoint ? "หรือใช้คีย์ API — " : ""}1. เปิดใช้ต่อคีย์</h3>
        {!canManage && (
          <p className={helpCls} data-testid="leka-mcp-readonly">
            ดูสถานะได้อย่างเดียว — การเปิด/ปิด MCP ต้องมีสิทธิ์ &quot;ออกคีย์ API&quot; (เจ้าของร้านมีสิทธิ์นี้)
          </p>
        )}
        <p className={helpCls}>
          คีย์ของบัญชี สมาชิก CRM บอร์ดงาน และขายหน้าร้าน (POS) สร้างที่หน้า API/การเชื่อมต่อในตั้งค่าของระบบนั้น แล้วกลับมาเปิด MCP ที่นี่ได้ ·
          สวิตช์นี้เป็นสวิตช์เดียวกับ MCP ของระบบบัญชี (/api/v1/account/mcp) — เปิดหรือปิดที่หน้าไหนก็มีผลทั้งสองปลายทาง
        </p>
        {live.length === 0 ? (
          <p className={helpCls}>ยังไม่มีคีย์ที่ใช้งานอยู่ — สร้างคีย์ด้านล่างก่อน แล้วกลับมาเปิดใช้ MCP</p>
        ) : (
          <ul className="flex flex-col divide-y" data-testid="leka-mcp-keys">
            {live.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm" data-testid="leka-mcp-key" data-enabled={k.enabled ? "1" : "0"}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-medium">
                    {k.name}
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-normal ${k.enabled ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-[color:var(--color-border)] text-[color:var(--color-muted)]"}`}
                      data-testid="leka-mcp-key-status"
                    >
                      {k.enabled ? "ใช้ MCP ได้" : "ปิด MCP อยู่"}
                    </span>
                  </div>
                  <div className={helpCls}>
                    {k.prefix}… ·{" "}
                    {k.general
                      ? "คีย์กลางของร้าน — เห็นเครื่องมือทั่วไปของระบบที่เปิด (นัดหมาย แชท คูปอง คลัง ฯลฯ) แต่ไม่เห็นเครื่องมือของบัญชี สมาชิก CRM บอร์ดงาน และขายหน้าร้าน (POS) ซึ่งต้องใช้คีย์ของระบบนั้น"
                      : `คีย์เฉพาะระบบ: ${k.scopeLabel}`}
                  </div>
                </div>
                {canManage && k.accountManaged ? (
                  <span className={helpCls} data-testid="leka-mcp-key-account-note">เปิด/ปิดที่หน้าการเชื่อมต่อของระบบบัญชี</span>
                ) : canManage ? (
                  <button type="button" className={`btn btn-sm min-h-[36px] ${k.enabled ? "" : "btn-primary"}`} disabled={busy} onClick={() => toggle(k)} data-testid="leka-mcp-key-toggle">
                    {k.enabled ? "ปิด MCP" : "เปิด MCP"}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">2. ที่อยู่ปลายทาง</h3>
          <button type="button" className="btn btn-ghost btn-sm min-h-[36px]" onClick={() => copy("url", endpoint)} data-testid="leka-mcp-copy-url">
            {copied === "url" ? "คัดลอกแล้ว" : "คัดลอก"}
          </button>
        </div>
        <code className="block break-all rounded-lg bg-[color:var(--color-surface-2)] p-3 text-xs" data-testid="leka-mcp-endpoint">
          {endpoint}
        </code>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">3. ใส่ในผู้ช่วยของคุณ</h3>
          <button type="button" className="btn btn-ghost btn-sm min-h-[36px]" onClick={() => copy("config", config)} data-testid="leka-mcp-copy-config">
            {copied === "config" ? "คัดลอกแล้ว" : "คัดลอกค่าตั้ง"}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={helpCls}>Claude Code: รันคำสั่งนี้ (ใส่คีย์ที่เปิด MCP แทนข้อความในวงเล็บ)</p>
          <button type="button" className="btn btn-ghost btn-sm min-h-[36px]" onClick={() => copy("cli", cli)} data-testid="leka-mcp-copy-cli">
            {copied === "cli" ? "คัดลอกแล้ว" : "คัดลอกคำสั่ง"}
          </button>
        </div>
        <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-[color:var(--color-surface-2)] p-3 text-xs" data-testid="leka-mcp-cli">
          {cli}
        </pre>
        <p className={helpCls}>ผู้ช่วยอื่นที่รองรับ MCP แบบ HTTP: ใช้ค่าตั้งนี้</p>
        <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-[color:var(--color-surface-2)] p-3 text-xs" data-testid="leka-mcp-config">
          {config}
        </pre>
      </div>
      <ul className={`${helpCls} flex list-disc flex-col gap-1 pl-4`}>
        <li>ข้อเสนอจากผู้ช่วยภายนอก: เจ้าของร้านเปิดแอปเลขา ไปที่กล่องรออนุมัติ แล้วกดอนุมัติหรือตีกลับ (รายการมีป้าย &quot;จากผู้ช่วยภายนอก&quot; ตามด้วยชื่อที่ตั้งไว้) · ข้อเสนอหมดอายุใน 24 ชั่วโมง</li>
        <li>อยากให้ผู้ช่วยเห็นเครื่องมือน้อยลง: ต่อท้ายที่อยู่ด้วย <code>?skills=booking,chat</code> (เฉพาะบางระบบ) หรือ <code>?mode=read</code> (อ่านอย่างเดียว) — เป็นความสะดวกให้ AI เห็นน้อยลงเท่านั้น ไม่ใช่การจำกัดสิทธิ์ (คนที่ถือคีย์ละตัวกรองได้) · จะจำกัดจริงให้ใช้สิทธิ์ของคีย์และระดับผู้ช่วยต่อระบบ</li>
        <li>ถ้าผู้ช่วยทำไม่ได้หรือเจอปัญหา ผู้ช่วยจะแจ้งทีมเลขาให้เองพร้อมเลขเรื่อง — ระบบบันทึกการเรียกแต่ละครั้งไว้ (ปิดบังชื่อคน ที่อยู่ เบอร์ อีเมล และเลขบัตรก่อนเก็บ · ข้อความค้นหา/เนื้อความเก็บแค่ความยาว)</li>
        {!oauthEndpoint && <li>ตอนนี้ยังเชื่อมแบบเข้าสู่ระบบ (ไม่ใช้คีย์) ไม่ได้ เพราะระบบยังไม่ได้ตั้งที่อยู่หลักของเว็บ — ใช้คีย์ API ไปก่อน</li>}
        <li>ปิด MCP หรือเพิกถอนคีย์ได้ทุกเมื่อ — ผู้ช่วยที่ใช้คีย์นั้นจะต่อไม่ได้ทันที</li>
      </ul>
    </div>
  );
}
