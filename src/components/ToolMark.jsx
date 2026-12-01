import { useState } from 'react'

/**
 * 工作流板块里每个软件旁边的小彩色图标。
 * 워크플로 섹션에서 각 소프트웨어 옆에 붙는 작은 컬러 아이콘.
 *
 * 优先用 public/images/tools/ 下的官方图标文件（在数据里写 logo 字段即可），
 * 没有提供文件时回退到下面这些手绘的 SVG 标记。
 * public/images/tools/ 의 공식 아이콘 파일을 우선 사용하고(데이터에 logo 필드만 적으면 됨),
 * 파일이 없으면 아래의 직접 그린 SVG 마크로 대체한다.
 */

const FONT = "'Inter', -apple-system, 'Helvetica Neue', sans-serif"

/** Adobe 风格的字母图标：深色底 + 亮色字母 / Adobe 스타일 문자 아이콘 */
function Letters({ bg, fg, text, size = 13 }) {
  return (
    <>
      <rect width="32" height="32" rx="7" fill={bg} />
      <text
        x="16"
        y="16"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily={FONT}
        fontSize={size}
        fontWeight="600"
        letterSpacing="-0.4"
        fill={fg}
      >
        {text}
      </text>
    </>
  )
}

/** Claude 的放射状标记 / Claude 의 방사형 마크 */
function Sunburst() {
  const rays = []
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6
    const inner = 2.6
    const outer = i % 2 === 0 ? 10 : 7.4
    rays.push(
      <line
        key={i}
        x1={(16 + Math.cos(a) * inner).toFixed(2)}
        y1={(16 + Math.sin(a) * inner).toFixed(2)}
        x2={(16 + Math.cos(a) * outer).toFixed(2)}
        y2={(16 + Math.sin(a) * outer).toFixed(2)}
      />,
    )
  }
  return (
    <>
      <rect width="32" height="32" rx="7" fill="#F0EEE6" />
      <g stroke="#D97757" strokeWidth="1.8" strokeLinecap="round">{rays}</g>
    </>
  )
}

const MARKS = {
  // 达芬奇：深色底 + 暖色镜头环 / 다빈치: 어두운 바탕 + 따뜻한 색 렌즈 링
  resolve: (
    <>
      <rect width="32" height="32" rx="7" fill="#17191F" />
      <circle cx="16" cy="16" r="8.4" fill="none" stroke="#F2A33C" strokeWidth="2.6" />
      <circle cx="16" cy="16" r="3.4" fill="#E4572E" />
    </>
  ),

  premiere: <Letters bg="#2A0634" fg="#EA77FF" text="Pr" />,

  // 剪映：黑底 + 白色播放标记 / 컷캇: 검정 바탕 + 흰 재생 마크
  capcut: (
    <>
      <rect width="32" height="32" rx="7" fill="#000000" />
      <path
        d="M12 10.4 L23 16 L12 21.6 Z"
        fill="#FFFFFF"
        strokeLinejoin="round"
        stroke="#FFFFFF"
        strokeWidth="2.4"
      />
    </>
  ),

  lightroom: <Letters bg="#001E36" fg="#31A8FF" text="LrC" size={11} />,

  // Final Cut Pro：石墨底 + 银色场记板 / 파이널 컷 프로: 그래파이트 바탕 + 은색 슬레이트
  finalcut: (
    <>
      <rect width="32" height="32" rx="7" fill="#1C1C1E" />
      <rect x="7" y="14" width="18" height="11" rx="1.6" fill="#C8CDD4" />
      <path d="M7 9.4 L23.4 7 L24.4 11.4 L8 13.8 Z" fill="#8E96A3" />
      <path d="M12.2 8.7 L13.6 12.9 M17.4 7.9 L18.8 12.1" stroke="#1C1C1E" strokeWidth="1.5" />
    </>
  ),

  // OBS：深色圆形 + 白环 / OBS: 어두운 원형 + 흰 링
  obs: (
    <>
      <circle cx="16" cy="16" r="15.4" fill="#302E31" />
      <circle cx="16" cy="16" r="9.4" fill="none" stroke="#FFFFFF" strokeWidth="2.3" />
      <circle cx="12.4" cy="22.6" r="4" fill="#302E31" />
      <circle cx="12.4" cy="22.6" r="2.6" fill="#FFFFFF" />
    </>
  ),

  tapnow: <Letters bg="#0057D4" fg="#FFFFFF" text="TN" />,

  higgsfield: <Letters bg="#111111" fg="#FFFFFF" text="H" size={15} />,

  claude: <Sunburst />,
}

export default function ToolMark({ id, logo, alt = '' }) {
  const [failed, setFailed] = useState(false)

  // 放了官方图标文件就用文件 / 공식 아이콘 파일이 있으면 그것을 사용
  if (logo && !failed) {
    return (
      <img
        className="tool__mark tool__mark--file"
        src={logo}
        alt={alt}
        width="32"
        height="32"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    )
  }

  const mark = MARKS[id]
  if (!mark) return <span className="tool__mark tool__mark--blank" aria-hidden="true" />

  return (
    <svg className="tool__mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">
      {mark}
    </svg>
  )
}
