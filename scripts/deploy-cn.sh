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
#
# 这个脚本不碰你的密钥，只调用你本机已经配置好的 ossutil。
# 이 스크립트는 비밀키를 다루지 않으며, 로컬에 이미 설정된 ossutil 만 호출한다.

set -euo pipefail

BUCKET="${1:-}"
if [ -z "$BUCKET" ]; then
  echo "用法 / 사용법: ./scripts/deploy-cn.sh oss://your-bucket-name"
  exit 1
fi

cd "$(dirname "$0")/.."

if ! command -v ossutil >/dev/null 2>&1; then
  echo "找不到 ossutil。先装它并运行 ossutil config 配置 AccessKey。"
  echo "ossutil 을 찾을 수 없습니다. 설치 후 ossutil config 로 AccessKey 를 설정하세요."
  echo "  https://help.aliyun.com/zh/oss/developer-reference/install-ossutil"
  exit 1
fi

echo "① 从后台导出最新内容 / 관리자에서 최신 콘텐츠 내보내기"
node scripts/export-content.mjs

echo
echo "② 构建国内版（不含 Supabase、不含 YouTube）/ 국내판 빌드 (Supabase·YouTube 제외)"
rm -rf dist
npx vite build --mode china

echo
echo "③ 上传 / 업로드"
# 带哈希文件名的静态资源可以长期缓存；HTML 必须每次都重新取，
# 否则改了内容用户还会看到旧页面。
# 해시가 붙은 정적 자산은 장기 캐시 가능; HTML 은 매번 새로 받아야
# 내용을 바꿔도 사용자가 이전 페이지를 보지 않는다.
ossutil cp -r -f --exclude "*.html" \
  --meta "Cache-Control:public, max-age=31536000, immutable" \
  dist/ "$BUCKET/"

ossutil cp -r -f --include "*.html" \
  --meta "Cache-Control:no-cache" \
  dist/ "$BUCKET/"

echo
echo "完成 / 완료"
echo "提醒 / 참고: 用 OSS 自带域名打开 HTML 会被强制下载，必须绑定自定义域名才能正常浏览。"
echo "           OSS 기본 도메인으로 HTML 을 열면 강제 다운로드되므로, 사용자 지정 도메인 연결이 필요합니다."
