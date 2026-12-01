import { useCallback, useEffect, useState } from 'react'
import SmartImage from './SmartImage.jsx'
import { youtubeEmbed, playableVideo } from '../lib/youtube.js'

/** 作品详情：左图 + 右说明 两栏（手机端上下堆叠） */
/** 关闭时先播完滑出动画再真正卸载 / 닫을 때 슬라이드 아웃을 먼저 재생한 뒤 실제로 언마운트 */
const CLOSE_MS = 320

/** 系统开了「减少动态效果」时不播动画，所以也不该空等那段时间
 *  시스템에서 '동작 줄이기'를 켜면 애니메이션이 없으므로 그 시간을 기다리지 않음 */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

export default function WorkDetail({ works, index, onClose, onStep }) {
  const [closing, setClosing] = useState(false)

  const requestClose = useCallback(() => {
    if (prefersReducedMotion()) {
      onClose()
      return
    }
    setClosing((already) => {
      if (already) return already
      window.setTimeout(onClose, CLOSE_MS)
      return true
    })
  }, [onClose])

  const work = works[index]
  const num = String(index + 1).padStart(2, '0')
  // 视频字段可以是上传的文件，也可以是 YouTube 链接 / 영상 필드는 업로드 파일 또는 YouTube 링크
  const embed = youtubeEmbed(work?.video)
  // 国内版里 YouTube 链接播不了，这里会是 null，详情页就只显示海报
  // 국내판에서 YouTube 링크는 재생 불가이므로 null 이 되어 상세에는 포스터만 표시된다
  const videoSrc = playableVideo(work?.video)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') requestClose()
      if (e.key === 'ArrowRight') onStep(1)
      if (e.key === 'ArrowLeft') onStep(-1)
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [requestClose, onStep])

  if (!work) return null

  return (
    <div className={`detail${closing ? ' is-closing' : ''}`} role="dialog" aria-modal="true" aria-label={work.title}>
      <div className="detail__bar">
        <div className="wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <button className="detail__close" onClick={requestClose}>← Close</button>
          <div className="detail__nav">
            <button onClick={() => onStep(-1)} disabled={index === 0}>Prev</button>
            <button onClick={() => onStep(1)} disabled={index === works.length - 1}>Next</button>
          </div>
        </div>
      </div>

      <div className="wrap">
        <div className="detail__grid">
          <div className="detail__media">
            {embed ? (
              <iframe
                className="detail__video"
                src={embed}
                title={work.title}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            ) : videoSrc ? (
              <video
                className="detail__video"
                controls
                preload="metadata"
                poster={work.image}
                playsInline
                key={videoSrc}
              >
                <source src={videoSrc} type="video/mp4" />
                你的浏览器无法播放这段预告片。
              </video>
            ) : (
              <SmartImage src={work.image} alt={work.title} index={num} ratio={work.ratio} className="" />
            )}
          </div>

          <div className="detail__body">
            <div className="detail__index" aria-hidden="true">{num}</div>
            <h2 className="slab detail__title">{work.title}</h2>
            <p className="detail__titlecn">{work.titleCn}</p>

            <dl className="detail__facts">
              <div className="detail__fact"><dt>Category</dt><dd>{work.meta}</dd></div>
              {work.role && <div className="detail__fact"><dt>Role</dt><dd>{work.role}</dd></div>}
            </dl>

            <p className="detail__text">{work.body}</p>
            <p className="detail__text">{work.bodyEn}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
