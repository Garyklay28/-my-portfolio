#!/usr/bin/env node
/**
 * 把 Supabase 后台的内容导出成静态数据文件。
 *
 * 为什么需要：国内版本不能依赖 supabase.co（大陆访问不稳定），所以构建国内版时
 * 不提供 Supabase 环境变量，代码会自动回退到 src/data/ 里的静态数据。
 * 这个脚本保证那份静态数据和你后台看到的内容一致。
 *
 * 顺带把远程图片（Supabase Storage、YouTube 缩略图）下载到 public/images/posters/，
 * 这样国内版连图片都不会向境外发请求。
 *
 * 用法：npm run export:content
 *
 * ──────────────────────────────────────────────────────────────
 * Supabase 관리자 콘텐츠를 정적 데이터 파일로 내보낸다.
 *
 * 이유: 국내판은 supabase.co 에 의존할 수 없으므로(본토 접근 불안정) 빌드 시
 * Supabase 환경변수를 주지 않으며, 코드가 자동으로 src/data/ 의 정적 데이터로 폴백한다.
 * 이 스크립트는 그 정적 데이터가 관리자 화면의 내용과 일치하도록 보장한다.
 *
 * 원격 이미지(Supabase Storage, YouTube 썸네일)도 public/images/posters/ 로 내려받아
 * 국내판이 이미지조차 해외로 요청하지 않도록 한다.
 *
 * 사용법: npm run export:content
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const POSTERS = join(ROOT, 'public/images/posters')
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

// ---------- 环境变量 / 환경변수 ----------
function readEnv() {
  for (const name of ['.env.local', '.env']) {
    const p = join(ROOT, name)
    if (!existsSync(p)) continue
    const env = {}
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
    if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) return env
  }
  throw new Error('找不到 .env.local 里的 Supabase 配置 / .env.local 에서 Supabase 설정을 찾을 수 없음')
}

const env = readEnv()
const api = (path) =>
  fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      apikey: env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`,
      Accept: 'application/json',
    },
  })

// ---------- 资源本地化 / 자산 로컬화 ----------
const slugify = (s) =>
  String(s).toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'asset'

const youtubeId = (url) => (String(url).match(/(?:v=|be\/|embed\/)([A-Za-z0-9_-]{11})/) || [])[1]

/** 已经有同名文件就直接用，不重复下载 / 같은 이름의 파일이 있으면 재사용 */
function existingFor(slug) {
  if (!existsSync(POSTERS)) return null
  const hit = readdirSync(POSTERS).find((f) => f.replace(/\.[^.]+$/, '') === slug)
  return hit ? `/images/posters/${hit}` : null
}

/** 国内版用本地 MP4 顶掉境外视频。键是影片标题，值是 public/videos/ 下的文件名（不含后缀）。
 *
 *  只影响国内版：国际版在运行时直接读 Supabase，根本不读这个生成出来的文件。
 *  所以这里换地址不会动到 Vercel 上那个站，也不用改数据库。
 *
 *  국내판만 해외 영상을 로컬 MP4 로 대체한다. 키는 작품 제목, 값은 public/videos/ 의 파일명(확장자 제외).
 *  국제판은 런타임에 Supabase 를 직접 읽으므로 이 파일을 보지 않아 영향이 없다. */
const LOCAL_VIDEO = {
  'The Little Postman with a Gun': 'postman',
  'Digestion': 'digestion',
  'Time Price': 'time-price',
  'Hutong': 'hutong',
  'The Eggplant Grower': 'eggplant',
  'Echo': 'echo',
  'WHO I AM': 'who-i-am',
  'Frst Step': 'frst-step',
  'Shadow in the Stairwell': 'stairwell',
  'I Have No Time': 'i-have-no-time',
  'Lost Memory': 'lost-memory',
}

/** 本地有转好的片子就用本地的 / 로컬 변환본이 있으면 그것을 사용 */
function localVideoFor(title) {
  const name = LOCAL_VIDEO[title]
  if (!name) return null
  const rel = `/videos/${name}.mp4`
  return existsSync(join(ROOT, 'public', 'videos', `${name}.mp4`)) ? rel : null
}

