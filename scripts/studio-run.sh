#!/usr/bin/env bash
# รันงานตรวจหนักของ worktree ปัจจุบันบนเครื่อง LimitRACK "studio" (ลดคิวบน VPS) · studio ไม่ว่าง/ไม่ตอบ → รันบน VPS ผ่าน iso.sh + with-gate-lock.sh ให้เอง
# ใช้ (cd เข้า worktree ก่อน · รหัสออก = ของคำสั่งจริง):
#   bash scripts/studio-run.sh typecheck                 ตรวจชนิดเซิร์ฟเวอร์
#   bash scripts/studio-run.sh typecheck-app             ตรวจชนิดแอป (apps/mobile)
#   bash scripts/studio-run.sh build                     next build --webpack ด้วยค่า env จำลอง (scripts/studio-build.env)
#   bash scripts/studio-run.sh expo-export [ตัวเลือก]     expo export (ปริยาย ios + android)
#   bash scripts/studio-run.sh exec -- <คำสั่ง…>          คำสั่งใด ๆ ที่รากของทรี (ไม่มี env ฐานข้อมูล)
#   bash scripts/studio-run.sh qc <ชุด> [<ชุด>…]          ชุดข้อสอบ scripts/<ชุด>.mts บนฐาน QC (หลายชุด = รันต่อกันใต้ล็อกฐานเดียว เช่น  qc seed-kanban-qc qc-kanban-k1.15)
#       --shared | --exclusive  บังคับชนิดล็อกฐาน (ปริยาย: seed-* และชุดที่อ้าง *-expected.json = exclusive · นอกนั้น shared) · --db-wait <วิ> (900) · --set K=V ค่าที่ไม่ใช่ความลับ
# ตัวเลือก (ก่อนชื่อโหมด): --pull <path> ดึงผลกลับเข้า worktree (ซ้ำได้) · --wait <วิ> รอช่อง (ปริยาย 600) · --vps บังคับรันบน VPS · --studio ไม่ย้ายชุดที่พึ่งของบน VPS · --no-fallback ไม่ถอย (ออก 75)
# กติกา: ใช้ตัวจำกัดงานเดียวกับ TRIPS (/root/trips-runs/studio-slot.sh) · งานคลิปของเจ้าของมาก่อนเสมอ (น้ำหนัก CPU/IO ต่ำ · เพดาน 14G · ถอยเองเมื่อเครื่องเหลือ < 5G)
# ไม่ส่ง .env* / node_modules / .next / ไฟล์กุญแจ ขึ้น studio · studio ไม่มี .git ⇒ ชุดที่เรียก git ต้องใช้ --vps
set -uo pipefail
SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "studio-run: ต้องอยู่ใน worktree ของรีโป" >&2; exit 2; }
SLOT=/root/trips-runs/studio-slot.sh
R=/root/native-runs
WAIT=600; FORCE_VPS=; NOFB=; PULL=(); LOCK=; DBWAIT=900; SETS=(); FORCE_STUDIO=
# ฐานเดียวที่ส่งรหัสเชื่อมต่อขึ้น studio ได้ = Neon wo-native-qc (มติเจ้าของ 24 ธ.ค.) — ฐานอื่นรันบน VPS
QC_HOST_OK="ep-jolly-haze-aoe6pwpm"
say() { echo "studio-run: $*" >&2; }
while [ $# -gt 0 ]; do case "$1" in
  --pull) PULL+=("${2:?}"); shift 2 ;; --wait) WAIT="${2:?}"; shift 2 ;; --vps) FORCE_VPS=1; shift ;; --studio) FORCE_STUDIO=1; shift ;; --no-fallback) NOFB=1; shift ;;
  --shared) LOCK=shared; shift ;; --exclusive) LOCK=exclusive; shift ;; --db-wait) DBWAIT="${2:?}"; shift 2 ;;
  --set) case "${2:?}" in *KEY*=*|*SECRET*=*|*TOKEN*=*|*PASS*=*|*_URL=*|NEON*|ALLOW_PROD*|[!A-Z]*) say "--set ห้ามใช้กับ ${2%%=*}"; exit 2 ;; *=*) SETS+=("$2") ;; *) say "--set K=V"; exit 2 ;; esac; shift 2 ;;
  -h|--help) sed -n '2,16p' "$0"; exit 0 ;; -*) say "ไม่รู้จักตัวเลือก $1"; exit 2 ;; *) break ;; esac; done
