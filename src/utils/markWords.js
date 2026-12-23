/** 글에서 주어진 말을 찾아 나눈다. 글자는 바꾸지 않고 찾은 자리에만 mark를 단다 */
export function markWords(text, words) {
  const targets = words.filter(Boolean)
  const parts = []
  let rest = text ?? ''
  while (rest) {
    const hit = targets
      .map((w) => ({ w, at: rest.indexOf(w) }))
      .filter((h) => h.at >= 0)
      .toSorted((x, y) => x.at - y.at || y.w.length - x.w.length)[0]
    if (!hit) {
      parts.push({ text: rest })
      break
    }
    if (hit.at) parts.push({ text: rest.slice(0, hit.at) })
    parts.push({ text: hit.w, mark: true })
    rest = rest.slice(hit.at + hit.w.length)
  }
  return parts
}

/** 찾은 말이 모여 있는 곳만 앞뒤 몇 글자를 붙여 잘라 온다. 찾은 말이 없으면 빈 글 */
export function excerptOf(text, words, pad = 7) {
  const found = words.filter((w) => w && text?.includes(w))
  if (!found.length) return ''
  const from = Math.max(0, Math.min(...found.map((w) => text.indexOf(w))) - pad)
  const to = Math.min(text.length, Math.max(...found.map((w) => text.indexOf(w) + w.length)) + pad)
  const cut = text.slice(from, to).trim()
  return `${from > 0 ? '… ' : ''}${cut}${to < text.length ? ' …' : ''}`
}
