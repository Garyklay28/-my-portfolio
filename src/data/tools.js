// 工作流与技能。这份名单是手写的，不来自数据库，
// 所以导出脚本重新生成 works.js 时不会把它冲掉。
// logo 留空就用 ToolMark.jsx 里画好的图标；换官方图标就把文件放进
// public/images/tools/ 并在这里填 logo 路径。
//
// 워크플로 & 스킬. 이 목록은 손으로 작성한 것이며 DB 에서 오지 않으므로
// 내보내기 스크립트가 works.js 를 재생성해도 지워지지 않는다.
// logo 가 비면 ToolMark.jsx 의 아이콘을 쓰고, 공식 아이콘으로 바꾸려면
// 파일을 public/images/tools/ 에 넣고 여기에 logo 경로를 적는다.

export const TOOLS = [
  { id: 'resolve',    name: 'DaVinci Resolve',   cn: '达芬奇',  use: '调色/剪辑',    useEn: 'Color Grading / Editing',     logo: '/images/tools/resolve.png' },
  { id: 'premiere',   name: 'Premiere Pro',      cn: '',        use: '剪辑/后期',   useEn: 'Editing / Post-Production' },
  { id: 'capcut',     name: 'CapCut',            cn: '剪映',    use: '快剪/短视频',  useEn: 'Quick Cuts / Short-Form',     logo: '/images/tools/capcut.png' },
  { id: 'lightroom',  name: 'Lightroom Classic', cn: '',        use: '调色/修图',   useEn: 'Photo Grading / Retouching' },
  { id: 'finalcut',   name: 'Final Cut Pro',     cn: '',        use: '剪辑',        useEn: 'Editing',                     logo: '/images/tools/finalcut.png' },
  { id: 'obs',        name: 'OBS Studio',        cn: '',        use: '录制/直播',   useEn: 'Recording / Live Streaming' },
  { id: 'tapnow',     name: 'Tap Now',           cn: '',        use: 'AI 影像',     useEn: 'AI Video',                    logo: '/images/tools/tapnow.png' },
  { id: 'higgsfield', name: 'Higgsfield',        cn: '',        use: 'AI 影像',     useEn: 'AI Video',                    logo: '/images/tools/higgsfield.png' },
  { id: 'claude',     name: 'Claude Code',       cn: '',        use: '网站开发',    useEn: 'Web Development' },
]
