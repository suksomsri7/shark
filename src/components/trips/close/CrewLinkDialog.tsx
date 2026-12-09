"use client";
// TRIPS T1.5 รอบ b ▸ กล่อง "ส่งลิงก์ให้ไกด์" จากใบรายชื่อ (ภาพ 12b ฉาก 9 · ปุ่ม trips-mf-send ที่ปิดไว้ใน T1.4a)
//   สร้างลิงก์ (บทบาทไกด์ · คนขับรอบ c = กดไม่ได้) · ลิงก์เต็มแสดงครั้งเดียว (ระบบเก็บแค่แฮช) · QR · คัดลอก · รายการลิงก์ของรอบ + เพิกถอน (กล่องยืนยัน)
//   🔴 โทเค็นอยู่หลัง # เท่านั้น (ไม่ติด log/Referer) · origin มาจาก window.location (ไม่ฝังชื่อโดเมนของแพลตฟอร์ม) · สิทธิ์ trips.ops.share ตรวจที่ action + บริการ
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { CrewLinkRowVM } from "@/lib/modules/trips/close-screens";
import { issueCrewLinkAction, listCrewLinksAction, revokeCrewLinkAction } from "@/lib/modules/trips/ops-actions";
import { useDialogFocus } from "../ops/use-dialog-focus";
import { Alert, BTN, BTN_DANGER, BTN_DANGER_GHOST, BTN_PRI, Note, Pill, SUB, useCloseFmt, type Stamp } from "./CloseParts";

type ListVM = { links: CrewLinkRowVM[]; expiresIfNew: Stamp | null; crewLinkHours: number };

