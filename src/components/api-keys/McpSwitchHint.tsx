import Link from "next/link";

// รอบแก้ MCP (C5) ▸ บรรทัดเดียวบนหน้า API ของแต่ละระบบ: คีย์ของระบบนี้ต่อผู้ช่วย AI ภายนอก (MCP) ได้ — เปิดที่หน้าตั้งค่ากลาง
export function McpSwitchHint() {
  return (
    <p className="text-xs text-[color:var(--color-muted)]" data-testid="mcp-switch-hint">
      ต่อคีย์ของระบบนี้กับผู้ช่วย AI ภายนอก (MCP เช่น Claude หรือ ChatGPT): เปิดที่{" "}
      <Link href="/app/settings/api" className="font-medium underline">
        ตั้งค่า › API สำหรับนักพัฒนา
      </Link>
    </p>
  );
}
