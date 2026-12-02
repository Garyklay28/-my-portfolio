#!/bin/bash
# 把国内版构建并上传到阿里云 OSS。
# 국내판을 빌드해 알리바바 클라우드 OSS 에 업로드한다.
#
# 前置条件 / 사전 조건:
#   1. 已安装 ossutil 并用 `ossutil config` 配好了你自己的 AccessKey
#      ossutil 설치 후 `ossutil config` 로 본인의 AccessKey 설정 완료
#   2. 已经建好 Bucket（地域：中国香港，读写权限：公共读）
#      Bucket 생성 완료 (리전: 홍콩, 권한: 공개 읽기)
#
# 用法 / 사용법:
#   ./scripts/deploy-cn.sh oss://你的bucket名
#   ./scripts/deploy-cn.sh oss://你的bucket名 --skip-export   # 跳过从后台拉内容
#
# 这个脚本不碰你的密钥，只调用你本机已经配置好的 ossutil。
# 이 스크립트는 비밀키를 다루지 않으며, 로컬에 이미 설정된 ossutil 만 호출한다.

set -euo pipefail

BUCKET="${1:-}"
SKIP_EXPORT="${2:-}"

if [ -z "$BUCKET" ]; then
  echo "用法 / 사용법: ./scripts/deploy-cn.sh oss://your-bucket-name [--skip-export]"
  exit 1
fi

case "$BUCKET" in
  oss://*) ;;
  *) echo "Bucket 要写成 oss:// 开头 / Bucket 은 oss:// 로 시작해야 함: $BUCKET"; exit 1 ;;
esac

cd "$(dirname "$0")/.."

if ! command -v ossutil >/dev/null 2>&1; then
  echo "找不到 ossutil。先装它并运行 ossutil config 配置 AccessKey。"
  echo "ossutil 을 찾을 수 없습니다. 설치 후 ossutil config 로 AccessKey 를 설정하세요."
  echo "  https://help.aliyun.com/zh/oss/developer-reference/install-ossutil"
  exit 1
fi

# ossutil 1.x 用 --meta "Cache-Control:…"，2.x 换成了 --cache-control "…"。
# 这里不去猜版本号，直接看 cp 自己支持哪个参数。
# ossutil 1.x 는 --meta "Cache-Control:…", 2.x 는 --cache-control "…" 를 쓴다.
# 버전 번호를 추측하지 않고 cp 가 실제로 지원하는 옵션을 확인한다.
HELP="$(ossutil cp --help 2>&1 || true)"

if printf '%s' "$HELP" | grep -q -- '--cache-control'; then
  GEN=2
  CACHE_LONG=(--cache-control "public, max-age=31536000, immutable")
  CACHE_NONE=(--cache-control "no-cache")
else
  GEN=1
  CACHE_LONG=(--meta "Cache-Control:public, max-age=31536000, immutable")
  CACHE_NONE=(--meta "Cache-Control:no-cache")
fi

# 没变的文件就不重复上传（视频和图片有 100MB 左右，每次全传太慢）。
# 변경되지 않은 파일은 재업로드하지 않는다(영상·이미지가 100MB 가량이라 매번 전송은 느리다).
UPDATE=()
if printf '%s' "$HELP" | grep -q -- '--update'; then UPDATE=(--update); fi

echo "ossutil 版本代 / 세대: ${GEN}.x"

if [ "$SKIP_EXPORT" = "--skip-export" ]; then
  echo "① 跳过内容导出，用当前 src/data/ 里的静态数据"
  echo "   콘텐츠 내보내기 생략, 현재 src/data/ 의 정적 데이터 사용"
else
  echo "① 从后台导出最新内容 / 관리자에서 최신 콘텐츠 내보내기"
  if ! node scripts/export-content.mjs; then
    echo
    echo "导出失败。要么修好 .env.local 里的 Supabase 配置，"
    echo "要么确认你就是想用现有的静态数据，加上 --skip-export 再跑一次。"
    echo "내보내기 실패. .env.local 의 Supabase 설정을 고치거나,"
    echo "기존 정적 데이터를 쓰려면 --skip-export 를 붙여 다시 실행하세요."
    exit 1
  fi
fi

echo
echo "② 构建国内版（不含 Supabase、不含 YouTube）/ 국내판 빌드 (Supabase·YouTube 제외)"
rm -rf dist
npx vite build --mode china

if [ ! -f dist/index.html ]; then
  echo "构建产物里没有 index.html / 빌드 산출물에 index.html 이 없음"
  exit 1
fi

echo
echo "③ 上传静态资源 / 정적 자산 업로드"
# 带哈希文件名的静态资源可以长期缓存。
# 해시가 붙은 정적 자산은 장기 캐시 가능.
# macOS 自带的 bash 是 3.2，set -u 下展开空数组会报 unbound variable，
# 所以用 ${arr[@]+"${arr[@]}"} 这种写法。
# macOS 기본 bash 3.2 는 set -u 에서 빈 배열 전개 시 unbound variable 오류가 나므로
# ${arr[@]+"${arr[@]}"} 형태를 사용한다.
ossutil cp -r -f ${UPDATE[@]+"${UPDATE[@]}"} "${CACHE_LONG[@]}" dist/ "$BUCKET/"

echo
echo "④ 重传 JS，指定 application/javascript / JS 재전송, application/javascript 지정"
# OSS 按扩展名给 .js 打的是 text/javascript，而它的自动 gzip 白名单里只有
# application/javascript，结果 JS 这个最大的文件反而一直没被压缩（246KB 而不是 80KB）。
# 这里单独再传一遍并指定 Content-Type，OSS 就会压了。
#
# OSS 는 .js 에 text/javascript 를 부여하는데 자동 gzip 화이트리스트에는
# application/javascript 만 있어 가장 큰 JS 가 압축되지 않는다(246KB vs 80KB).
# Content-Type 을 지정해 다시 올리면 압축된다.
while IFS= read -r f; do
  rel="${f#dist/}"
  ossutil cp -f --content-type "application/javascript" "${CACHE_LONG[@]}" \
    "$f" "$BUCKET/$rel" >/dev/null
  echo "   $rel"
done < <(find dist -type f -name '*.js')

echo
echo "⑤ 单独覆盖 index.html，让它永不缓存 / index.html 만 덮어써 캐시 비활성화"
# HTML 必须每次都重新取，否则改了内容用户还会看到旧页面。
# HTML 은 매번 새로 받아야 내용을 바꿔도 사용자가 이전 페이지를 보지 않는다.
ossutil cp -f "${CACHE_NONE[@]}" dist/index.html "$BUCKET/index.html"

echo
echo "完成 / 완료"
echo "提醒 / 참고: 用 OSS 自带域名打开 HTML 可能被强制下载，绑定自定义域名才稳。"
echo "           OSS 기본 도메인은 HTML 이 강제 다운로드될 수 있어 사용자 지정 도메인이 안정적입니다."
echo "注意 / 주의: 这个脚本只上传、不删除。dist 里删掉的旧文件仍留在 Bucket 上。"
echo "           이 스크립트는 업로드만 하며 삭제하지 않습니다. dist 에서 지운 파일은 Bucket 에 남습니다."