export default function CrewLinkDialog({ unitSlug, departureId, onClose }: { unitSlug: string; departureId: string; onClose: () => void }) {
  const { t, at } = useCloseFmt();
  const [list, setList] = useState<ListVM | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [created, setCreated] = useState<{ url: string; qr: string | null } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokeId, setRevokeId] = useState<string | null>(null);

  const load = async () => {
    try {
      const r = await listCrewLinksAction(unitSlug, { departureId });
      if (r.ok) {
        setList(r.vm);
        setLoadErr(false);
      } else setLoadErr(true);
    } catch {
      setLoadErr(true);
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // มติรอบ 7 ข้อ 10: โฟกัสเข้า · Esc ปิด (กล่องยืนยันเพิกถอนก่อน · เว้นระหว่างส่ง) · ปิดแล้วโฟกัสคืนปุ่มที่เปิด
  const boxRef = useRef<HTMLDivElement>(null);
  const revokeRef = useRef<HTMLDivElement>(null);
  useDialogFocus(boxRef, true, () => (revokeId ? setRevokeId(null) : onClose()), busy !== null);
  useDialogFocus(revokeRef, revokeId, () => setRevokeId(null), busy !== null);

  const create = async () => {
    if (busy) return;
    setBusy("create");
    setErr(null);
    setCopied(false);
    try {
      const r = await issueCrewLinkAction(unitSlug, { departureId });
      if (!r.ok) {
        setErr("create");
        return;
      }
      const url = `${window.location.origin}${r.value.url}`;
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 224, errorCorrectionLevel: "M" }).catch(() => null);
      setCreated({ url, qr });
      await load();
    } catch {
      setErr("create");
    } finally {
      setBusy(null);
    }
  };
  const copy = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const revoke = async (id: string) => {
    setBusy(`revoke:${id}`);
    setErr(null);
    try {
      const r = await revokeCrewLinkAction(unitSlug, { crewLinkId: id });
      if (!r.ok) setErr("revoke");
      setRevokeId(null);
      await load();
    } catch {
      setErr("revoke");
    } finally {
      setBusy(null);
    }
  };
  const stateKind = (s: string) => (s === "ACTIVE" ? "fill" : "muted");
  const stateText = (s: string) => t(`crew.state.${["ACTIVE", "REVOKED", "EXPIRED", "CANCELLED"].includes(s) ? s : "INVALID"}`);
  const roleText = (r: string) => t(`crew.roleShort.${r === "DRIVER" ? "DRIVER" : "GUIDE"}`);
  const used = (l: CrewLinkRowVM) => (l.lastUsedLocal ? at(l.lastUsedLocal) : t("crew.never"));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div ref={boxRef} role="dialog" aria-modal="true" aria-label={t("crew.title")} tabIndex={-1} data-testid="trips-crew-dialog" className="flex max-h-[92dvh] w-full max-w-[560px] flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-t-2xl bg-[color:var(--color-surface)] p-4 sm:rounded-2xl sm:p-5">
        <h3 className="text-base font-bold text-[color:var(--color-ink)]">{t("crew.title")}</h3>
        <p className={SUB}>{t("crew.intro")}</p>
        <div data-testid="trips-crew-role" role="radiogroup" aria-label={t("crew.role.aria")} className="flex flex-col gap-2">
          <label className="flex items-start gap-2.5 rounded-xl border-[1.5px] border-[color:var(--color-ink)] p-3 text-sm">
            <input type="radio" name="crew-role" defaultChecked className="mt-0.5 h-5 w-5 accent-[color:var(--color-ink)]" />
            <span>
              <b className="block">{t("crew.role.GUIDE")}</b>
              <small className="block text-[color:var(--color-muted)]">{t("crew.role.guideHint")}</small>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-xl border border-[color:var(--color-line)] p-3 text-sm text-[color:var(--color-muted)]">
            <input type="radio" name="crew-role" disabled className="mt-0.5 h-5 w-5" />
            <span>
              <b className="block">{t("crew.role.DRIVER")}</b>
              <small className="block">{t("crew.role.driverSoon")}</small>
            </span>
          </label>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="text-[color:var(--color-muted)]">{t("crew.expires")}</span>
          <b data-testid="trips-crew-expires">{list?.expiresIfNew ? at(list.expiresIfNew) : "—"}</b>
          {list ? <span className={SUB}>{t("crew.expiresHint", { h: list.crewLinkHours })}</span> : null}
        </div>
        {created ? (
          <div data-testid="trips-crew-created" className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] p-3 text-sm">
            <b>{t("crew.created")}</b>
            <div className="flex min-w-0 flex-wrap items-start gap-3">
              {created.qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img data-testid="trips-crew-qr" src={created.qr} alt={t("crew.qrAlt")} width={112} height={112} className="flex-none rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-1" />
              ) : null}
              <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-2">
                <div className="flex min-w-0 items-start gap-2 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-2">
                  <span data-testid="trips-crew-url" className="min-w-0 flex-1 break-all font-mono text-[13px]">
                    {created.url}
                  </span>
                  <button type="button" data-testid="trips-crew-copy" className={`${BTN_PRI} min-h-11 flex-none`} onClick={() => void copy()}>
                    {copied ? t("crew.copied") : t("crew.copy")}
                  </button>
                </div>
                <span className={SUB}>{t("crew.shareHint")}</span>
              </div>
            </div>
          </div>
        ) : null}
        {err === "create" ? (
          <Alert testid="trips-crew-error" title={t("crew.error")}>
            {t("crew.errorBody")}
          </Alert>
        ) : null}
        <div className="flex min-w-0 flex-col gap-2">
          <h4 className="text-[15px] font-bold">{t("crew.links")}</h4>
          {loadErr ? <Note icon="!">{t("crew.loadError")}</Note> : null}
          {list && !list.links.length ? <p className={SUB}>{t("crew.none")}</p> : null}
          {list?.links.length ? (
            <div data-testid="trips-crew-links" className="flex flex-col">
              {list.links.map((l) => (
                <div key={l.id} data-testid="trips-crew-link-row" data-state={l.state === "ACTIVE" ? "active" : l.state === "REVOKED" ? "revoked" : "expired"} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-[color:var(--color-line)] py-2.5 text-sm last:border-b-0">
                  <div className="min-w-0 flex-[1_1_200px]">
                    <b className="block [overflow-wrap:anywhere]">
                      {roleText(l.role)} · {l.createdBy ?? t("crew.unknownUser")}
                    </b>
                    <small className="block text-[color:var(--color-muted)]">
                      {at(l.createdAtLocal)} · {t("crew.col.used")} {used(l)}
                    </small>
                  </div>
                  <Pill kind={stateKind(l.state)}>{stateText(l.state)}</Pill>
                  {l.state === "ACTIVE" ? (
                    <button type="button" data-testid="trips-crew-revoke" className={BTN_DANGER_GHOST} disabled={busy !== null} onClick={() => setRevokeId(l.id)}>
                      {t("crew.revoke")}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap justify-end gap-2.5 border-t border-[color:var(--color-line)] pt-3">
          <button type="button" data-testid="trips-crew-close" className={`${BTN} max-sm:flex-1`} disabled={busy !== null} onClick={onClose}>
            {t("crew.close")}
          </button>
          <button type="button" data-testid="trips-crew-create" className={`${BTN_PRI} max-sm:flex-1`} disabled={busy !== null || !list?.expiresIfNew} onClick={() => void create()}>
            {busy === "create" ? t("crew.working") : t("crew.create")}
          </button>
        </div>
        {revokeId ? (
          <div ref={revokeRef} tabIndex={-1} data-testid="trips-crew-revoke-dialog" role="alertdialog" aria-label={t("crew.revokeTitle")} className="flex flex-col gap-2.5 rounded-xl border-[1.5px] border-[color:var(--color-danger)] p-3.5">
            <h4 className="text-[15px] font-bold">{t("crew.revokeTitle")}</h4>
            <p className={SUB}>{t("crew.revokeBody")}</p>
            {err === "revoke" ? <Alert testid="trips-crew-error" title={t("ops.toast.error")} /> : null}
            <div className="flex flex-wrap justify-end gap-2.5">
              <button type="button" className={`${BTN} max-sm:flex-1`} disabled={busy !== null} onClick={() => setRevokeId(null)}>
                {t("crew.revokeNo")}
              </button>
              <button type="button" data-testid="trips-crew-revoke-confirm" className={`${BTN_DANGER} max-sm:flex-1`} disabled={busy !== null} onClick={() => void revoke(revokeId)}>
                {t("crew.revoke")}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
