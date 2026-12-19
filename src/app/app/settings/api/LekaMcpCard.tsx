"use client";

// Leka MCP (19 ธ.ค.) ▸ การ์ด "ผู้ช่วย AI ภายนอก (MCP)" ใต้ ตั้งค่า › API สำหรับนักพัฒนา
//   เปิด/ปิด MCP ต่อคีย์ · ที่อยู่ปลายทางให้คัดลอก · วิธีต่อสั้น ๆ — แบบเดียวกับการ์ด MCP ของหน้าการเชื่อมต่อบัญชี (components/account-v2/McpCard.tsx)
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export type LekaMcpKeyView = { id: string; name: string; prefix: string; revoked: boolean; enabled: boolean; general: boolean; scopeLabel: string };

const helpCls = "text-xs text-[color:var(--color-muted)]";

export function LekaMcpCard({
  endpoint,
  keys,
  setMcp,
}: {
  endpoint: string;
  keys: LekaMcpKeyView[];
  setMcp: (fd: FormData) => Promise<{ ok: true } | { ok: false; reason: string }>;
}) {
  const router = useRouter();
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
      setMsg(r.ok ? { ok: true, text: k.enabled ? `ปิด MCP ของคีย์ "${k.name}" แล้ว` : `เปิด MCP ของคีย์ "${k.name}" แล้ว` } : { ok: false, text: r.reason });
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
        เชื่อมผู้ช่วย AI ที่คุณใช้อยู่ (เช่น Claude หรือ ChatGPT) เข้ากับเลขาของร้าน — ผู้ช่วยอ่านข้อมูลได้ตามสิทธิ์ของคีย์และระบบที่ร้านเปิดไว้
        ส่วนงานที่จะเปลี่ยนข้อมูลทุกอย่างเป็น &quot;ข้อเสนอ&quot; ที่คนในร้านต้องกดยืนยันในแอปเลขาก่อนเสมอ ผู้ช่วยภายนอกแก้ข้อมูลเองไม่ได้
      </p>
      {msg && (
        <p className="text-sm" style={{ color: msg.ok ? "var(--color-ink)" : "var(--color-danger)" }} data-testid="leka-mcp-msg">
          {msg.text}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">1. เปิดใช้ต่อคีย์</h3>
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
                    {k.prefix}… · {k.general ? "คีย์กลางของร้าน (เห็นเครื่องมือของทุกระบบที่เปิด)" : `คีย์เฉพาะระบบ: ${k.scopeLabel}`}
                  </div>
                </div>
                <button type="button" className={`btn btn-sm min-h-[36px] ${k.enabled ? "" : "btn-primary"}`} disabled={busy} onClick={() => toggle(k)} data-testid="leka-mcp-key-toggle">
                  {k.enabled ? "ปิด MCP" : "เปิด MCP"}
                </button>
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
        <p className={helpCls}>Claude Code: รันคำสั่งนี้ (ใส่คีย์ที่เปิด MCP แทนข้อความในวงเล็บ)</p>
        <pre className="overflow-x-auto rounded-lg bg-[color:var(--color-surface-2)] p-3 text-xs" data-testid="leka-mcp-cli">
          {cli}
        </pre>
        <p className={helpCls}>ผู้ช่วยอื่นที่รองรับ MCP แบบ HTTP: ใช้ค่าตั้งนี้</p>
        <pre className="overflow-x-auto rounded-lg bg-[color:var(--color-surface-2)] p-3 text-xs" data-testid="leka-mcp-config">
          {config}
        </pre>
      </div>
      <ul className={`${helpCls} flex list-disc flex-col gap-1 pl-4`}>
        <li>ข้อเสนอจากผู้ช่วยภายนอกไปรออยู่ในห้องแชทเลขา &quot;ผู้ช่วยภายนอก (MCP) · ชื่อคีย์&quot; — เจ้าของร้านกดยืนยันหรือไม่ทำได้จากที่นั่น</li>
        <li>อยากให้ผู้ช่วยเห็นเครื่องมือน้อยลง: ต่อท้ายที่อยู่ด้วย <code>?skills=booking,chat</code> (เฉพาะบางระบบ) หรือ <code>?mode=read</code> (อ่านอย่างเดียว)</li>
        <li>ถ้าผู้ช่วยทำไม่ได้หรือเจอปัญหา ผู้ช่วยจะแจ้งทีมเลขาให้เองพร้อมเลขเรื่อง — ระบบบันทึกการเรียกแต่ละครั้งไว้ (ปิดบังเบอร์ อีเมล และเลขบัตรก่อนเก็บ)</li>
        <li>ยังเชื่อมแบบกดล็อกอินจากหน้าเว็บของผู้ช่วย (เช่น connector ของ claude.ai) ไม่ได้ — ตอนนี้ต้องใช้คีย์ API</li>
        <li>ปิด MCP หรือเพิกถอนคีย์ได้ทุกเมื่อ — ผู้ช่วยที่ใช้คีย์นั้นจะต่อไม่ได้ทันที</li>
      </ul>
    </div>
  );
}
