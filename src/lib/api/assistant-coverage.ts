// assistant-coverage.ts — ตัวตัดสินกลาง "op นี้เลขา (AI) / MCP ใช้ได้ไหม" ของทะเบียน REST ทุกโมดูล (AI-COVERAGE 20 ธ.ค.)
//
// แบบเดียวกับ `modules/account/api/assistant-coverage.ts` (ACC T7.1) แต่ใช้ร่วมได้หลายโมดูล (สมาชิก · CRM):
//   ทุก op ต้องตกหนึ่งในสามแบบ
//   (1) มี `tool` ของตัวเอง — อ่าน = ทำทันที · เขียน = ข้อเสนอให้คนยืนยัน · danger หรือ `tool.risk: "DESTRUCTIVE"` = ยืนยันสองชั้น
//   (2) VIA — เลขาเรียกผ่านเครื่องมืออื่นที่ทำสิ่งเดียวกัน (ชื่อเครื่องมือต้องมีจริงในทะเบียนเครื่องมือของเลขา)
//   (3) NOT_EXPOSED — ไม่เปิด + รหัสเหตุผล (ข้อความเหตุผลห้ามว่าง)
//   ไม่เข้าแบบไหนเลย = "undecided" ⇒ ด่าน fitness (F13.19 สมาชิก · F13.21 CRM) แดง
// 🔴 ไฟล์นี้บริสุทธิ์ (ไม่แตะ DB · ไม่ import `@/lib/ai/*`) — ตัวตรวจชื่อเครื่องมือ VIA ส่งชุดชื่อเข้ามาเอง

export type CoverageMode = "read" | "proposal" | "proposal-2step";

export type CoverageStatus =
  | { kind: "tool"; tool: string; mode: CoverageMode }
  | { kind: "via"; tool: string }
  | { kind: "not_exposed"; reason: string; reasonTh: string }
  | { kind: "undecided" };

export type CoverageOp = { id: string; method: string; path: string; kind: "read" | "write" | "danger"; tool?: { name: string; risk?: "DESTRUCTIVE" } };

export type CoverageConfig = {
  /** รหัสเหตุผล → ข้อความไทย */
  reasons: Readonly<Record<string, string>>;
  /** op id → รหัสเหตุผลที่ไม่เปิด */
  notExposed: Readonly<Record<string, string>>;
  /** op id → ชื่อเครื่องมือที่ทำสิ่งเดียวกัน */
  via: Readonly<Record<string, string>>;
  /**
   * กฎตามคำนำหน้า id (เช่น `giftcards.` = เลนอื่นเป็นเจ้าของการตัดสิน) — ใช้เมื่อ op ไม่มี tool และไม่มีรายการเจาะจง
   * op ที่ภายหลังได้ tool จากเลนเจ้าของ = สถานะ tool ตามปกติ (ไม่ใช่ปัญหา)
   */
  prefixRules?: readonly { prefix: string; reason: string }[];
};

export function coverageModeOf(op: CoverageOp): CoverageMode {
  if (op.kind === "read") return "read";
  return op.kind === "danger" || op.tool?.risk === "DESTRUCTIVE" ? "proposal-2step" : "proposal";
}

export function coverageStatusOf(op: CoverageOp, cfg: CoverageConfig): CoverageStatus {
  if (op.tool) return { kind: "tool", tool: op.tool.name, mode: coverageModeOf(op) };
  const via = cfg.via[op.id];
  if (via) return { kind: "via", tool: via };
  const r = cfg.notExposed[op.id] ?? cfg.prefixRules?.find((p) => op.id.startsWith(p.prefix))?.reason;
  if (r) return { kind: "not_exposed", reason: r, reasonTh: cfg.reasons[r] ?? "" };
  return { kind: "undecided" };
}

/** ปัญหาของทะเบียน (ว่าง = ผ่าน) · `knownTools` = ชื่อเครื่องมือทั้งหมดของเลขา (ตรวจ VIA) */
export function coverageProblemsOf(ops: readonly CoverageOp[], cfg: CoverageConfig, knownTools: ReadonlySet<string>, label: string): string[] {
  const out: string[] = [];
  const ids = new Set(ops.map((o) => o.id));
  for (const op of ops) {
    const st = coverageStatusOf(op, cfg);
    if (st.kind === "undecided") out.push(`${label} ${op.id}: ยังไม่ตัดสินเรื่องเลขา (ใส่ tool ที่ op หรือเพิ่มเหตุผลใน assistant-coverage.ts)`);
    if (op.tool && (cfg.notExposed[op.id] || cfg.via[op.id])) out.push(`${label} ${op.id}: มี tool แล้วแต่ยังอยู่ในรายการไม่เปิด/ผ่านเครื่องมืออื่น`);
    if (cfg.notExposed[op.id] && cfg.via[op.id]) out.push(`${label} ${op.id}: อยู่ทั้งรายการไม่เปิดและผ่านเครื่องมืออื่น`);
  }
  for (const id of [...Object.keys(cfg.notExposed), ...Object.keys(cfg.via)]) {
    if (!ids.has(id)) out.push(`${label} ${id}: อยู่ในรายการของ assistant-coverage แต่ไม่มี op นี้ในทะเบียนแล้ว`);
  }
  for (const [id, tool] of Object.entries(cfg.via)) {
    if (!knownTools.has(tool)) out.push(`${label} ${id}: อ้างเครื่องมือ ${tool} ที่ไม่มีในทะเบียนเครื่องมือของเลขา`);
  }
  for (const [id, r] of Object.entries(cfg.notExposed)) {
    if (!cfg.reasons[r]?.trim()) out.push(`${label} ${id}: เหตุผล "${r}" ไม่มีข้อความ`);
  }
  for (const p of cfg.prefixRules ?? []) if (!cfg.reasons[p.reason]?.trim()) out.push(`${label} ${p.prefix}*: เหตุผล "${p.reason}" ไม่มีข้อความ`);
  return out;
}