MODE="${1:-}"; [ $# -gt 0 ] && shift
case "$MODE" in
  typecheck|typecheck-app|build|expo-export) ;;
  exec) [ "${1:-}" = "--" ] && shift; [ $# -gt 0 ] || { say "exec ต้องมีคำสั่ง"; exit 2; } ;;
  qc) [ $# -gt 0 ] || { say "qc ต้องมีชื่อชุด"; exit 2; }
      names=(); for n in "$@"; do n="${n#scripts/}"; n="${n%.mts}"
        [ -f "$ROOT/scripts/$n.mts" ] || { say "ไม่พบ scripts/$n.mts"; exit 2; }
        names+=("$n")
        case "$n" in seed-*) : "${LOCK:=exclusive}"; case " ${PULL[*]:-} " in *expected*) ;; *) for f in "$ROOT"/scripts/*-expected.json; do PULL+=("scripts/${f##*/}"); done ;; esac ;; esac
        grep -qE 'expected\.json|QC\.expectedPath|resolveAccV2Scope|isAccV2SeedPresent' "$ROOT/scripts/$n.mts" && : "${LOCK:=exclusive}"
      done; : "${LOCK:=shared}"; set -- "${names[@]}" ;;
  *) say "โหมด: qc <ชุด> | typecheck | typecheck-app | build | expo-export | exec -- <คำสั่ง>"; exit 2 ;;
esac
for p in "${PULL[@]:-}"; do case "/$p/" in *"/../"*|//*/|*"/.env"*) [ -n "$p" ] && { say "--pull ต้องเป็น path ในทรี: $p"; exit 2; } ;; esac; done

W="$(basename "$ROOT")"; W="${W//[^A-Za-z0-9._-]/_}"
RT="$R/trees/$W"; UNIT="native-$W-$$-$(date +%s)"
LOGDIR="$R"; mkdir -p "$LOGDIR"
START=$SECONDS; DEADLINE=$((SECONDS + WAIT))
S() { ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=4 studio "$@" 8>&- 9>&-; }
q() { printf '%q ' "$@"; }
logline() { echo "$(date -u +%FT%TZ) $W $(git -C "$ROOT" rev-parse --short HEAD) $MODE $*" >> "$LOGDIR/studio-run.log"; }

# ── ทางถอย: VPS ผ่านคิวเดิม ──
run_vps() {
  trap - USR1; exec 8>&- 9>&-; unset STUDIO_SLOT_HELD
  if [ -n "$NOFB" ]; then say "ไม่ได้รัน ($1) · --no-fallback"; logline "norun reason=$1"; exit 75; fi
  say "ทาง = VPS ($1)"
  cd "$ROOT" || exit 2
  local iso=(bash scripts/iso.sh) gate=(bash scripts/with-gate-lock.sh) rc t=$SECONDS
  case "$MODE" in qc|exec) ;; *) export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=12288}" ISO_MEM="${ISO_MEM:-14000M}" ;; esac
  # ป้าย "ได้คิวแล้ว": flock หมดเวลาออก 1 เงียบ ๆ ซึ่งแยกไม่ออกจากคำสั่งล้มจริง
  local got; got="$(mktemp -u "$LOGDIR/.got-XXXXXX")"; local mark=(bash -c ': > "$0"; exec "$@"' "$got")
  case "$MODE" in
    typecheck) "${iso[@]}" "${gate[@]}" "${mark[@]}" pnpm typecheck "${ARGS[@]}" ;;
    typecheck-app) "${iso[@]}" "${gate[@]}" "${mark[@]}" bash -c 'cd apps/mobile && npx tsc --noEmit "$@"' tsc "${ARGS[@]}" ;;
    build) "${iso[@]}" env SHARK_TSC_PREBUILD_OK="${SHARK_TSC_PREBUILD_OK:-}" bash -c 'set -a; . "$1"; set +a; shift; exec "$@"' env "$SELF/studio-build.env" "${gate[@]}" "${mark[@]}" pnpm exec next build --webpack "${ARGS[@]}" ;;
    expo-export) [ ${#ARGS[@]} -gt 0 ] || ARGS=(--platform ios --platform android)
      "${iso[@]}" "${gate[@]}" "${mark[@]}" bash -c 'cd apps/mobile && npx expo export "$@"' export "${ARGS[@]}" ;;
    exec) "${iso[@]}" "${gate[@]}" "${mark[@]}" "${ARGS[@]}" ;;
    qc) say "ล็อกฐาน=$LOCK"; "${iso[@]}" env "${SETS[@]}" "${gate[@]}" "${mark[@]}" node "$SELF/qc-db-lock.mjs" "--$LOCK" --wait "$DBWAIT" -- bash "$SELF/studio-remote.sh" qcrun "${ARGS[@]}" ;;
  esac
  rc=$?
  if [ -e "$got" ]; then rm -f "$got"; else say "ยังไม่ได้รันคำสั่ง — รอคิว VPS เกินเวลา หรือเข้าคิวไม่ได้ (รหัส $rc)"; logline "path=vps norun rc=$rc s=$((SECONDS-t)) reason=$1"; exit 75; fi
  say "จบ · ทาง=VPS โหมด=$MODE รหัสออก=$rc เวลา=$((SECONDS-t))วิ (รวมคิว)"; logline "path=vps rc=$rc s=$((SECONDS-t)) reason=$1"
  exit $rc
}
ARGS=("$@")
[ -n "$FORCE_VPS" ] && run_vps "--vps"

