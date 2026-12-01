import { PROFILE as FALLBACK } from '../data/works.js'
import SmartImage from './SmartImage.jsx'
import ToolMark from './ToolMark.jsx'
import { findFilmIndex } from '../lib/matchFilm.js'

export default function Profile({ profile, films = [], onOpenFilm }) {
  const PROFILE = profile ?? FALLBACK
  // 影片板块里有同名作品时，这条经历就能点进去 / Film 탭에 같은 작품이 있으면 클릭해서 열 수 있음
  const linkable = (title) => Boolean(onOpenFilm) && findFilmIndex(films, title) >= 0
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

        <div>
          <div className="block">
            <h4 className="block__head">Film Credits / 影片经历</h4>
            {PROFILE.credits.map((c) => (
              <div className="row" key={c.title}>
                {linkable(c.title) ? (
                  <button className="row__link" onClick={() => onOpenFilm(c.title)}>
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
        </div>

        {/* 软件图标需要横向铺开，所以这一块横跨两栏
            소프트웨어 아이콘은 가로로 펼쳐야 해서 이 블록만 두 단을 가로지름 */}
        {PROFILE.tools?.length > 0 && (
          <div className="block block--wide">
            <h4 className="block__head">Workflow &amp; Skills / 工作流与技能</h4>
            <ul className="tools">
              {PROFILE.tools.map((t) => (
                <li className="tool" key={t.id}>
                  <ToolMark id={t.id} logo={t.logo} alt={t.name} />
                  <div className="tool__text">
                    <span className="row__main">{t.name}</span>
                    <span className="row__sub">
                      {[t.cn, t.use].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