const notes = { downloaded: [], reused: [], remoteVideo: [], missing: [], localVideo: [] }

async function download(url, slug) {
  const m = url.match(/\.(png|jpe?g|webp|gif|avif)(\?|$)/i)
  const ext = (m ? m[1] : 'jpg').toLowerCase()
  const name = `${slug}.${ext === 'jpeg' ? 'jpg' : ext}`
  mkdirSync(POSTERS, { recursive: true })
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) return null
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length < 2000) return null
  writeFileSync(join(POSTERS, name), buf)
  notes.downloaded.push(`${name}  ←  ${url.slice(0, 64)}`)
  return `/images/posters/${name}`
}

/** 远程图片换成本地路径；图片为空时退而取 YouTube 缩略图
 *  원격 이미지를 로컬 경로로 교체; 이미지가 없으면 YouTube 썸네일로 대체 */
async function localiseImage(imageUrl, videoUrl, title) {
  if (imageUrl && imageUrl.startsWith('/')) return imageUrl
  const slug = slugify(title)
  const reuse = existingFor(slug)
  if (reuse) { notes.reused.push(`${reuse}  (${title})`); return reuse }

  if (imageUrl && /^https?:/.test(imageUrl)) {
    const local = await download(imageUrl, slug)
    if (local) return local
  }
  const id = videoUrl && youtubeId(videoUrl)
  if (id) {
    for (const q of ['maxresdefault', 'sddefault', 'hqdefault']) {
      const local = await download(`https://i.ytimg.com/vi/${id}/${q}.jpg`, slug)
      if (local) return local
    }
  }
  notes.missing.push(title)
  return imageUrl || ''
}

// ---------- 拉取内容 / 콘텐츠 수신 ----------
const worksRes = await api('portfolio_works?select=*&kind=eq.film&order=sort_order')
if (!worksRes.ok) throw new Error(`读取作品失败 / 작품 읽기 실패: ${worksRes.status}`)
const workRows = await worksRes.json()

const profRes = await api('portfolio_profile?select=*&id=eq.1')
const profRow = profRes.ok ? (await profRes.json())[0] : null

const asgRes = await api('portfolio_assignments?select=*&order=sort_order')
const asgRows = asgRes.ok ? await asgRes.json() : null

// ---------- 转换 / 변환 ----------
const films = []
for (const r of workRows) {
  const image = await localiseImage(r.image_url, r.video_url, r.title)

  // 本地有片子就用本地的，没有才退回数据库里那个地址
  // 로컬 영상이 있으면 사용하고, 없을 때만 DB 주소로 폴백
  const local = localVideoFor(r.title)
  const video = local || r.video_url || ''
  if (local) {
    notes.localVideo.push(`${r.title}  →  ${local}`)
  } else if (video && /^https?:/.test(video)) {
    notes.remoteVideo.push(`${r.title}  →  ${video}`)
  }
  films.push({
    id: r.id,
    title: r.title,
    titleCn: r.title_cn || '',
    meta: r.meta || '',
    role: r.role || '',
    image,
    ratio: r.ratio || '16 / 9',
    ...(video ? { video } : {}),
    body: r.body || '',
    bodyEn: r.body_en || '',
  })
}

let profile = null
if (profRow) {
  const portrait = profRow.portrait && /^https?:/.test(profRow.portrait)
    ? (await localiseImage(profRow.portrait, null, 'portrait')) : profRow.portrait
  profile = {
    name: profRow.name, nameCn: profRow.name_cn, role: profRow.role,
    tagline: profRow.tagline, quote: profRow.quote,
    portrait, disciplines: profRow.disciplines ?? [],
    bio: profRow.bio, bioEn: profRow.bio_en,
    laurels: profRow.laurels ?? [], contact: profRow.contact ?? [],
    education: profRow.education ?? [], credits: profRow.credits ?? [],
    work: profRow.work ?? [], awards: profRow.awards ?? [],
  }
}

// ---------- 写文件 / 파일 쓰기 ----------
const j = (v) => JSON.stringify(v, null, 2).replace(/\n/g, '\n')

