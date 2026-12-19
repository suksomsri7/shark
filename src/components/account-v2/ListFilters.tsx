"use client";

// ตัวกรองมาตรฐานหน้ารายการ (DESIGN-SPEC-V2 §1, §5.2) — GET form กรองฝั่ง server
// เดสก์ท็อป (f3): แถวเดียว [ช่วงวันที่][ผู้ติดต่อ][ค้นหา] …… [▽ ตัวกรองเพิ่มเติม][คืนค่าเริ่มต้น เมื่อมีตัวกรองใช้อยู่]
//   (ไอคอนเส้นจาก AccountIcon แทน emoji — ห้ามใช้ 📅👤🔍 ตาม UI_STANDARD)
//   🔴 10.1 (f3): เอาปุ่ม "ค้นหา" แยกออก — ช่องค้นหาส่งฟอร์มเองตอนกด Enter (native) + debounce auto-submit ตอนพิมพ์
//   (300ms) ให้ผลกรองไหลลื่นแบบพิมพ์แล้วเห็นผลเลยเหมือนช่องค้นหาสมัยใหม่ ไม่ต้องกดปุ่มเพิ่ม
// มือถือ (f13): แถวเดียว [ช่องค้นหา][ปุ่มกรวยเปิด sheet] — ช่วงวันที่/ผู้ติดต่อ/ตัวกรองเพิ่มเติมย้ายเข้า bottom sheet
// "use client" เพราะต้องสลับ layout ตามความกว้างจอ (isMobile) + เปิด/ปิด sheet — ฟอร์มยังเป็น GET ธรรมดา
// (ค่าที่กรอกในทั้งสอง layout ไม่ชนกัน เพราะ render แค่ชุดเดียวต่อครั้ง ไม่ใช่ซ่อนด้วย CSS — กัน input ชื่อซ้ำส่งค่าซ้อนกัน)
import { DateInput } from "./DateInput";
import { useEffect, useRef, useState } from "react";
import { AccountIcon } from "./AccountIcon";
import { SlideOver } from "./SlideOver";

export type DateRangePreset = "this_month" | "this_quarter" | "this_year" | "custom";

export type ContactOption = { id: string; name: string };

export type ListFiltersValue = {
  preset?: DateRangePreset;
  from?: string; // ISO yyyy-mm-dd
  to?: string;
  contactId?: string;
  q?: string;
  tags?: string;
  creator?: string;
  amountMin?: string;
  amountMax?: string;
};

export const PRESET_LABEL: Record<DateRangePreset, string> = {
  this_month: "เดือนนี้",
  this_quarter: "ไตรมาสนี้",
  this_year: "ปีนี้",
  custom: "กำหนดเอง",
};

