// สีของบอร์ดงานจากคีย์ธีมที่มีอยู่ (ไม่มี hex ในไฟล์นี้) — คำขอคีย์เฉพาะอยู่ใน K4-notes
//   จุดป้าย: BLUE/GREEN/AMBER/PURPLE ในโหมดสว่างตรงกับ kb.css (.lb.b .g .o .p) ทุกตัว
import type { Palette } from "@/src/theme/index";

export type LabelColor = "SLATE" | "BLUE" | "GREEN" | "AMBER" | "RED" | "PURPLE";

export function dotColor(c: Palette, color: string | undefined): string {
  switch (color) {
    case "BLUE":
      return c.navSys.QUEUE.fg;
    case "GREEN":
      return c.navSys.CHAT.fg;
    case "AMBER":
      return c.navSys.INVENTORY.fg;
    case "RED":
      return c.status.fail;
    case "PURPLE":
      return c.navSys.HR.fg;
    default:
      return c.iconDim;
  }
}

export const lateColors = (c: Palette) => ({ bg: c.status.failHalo, fg: c.status.fail });
