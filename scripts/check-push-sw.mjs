// 빌드한 서비스 워커에 알림 코드가 붙었는지 본다. npm run build 다음에 node scripts/check-push-sw.mjs
import { existsSync, readFileSync } from 'node:fs'
import process from 'node:process'

const dist = process.argv[2] ?? 'dist'
const sw = readFileSync(`${dist}/sw.js`, 'utf8')
const checks = {
  '알림 코드를 불러온다': /importScripts\(\s*["']\/push-sw\.js\?v=[0-9a-f]{8}["']\s*\)/.test(sw),
  '미리 저장하는 목록에 없다':
    !/url:\s*["']push-sw\.js/.test(sw) && /url:\s*["']index\.html/.test(sw),
  '새 화면을 적용하는 신호를 받는다': sw.includes('SKIP_WAITING'),
  '알림 파일이 있다': existsSync(`${dist}/push-sw.js`) && existsSync(`${dist}/push-badge.png`),
}
for (const [name, ok] of Object.entries(checks)) console.log(ok ? 'OK  ' : 'FAIL', name)
if (Object.values(checks).includes(false)) process.exit(1)
