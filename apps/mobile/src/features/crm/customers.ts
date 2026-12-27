// ตัวกรองของแท็บลูกค้า: "ของฉัน / ทั้งทีม" + รวมที่เก็บเข้าคลัง — กติกาเดียวกับจอดีล (whose.ts): ไม่เดาจากบทบาท ดูจากคำตอบ · ธง `seesOthers` มา = ใช้ธง ไม่ถามเพิ่ม
//   ของตัวเองเป็นศูนย์ = รอคำตอบทั้งทีมก่อน (ห้ามบอกว่า "ยังไม่มีลูกค้า" ก่อนรู้) · ทีมมีและผู้ใช้ยังไม่ได้เลือกเอง = เปิดเป็น "ทั้งทีม" ให้เลย (มติเจ้าของ 26 ธ.ค.)
//   ป้ายบนจออ่านจาก `meta` ของแถวที่แสดงเท่านั้น · เปลี่ยนไม่สำเร็จ = กลับไปขอแบบที่อยู่บนจอ — ล้วน ไม่แตะ React
import { money } from "./format";
import type { Memo } from "./remember";
import type { CrmKey, CrmT } from "./strings";
import type { Whose } from "./whose";
import type { CompanyFull, Firm } from "./wire";

/** แถวบริษัท (แบบ Companies.png): "3 คน · 2 ดีลเปิดอยู่" + มูลค่าดีลเปิด — ตัวเลขจากเซิร์ฟเวอร์เท่าที่คนนี้เห็น
 *  🔴 0 = ไม่มี หรือไม่มีสิทธิ์อ่าน ⇒ ไม่เขียนว่า "0 คน" / "ยังไม่มีดีล" · `seen` ไม่มา = บรรทัดเดิม ไม่มียอด */
export function firmLine(f: Pick<Firm, "industry" | "archived" | "openDeals" | "seen">, t: CrmT): { sub: string; value: string | null } {
  const { seen: s } = f;
  const join = (...x: (string | null)[]) => x.filter(Boolean).join(" · ");
  if (!s) return { sub: join(f.industry, f.archived ? t("archivedChip") : f.openDeals ? t("openDealsN", { n: f.openDeals }) : t("noDealYet")), value: null };
  return { sub: join(s.people ? t("peopleN", { n: s.people }) : null, f.archived ? t("archivedChip") : s.openDeals ? t("openDealsN", { n: s.openDeals }) : t("noOpenDeal")), value: s.openValueSatang > 0 ? money(s.openValueSatang) : null };
}
/** ช่องแรกของจอบริษัท (แบบ Company.png): มูลค่าดีลเปิด + จำนวน · ไม่มียอด = จำนวนอย่างเดียวแบบเดิม */
export const openKpi = (d: Pick<CompanyFull, "openDeals" | "openValueSatang">, t: CrmT): { big: string; label: string } => (d.openValueSatang === undefined ? { big: String(d.openDeals), label: t("kpiOpen") } : { big: money(d.openValueSatang), label: t("kpiOpenN", { n: d.openDeals }) });

/** `archived` = รวมที่เก็บเข้าคลัง · `only` = เฉพาะที่เก็บเข้าคลัง (มีคีย์เมื่อเลือกเท่านั้น) */
export type Meta = { whose: Whose; archived: boolean; only?: true };
/** บรรทัดใต้ตัวกรอง: กำลังดูคลังแบบไหน (ป้ายตัวกรองแคบ แสดงได้แค่ ของฉัน/ทั้งทีม) */
export const archiveNote = (x: { archived: boolean; only: boolean }): CrmKey | null => (x.only ? "seeingArchivedOnly" : x.archived ? "seeingWithArchived" : null);
/** เลือก "เฉพาะที่เก็บเข้าคลัง" · เลือกอีกครั้ง = กลับเป็นรายการปกติ */
export const onlyPick = (on: boolean): { archived: boolean; only: boolean } => ({ archived: on, only: on });
type Row = { ownerId: string | null };
type Ask = { q: string; cursor?: string; owner?: string; archived: boolean; only?: true; take?: number };
export type Page<T> = { items: T[]; next: string | null; /** ธง `seesOthers` · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */ others?: boolean };
export type PageMeta<T> = Page<T> & { meta: Meta };

const PROBE_TAKE = 100;
export const sawOthers = (items: readonly Row[], me: string): boolean => items.some((x) => x.ownerId !== me);

