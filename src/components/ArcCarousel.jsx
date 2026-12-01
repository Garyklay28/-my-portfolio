import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { youtubeThumb } from '../lib/youtube.js'

/**
 * 沿圆弧路径循环滚动的海报轮播。
 * 원호 경로를 따라 무한 순환하는 포스터 캐러셀.
 *
 * - 每张海报保持自己的原始比例：竖版更高更窄，横版更宽更矮，面积相同
 * - 首尾相接无限循环，可拖动、横向滚轮、键盘左右键，静止时自动缓慢漂移
 * - 位置用 requestAnimationFrame 直接写进 DOM，不触发 React 重渲染
 *
 * - 각 포스터는 원본 비율 유지: 세로형은 높고 좁게, 가로형은 넓고 낮게, 면적은 동일
 * - 끝과 처음이 이어지는 무한 루프, 드래그·가로 휠·좌우 키 지원, 가만히 두면 천천히 흐름
 * - 위치는 requestAnimationFrame 으로 DOM 에 직접 기록해 React 재렌더링을 일으키지 않음
 */

const GAP = 26            // 海报间距 / 포스터 간격 (px)
const DRIFT = 0.024       // 自动漂移速度 / 자동 흐름 속도 (px per ms)
const DECAY = 0.0035      // 惯性衰减 / 관성 감쇠
const CLICK_SLOP = 6      // 超过这个位移就算拖动，不算点击 / 이 이상 움직이면 클릭이 아닌 드래그

/** '2 / 3' → 0.667 */
function parseRatio(value) {
  if (!value) return null
  const parts = String(value).split('/')
  if (parts.length !== 2) return null
  const w = parseFloat(parts[0])
  const h = parseFloat(parts[1])
  return w > 0 && h > 0 ? w / h : null
}

