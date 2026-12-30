#!/usr/bin/env bash
# ส่วนที่รัน "บนเครื่อง studio" ของ scripts/studio-run.sh — ห้ามเรียกเอง (ตัวเรียกส่งไฟล์นี้ไปที่ <ทรี>/.native-run/remote.sh ให้)
#   guard                      → พิมพ์ "MemAvailable(MB) load1 ดิสก์ว่าง(GB)" 
#   launch <unit> <โหมด> [..]  → เปิด systemd unit ที่จำกัดทรัพยากร + ตัวเฝ้าชีพจรจาก stdin (ขาด 60 วิ = หยุด unit)
#   unit <โหมด> [..]           → ทำงานจริงภายใน unit
set -uo pipefail
R=/root/native-runs
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"   # <ทรี>/.native-run
T="$(dirname "$HERE")"
SUM="$HERE/summary"

act="${1:?action}"; shift
case "$act" in
qcrun)
  # รันชุดข้อสอบตามลำดับ (ใช้ทั้งบน studio และทางถอย VPS · ผู้เรียกถือล็อกฐานแล้ว) · seed ล้ม = หยุดทันที · รหัสออก = ตัวแรกที่ล้ม
  first=0
  for s in "$@"; do
    [ $# -gt 1 ] && echo "━━ $s ━━"
    pnpm exec tsx "scripts/$s.mts"; rc=$?
    [ $# -gt 1 ] && echo "━━ $s รหัสออก=$rc ━━"
    if [ $rc -ne 0 ]; then [ $first -ne 0 ] || first=$rc; case "$s" in seed-*) break ;; esac; fi
  done
  exit $first
  ;;

guard)
  mkdir -p "$R"
  echo "$(awk '/^MemAvailable/{print int($2/1024)}' /proc/meminfo) $(cut -d' ' -f1 /proc/loadavg) $(df -BG --output=avail "$R" | tail -1 | tr -dc 0-9)"
  ;;