const MODE_TH: Record<CoverageMode, string> = { read: "อ่าน — ทำทันที", proposal: "เขียน — ข้อเสนอให้คนยืนยัน", "proposal-2step": "ยืนยันสองชั้น" };

/** ตาราง markdown ของความครอบคลุม (สร้างจากทะเบียน — ห้ามแก้มือ) */
export function renderCoverageMarkdown(
  ops: readonly CoverageOp[],
  cfg: CoverageConfig,
  meta: { title: string; registry: string; file: string; generator: string; fitness: string; skillOf?: (tool: string) => string | null; extra?: string[] },
): string {
  const rows = ops.map((op) => ({ op, st: coverageStatusOf(op, cfg) }));
  const n = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const reasons = new Map<string, number>();
  for (const r of rows) if (r.st.kind === "not_exposed") reasons.set(r.st.reason, (reasons.get(r.st.reason) ?? 0) + 1);
  const L: string[] = [];
  L.push(`# ${meta.title}`);
  L.push("");
  L.push(`> ไฟล์นี้สร้างจากทะเบียน \`${meta.registry}\` + \`${meta.file}\` ด้วย \`${meta.generator}\` — **ห้ามแก้มือ** (${meta.fitness})`);
  L.push("> กติกาถาวร: op ใหม่ทุกตัวต้องมี `tool` · ผ่านเครื่องมืออื่น · หรือเหตุผลที่ไม่เปิด ในวันเดียวกับที่เพิ่ม op");
  L.push("");
  L.push("## สรุป");
  L.push("");
  L.push(`- คำสั่งทั้งหมด **${rows.length}**`);
  L.push(`- เปิดเป็นเครื่องมือของตัวเอง **${n((r) => r.st.kind === "tool")}** — อ่าน ${n((r) => r.st.kind === "tool" && r.st.mode === "read")} · เขียน (ข้อเสนอ) ${n((r) => r.st.kind === "tool" && r.st.mode === "proposal")} · ยืนยันสองชั้น ${n((r) => r.st.kind === "tool" && r.st.mode === "proposal-2step")}`);
  L.push(`- ใช้ผ่านเครื่องมืออื่น **${n((r) => r.st.kind === "via")}**`);
  L.push(`- ไม่เปิด (มีเหตุผล) **${n((r) => r.st.kind === "not_exposed")}** — ${[...reasons.entries()].map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  L.push(`- ยังไม่ตัดสิน **${n((r) => r.st.kind === "undecided")}**`);
  for (const x of meta.extra ?? []) L.push(x);
  L.push("");
  L.push("## เหตุผลที่ไม่เปิด");
  L.push("");
  for (const [k, v] of Object.entries(cfg.reasons)) L.push(`- \`${k}\` — ${v}`);
  for (const p of cfg.prefixRules ?? []) L.push(`- op ที่ขึ้นต้น \`${p.prefix}\` และยังไม่มี tool → \`${p.reason}\``);
  L.push("");
  L.push("## ตาราง");
  L.push("");
  L.push("| op | method path | ชนิด | สถานะของเลขา |");
  L.push("|---|---|---|---|");
  for (const { op, st } of rows) {
    const skill = st.kind === "tool" && meta.skillOf ? meta.skillOf(st.tool) : null;
    const s =
      st.kind === "tool" ? `\`${st.tool}\`${skill ? ` (${skill})` : ""} · ${MODE_TH[st.mode]}`
      : st.kind === "via" ? `ผ่าน \`${st.tool}\``
      : st.kind === "not_exposed" ? `ไม่เปิด · \`${st.reason}\``
      : "❌ ยังไม่ตัดสิน";
    L.push(`| \`${op.id}\` | ${op.method} \`${op.path}\` | ${op.kind} | ${s} |`);
  }
  L.push("");
  return L.join("\n");
}
