/** 把标题normalize 后比较：去掉空格、标点、大小写差异
 *  제목을 정규화해 비교: 공백·문장부호·대소문자 차이 제거 */
const norm = (s) => (s || '').toLowerCase().replace(/[\s·・/|_—–\-:,.()《》〈〉“”"']+/g, '')

/**
 * 简介里的「影片经历」条目 → 影片板块里对应作品的位置。
 * 프로필의 "필모" 항목 → Film 탭의 해당 작품 위치.
 *
 * 影片经历写成「持枪信使 · The Little Postman with a Gun」这种合并形式，
 * 所以只要作品的中文名或英文名出现在里面就算匹配上。
 * 필모가 "총을 든 우체부 · The Little Postman with a Gun" 처럼 합쳐진 형태라,
 * 작품의 중국어명 또는 영문명이 그 안에 들어 있으면 일치로 본다.
 */
export function findFilmIndex(films, creditTitle) {
  const key = norm(creditTitle)
  if (!key || !Array.isArray(films)) return -1
  return films.findIndex((f) => {
    const cn = norm(f.titleCn)
    const en = norm(f.title)
    return (cn && cn.length > 1 && key.includes(cn)) || (en && en.length > 2 && key.includes(en))
  })
}
