#!/bin/bash
# 把成片转成网页能流畅播放的版本，放进 public/videos/。
# 마스터 영상을 웹 재생용으로 변환해 public/videos/ 에 저장한다.
#
# 原始文件只读不写。已经是网页码率的片子不重新编码，只把 moov 挪到文件头。
# 원본은 읽기 전용. 이미 웹 비트레이트인 영상은 재인코딩하지 않고 moov 만 앞으로 옮긴다.
#
# 用法 / 사용법:
#   ./scripts/prepare-videos.sh "/Volumes/新加卷/作品集网站国内原片"
#
# 已经转好的会跳过，可以中断后重跑。
# 변환 완료된 파일은 건너뛰므로 중단 후 재실행 가능.

set -uo pipefail

SRC="${1:-}"
[ -z "$SRC" ] && { echo "用法 / 사용법: $0 <成片文件夹 / 마스터 폴더>"; exit 1; }
[ -d "$SRC" ] || { echo "找不到文件夹 / 폴더 없음: $SRC"; exit 1; }

cd "$(dirname "$0")/.."
OUT="public/videos"
mkdir -p "$OUT"

command -v ffmpeg  >/dev/null || { echo "没装 ffmpeg / ffmpeg 미설치"; exit 1; }
command -v ffprobe >/dev/null || { echo "没装 ffprobe / ffprobe 미설치"; exit 1; }

# ── 能不能原样拿来用 ────────────────────────────────────────────
# 同时满足才行：H.264、yuv420p（浏览器只认这个）、不超过 1080p、码率已经够低。
# 다음을 모두 만족해야 함: H.264, yuv420p(브라우저 필수), 1080p 이하, 낮은 비트레이트.
can_copy() {
  local f="$1"
  local info
  info="$(ffprobe -v error -select_streams v:0 \
    -show_entries stream=codec_name,pix_fmt,height \
    -show_entries format=bit_rate -of default=nw=1 "$f" 2>/dev/null)"
  python3 - "$info" <<'PY'
import sys, re
d = dict(re.findall(r'^(\w+)=(.*)$', sys.argv[1], re.M))
try:
    ok = (d.get('codec_name') == 'h264'
          and d.get('pix_fmt') == 'yuv420p'
          and int(d.get('height') or 0) <= 1080
          and int(d.get('bit_rate') or 0) <= 3_000_000)
except ValueError:
    ok = False
sys.exit(0 if ok else 1)
PY
}

moov_at_front() {
  python3 - "$1" <<'PY'
import sys
with open(sys.argv[1], 'rb') as fh:
    head = fh.read(400_000)
m, x = head.find(b'moov'), head.find(b'mdat')
sys.exit(0 if (m >= 0 and (x < 0 or m < x)) else 1)
PY
}

done_n=0; skip_n=0; fail_n=0

process() {
  local target="$1" src_name="$2"
  local src="$SRC/$src_name"
  local dst="$OUT/$target.mp4"

  if [ ! -f "$src" ]; then
    printf '  %-16s 源文件不在 / 원본 없음: %s\n' "$target" "$src_name"
    return
  fi
  if [ -f "$dst" ] && [ "$dst" -nt "$src" ]; then
    printf '  %-16s 已经转好，跳过 / 완료됨, 건너뜀 (%sM)\n' "$target" "$(du -m "$dst" | cut -f1)"
    skip_n=$((skip_n+1)); return
  fi

  local t0 mode
  t0=$(date +%s)

  if can_copy "$src"; then
    mode="原样保留 / 원본 유지"
    # 已经是网页码率，只重排 moov，一帧都不重新编码
    ffmpeg -v error -y -i "$src" -c copy -movflags +faststart "$dst.tmp.mp4" </dev/null
  else
    mode="转 1080p / 1080p 변환"
    # scale: 最长边压到 1920x1080 以内，保持比例，宽高取偶数（H.264 要求）
    ffmpeg -v error -y -i "$src" \
      -vf "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2" \
      -c:v libx264 -profile:v high -pix_fmt yuv420p \
      -preset medium -crf 21 -maxrate 4M -bufsize 8M \
      -c:a aac -b:a 128k -ac 2 \
      -movflags +faststart "$dst.tmp.mp4" </dev/null
  fi

  if [ ! -s "$dst.tmp.mp4" ]; then
    rm -f "$dst.tmp.mp4"
    printf '  %-16s ❌ 失败 / 실패\n' "$target"
    fail_n=$((fail_n+1)); return
  fi
  if ! moov_at_front "$dst.tmp.mp4"; then
    rm -f "$dst.tmp.mp4"
    printf '  %-16s ❌ moov 不在文件头，弃用 / moov 위치 오류, 폐기\n' "$target"
    fail_n=$((fail_n+1)); return
  fi

  mv "$dst.tmp.mp4" "$dst"
  printf '  %-16s ✅ %-22s %5sM → %5sM   用时 %ds\n' \
    "$target" "$mode" "$(du -m "$src" | cut -f1)" "$(du -m "$dst" | cut -f1)" "$(( $(date +%s) - t0 ))"
  done_n=$((done_n+1))
}

echo "源 / 원본: $SRC"
echo "────────────────────────────────────────────────────────────────────────"

process postman        "The little Postman with a Gun.mp4"
process digestion      "消化 소화 probiotics_11분37초.mp4"
process time-price     "timeprice最终成片H.264 4k 23.976.mov"
process hutong         "胡同A part of Beijing_18m30s.mp4"
process eggplant       "种茄子的人.mp4"
process echo           "回声成片 剪辑自留版.mp4"
process frst-step      "First step.mov"
process stairwell      "阶梯间之影.mp4"
process i-have-no-time "时间满格 I have no time.mp4"
process lost-memory    "消失的记忆.mp4"

echo "────────────────────────────────────────────────────────────────────────"
printf '转好 %d  跳过 %d  失败 %d\n' "$done_n" "$skip_n" "$fail_n"
echo "输出目录 / 출력: $OUT  （合计 $(du -sh "$OUT" 2>/dev/null | cut -f1)）"
[ "$fail_n" -gt 0 ] && exit 1 || exit 0
