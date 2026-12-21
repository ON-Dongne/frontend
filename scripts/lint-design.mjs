import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import process from 'node:process'

const ROOT = process.cwd()
// 001 전용 기존 뷰 임시 예외 (001 병합 후 제거)
const STYLE_COLOR_BASELINE = new Set([
  'src/components/alert/Figure3D.vue',
  'src/views/admin/AdminDashboardView.vue',
  'src/views/admin/TestAlertView.vue',
])
const OLD_PALETTE = /#(?:ff5a1f|f4f3ef)\b/i
const LITERAL_COLOR = /(#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|light-dark)\s*\()/i
const NAMED_COLOR =
  /(?<![-\w.#])(white|black|red|blue|green|yellow|orange|gray|grey|purple|pink|navy|teal|silver|maroon|olive|lime|aqua|fuchsia|cyan|magenta|gold|coral|salmon|crimson|indigo|violet|plum|khaki|beige|ivory|snow)(?![-\w])/i
const QUOTED_NAMED = new RegExp(`['"]${NAMED_COLOR.source}['"]`, 'i')
const ALLOWED_Z = /^(var\(--z-[a-z-]+\)|-?[012]|auto|inherit|initial)$/i
const VIEWPORT_VH = /(?<![a-zA-Z0-9-])100vh\b/i
const DEFINED_TOKENS = new Set(
  Array.from(
    readFileSync(join(ROOT, 'src/styles/tokens.css'), 'utf8').matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g),
    (m) => m[1],
  ),
)
const errors = []

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const full = join(dir, d.name)
    return d.isDirectory() ? walk(full) : /\.(vue|css|js)$/.test(d.name) ? [full] : []
  })
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
const lineAt = (text, idx) => text.slice(0, idx).split('\n').length

function checkMissingVars(rel, chunk, baseLine) {
  chunk.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
      if (!DEFINED_TOKENS.has(m[1])) {
        errors.push(`${rel}:${baseLine + i} 미정의 토큰(${m[1]}) 금지 → tokens.css 정의 변수만 사용`)
      }
    }
  })
}

function checkStyleBlock(rel, block, baseLine) {
  checkMissingVars(rel, stripComments(block), baseLine)
  stripComments(block)
    .split('\n')
    .forEach((line, i) => {
      const ln = baseLine + i
      if (!STYLE_COLOR_BASELINE.has(rel)) {
        if (LITERAL_COLOR.test(line)) {
          errors.push(`${rel}:${ln} 리터럴 색상 금지 → tokens.css var(--*) 사용`)
        }
        for (const part of line.split(/[;{}]/)) {
          const decl = part.match(/^\s*[a-z-]+\s*:\s*(.+)/i)
          if (decl && NAMED_COLOR.test(decl[1])) {
            errors.push(`${rel}:${ln} 영문 색상 키워드 금지 → tokens.css var(--*) 사용`)
          }
        }
      }
      const zMatch = line.match(/\bz-index\s*:\s*([^;}\n]+)/i)
      if (zMatch && !ALLOWED_Z.test(zMatch[1].trim())) {
        errors.push(`${rel}:${ln} z-index 매직 넘버(${zMatch[1].trim()}) 금지 → var(--z-*) 사용`)
      }
      if (VIEWPORT_VH.test(line)) errors.push(`${rel}:${ln} 100vh 금지 → 100dvh 사용`)
    })
}

const files = walk(resolve(ROOT, process.argv[2] || 'src'))
for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/')
  const src = readFileSync(file, 'utf8')
  src.split('\n').forEach((line, i) => {
    if (OLD_PALETTE.test(line)) errors.push(`${rel}:${i + 1} 구 팔레트 금지 → var(--brand) 사용`)
  })
  if (rel.endsWith('.css')) {
    if (rel === 'src/styles/tokens.css') checkMissingVars(rel, stripComments(src), 1)
    else checkStyleBlock(rel, src, 1)
  } else if (rel.endsWith('.vue')) {
    for (const m of src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
      checkStyleBlock(rel, m[1], lineAt(src, m.index))
    }
    const tpl = src.match(/<template[^>]*>([\s\S]*)<\/template>/)
    if (tpl) {
      checkMissingVars(rel, tpl[1], lineAt(src, tpl.index))
      for (const m of tpl[1].matchAll(/(?:^|\s)(:?)style="([^"]*)"/g)) {
        const ln = lineAt(src, tpl.index + m.index)
        const hasNamed = m[1] ? QUOTED_NAMED.test(m[2]) : NAMED_COLOR.test(m[2])
        if (LITERAL_COLOR.test(m[2]) || hasNamed) {
          errors.push(`${rel}:${ln} 인라인 색상 금지 → tokens.css var(--*) 사용`)
        }
      }
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log(`[lint:design] OK (${files.length} files)`)
