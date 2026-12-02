import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PROFILE, TABS, FILMS } from './data/works.js'
import { loadContent } from './lib/content.js'
import { useSwipeTabs } from './lib/useSwipeTabs.js'
import { useReveal } from './lib/useReveal.js'
import { findFilmIndex } from './lib/matchFilm.js'
import FilmSection from './components/FilmSection.jsx'
import AssignmentSection from './components/AssignmentSection.jsx'
import Profile from './components/Profile.jsx'
import WorkDetail from './components/WorkDetail.jsx'
import AuthModal from './components/AuthModal.jsx'
// 管理面板只有登录后才用得到，按需加载，访客不用下载这部分代码
// 관리 패널은 로그인 후에만 필요하므로 지연 로딩, 방문자는 이 코드를 받지 않음
const AdminPanel = lazy(() => import('./components/AdminPanel.jsx'))
import { supabase, isAuthConfigured } from './lib/supabase.js'

export default function App() {
  const [tab, setTab] = useState('profile')
  const [authOpen, setAuthOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [user, setUser] = useState(null)
  // 内容：先用代码里的示例数据渲染，再尝试从 Supabase 覆盖
  // 콘텐츠: 먼저 샘플 데이터로 렌더링 후 Supabase 에서 덮어쓰기 시도
  const [content, setContent] = useState({ source: 'static', films: FILMS, profile: PROFILE })
  const profile = content.profile ?? PROFILE

  const refreshContent = useCallback(() => {
    loadContent().then(setContent)
  }, [])

  useEffect(() => { refreshContent() }, [refreshContent])

  // 监听登录状态。未配置 Supabase 时直接跳过，不影响站点其余部分。
  // 로그인 상태 감시. Supabase 미설정 시 건너뛰며 사이트 나머지에는 영향 없음.
  useEffect(() => {
    if (!isAuthConfigured) return
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (active) setUser(data.session?.user ?? null)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null)
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const signOut = useCallback(async () => {
    if (isAuthConfigured) await supabase.auth.signOut()
  }, [])

  // 详情：{ list, index } —— list 让图片页每个项目各自独立翻页
  const [detail, setDetail] = useState(null)

  // 记住点开详情时在哪个标签页、滚动到哪里，关掉后原样回去
  // 상세를 열 때의 탭과 스크롤 위치를 기억해, 닫으면 그대로 돌아감
  const detailRef = useRef(null)
  const pushedRef = useRef(false)     // 是否往浏览器历史压过记录 / 히스토리에 기록을 넣었는지
  const skipRestoreRef = useRef(false) // 用户自己切了标签页时就别再跳回去 / 사용자가 직접 탭을 바꾼 경우 복귀하지 않음
  const pendingScrollRef = useRef(null)

  useEffect(() => { detailRef.current = detail }, [detail])

  const openDetail = useCallback((list, index, origin) => {
    setDetail({ list, index, origin: origin ?? { tab, scrollY: window.scrollY } })
    // 压一条历史记录：手机和浏览器的「返回」就会先关掉详情，而不是直接离开网站
    // 히스토리를 하나 쌓아, 휴대폰·브라우저의 "뒤로"가 사이트를 떠나지 않고 상세만 닫도록
    window.history.pushState({ pfDetail: true }, '')
    pushedRef.current = true
  }, [tab])

  const applyClose = useCallback((restore) => {
    const d = detailRef.current
    setDetail(null)
    if (restore && d?.origin) {
      setTab(d.origin.tab)
      pendingScrollRef.current = d.origin.scrollY
    }
  }, [])

  /** 关闭详情并回到点开之前的位置 / 상세를 닫고 열기 전 위치로 복귀 */
  const closeDetail = useCallback(() => {
    if (pushedRef.current) window.history.back() // 真正的关闭在 popstate 里做 / 실제 닫기는 popstate 에서
    else applyClose(true)
  }, [applyClose])

  /** 用户主动切标签页时关掉详情，但不跳回原处 / 사용자가 탭을 바꿀 때는 닫되 복귀하지 않음 */
  const dismissDetail = useCallback(() => {
    if (!detailRef.current) return
    if (pushedRef.current) {
      skipRestoreRef.current = true
      window.history.back()
    } else {
      setDetail(null)
    }
  }, [])

  useEffect(() => {
    const onPop = () => {
      pushedRef.current = false
      applyClose(!skipRestoreRef.current)
      skipRestoreRef.current = false
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [applyClose])

  // 详情关掉之后，滚回点开时的位置。
  // 用 useLayoutEffect 在这一帧画出来之前就滚到位，否则会先闪一下旧位置再跳过去。
  // 상세를 닫은 뒤 열 때의 스크롤 위치로 복귀.
  // 그려지기 전에 이동해야 하므로 useLayoutEffect 사용 (useEffect 면 한 프레임 튄다).
  useLayoutEffect(() => {
    if (detail || pendingScrollRef.current == null) return
    const y = pendingScrollRef.current
    pendingScrollRef.current = null
    window.scrollTo({ top: y, behavior: 'instant' })
  }, [detail, tab])

  // ---------- 手机左右滑动切换 / 모바일 스와이프 전환 ----------
  const mainRef = useRef(null)
  const panelRef = useRef(null)
  const TAB_IDS = TABS.map((t) => t.id)
  const tabIndex = TAB_IDS.indexOf(tab)

  // 滑动切换时不回到页面最顶端，而是停在内容区开头，避免每次都要重新往下滑
  // 스와이프 전환 시 페이지 맨 위가 아니라 콘텐츠 시작 지점에 머물러, 매번 다시 내릴 필요 없음
  const swipeTo = useCallback((id) => {
    setTab(id)
    dismissDetail()
    const panel = panelRef.current
    if (!panel) return
    const navH = document.querySelector('.nav')?.offsetHeight ?? 0
    const top = panel.getBoundingClientRect().top + window.scrollY - navH
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'instant' })
  }, [dismissDetail])

  useSwipeTabs(mainRef, panelRef, {
    canPrev: () => tabIndex > 0,
    canNext: () => tabIndex < TAB_IDS.length - 1,
    onPrev: () => swipeTo(TAB_IDS[tabIndex - 1]),
    onNext: () => swipeTo(TAB_IDS[tabIndex + 1]),
  })

  // 滚动到哪里，哪里的内容才柔和浮现 / 스크롤이 닿는 곳의 콘텐츠가 부드럽게 떠오름
  useReveal([tab, content])

  const goTab = useCallback((id) => {
    setTab(id)
    dismissDetail()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [dismissDetail])


  // 简介里的影片经历 → 切到影片板块并打开对应作品
  // 프로필의 필모 → Film 탭으로 전환 후 해당 작품 열기
  const openFilmFromCredit = useCallback((creditTitle) => {
    const films = content.films ?? []
    const index = findFilmIndex(films, creditTitle)
    if (index < 0) return
    const origin = { tab: 'profile', scrollY: window.scrollY }
    setTab('film')
    openDetail(films, index, origin)
  }, [content.films, openDetail])

  const step = useCallback(
    (delta) =>
      setDetail((d) =>
        d ? { ...d, index: Math.min(Math.max(d.index + delta, 0), d.list.length - 1) } : d,
      ),
    [],
  )

  return (
    <>
      <div className="grain" aria-hidden="true" />

      {/* ---------- NAV ---------- */}
      <header className="nav">
        <div className="wrap nav__bar">
          <button className="nav__name" onClick={() => goTab('profile')}>
            {profile.name}
            <span className="nav__suffix"> <b>/</b> Filmmaker</span>
          </button>
          <nav className="nav__links">
            <button className="nav__link" onClick={() => goTab('film')}>Works</button>
            <button className="nav__link" onClick={() => goTab('profile')}>About</button>
            <a className="nav__link" href="#contact">Contact</a>

            {user ? (
              <span className="nav__auth">
                <button className="nav__manage" onClick={() => setAdminOpen(true)}>Manage</button>
                <span className="nav__user" title={user.email}>{user.email}</span>
                <button className="nav__signout" onClick={signOut}>Sign Out</button>
              </span>
            ) : (
              <button className="nav__signin" onClick={() => setAuthOpen(true)}>Sign In</button>
            )}
          </nav>
        </div>
        <div className="wrap">
          <div className="tabs" role="tablist" aria-label="作品分类">
            {TABS.map((t) => (
              <button
                key={t.id}
                className="tab"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => goTab(t.id)}
              >
                {t.label}
                <small>{t.sub}</small>
              </button>
            ))}
          </div>
        </div>
      </header>

      <main id="top" ref={mainRef} className="swipe-area">
        {/* ---------- HERO ---------- */}
        <section className="wrap hero">
          <div className="hero__grid">
            <div>
              <p className="eyebrow">{profile.role} · Seoul / Beijing</p>
              <h1 className="slab hero__name">{profile.name}</h1>
              <p className="hero__tagline">
                Behind <em>The</em> Image
              </p>
            </div>

            <aside className="hero__aside">
              <blockquote className="quote">{profile.quote}</blockquote>
              <div className="hero__roles">
                {profile.disciplines.map((d) => (
                  <div className="hero__roleitem" key={d.en}>
                    <strong>{d.en}</strong>
                    <small>{d.cn}</small>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </section>

        {/* ---------- TAB PANELS（手机可左右滑动切换 / 모바일 스와이프 가능）---------- */}
        <div ref={panelRef} className="swipe-panel">
          {/* key 换了就重播一次滑入动画 / key 가 바뀌면 슬라이드 인 애니메이션을 다시 재생 */}
          <div className="tabfade" key={tab}>
            {tab === 'profile' && <Profile profile={profile} films={content.films} onOpenFilm={openFilmFromCredit} />}
            {tab === 'film' && <FilmSection films={content.films} onOpen={(i) => openDetail(content.films, i)} />}
            {tab === 'assignments' && <AssignmentSection assignments={content.assignments} />}
          </div>
        </div>
      </main>

      {/* ---------- CONTACT ---------- */}
      <footer className="contact" id="contact">
        <div className="wrap contact__inner">
          <p className="eyebrow" style={{ color: 'var(--yellow)' }}>Get in touch / 联系方式</p>
          <h2 className="slab contact__title">Contact</h2>
          <dl className="contact__list">
            {profile.contact.map((c) => (
              <div className="contact__item" key={c.label}>
                <dt>{c.label}</dt>
                <dd>
                  {c.href ? (
                    <a href={c.href} target={c.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
                      {c.value}
                    </a>
                  ) : (
                    c.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="wrap contact__foot">
          <span>© {new Date().getFullYear()} {profile.name} — {profile.tagline}</span>
          <span>Built with React + Vite</span>
        </div>
      </footer>

      {/* ---------- DETAIL ---------- */}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}

      {adminOpen && user && (
        <Suspense fallback={null}>
          <AdminPanel
            onClose={() => setAdminOpen(false)}
            onChanged={refreshContent}
            contentSource={content.source}
          />
        </Suspense>
      )}

      {detail && (
        <WorkDetail
          works={detail.list}
          index={detail.index}
          onClose={closeDetail}
          onStep={step}
        />
      )}
    </>
  )
}
