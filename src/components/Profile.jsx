import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { PROFILE as FALLBACK } from '../data/works.js'
import SmartImage from './SmartImage.jsx'
import ToolMark from './ToolMark.jsx'
import { findFilmIndex } from '../lib/matchFilm.js'
import { youtubeThumb } from '../lib/youtube.js'

export default function Profile({ profile, films = [], onOpenFilm }) {
  const PROFILE = profile ?? FALLBACK
  // 影片板块里有同名作品时，这条经历就能点进去 / Film 탭에 같은 작품이 있으면 클릭해서 열 수 있음
  const linkable = (title) => Boolean(onOpenFilm) && findFilmIndex(films, title) >= 0

  // 鼠标划过影片经历时，左侧浮出那部片的海报
  // 필모에 마우스를 올리면 왼쪽에 해당 작품의 포스터가 떠오름
  // 海报贴着影片经历那一栏的左侧，所以用右栏本身当定位基准
  // 포스터를 필모 단의 왼쪽에 붙이므로 오른쪽 단 자체를 기준으로 삼음
  const anchorRef = useRef(null)
  const peekRef = useRef(null)
  const peekYRef = useRef(null)
  const [peek, setPeek] = useState(null)

  // 触屏没有悬停，强行显示只会挡住内容
  // 터치 기기에는 호버가 없어 강제로 띄우면 내용만 가림
  const canHover =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true

  const showPeek = useCallback((title, e) => {
    if (!canHover || !anchorRef.current) return
    const film = films[findFilmIndex(films, title)]
    const src = film?.image || youtubeThumb(film?.video)
    if (!src) return
    const row = e.currentTarget.getBoundingClientRect()
    const anchor = anchorRef.current.getBoundingClientRect()
    peekYRef.current = row.top + row.height / 2 - anchor.top
    setPeek({ src })
  }, [canHover, films])

  const hidePeek = useCallback(() => setPeek(null), [])

  /** 把海报收进容器范围，别探出上下边
   *  포스터를 컨테이너 범위 안으로 넣어 위아래로 벗어나지 않게 함 */
  const placePeek = useCallback(() => {
    const el = peekRef.current
    const anchor = anchorRef.current
    if (!el || !anchor || peekYRef.current == null) return
    const half = el.offsetHeight / 2
    const max = anchor.offsetHeight - half
    el.style.top = `${Math.min(Math.max(peekYRef.current, half), Math.max(half, max))}px`
  }, [])

  // 第一次划过某张海报时图片还没加载完，此时高度是 0，夹取会算错，
  // 所以图片加载完要再算一次（onLoad 里也调一次 placePeek）。
  // 처음 보는 포스터는 아직 로드 전이라 높이가 0 이고 보정이 틀어지므로,
  // 이미지가 로드된 뒤 한 번 더 계산한다(onLoad 에서도 placePeek 호출).
  useLayoutEffect(placePeek, [peek, placePeek])
  return (
    <section className="wrap profile" id="about">
      <header className="sechead">
        <div>
          <p className="eyebrow">04 — Profile / 简介</p>
          <h2 className="slab sechead__title">About</h2>
        </div>
        <p className="sechead__count">Director · Editor · Sound</p>
      </header>

      <div className="profile__intro">
        <figure className="profile__photo" style={{ margin: 0 }}>
          <SmartImage src={PROFILE.portrait} alt={`${PROFILE.name} portrait`} index="01" ratio="4 / 5" />
        </figure>

        <div>
          <p className="eyebrow">{PROFILE.role}</p>
          <h3 className="slab" style={{ fontSize: 'clamp(30px, 4.4vw, 62px)', margin: '8px 0 22px' }}>
            {PROFILE.name}
          </h3>
          <p className="profile__bio">{PROFILE.bio}</p>
          <p className="profile__bio profile__bio--en">{PROFILE.bioEn}</p>
        </div>
      </div>

      <div className="laurels">
        {PROFILE.laurels.map((src) => (
          <img className="laurels__img" src={src} alt="" key={src} loading="lazy" decoding="async" />
        ))}
      </div>

      <div className="cols">
        <div>
          <div className="block">
            <h4 className="block__head">Education / 教育背景</h4>
            {PROFILE.education.map((e) => (
              <div className="row" key={e.degree}>
                <div>
                  <div className="row__main">{e.degree}</div>
                  <div className="row__sub">{e.school}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="block">
            <h4 className="block__head">Work Experience / 工作经历</h4>
            {PROFILE.work.map((w) => (
              <div className="row" key={w.org}>
                <div>
                  <div className="row__main">{w.org}</div>
                  <div className="row__sub">{w.role}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="block">
            <h4 className="block__head">Awards / 获奖</h4>
            {PROFILE.awards.map((a, i) => (
              <div className="row" key={`${a.festival}-${a.prize}-${i}`}>
                <div>
                  <div className="row__main">{a.prize}</div>
                  <div className="row__sub">{a.festival}</div>
                </div>
                <span className={`row__tag ${a.status === 'Winner' ? 'row__tag--win' : ''}`}>{a.status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="cols__side" ref={anchorRef}>
          {peek && (
            <figure className="peek" ref={peekRef} aria-hidden="true">
              <span className="peek__frame">
                <img className="peek__img" src={peek.src} alt="" decoding="async" onLoad={placePeek} />
              </span>
            </figure>
          )}

          {/* 收起海报的范围就是这一块本身：鼠标离开影片经历的边框即消失，
              不用走到左边那两栏外面去
              포스터를 닫는 범위는 이 블록 자체: 필모 영역을 벗어나면 바로 사라지며
              왼쪽 단들 바깥까지 갈 필요가 없음 */}
          <div className="block" onMouseLeave={hidePeek} onBlur={hidePeek}>
            <h4 className="block__head">Film Credits / 影片经历</h4>
            {PROFILE.credits.map((c) => (
              <div
                className="row"
                key={c.title}
                onMouseEnter={(e) => (linkable(c.title) ? showPeek(c.title, e) : hidePeek())}
              >
                {linkable(c.title) ? (
                  <button
                    className="row__link"
                    onClick={() => onOpenFilm(c.title)}
                    onFocus={(e) => showPeek(c.title, e)}
                  >
                    <span className="row__main">{c.title} <span className="row__go" aria-hidden="true">→</span></span>
                    <span className="row__sub">{c.role}</span>
                  </button>
                ) : (
                  <div>
                    <div className="row__main">{c.title}</div>
                    <div className="row__sub">{c.role}</div>
                  </div>
                )}
                <span className="row__tag">{c.kind}</span>
              </div>
            ))}
          </div>

          {PROFILE.tools?.length > 0 && (
            <div className="block">
              <h4 className="block__head">Workflow &amp; Skills / 工作流与技能</h4>
              <ul className="tools">
                {PROFILE.tools.map((t) => (
                  <li className="tool" key={t.id}>
                    <ToolMark id={t.id} logo={t.logo} alt={t.name} />
                    <div className="tool__text">
                      <span className="row__main">{t.name}</span>
                      <span className="row__sub">
                        {[t.cn, t.use, t.useEn].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

        </div>

      </div>
    </section>
  )
}