# ── env ชุดย่อ (qc): เลือกตามรายชื่อที่อนุญาตเท่านั้น · ฐานต้องเป็น wo-native-qc ──
QC_ENV_ALLOW="DATABASE_URL DIRECT_URL APP_ENV"
qc_env() { # พิมพ์ไฟล์ env ชุดย่อออก stdout (ส่งเข้าท่อ ssh เท่านั้น ห้ามพิมพ์ลงจอ)
  (cd "$ROOT" && env -u DATABASE_URL -u DIRECT_URL -u APP_ENV node -e '
    process.loadEnvFile(".env.qc"); const [host, ...names] = process.argv.slice(1);
    for (const k of ["DATABASE_URL", "DIRECT_URL"]) { const h = new URL(process.env[k]).hostname; if (h.split(".")[0].replace(/-pooler$/, "") !== host) process.exit(3); }
    if (process.env.APP_ENV !== "development") process.exit(3);
    process.stdout.write(names.filter((k) => process.env[k] !== undefined).map((k) => k + "=" + JSON.stringify(process.env[k]) + "\n").join(""));
  ' "$QC_HOST_OK" $QC_ENV_ALLOW 2>/dev/null)
}
# ชุดที่พึ่งของซึ่งห้าม/ไม่มีบน studio: คีย์ที่เก็บไฟล์จริง · git · .env.example → รันบน VPS (วัด 24 ธ.ค.: qc-app-gateway ได้ 129/130 เพราะขาดคีย์ที่เก็บไฟล์)
if [ "$MODE" = qc ] && [ -z "$FORCE_STUDIO" ]; then for n in "${ARGS[@]}"; do
  grep -qE "SHARK_BUNNY_|storageEnabled|attachments\\.create|attachments/upload|[\"'\`]git[\"'\`]|execSync\([\"\`']git |\\.env\\.example" "$ROOT/scripts/$n.mts" && run_vps "$n พึ่งคีย์ที่เก็บไฟล์/git ที่ไม่มีบน studio"
done; fi
if [ "$MODE" = qc ]; then
  [ -f "$ROOT/.env.qc" ] || { say "ไม่มี .env.qc ใน worktree"; exit 2; }
  qc_env >/dev/null || run_vps ".env.qc ของ worktree นี้ไม่ได้ชี้ฐาน wo-native-qc — ส่งขึ้น studio ไม่ได้"
fi

# ── ช่อง: หนึ่งทรีทีละงาน + ตัวจำกัดร่วมของเครื่อง ──
exec 8>"$LOGDIR/.tree-$W.lock"
flock -w "$WAIT" 8 || run_vps "worktree นี้มีงานบน studio อยู่ รอเกิน ${WAIT} วิ"
[ -r "$SLOT" ] || run_vps "ไม่พบตัวจำกัดงาน $SLOT"
[ -e /root/trips-runs/STUDIO_PAUSED ] && run_vps "ผู้คุมพักการใช้ studio (STUDIO_PAUSED)"
S true 2>/dev/null || run_vps "studio ไม่ตอบใน 20 วิ"
unset STUDIO_SLOT_HELD
trap '[ -z "${STUDIO_SLOT_HELD:-}" ] && run_vps "รอช่อง studio เกิน $WAIT วิ"' USR1
left=$((DEADLINE - SECONDS)); [ "$left" -gt 0 ] || left=1
( exec 8>&- 9>&- >/dev/null 2>&1; trap 'kill $! 2>/dev/null; exit' TERM; sleep "$left" & wait $!; kill -USR1 $$ ) & timer=$!
# shellcheck disable=SC1090
. "$SLOT"
kill "$timer" 2>/dev/null; wait "$timer" 2>/dev/null; trap - USR1

# ── เครื่องว่างพอไหม (งานสตูดิโอมาก่อน) ──
case "$MODE" in typecheck) dm=14 ;; build) dm=14 ;; typecheck-app|exec) dm=8 ;; expo-export) dm=10 ;; qc) dm=6 ;; esac
: "${STUDIO_MEM:=${dm}G}"; [[ "$STUDIO_MEM" =~ ^[0-9]+G$ ]] && [ "${STUDIO_MEM%G}" -le 16 ] || { say "STUDIO_MEM ต้องเป็น 1G–16G"; exit 2; }
NEED_MB="${STUDIO_NEED_MB:-$(( (${STUDIO_MEM%G} + 8) * 1000 ))}"; MAXLOAD="${STUDIO_MAX_LOAD:-20}"
S "mkdir -p $(q "$RT/.native-run")" || run_vps "ssh ล้ม"
rsync -a -e 'ssh -o BatchMode=yes' "$SELF/studio-remote.sh" "studio:$RT/.native-run/remote.sh" 8>&- 9>&- || run_vps "ส่งไฟล์ไม่ได้"
while :; do
  read -r mem load disk < <(S "bash $(q "$RT/.native-run/remote.sh") guard") || run_vps "ssh ล้ม"
  [ "${disk:-0}" -ge 25 ] || run_vps "ดิสก์ studio เหลือ ${disk:-?} GB (< 25)"
  if [ "${mem:-0}" -ge "$NEED_MB" ] && awk -v l="$load" -v m="$MAXLOAD" 'BEGIN{exit !(l<m)}'; then break; fi
  [ "$SECONDS" -lt "$DEADLINE" ] || run_vps "studio ไม่ว่างพอ: MemAvailable=${mem}MB load=$load"
  sleep 20