const header = `// ⚠️ 这个文件由 scripts/export-content.mjs 自动生成，请不要手改。
//    改内容请到网站的 Manage 后台，然后重新运行 npm run export:content。
//    手写的软件清单在 src/data/tools.js，不会被这个脚本覆盖。
//
// ⚠️ 이 파일은 scripts/export-content.mjs 가 자동 생성한다. 직접 수정하지 말 것.
//    내용 변경은 사이트의 Manage 에서 하고 npm run export:content 를 다시 실행한다.
//    손으로 작성한 소프트웨어 목록은 src/data/tools.js 에 있으며 덮어쓰이지 않는다.
//
// 生成时间 / 생성 시각: ${new Date().toISOString()}

import { TOOLS } from './tools.js'

`

const body =
  `export const PROFILE = ${j({ ...profile, tools: '@@TOOLS@@' })}\n\n`.replace('"@@TOOLS@@"', 'TOOLS') +
  `export const TABS = [
  { id: 'profile', label: 'Profile', sub: '简介' },
  { id: 'film', label: 'Film', sub: '影片' },
  { id: 'assignments', label: 'Projects', sub: '项目' },
]

` +
  `export const FILMS = ${j(films)}\n\n` +
  `// 图片板块已经删除，这里保留一个空数组只是因为 src/lib/content.js 还 import 它。
// 이미지 섹션은 삭제되었고, src/lib/content.js 가 아직 import 하고 있어 빈 배열만 유지한다.
export const IMAGE_GROUPS = []
`

if (!profile) {
  console.error('⚠️  读不到简介，保留原有 works.js / 프로필을 읽지 못해 기존 works.js 유지')
} else {
  writeFileSync(join(ROOT, 'src/data/works.js'), header + body)
}

if (asgRows?.length) {
  const asg = asgRows.map((r) => ({
    id: r.id, week: r.week || '', date: r.date || '',
    title: r.title, titleCn: r.title_cn || '',
    body: r.body || '', bodyCn: r.body_cn || '',
    video: r.video?.src ? r.video : null,
    image: r.image?.src ? r.image : null,
    files: Array.isArray(r.files) ? r.files.filter((f) => f?.href) : [],
  }))
  writeFileSync(
    join(ROOT, 'src/data/assignments.js'),
    header.replace('tools.js', 'tools.js').replace("import { TOOLS } from './tools.js'\n\n", '') +
      `export const ASSIGNMENTS = ${j(asg)}\n`,
  )
}

// ---------- 报告 / 리포트 ----------
const line = '─'.repeat(64)
console.log(line)
console.log(`影片 / 영화: ${films.length}`)
console.log(`简介 / 프로필: ${profile ? '已更新 / 갱신됨' : '读取失败 / 실패'}`)
console.log(`项目 / 프로젝트: ${asgRows?.length ? `${asgRows.length} 条 / 건` : '表不存在，保留原有 / 테이블 없음, 기존 유지'}`)
if (notes.downloaded.length) {
  console.log(`\n新下载的图片 / 새로 받은 이미지 (${notes.downloaded.length}):`)
  notes.downloaded.forEach((s) => console.log('  ' + s))
}
if (notes.reused.length) console.log(`\n复用已有图片 / 기존 이미지 재사용: ${notes.reused.length}`)
if (notes.localVideo.length) {
  console.log(`\n用本地视频 / 로컬 영상 사용 (${notes.localVideo.length}):`)
  notes.localVideo.forEach((s) => console.log('  ' + s))
}
if (notes.missing.length) {
  console.log(`\n⚠️  没有海报 / 포스터 없음:`)
  notes.missing.forEach((s) => console.log('  ' + s))
}
if (notes.remoteVideo.length) {
  console.log(`\n⚠️  这些视频仍在境外，国内版打不开 / 아래 영상은 해외에 있어 국내판에서 열리지 않음:`)
  notes.remoteVideo.forEach((s) => console.log('  ' + s))
  console.log('   → 把 MP4 传到阿里云 OSS，在 Manage 里把视频地址换成 OSS 链接，再跑一次本脚本')
  console.log('   → MP4 를 알리바바 OSS 에 올리고 Manage 에서 영상 주소를 OSS 링크로 바꾼 뒤 이 스크립트를 다시 실행')
}
console.log(line)
