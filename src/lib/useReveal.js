import { useEffect } from 'react'

/**
 * 往下滚动时，内容柔和地浮现出来，而不是一打开就全部摆在那里。
 * 스크롤할 때 콘텐츠가 부드럽게 떠오르게 하고, 열자마자 전부 놓여 있지 않도록 한다.
 *
 * 两条底线：
 * 1. 隐藏用的 class 由脚本加上，不写在 HTML 里。脚本没跑或浏览器不支持时，页面照常完整显示。
 * 2. 只要元素已经到过视线范围（包含被跳过、现在在屏幕上方的），就一定会显示出来。
 *    这一点用 IntersectionObserver 做不到：直接跳到页面底部时，中间那些元素
 *    的相交状态从没变过，回调不会触发，内容就会永远留在隐藏状态。
 *    锚点跳转、End 键、刷新后恢复滚动位置、站内自己的 scrollTo 都会这样。
 *
 * 지켜야 할 두 가지:
 * 1. 숨김 class 는 HTML 이 아니라 스크립트가 붙인다. 미실행·미지원 시에도 페이지는 그대로 보인다.
 * 2. 한 번이라도 시야에 들어온 요소(건너뛰어 지금 화면 위에 있는 것 포함)는 반드시 표시된다.
 *    이는 IntersectionObserver 로는 불가능하다: 페이지 하단으로 바로 점프하면 중간 요소들의
 *    교차 상태가 변하지 않아 콜백이 호출되지 않고 콘텐츠가 영영 숨겨진다.
 *    앵커 이동, End 키, 새로고침 후 스크롤 복원, 사이트 내부 scrollTo 에서 모두 발생한다.
 */

const SELECTORS = [
  '.profile__intro > *',
  '.sechead',
  '.laurels__img',
  '.block',
  '.arc',
  '.project',
  '.contact__item',
].join(',')

const DURATION = 750 // 与 CSS 里的时长保持一致 / CSS 의 지속시간과 일치
const TRIGGER = 0.92 // 进入视口下缘前 8% 时开始 / 뷰포트 하단 8% 지점에서 시작

export function useReveal(deps = []) {
  useEffect(() => {
    if (typeof window === 'undefined') return
    // 系统开了「减少动态效果」就原样显示 / '동작 줄이기' 가 켜져 있으면 그대로 표시
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const els = [...document.querySelectorAll(SELECTORS)].filter((el) => !el.dataset.revealed)
    if (!els.length) return

    // 同一个父元素下的几项依次晚一点点出现，形成轻微的先后顺序
    // 같은 부모 아래 항목들은 조금씩 늦게 나타나 가벼운 순서감을 만든다
    const order = new Map()
    for (const el of els) {
      const parent = el.parentElement
      const i = order.get(parent) ?? 0
      order.set(parent, i + 1)
      el.style.setProperty('--reveal-delay', `${Math.min(i, 6) * 55}ms`)
      el.classList.add('reveal')
    }

    const timers = new Set()
    let pending = els.slice()
    let queued = false

    /** 动画放完就把 class 和内联变量撤掉，别给元素留下多余的 transition */
    /** 애니메이션 후 class 와 인라인 변수를 제거해 불필요한 transition 을 남기지 않음 */
    const settle = (el) => {
      const delay = parseFloat(el.style.getPropertyValue('--reveal-delay')) || 0
      const t = window.setTimeout(() => {
        el.classList.remove('reveal', 'is-in')
        el.style.removeProperty('--reveal-delay')
        timers.delete(t)
      }, DURATION + delay + 60)
      timers.add(t)
    }

    /** 扫一遍还没显示的元素：到过视线范围的就放出来。
     *  top 为负表示已经滚过去了，同样要显示，不能漏。
     *  아직 표시되지 않은 요소를 훑어 시야에 든 것을 표시.
     *  top 이 음수면 이미 지나간 것이므로 빠뜨리지 않고 표시한다. */
    const sweep = () => {
      queued = false
      const limit = window.innerHeight * TRIGGER
      const rest = []
      for (const el of pending) {
        if (el.getBoundingClientRect().top < limit) {
          el.dataset.revealed = '1'
          el.classList.add('is-in')
          settle(el)
        } else {
          rest.push(el)
        }
      }
      pending = rest
      if (!pending.length) detach()
    }

    const schedule = () => {
      if (queued) return
      queued = true
      requestAnimationFrame(sweep)
    }

    // 图片加载完页面会变长，位置跟着变，所以也要跟着重算
    // 이미지 로드로 페이지 길이가 바뀌면 위치도 변하므로 다시 계산
    const ro = new ResizeObserver(schedule)
    ro.observe(document.body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)

    function detach() {
      ro.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }

    // 先让隐藏状态画出来一帧，下一帧再放，过渡才跑得起来
    // 숨김 상태를 한 프레임 그린 뒤 다음 프레임에 시작해야 전환이 재생된다
    requestAnimationFrame(() => requestAnimationFrame(sweep))

    return () => {
      detach()
      timers.forEach((t) => window.clearTimeout(t))
      // 还没轮到就被卸载的，直接恢复显示，绝不把内容留在隐藏状态
      // 차례가 오기 전에 정리되는 요소는 즉시 표시해 숨겨진 채 남지 않도록
      for (const el of els) {
        el.classList.remove('reveal', 'is-in')
        el.style.removeProperty('--reveal-delay')
      }
    }
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
}