done

# ── ส่งโค้ด: ไฟล์ของ commit + ที่ยังไม่ commit · ตัด env/กุญแจ/ไลบรารี ──
say "ทาง = studio (โหลด $load · หน่วยความจำว่าง ${mem}MB)"
TMP="$(mktemp -d)"; 
SSHPID=
cleanup() { [ -n "$SSHPID" ] && { kill "$SSHPID" 2>/dev/null; S "systemctl stop $UNIT.service" >/dev/null 2>&1; }; rm -rf "$TMP"; }
trap cleanup EXIT; trap 'say "ถูกยกเลิก — หยุดงานบน studio"; exit 130' INT; trap 'say "ถูกยกเลิก — หยุดงานบน studio"; exit 143' TERM HUP
cd "$ROOT" || exit 2
git ls-files -z -c -o --exclude-standard | sort -zu |
  grep -zvE '(^|/)(node_modules|\.next|\.native-run|\.git|\.expo)(/|$)|(^|/)\.env|\.(pem|p8|p12|key|jks|keystore|mobileprovision)$|(^|/)(credentials[^/]*|google-services\.json|GoogleService-Info\.plist|service-account[^/]*\.json)$' |
  while IFS= read -r -d '' f; do { [ -e "$f" ] || [ -L "$f" ]; } && printf '%s\0' "$f"; done > "$TMP/manifest"