export default function ArcCarousel({ films, onOpen }) {
  const boxRef = useRef(null)
  const trackRef = useRef(null)
  const nodeRefs = useRef([])

  const [boxW, setBoxW] = useState(0)
  // 图片真实比例：加载完成后才知道，先用数据里填的 ratio 顶上
  // 이미지 실제 비율: 로드 후에야 알 수 있으므로 우선 데이터의 ratio 사용
  const [ratioMap, setRatioMap] = useState({})
  const [active, setActive] = useState(0)
  const [dragging, setDragging] = useState(false)

  // ---------- 尺寸与圆弧 / 크기와 원호 ----------
  const geom = useMemo(() => {
    const w = boxW
    if (!w) return null
    // 基准高度（竖版海报的高度）/ 기준 높이 (세로 포스터 기준)
    const base = Math.round(Math.min(Math.max(w * 0.26, 170), 300))
    // 圆弧半径：越小弧度越明显 / 반지름이 작을수록 호가 뚜렷해짐
    const radius = Math.max(w * 0.9, 600)
    const edge = Math.min((w / 2) / radius, 0.95)
    const sag = radius * (1 - Math.cos(Math.asin(edge)))
    const height = Math.round(base + sag + base * 0.2 + 36)
    return { base, radius, sag, height, apex: base * 0.62 + 18, cx: w / 2 }
  }, [boxW])

  // ---------- 每张海报的尺寸与在路径上的位置 / 각 포스터의 크기와 경로상 위치 ----------
  const layout = useMemo(() => {
    if (!geom || !films.length) return null
    // 面积相同，比例各自保留：w = √(A·r)，h = √(A/r)
    // 면적은 같고 비율은 각자 유지
    const area = geom.base * geom.base * (2 / 3)
    const items = []
    let cursor = 0
    for (let index = 0; index < films.length; index += 1) {
      const film = films[index]
      const ratio = ratioMap[film.id] ?? parseRatio(film.ratio) ?? 2 / 3
      const h = Math.round(Math.min(Math.max(Math.sqrt(area / ratio), geom.base * 0.55), geom.base * 1.25))
      const w = Math.round(h * ratio)
      items.push({ film, index, w, h, center: cursor + w / 2 })
      cursor += w + GAP
    }
    const total = cursor
    const maxW = Math.max(...items.map((i) => i.w))
    // 复制几轮才够铺满可视范围（首尾相接）/ 화면을 채우려면 몇 바퀴가 필요한지
    const copies = Math.max(2, Math.ceil((boxW + maxW * 4) / total) + 1)
    const nodes = []
    for (let c = 0; c < copies; c += 1) {
      for (const item of items) nodes.push({ ...item, copy: c, base: item.center + c * total })
    }
    return { items, nodes, total, cycle: total * copies, maxW }
  }, [geom, films, ratioMap, boxW])

  // ---------- 运动状态（放 ref，避免每帧重渲染）/ 모션 상태 ----------
  const offsetRef = useRef(0)
  const velRef = useRef(0)
  const targetRef = useRef(null)
  const hoverRef = useRef(false)
  const pausedRef = useRef(false)
  const layoutRef = useRef(layout)
  const geomRef = useRef(geom)
  const activeRef = useRef(0)
  useEffect(() => { layoutRef.current = layout }, [layout])
  useEffect(() => { geomRef.current = geom }, [geom])

  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

  // 容器宽度 / 컨테이너 폭
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => setBoxW(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('pageshow', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('pageshow', measure)
    }
  }, [])

  // ---------- 每帧把位置写进 DOM / 매 프레임 위치를 DOM 에 기록 ----------
  useEffect(() => {
    if (!layout || !geom) return
    nodeRefs.current.length = layout.nodes.length
    let raf = 0
    let prev = performance.now()

    const frame = (now) => {
      const dt = Math.min(now - prev, 64)
      prev = now
      const L = layoutRef.current
      const G = geomRef.current
      if (!L || !G) {
        raf = requestAnimationFrame(frame)
        return
      }

      if (targetRef.current != null) {
        // 缓动到指定位置（键盘 / 聚焦时用）/ 지정 위치로 감쇠 이동
        const diff = targetRef.current - offsetRef.current
        if (Math.abs(diff) < 0.5) {
          offsetRef.current = targetRef.current
          targetRef.current = null
        } else {
          offsetRef.current += diff * (1 - Math.exp(-dt / 130))
        }
        velRef.current = 0
      } else {
        offsetRef.current += velRef.current * dt
        velRef.current *= Math.exp(-DECAY * dt)
        if (Math.abs(velRef.current) < 0.004) velRef.current = 0
        if (!pausedRef.current && !reduced) offsetRef.current += DRIFT * dt
      }

      const { cycle } = L
      const half = cycle / 2
      const limit = G.cx + L.maxW
      let bestIdx = 0
      let bestDist = Infinity

      for (let i = 0; i < L.nodes.length; i += 1) {
        const node = L.nodes[i]
        const el = nodeRefs.current[i]
        if (!el) continue
        let s = (node.base - offsetRef.current) % cycle
        if (s < 0) s += cycle
        if (s > half) s -= cycle

        const theta = s / G.radius
        const x = G.cx + G.radius * Math.sin(theta)
        const y = G.apex + G.radius * (1 - Math.cos(theta))

        if (Math.abs(x - G.cx) > limit || Math.abs(theta) > 1.3) {
          if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'
          continue
        }
        if (el.style.visibility === 'hidden') el.style.visibility = ''
        el.style.transform =
          `translate3d(${(x - node.w / 2).toFixed(2)}px, ${(y - node.h / 2).toFixed(2)}px, 0) ` +
          `rotate(${(theta * 180 / Math.PI).toFixed(3)}deg)`

        const dist = Math.abs(s)
        // 两端的海报会互相叠住，越靠近弧顶压在越上面，
        // 这样循环到头时叠放顺序不会突然翻过来。
        // 양끝에서는 포스터가 서로 겹치므로, 정점에 가까울수록 위에 오도록 한다.
        // 그래야 루프가 한 바퀴 돌 때 쌓임 순서가 갑자기 뒤집히지 않는다.
        el.style.zIndex = String(2000 - Math.round(dist))

        if (dist < bestDist) {
          bestDist = dist
          bestIdx = node.index
        }
      }

      if (bestIdx !== activeRef.current) {
        activeRef.current = bestIdx
        setActive(bestIdx)
      }
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [layout, geom, reduced])

  // ---------- 拖动 / 드래그 ----------
  const dragRef = useRef(null)
  const moveGuard = useRef(0)
  const detachRef = useRef(null)

  const onPointerDown = useCallback((e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const d = { id: e.pointerId, lastX: e.clientX, moved: 0, lastT: performance.now(), vel: 0 }
    dragRef.current = d
    moveGuard.current = 0
    targetRef.current = null
    velRef.current = 0
    pausedRef.current = true
    setDragging(true)

    // 监听挂在 window 上，而不是用 setPointerCapture：
    // 捕获会把 pointerup 改派给轨道，海报按钮就收不到 click，点了打不开详情。
    // 리스너를 window 에 붙인다(setPointerCapture 미사용):
    // 캡처하면 pointerup 이 트랙으로 가서 포스터 버튼에 click 이 오지 않아 상세가 열리지 않는다.
    const onMove = (ev) => {
      if (ev.pointerId !== d.id) return
      const now = performance.now()
      const dx = ev.clientX - d.lastX
      const dt = Math.max(now - d.lastT, 1)
      d.lastX = ev.clientX
      d.lastT = now
      d.moved += Math.abs(dx)
      offsetRef.current -= dx
      d.vel = -dx / dt
    }
    const onUp = (ev) => {
      if (ev.pointerId !== d.id) return
      detach()
      dragRef.current = null
      setDragging(false)
      pausedRef.current = hoverRef.current
      // 甩出去的惯性。手指先停住再松开就不该再飞。
      // 던진 만큼의 관성. 손을 멈춘 뒤 떼면 더 날아가지 않음.
      const idle = performance.now() - d.lastT
      if (d.vel && idle < 80) velRef.current = Math.max(Math.min(d.vel, 3), -3)
      // 刚刚拖过就别把紧接着的 click 当成点击
      // 방금 드래그했다면 바로 뒤의 click 은 클릭으로 보지 않음
      moveGuard.current = d.moved
    }
    const detach = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      detachRef.current = null
    }
    detachRef.current = detach
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }, [])

  // 拖到一半就被卸载时，别把监听留在 window 上
  // 드래그 도중 언마운트되어도 window 에 리스너가 남지 않도록
  useEffect(() => () => detachRef.current?.(), [])

  // ---------- 横向滚轮 / 가로 휠 ----------
  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const onWheel = (e) => {
      // 纵向滚动交还给页面，只接管横向 / 세로 스크롤은 페이지에 양보, 가로만 처리
      if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) return
      if (!e.deltaX) return
      e.preventDefault()
      targetRef.current = null
      offsetRef.current += e.deltaX
      velRef.current = Math.max(Math.min(e.deltaX / 16, 3), -3)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  /** 把某个节点缓动到弧顶 / 특정 항목을 호의 정점으로 이동 */
  const centerNode = useCallback((nodeIndex) => {
    const L = layoutRef.current
    if (!L) return
    const node = L.nodes[nodeIndex]
    if (!node) return
    const { cycle } = L
    let s = (node.base - offsetRef.current) % cycle
    if (s < 0) s += cycle
    if (s > cycle / 2) s -= cycle
    targetRef.current = offsetRef.current + s
  }, [])

  const onKeyDown = useCallback((e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    targetRef.current = null
    velRef.current = e.key === 'ArrowRight' ? 0.9 : -0.9
  }, [])

  if (!films.length) return null

  const activeFilm = films[active] ?? films[0]

  return (
    <div className="arc" ref={boxRef} data-no-swipe role="region" aria-label="影片作品 / 영화 작품">
      <div
        ref={trackRef}
        className={`arc__track${dragging ? ' is-dragging' : ''}`}
        style={{
          height: geom ? `${geom.height}px` : undefined,
          // 两端渐隐的宽度：最宽的一张海报的一半，让沉到画面外的那几张淡出而不是被切平
          // 양끝 페이드 폭: 가장 넓은 포스터의 절반. 화면 밖으로 내려가는 포스터가 잘리지 않고 사라지도록
          '--arc-fade': layout ? `${Math.round(layout.maxW / 2 + 20)}px` : '0px',
        }}
        onPointerDown={onPointerDown}
        onMouseEnter={() => { hoverRef.current = true; pausedRef.current = true }}
        onMouseLeave={() => { hoverRef.current = false; if (!dragRef.current) pausedRef.current = false }}
        onKeyDown={onKeyDown}
        aria-label="影片海报轨道 / 영화 포스터 트랙"
        tabIndex={0}
      >
        {layout?.nodes.map((node, i) => (
          <ArcPoster
            key={`${node.film.id}-${node.copy}`}
            node={node}
            primary={node.copy === 0}
            ref={(el) => { nodeRefs.current[i] = el }}
            onRatio={(r) =>
              setRatioMap((m) => (Math.abs((m[node.film.id] ?? 0) - r) < 0.001 ? m : { ...m, [node.film.id]: r }))
            }
            onFocus={() => centerNode(i)}
            onActivate={() => {
              if (moveGuard.current > CLICK_SLOP) return
              onOpen(node.index)
            }}
          />
        ))}
      </div>

      <div className="arc__foot">
        <p className="arc__caption">
          <span className="arc__capnum">{String(active + 1).padStart(2, '0')}</span>
          <span className="arc__captitle">{activeFilm.title}</span>
          <span className="arc__capsub">{activeFilm.titleCn} · {activeFilm.meta}</span>
        </p>
        <p className="arc__hint" aria-hidden="true">Drag · Scroll ↔</p>
      </div>
    </div>
  )
}

