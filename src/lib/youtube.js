/**
 * 识别 YouTube 链接并取出视频 ID。
 * YouTube 링크를 인식하고 영상 ID 추출.
 *
 * 支持这些写法 / 지원하는 형식:
 *   https://www.youtube.com/watch?v=ID
 *   https://youtu.be/ID
 *   https://www.youtube.com/embed/ID
 *   https://www.youtube.com/shorts/ID
 *   https://www.youtube.com/live/ID
 */
/** 国内版构建时置为 1：大陆访问不了 YouTube，与其渲染一个永远转圈的播放器，
 *  不如当作「没有视频」，让详情页退回显示海报。
 *  국내판 빌드에서 1 로 설정: 본토에서 YouTube 에 접근할 수 없으므로
 *  영영 로딩되지 않는 플레이어를 띄우는 대신 '영상 없음'으로 보고 포스터를 표시한다. */
export const YOUTUBE_BLOCKED = import.meta.env.VITE_BLOCK_YOUTUBE === '1'

export function youtubeId(url) {
  if (!url || typeof url !== 'string') return null
  const value = url.trim()
  if (!/youtube\.com|youtu\.be/i.test(value)) return null

  try {
    const u = new URL(value.startsWith('http') ? value : `https://${value}`)
    const host = u.hostname.replace(/^www\./, '')
    const id =
      host === 'youtu.be'
        ? u.pathname.slice(1)
        : u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop()
    return id && /^[\w-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

export const isYoutube = (url) => youtubeId(url) !== null

/** 播放地址。用 nocookie 域名，访客没点播放前不会被写入追踪 cookie
 *  재생 주소. nocookie 도메인을 사용해, 재생 전에는 추적 쿠키가 저장되지 않음 */
export const youtubeEmbed = (url, { autoplay = false } = {}) => {
  if (YOUTUBE_BLOCKED) return null
  const id = youtubeId(url)
  if (!id) return null
  const params = new URLSearchParams({ rel: '0', modestbranding: '1', playsinline: '1' })
  if (autoplay) params.set('autoplay', '1')
  return `https://www.youtube-nocookie.com/embed/${id}?${params}`
}

/** 封面图：作品没有自己的图片时，用 YouTube 的缩略图兜底
 *  썸네일: 작품에 이미지가 없을 때 YouTube 썸네일로 대체 */
export const youtubeThumb = (url) => {
  if (YOUTUBE_BLOCKED) return null
  const id = youtubeId(url)
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null
}

/** 这个地址在当前构建里能不能真的播放。
 *  国内版里 YouTube 链接既不能嵌入、也不能当成文件丢给 <video>，
 *  所以直接返回 null，让调用方退回显示海报。
 *  현재 빌드에서 실제로 재생 가능한 주소인지 판단한다.
 *  국내판에서 YouTube 링크는 임베드도, <video> 의 파일 소스도 될 수 없으므로
 *  null 을 반환해 호출 측이 포스터로 폴백하도록 한다. */
export const playableVideo = (url) => {
  if (!url) return null
  if (YOUTUBE_BLOCKED && isYoutube(url)) return null
  return url
}