launch)
  U="${1:?unit}"; shift
  case "$T" in "$R"/trees/?*) ;; *) echo "studio-remote: ทรีผิดที่ $T" >&2; exit 75 ;; esac
  mkdir -p "$R/bin" "$R/home" "$R/corepack" "$R/mobile-nm" /root/.local/share/pnpm/store
  : > "$SUM"; touch "$HERE/last-used"
  # pnpm รุ่นตาม packageManager ของรีโป ผ่าน corepack ในโฟลเดอร์ของเราเอง (ไม่ติดตั้งระดับเครื่อง)
  printf '#!/bin/sh\nexec corepack pnpm "$@"\n' > "$R/bin/.pnpm.$$" && chmod 755 "$R/bin/.pnpm.$$" && mv -f "$R/bin/.pnpm.$$" "$R/bin/pnpm"
  # ล้างทรีที่ไม่ได้ใช้เกิน 7 วัน และชุดไลบรารีแอปเกิน 14 วัน (เฉพาะของเรา — ต้องมีป้าย .native-run/last-used)
  find "$R/trees" -mindepth 3 -maxdepth 3 -path '*/.native-run/last-used' -mtime +7 -printf '%h\n' 2>/dev/null |
    while IFS= read -r d; do case "$d" in "$R"/trees/*/.native-run) rm -rf -- "${d%/.native-run}" ;; esac; done
  find "$R/mobile-nm" -mindepth 1 -maxdepth 1 -mtime +14 -exec rm -rf -- {} + 2>/dev/null
  # slice แยกของ native: น้ำหนัก CPU/IO ต่ำกว่างานสตูดิโอ + เพดานหน่วยความจำรวมทั้ง slice (30 ธ.ค.: 16G→32G→44G (เจ้าของตอบ "44" ผ่าน Native Head) เมื่อช่อง studio กลับเป็น 3 งาน — tsc สองตัวพร้อมกันเกิน 16G ถูกฆ่า · ถอย = 16G + ช่อง 1)
  systemctl set-property --runtime native.slice CPUWeight=10 IOWeight=10 MemoryMax=44G MemorySwapMax=0 2>/dev/null || true
  # ตัวเฝ้า: ผู้เรียกส่งชีพจรทุก 10 วิ ทาง stdin · ขาด/ปิดท่อ = ผู้เรียกตายแล้ว → หยุดทั้ง unit
  exec 7<&0
  ( while IFS= read -r -t 60 -u 7 _; do :; done; systemctl stop "$U.service" ) >/dev/null 2>&1 </dev/null &
  wd=$!
  systemd-run --quiet --unit="$U" --slice=native.slice --collect --wait --pipe --expand-environment=no --working-directory="$T" \
    -p MemoryMax="${STUDIO_MEM:-14G}" -p MemorySwapMax=0 -p OOMPolicy=continue -p OOMScoreAdjust=800 \
    -p CPUQuota="${STUDIO_CPU:-1000%}" -p CPUWeight=10 -p IOWeight=10 -p Nice=10 -p IOSchedulingClass=best-effort -p IOSchedulingPriority=7 \
    -p RuntimeMaxSec="${STUDIO_MAX_SEC:-5400}" -p TimeoutStopSec=15 -p LimitNOFILE=524288 \
    -p ProtectSystem=strict -p PrivateTmp=yes -p ReadWritePaths="$R /root/.local/share/pnpm/store" \
    -p ProtectHome=tmpfs -p BindPaths="$R /root/.local/share/pnpm/store" -p InaccessiblePaths=-/mnt \
    -p ExecStopPost="/bin/rm -f $T/.env.qc $T/.native-run/qc.env" \
    --setenv=UNIT="$U" --setenv=HOME="$R/home" --setenv=LANG=C.UTF-8 --setenv=COREPACK_HOME="$R/corepack" \
    --setenv=COREPACK_ENABLE_DOWNLOAD_PROMPT=0 --setenv=npm_config_store_dir=/root/.local/share/pnpm/store \
    --setenv=PATH="$R/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" \
    --setenv=NODE_OPTIONS="${NODE_OPTIONS:-}" --setenv=SHARK_TSC_PREBUILD_OK="${SHARK_TSC_PREBUILD_OK:-}" \
    --setenv=EXPO_NO_TELEMETRY=1 --setenv=NEXT_TELEMETRY_DISABLED=1 \
    bash "$HERE/remote.sh" unit "$@" 7<&- </dev/null
  rc=$?
  kill "$wd" 2>/dev/null
  exit $rc
  ;;

unit)
  mode="${1:?mode}"; shift
  cd "$T" || exit 75
  CG="/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)"
  t0=$SECONDS
  echo "load0=$(cut -d' ' -f1 /proc/loadavg)" >> "$SUM"
  # ตัววัด: anon สูงสุด · โหลดสูงสุด · ถ้าเครื่องเหลือหน่วยความจำ < 5 GB สองครั้งติด = งานสตูดิโอต้องใช้ → เราถอยทันที
  ( pa=0; pl=0; low=0
    while :; do
      a=$(awk '/^anon /{print int($2/1048576)}' "$CG/memory.stat" 2>/dev/null); l=$(cut -d' ' -f1 /proc/loadavg)
      [ "${a:-0}" -gt "$pa" ] && pa=$a
      pl=$(awk -v a="$pl" -v b="$l" 'BEGIN{print (b>a)?b:a}')
      echo "peak_anon_mb=$pa load_max=$pl" > "$HERE/.peak.tmp" && mv -f "$HERE/.peak.tmp" "$HERE/peak"
      m=$(awk '/^MemAvailable/{print int($2/1024)}' /proc/meminfo)
      if [ "$m" -lt 5000 ]; then low=$((low+1)); else low=0; fi
      [ "$low" -ge 2 ] && { echo "yielded=1" >> "$SUM"; systemctl stop "$UNIT.service"; }
      sleep 2
    done ) >/dev/null 2>&1 & samp=$!

  fail_deps() { echo "studio-run: เตรียมไลบรารีบน studio ไม่ผ่าน ($1)" >&2; tail -25 "$HERE/deps.log" >&2; echo "deps_failed=1" >> "$SUM"; kill $samp; exit 75; }
  sha() { cat "$@" 2>/dev/null | sha256sum | cut -c1-16; }
  : > "$HERE/deps.log"
  deps_server() {
    local h; h=$(sha pnpm-lock.yaml pnpm-workspace.yaml package.json)
    if [ ! -d node_modules ] || [ "$(cat "$HERE/lock-server" 2>/dev/null)" != "$h" ]; then
      rm -f "$HERE/lock-server"
      CI=1 pnpm install --frozen-lockfile --prefer-offline >> "$HERE/deps.log" 2>&1 || fail_deps "pnpm install"
      echo "$h" > "$HERE/lock-server"; rm -f "$HERE/schema"
    fi
    h=$(find prisma/schema prisma.config.ts -type f -print0 | sort -z | xargs -0 cat | sha256sum | cut -c1-16)
    if [ "$(cat "$HERE/schema" 2>/dev/null)" != "$h" ]; then
      pnpm exec prisma generate >> "$HERE/deps.log" 2>&1 || fail_deps "prisma generate"
      echo "$h" > "$HERE/schema"
    fi
    # ไฟล์ที่ git ไม่เก็บแต่ tsconfig ต้องใช้ (ตรงกับที่ next สร้าง)
    printf '/// <reference types="next" />\n/// <reference types="next/image-types/global" />\nimport "./.next/types/routes.d.ts";\n' > next-env.d.ts
  }
  deps_app() {
    local h c; h=$(sha apps/mobile/package-lock.json apps/mobile/package.json); c="$R/mobile-nm/$h"
    [ -d apps/mobile/node_modules ] && [ "$(cat "$HERE/lock-app" 2>/dev/null)" = "$h" ] && return 0
    rm -f "$HERE/lock-app"
    if [ ! -d "$c/node_modules" ]; then
      rm -rf "$c.tmp"; mkdir -p "$c.tmp" && cp apps/mobile/package.json apps/mobile/package-lock.json "$c.tmp/"
      (cd "$c.tmp" && CI=1 npm ci --no-audit --no-fund) >> "$HERE/deps.log" 2>&1 || fail_deps "npm ci"
      rm -rf "$c"; mv "$c.tmp" "$c"
    fi
    touch "$c"; rm -rf apps/mobile/node_modules
    cp -al "$c/node_modules" apps/mobile/node_modules >> "$HERE/deps.log" 2>&1 || fail_deps "คัดลอก node_modules ของแอป"
    echo "$h" > "$HERE/lock-app"
  }

  case "$mode" in
    typecheck) deps_server; rm -rf .next/types .next/dev tsconfig.tsbuildinfo
      export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=12288}"; cmd=(pnpm typecheck "$@") ;;
    typecheck-app) deps_app; export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=8192}"; cmd=(npx tsc --noEmit "$@") ;;
    build) deps_server; rm -rf .next
      # CIRCLE_NODE_TOTAL = จำนวนคอร์ที่ next ใช้คิดจำนวนตัวงาน (ไม่ตั้ง = 31 ตัวบนเครื่อง 32 เธรด → หน่วยความจำ/โหลดพุ่งแบบ 11 ธ.ค.)
      export CIRCLE_NODE_TOTAL="${STUDIO_BUILD_CPUS:-8}" NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=12288}"
      set -a; . "$HERE/build.env"; set +a
      # ตรวจชนิดเป็นขั้นแยกก่อน แล้วข้ามตัวซ้ำใน next build — แบบเดียวกับ scripts/vercel-build.sh (รวมในตัวเดียว = ชนเพดาน 14G · วัด 24 ธ.ค.)
      # ผู้เรียกที่เพิ่งรันโหมด typecheck ผ่านแล้ว ตั้ง SHARK_TSC_PREBUILD_OK=1 เพื่อข้าม
      cmd=(bash -c '[ "${SHARK_TSC_PREBUILD_OK:-}" = 1 ] || pnpm exec tsc --noEmit || exit; SHARK_TSC_PREBUILD_OK=1 exec pnpm exec next build --webpack "$@"' build "$@") ;;
    expo-export) deps_app; rm -rf apps/mobile/dist
      [ $# -gt 0 ] || set -- --platform ios --platform android
      cmd=(npx expo export --max-workers "${STUDIO_BUILD_CPUS:-8}" "$@") ;;
    exec) deps_server; cmd=("$@") ;;
    qc) lock="$1"; dbwait="$2"; nset="$3"; shift 3   # qc <shared|exclusive> <วิ> <จำนวน K=V> [K=V…] <สคริปต์…>
      while [ "$nset" -gt 0 ]; do export "${1?}"; shift; nset=$((nset-1)); done
      [ -s "$HERE/qc.env" ] || { echo "studio-run: ไม่มีไฟล์ env ชุดย่อ" >&2; kill $samp; exit 75; }
      deps_server
      # ความลับทดสอบเฉพาะ studio: สุ่มบนเครื่องนี้ครั้งเดียว ไม่ได้มาจาก VPS
      g="$R/env/generated.env"; mkdir -p "$R/env"; chmod 700 "$R/env"
      for k in SESSION_SECRET; do grep -q "^$k=" "$g" 2>/dev/null || (umask 077; echo "$k=\"$(openssl rand -hex 32)\"" >> "$g"); done
      (umask 077; cat "$HERE/qc.env" "$g" > .env.qc); rm -f "$HERE/qc.env"
      export QC_ENV_FILE=.env.qc SHARK_GATE_LOCK_MARKER=1
      cmd=(node "$HERE/qc-db-lock.mjs" "--$lock" --wait "$dbwait" -- bash "$HERE/remote.sh" qcrun "$@") ;;
    *) echo "studio-remote: ไม่รู้จักโหมด $mode" >&2; exit 75 ;;
  esac
  case "$mode" in typecheck-app|expo-export) cd apps/mobile || exit 75 ;; esac
  [ -n "${NODE_OPTIONS:-}" ] || unset NODE_OPTIONS
  [ -n "${SHARK_TSC_PREBUILD_OK:-}" ] || unset SHARK_TSC_PREBUILD_OK
  echo "phase=cmd deps_s=$((SECONDS-t0))" >> "$SUM"; t1=$SECONDS
  "${cmd[@]}"; rc=$?
  kill $samp 2>/dev/null
  echo "rc=$rc cmd_s=$((SECONDS-t1)) oom_kill=$(awk '/^oom_kill /{print $2}' "$CG/memory.events") peak_cg_mb=$(($(cat "$CG/memory.peak")/1048576)) $(cat "$HERE/peak" 2>/dev/null)" >> "$SUM"
  exit $rc
  ;;
*) echo "studio-remote: action?" >&2; exit 75 ;;
esac