/** ตัวกรองชุดเดียวที่รายการ "คน" กับ "บริษัท" ใช้ร่วมกัน */
export class CustomerView {
  whose: Whose;
  archived = false;
  only = false;
  /** เซิร์ฟเวอร์รู้จักช่องของ C2b (`archivedOnly` · `force`) — รุ่นก่อนปฏิเสธช่องที่ไม่รู้จัก จึงห้ามส่ง */
  modern = false;
  /** มีของคนอื่นให้ดู */
  team = false;
  private seen: Meta | null = null;
  /** ของใครที่ดูอยู่ก่อนเข้า "เฉพาะที่เก็บเข้าคลัง" (หรือที่เลือกเองระหว่างนั้น) — ในโหมดคลังจออาจสลับเป็นทั้งทีมเอง ออกแล้วต้องกลับมาที่ค่านี้ */
  private before: Whose | null = null;
  private chosen: boolean;
  private readonly asked = new Set<string>();
  /** `me` null = ไม่อยู่ในรายชื่อผู้ดูแล ⇒ ไม่มี "ของฉัน" */
  constructor(
    readonly me: string | null,
    private readonly saved: Memo<Whose>,
  ) {
    const w = saved.get();
    this.chosen = w !== null;
    this.whose = me ? (w ?? "mine") : "team";
    this.team = w === "team";
  }
  /** คืน false = ขอแบบนี้อยู่แล้ว */
  pick(p: { whose?: Whose; archived?: boolean; only?: boolean }): boolean {
    if (p.whose && this.me) {
      this.chosen = true;
      if (p.whose === this.whose) this.saved.set(p.whose);
    }
    const only = p.only ?? (p.archived === undefined && this.only);
    const next = { whose: this.me ? (p.whose ?? (this.only && !only ? this.before : null) ?? this.whose) : ("team" as const), archived: p.archived ?? this.archived, only };
    if (only && (!this.only || p.whose)) this.before = p.whose ?? this.whose;
    if (next.whose === this.whose && next.archived === this.archived && next.only === this.only) return false;
    Object.assign(this, next);
    return true;
  }
  /** ชุดนี้ขึ้นจอแล้ว */
  shown(m: Meta): void {
    this.seen = m;
    this.whose = m.whose;
    this.archived = m.archived;
    this.only = !!m.only;
    if (this.chosen && this.me) this.saved.set(m.whose);
  }
  matches(m: Meta | null): boolean {
    return !!m && m.whose === this.whose && m.archived === this.archived && !!m.only === this.only;
  }

  /** อ่านหนึ่งหน้า · `onTeam` = รู้ทีหลังว่ามีของคนอื่น */
  async read<T extends Row>(kind: string, a: { q: string; cursor?: string }, fetch: (a: Ask, signal?: AbortSignal) => Promise<Page<T>>, signal: AbortSignal, onTeam: () => void): Promise<PageMeta<T>> {
    const only = this.only ? { only: true as const } : {};
    const want: Meta = { whose: this.whose, archived: this.archived, ...only };
    const { me } = this;
    // หน้าถัดไป = ของชุดที่อยู่บนจอ
    if (a.cursor) {
      const at = this.seen ?? want;
      return { ...(await fetch({ ...a, archived: at.archived, ...(at.only ? { only: true as const } : {}), owner: at.whose === "mine" && me ? me : undefined }, signal)), meta: at };
    }
    const get = async (owner?: string) => {
      const p = await fetch({ q: a.q, archived: want.archived, ...only, owner }, signal);
      this.modern = p.others !== undefined;
      return p;
    };
    try {
      if (!me || want.whose === "team") return { ...(await get()), meta: want };
      const mine = await get(me);
      if (mine.others !== undefined) {
        this.team = mine.others;
        if (a.q || mine.items.length || !mine.others || this.chosen) return { ...mine, meta: want };
        const all = await get(); // ของตัวเองไม่มี: ขอชุดของทีมมาแสดง (มติเจ้าของ)
        return sawOthers(all.items, me) ? { ...all, meta: { ...want, whose: "team" } } : { ...mine, meta: want };
      }
      if (a.q) return { ...mine, meta: want };
      if (!mine.items.length) {
        const all = await get(); // ถามไม่ได้ = โหลดไม่สำเร็จทั้งครั้ง (มีปุ่มลองใหม่)
        const more = sawOthers(all.items, me);
        if (more) this.team = true;
        return more && !this.chosen ? { ...all, meta: { ...want, whose: "team" } } : { ...mine, meta: want };
      }
      if (!this.team && !this.asked.has(kind)) {
        this.asked.add(kind);
        // คนละคำขอ ไม่ผูกกับ signal ของคำค้น · 100 คนล่าสุดเป็นของตัวเองหมดแต่ยังมีต่อ = ยังไม่รู้แน่ ⇒ ให้เลือกดูได้ (ดีกว่าเปิดดูของทีมไม่ได้เลย)
        fetch({ q: "", archived: false, take: PROBE_TAKE }).then(
          (all) => {
            if (!sawOthers(all.items, me) && !all.next) return;
            this.team = true;
            onTeam();
          },
          () => void this.asked.delete(kind),
        );
      }
      return { ...mine, meta: want };
    } catch (e) {
      if (!signal.aborted && this.seen && this.matches(want)) {
        this.whose = this.seen.whose;
        this.archived = this.seen.archived;
        this.only = !!this.seen.only;
      }
      throw e;
    }
  }

  /** แถวที่มีค่าใหม่ยังอยู่ในชุดที่แสดงไหม */
  keeps(row: Row & { archived: boolean }): boolean {
    const at = this.seen;
    if (!at) return true;
    return (at.only ? row.archived : at.archived || !row.archived) && (at.whose === "team" || row.ownerId === this.me);
  }
}
