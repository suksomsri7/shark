// ต่อ RuleFormStore เข้ากับ React (K7c) — หนึ่งจอหนึ่ง store · ปิดจอ = ทิ้งร่างทั้งหมด
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";
import { kbErrorText, newKey, ruleFormApi } from "./api";
import { emitChanged, emitLate, onLate } from "./bus";
import { blockOf, shutBy, shutEntry } from "./gate";
import { leaveWord, RuleFormStore, type FormState } from "./ruleFormStore";
import { useKbT } from "./strings";

/** กฎสร้าง/แก้ในแอปไม่ได้เพราะเซิร์ฟเวอร์รุ่นนี้ไม่มีคำสั่ง (จำจนปิดแอป) — จอรายการซ่อนปุ่ม + และ "แก้กฎ" */
export const RULE_WRITE = "ruleWrite";

export type RuleFormCtl = ReturnType<typeof useRuleForm>;
/** `ruleId` null = สร้างใหม่ · `leave` = ออกจากจอ (🔴 เรียกเฉพาะตอนจอนี้อยู่ข้างหน้า — router.back() ถอยจอที่ผู้ใช้เห็นอยู่ ไม่ใช่จอนี้) */
export function useRuleForm({ ruleId, boardId, boardName, sys, tenantId, leave }: { ruleId: string | null; boardId: string; boardName: string; sys: string; tenantId: string; leave: () => void }) {
  const t = useKbT();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const ref = useRef({ t, leave });
  ref.current = { t, leave };
  const box = useRef<RuleFormStore | null>(null);
  const front = useRef(false);
  /** รหัสของจอนี้ในบัสผลล้ม (จอละหนึ่ง) */
  const [me] = useState(() => `rule:${boardId}:${ruleId ?? "new"}:${newKey()}`);
  /** บันทึกแล้ว: ฝากคำถึงจอรายการ แล้วออกจากจอ — ผู้ใช้อยู่จออื่น = ฝากคำอย่างเดียว ออกเมื่อกลับมาจอนี้ */
  const finish = useRef<(() => void) | null>(null);
  const [store] = useState(
    () =>
      (box.current = new RuleFormStore({
        ruleId,
        api: ruleFormApi({ tenantId, systemId: sys }, boardId),
        t: () => ref.current.t,
        errorText: kbErrorText,
        newKey,
        sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
        onState: (s) => setState(s),
        onBlocked: (e) => {
          const why = blockOf(e);
          if (why === "missing" && box.current?.state.phase === "ready") shutEntry(owner, RULE_WRITE, why);
          else if (why) shutBy(owner, `rules:${boardId}`, why);
        },
        onSaved: (name, same) => {
          finish.current = () => {
            leaveWord(`${owner}:${boardId}`, same ? "ruleSame" : "ruleSaved", name);
            if (front.current) ref.current.leave();
          };
          finish.current();
          if (!same) emitChanged("board", boardId);
        },
        front: () => front.current,
        onLateFail: (text) => emitLate({ owner, cardId: me, title: boardName, text: [boardName, text].filter(Boolean).join(" · ") }),
      })),
  );
  const [state, setState] = useState<FormState>(store.state);
  useEffect(() => {
    store.setAlive();
    void store.load();
    return () => store.dispose();
  }, [store]);
  useFocusEffect(
    useCallback(() => {
      front.current = true;
      finish.current?.();
      const off = onLate(owner, me, () => {}); // ผลล้มระหว่างที่ไม่อยู่: จอนี้มีข้อความอยู่แล้ว ไม่ให้จอถัดไปบอกซ้ำ
      return () => {
        front.current = false;
        off();
      };
    }, [owner, me]),
  );
  return { store, state, t, w: store.words() };
}