cp "$SELF/studio-build.env" "$TMP/build.env"
t=$SECONDS
rsync -a -z --files-from="$TMP/manifest" --from0 -e 'ssh -o BatchMode=yes' "$ROOT/" "studio:$RT/" 8>&- 9>&- || run_vps "rsync ล้ม"
rsync -a -e 'ssh -o BatchMode=yes' "$TMP/manifest" "$TMP/build.env" "$SELF/qc-db-lock.mjs" "studio:$RT/.native-run/" 8>&- 9>&- || run_vps "rsync ล้ม"
# ลบไฟล์ที่ไม่อยู่ในรายการ (ไฟล์ที่ถูกลบ/ผลเก่า) — ทรีบน studio ต้องเท่ากับ worktree เป๊ะ
S "cd $(q "$RT") && find . \\( -name node_modules -o -path ./.next -o -path ./.native-run \\) -prune -o \\( -type f -o -type l \\) -printf '%P\\0' | LC_ALL=C sort -z > .native-run/have && LC_ALL=C sort -z .native-run/manifest | LC_ALL=C comm -z -23 .native-run/have - | xargs -0r rm -f --" || run_vps "ซิงก์ทรีไม่สำเร็จ"
say "ส่งโค้ดแล้ว $(tr -dc '\0' < "$TMP/manifest" | wc -c) ไฟล์ · $((SECONDS-t)) วิ"

# ── รัน ──
if [ "$MODE" = qc ]; then
  say "ล็อกฐาน=$LOCK"
  qc_env | S "umask 077; cat > $(q "$RT/.native-run/qc.env")" || run_vps "ส่ง env ชุดย่อไม่ได้"
  ARGS=("$LOCK" "$DBWAIT" "${#SETS[@]}" "${SETS[@]}" "${ARGS[@]}")
fi
S "$(q env "NODE_OPTIONS=${NODE_OPTIONS:-}" "SHARK_TSC_PREBUILD_OK=${SHARK_TSC_PREBUILD_OK:-}" "STUDIO_MEM=$STUDIO_MEM" bash "$RT/.native-run/remote.sh" launch "$UNIT" "$MODE" "${ARGS[@]}")" \
  < <(exec 8>&- 9>&- 2>/dev/null; while kill -0 $$ && echo .; do sleep 10; done) &
SSHPID=$!
wait "$SSHPID"; rc=$?; SSHPID=
sum="$(S "cat $(q "$RT/.native-run/summary")" 2>/dev/null | tr '\n' ' ')"
get() { sed -nE "s/.*(^| )$1=([^ ]*).*/\2/p" <<<"$sum"; }
real="$(get rc)"
if [ -z "$real" ]; then
  S "systemctl stop $UNIT.service" >/dev/null 2>&1
  if [ "$(get deps_failed)" = 1 ]; then [ "$MODE" = qc ] && ARGS=("${ARGS[@]:$((3 + ${#SETS[@]}))}"); run_vps "เตรียมไลบรารีบน studio ไม่ผ่าน"; fi
  why="การเชื่อมต่อขาดหรือ unit ถูกหยุดกลางทาง"; [ "$(get yielded)" = 1 ] && why="ถอยให้งานสตูดิโอ (หน่วยความจำเครื่องเหลือน้อย)"
  case "$MODE" in exec|qc) say "$why — ไม่รันซ้ำอัตโนมัติ เพราะคำสั่งอาจเริ่มเขียนข้อมูลแล้ว"; logline "path=studio aborted"; exit 75 ;; *) run_vps "$why" ;; esac
fi
for p in "${PULL[@]:-}"; do
  [ -n "$p" ] || continue
  rsync -aR -e 'ssh -o BatchMode=yes' --exclude '.env*' --exclude /.next/cache "studio:$RT/./$p" "$ROOT/" 8>&- 9>&- && say "ดึงกลับ: $p" || say "ดึงกลับไม่ได้: $p"
done
[ "$MODE" = build ] && S "rm -rf $(q "$RT/.next")"   # .next ใหญ่ (หลาย GB) — ต้องการใช้ต่อให้ดึงกลับด้วย --pull .next
[ "$(get oom_kill)" = 0 ] || say "⚠ มี process ถูกฆ่าเพราะชนเพดานหน่วยความจำ $STUDIO_MEM (ผลอาจล้มเพราะเหตุนี้)"
say "จบ · ทาง=studio โหมด=$MODE รหัสออก=$real · คำสั่ง=$(get cmd_s)วิ เตรียม=$(get deps_s)วิ รวม=$((SECONDS-START))วิ · หน่วยความจำสูงสุด=$(get peak_anon_mb)MB (รวมแคชไฟล์ $(get peak_cg_mb)MB) · โหลด $(get load0)→$(get load_max)"
logline "path=studio rc=$real total_s=$((SECONDS-START)) $sum"
exit "$real"