export function ListFilters({
  action,
  value,
  contacts,
  resetHref,
  testId,
  hiddenFields,
}: {
  action: string; // GET target (pathname เดิม)
  value: ListFiltersValue;
  contacts: ContactOption[];
  resetHref: string;
  testId?: string;
  hiddenFields?: Record<string, string>;
}) {
  const preset = value.preset ?? "this_year";
  const advancedOpen = Boolean(value.tags || value.creator || value.amountMin || value.amountMax);
  // 🔴 10.1 (f3): "คืนค่าเริ่มต้น" โผล่เฉพาะตอนมีตัวกรองใช้งานอยู่จริง (ไม่ใช่ค่า default this_year เปล่า ๆ)
  const filtersActive = Boolean(
    value.contactId || value.q || value.tags || value.creator || value.amountMin || value.amountMax || value.from || value.to || (value.preset && value.preset !== "this_year"),
  );

  const [isMobile, setIsMobile] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // 🔴 10.1 (f3): เอาปุ่ม "ค้นหา" แยกออก — debounce auto-submit ตอนพิมพ์ในช่องค้นหาเดสก์ท็อป (Enter ยัง submit ได้
  // ทันทีตามพฤติกรรม native ของฟอร์มอยู่แล้ว) — ไม่แตะช่องค้นหาบนมือถือ (ใช้ปุ่ม "ใช้ตัวกรอง" ใน sheet เป็นหลัก)
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearchChange = () => {
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => formRef.current?.requestSubmit(), 300);
  };
  useEffect(() => () => {
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    setIsMobile(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // U3: เดสก์ท็อปไม่มีปุ่ม "ใช้ตัวกรอง" → เปลี่ยน select/วันที่ แล้วส่งฟอร์มเลย (มือถือใช้ปุ่มใน sheet)
  const autoSubmit = isMobile ? undefined : () => formRef.current?.requestSubmit();
  const autoCommit = isMobile ? undefined : () => window.setTimeout(() => formRef.current?.requestSubmit(), 0);

  const presetField = (
    <label className="flex items-center gap-1.5 rounded-lg border px-2 text-sm">
      <AccountIcon name="calendar" className="h-4 w-4 text-[color:var(--color-muted)]" />
      <span className="sr-only">ช่วงวันที่</span>
      <select
        name="preset"
        onChange={autoSubmit}
        defaultValue={preset}
        className="border-0 bg-transparent py-2 pr-1 outline-none"
        data-testid="filter-preset"
      >
        {(Object.keys(PRESET_LABEL) as DateRangePreset[]).map((p) => (
          <option key={p} value={p}>
            {PRESET_LABEL[p]}
          </option>
        ))}
      </select>
    </label>
  );

  const customDateFields = preset === "custom" && (
    <>
      <label className="flex items-center gap-1 text-sm">
        <span className="sr-only">วันที่เริ่ม</span>
        {/* UR5: ช่องวันที่ส่งตอนออกจากช่อง (blur) — onChange ยิงทุกตัวอักษรที่พิมพ์ (ปี 2 → 20 → 202 …) */}
        {/* H-16: ช่องวันที่ไทย (DateInput) แทน native mm/dd/yyyy · ส่งตอนออกจากช่องเมื่อค่าเปลี่ยน (onCommit) */}
        <span className="w-40"><DateInput name="from" defaultValue={value.from} onCommit={autoCommit} testId="filter-from" /></span>
      </label>
      <label className="flex items-center gap-1 text-sm">
        <span className="sr-only">ถึงวันที่</span>
        <span className="w-40"><DateInput name="to" defaultValue={value.to} onCommit={autoCommit} testId="filter-to" /></span>
      </label>
    </>
  );

  const contactField = (
    <label className="flex items-center gap-1.5 rounded-lg border px-2 text-sm">
      <AccountIcon name="user" className="h-4 w-4 text-[color:var(--color-muted)]" />
      <span className="sr-only">ผู้ติดต่อ</span>
      <select name="contactId" onChange={autoSubmit} defaultValue={value.contactId ?? ""} className="border-0 bg-transparent py-2 pr-1 outline-none">
        <option value="">ผู้ติดต่อ: ทั้งหมด</option>
        {contacts.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );

  const advancedInner = (
    <div className="mt-2 flex flex-wrap gap-2">
      <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
        แท็ก
        <input name="tags" defaultValue={value.tags} className="input" placeholder="เช่น ทริปดำน้ำ" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
        ผู้สร้าง
        <input name="creator" defaultValue={value.creator} className="input" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
        ยอดตั้งแต่
        <input name="amountMin" defaultValue={value.amountMin} inputMode="decimal" className="input" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-[color:var(--color-muted)]">
        ถึงยอด
        <input name="amountMax" defaultValue={value.amountMax} inputMode="decimal" className="input" />
      </label>
    </div>
  );

  return (
    <form ref={formRef} action={action} method="GET" className="flex flex-col gap-2" data-testid={testId}>
      {hiddenFields &&
        Object.entries(hiddenFields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}

      {isMobile ? (
        // มือถือ (f13): ช่องค้นหา + ปุ่มกรวยเปิด sheet — ตัวกรองอื่นทั้งหมดอยู่ใน sheet
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <AccountIcon
              name="search"
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--color-muted)]"
            />
            <input
              type="search"
              name="q"
              defaultValue={value.q}
              placeholder="ค้นหาเลขที่ หรือชื่อลูกค้า"
              className="input pl-8"
              data-testid="filter-search"
            />
          </div>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-label="ตัวกรอง"
            data-testid="filter-open-sheet"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border"
            style={{ borderColor: "var(--color-line)" }}
          >
            <AccountIcon name="filter" className="h-4 w-4" />
          </button>

          <SlideOver
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            title="ตัวกรอง"
            testId="filter-sheet"
            actions={
              <button type="submit" className="btn btn-primary w-full" onClick={() => setSheetOpen(false)}>
                ใช้ตัวกรอง
              </button>
            }
          >
            <div className="flex flex-col gap-3">
              {presetField}
              {customDateFields}
              {contactField}
              <details open={advancedOpen} className="text-sm">
                <summary className="btn-sm w-fit list-none">▽ ตัวกรองเพิ่มเติม</summary>
                {advancedInner}
              </details>
              {filtersActive && (
                <a href={resetHref} className="text-xs underline text-[color:var(--color-muted)]">
                  คืนค่าเริ่มต้น
                </a>
              )}
            </div>
          </SlideOver>
        </div>
      ) : (
        // เดสก์ท็อป (f3): แถวเดียว
        <div className="flex flex-wrap items-center gap-2">
          {presetField}
          {customDateFields}
          {contactField}

          <div className="relative min-w-[220px] flex-1">
            <AccountIcon
              name="search"
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--color-muted)]"
            />
            <input
              type="search"
              name="q"
              defaultValue={value.q}
              onChange={onSearchChange}
              placeholder="ค้นหาด้วยชื่อ, เลขที่"
              className="input pl-8"
              data-testid="filter-search"
            />
          </div>

          <details open={advancedOpen} className="ml-auto text-sm [&[open]]:basis-full">
            <summary className="btn-sm w-fit list-none">▽ ตัวกรองเพิ่มเติม</summary>
            {advancedInner}
          </details>

          {filtersActive && (
            <a href={resetHref} className="text-xs underline text-[color:var(--color-muted)]">
              คืนค่าเริ่มต้น
            </a>
          )}
        </div>
      )}
    </form>
  );
}

export default ListFilters;