/** 单张海报。比例以图片真实尺寸为准，加载失败时显示占位块。
 *  낱장 포스터. 비율은 이미지 실제 크기를 따르고, 실패 시 플레이스홀더 표시. */
function ArcPoster({ ref, node, primary, onRatio, onActivate, onFocus }) {
  const [failed, setFailed] = useState(false)
  const { film, w, h, index } = node
  const src = film.image || youtubeThumb(film.video)
  const num = String(index + 1).padStart(2, '0')

  return (
    <button
      ref={ref}
      type="button"
      className="arc__item"
      style={{ width: `${w}px`, height: `${h}px` }}
      onClick={onActivate}
      onFocus={primary ? onFocus : undefined}
      tabIndex={primary ? 0 : -1}
      aria-hidden={primary ? undefined : 'true'}
      aria-label={`${num} ${film.title} — ${film.titleCn}`}
      draggable={false}
    >
      <span className="arc__card">
        {src && !failed ? (
          <img
            className="arc__img"
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            onLoad={(e) => {
              const { naturalWidth: nw, naturalHeight: nh } = e.currentTarget
              if (nw > 0 && nh > 0) onRatio(nw / nh)
            }}
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="arc__ph">
            <span className="arc__phnum">{num}</span>
            <span className="arc__phtext">{film.title}</span>
          </span>
        )}
        {film.video && <span className="arc__play" aria-hidden="true">▶</span>}
      </span>
    </button>
  )
}
