"use client";
// TRIPS T1.5 รอบ b ▸ กล้องสแกน QR วอเชอร์ (ภาพ 12b ก3 · ใบ §4 "กล้อง: แบบ ScanCameraDialog ของ POS")
//   BarcodeDetector ของเบราว์เซอร์ก่อน → ไม่มี ⇒ @zxing/browser โหลดแบบ dynamic ตอนเปิดกล้องเท่านั้น (ห้าม import แบบ static) · รับเฉพาะ QR
//   อ่านได้ครั้งเดียว ⇒ หยุดกล้อง + onCode · ปิด/ถอดคอมโพเนนต์ ⇒ หยุดทุก track · ไม่อนุญาต/ไม่มีกล้อง ⇒ onDenied (จอแสดง G7)
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { G } from "./OpsParts";

type NativeDetector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type NativeCtor = { new (opts: { formats: string[] }): NativeDetector; getSupportedFormats?: () => Promise<string[]> };

async function nativeDetector(): Promise<NativeDetector | null> {
  if (typeof window === "undefined" || !("BarcodeDetector" in window)) return null;
  try {
    const Ctor = (window as unknown as { BarcodeDetector: NativeCtor }).BarcodeDetector;
    const fm = Ctor.getSupportedFormats ? await Ctor.getSupportedFormats() : ["qr_code"];
    return fm.includes("qr_code") ? new Ctor({ formats: ["qr_code"] }) : null;
  } catch {
    return null;
  }
}
async function startFallback(stream: MediaStream, video: HTMLVideoElement, onRead: (code: string) => void): Promise<() => void> {
  const zx = await import("@zxing/browser");
  const reader = new zx.BrowserQRCodeReader();
  const controls = await reader.decodeFromStream(stream, video, (res) => {
    if (res) onRead(res.getText());
  });
  return () => controls.stop();
}

export default function OpsCamera({ onCode, onClose, onDenied, onTapInstead }: { onCode: (code: string) => void; onClose: () => void; onDenied: () => void; onTapInstead: () => void }) {
  const t = useTranslations("trips");
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [phase, setPhase] = useState<"starting" | "scanning">("starting");
  const [torch, setTorch] = useState<boolean | null>(null);
  const cb = useRef({ onCode, onDenied });
  cb.current = { onCode, onDenied };

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let stopFallback: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const release = () => {
      if (timer) clearTimeout(timer);
      try {
        stopFallback?.();
      } catch {
        /* หยุดแล้ว */
      }
      stream?.getTracks().forEach((tr) => tr.stop());
      stream = null;
      trackRef.current = null;
    };
    const fail = () => {
      if (stopped) return;
      stopped = true;
      release();
      cb.current.onDenied();
    };
    const finish = (raw: string) => {
      const code = raw.trim();
      if (stopped || !code) return;
      stopped = true;
      release();
      cb.current.onCode(code);
    };
    (async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return fail();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      } catch {
        return fail();
      }
      if (stopped) return release();
      const video = videoRef.current;
      if (!video) return fail();
      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      try {
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorch(caps.torch ? false : null);
      } catch {
        setTorch(null);
      }
      const det = await nativeDetector();
      if (stopped) return release();
      if (det) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        if (stopped) return release();
        setPhase("scanning");
        const tick = async () => {
          if (stopped) return;
          if (video.readyState >= 2) {
            try {
              const hit = (await det.detect(video)).find((b) => b.rawValue);
              if (hit) return finish(hit.rawValue);
            } catch {
              /* เฟรมนี้อ่านไม่ได้ */
            }
          }
          if (!stopped) timer = setTimeout(() => void tick(), 120);
        };
        void tick();
        return;
      }
      const stop = await startFallback(stream, video, finish);
      if (stopped) {
        stop();
        return release();
      }
      stopFallback = stop;
      setPhase("scanning");
    })().catch(() => fail());
    return () => {
      stopped = true;
      release();
    };
  }, []);

  const toggleTorch = async () => {
    const tr = trackRef.current;
    if (!tr || torch === null) return;
    try {
      await tr.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      setTorch(null);
    }
  };

  return (
    <div data-testid="trips-ops-camera" className="fixed inset-0 z-[70] flex flex-col bg-[#111] text-white">
      <div className="relative flex flex-1 flex-col items-center justify-center gap-[18px] p-5 text-center">
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover opacity-60" playsInline muted autoPlay aria-hidden />
        <div className="relative h-[240px] w-[240px]" aria-hidden>
          <i className="absolute left-0 top-0 h-14 w-14 rounded-tl-[14px] border-l-[6px] border-t-[6px] border-white" />
          <i className="absolute right-0 top-0 h-14 w-14 rounded-tr-[14px] border-r-[6px] border-t-[6px] border-white" />
          <i className="absolute bottom-0 left-0 h-14 w-14 rounded-bl-[14px] border-b-[6px] border-l-[6px] border-white" />
          <i className="absolute bottom-0 right-0 h-14 w-14 rounded-br-[14px] border-b-[6px] border-r-[6px] border-white" />
          <u className="absolute left-[18px] right-[18px] top-1/2 h-[3px] bg-white opacity-80" />
        </div>
        <p className="relative text-[19px] font-bold">{phase === "starting" ? t("ops.cam.starting") : t("ops.cam.aim")}</p>
        <span className="relative text-base opacity-85">{t("ops.cam.light")}</span>
        <div className="relative grid w-full max-w-[420px] grid-cols-2 gap-2.5">
          <button type="button" data-testid="trips-ops-torch" className={`${G.btnSm} ${G.btnCam}`} disabled={torch === null} onClick={() => void toggleTorch()}>
            {t("ops.cam.torch")}
          </button>
          <button type="button" data-testid="trips-ops-camera-close" className={`${G.btnSm} ${G.btnCam}`} onClick={onClose}>
            {t("ops.cam.close")}
          </button>
        </div>
        <button type="button" data-testid="trips-ops-tap-instead" className={`${G.btn} ${G.btnCam} relative w-full max-w-[420px]`} onClick={onTapInstead}>
          {t("ops.cam.tapInstead")}
        </button>
      </div>
    </div>
  );
}
