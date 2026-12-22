// 상세 3D의 마네킹 착장(GLB) (006 US4~US6). 같은 연령 폴더의 몸(base, 걷기 클립 포함)과 고른 의상 파츠만 받아
// 모형 브랜치의 assemble()로 몸 뼈대에 묶는다. 파일 주소만 번들에 넣고 로더는 상세에서 처음 필요할 때 받는다.
// 파일마다 탭 안에서 한 번만 내려받아 여러 상세가 원본을 함께 쓰고, 상세마다 복제본에 자기 재질과 체형을 입힌다.
// 모형 파일과 assemble.mjs는 모형 브랜치(feature/mannequin-phase1) 소유다. 경로가 바뀌면 아래 두 줄만 맞춘다.
// 파일은 meshopt 압축본(mobile/)이고, 검수용 원본 wardrobe/는 쓰지 않는다 (006 research 18·19).
import { assemble } from '../../../mannequin/assemble.mjs'
import { AGE_GROUPS } from '@/utils/appearance3d'
import { PART_MATERIAL, PROP_MESHES } from './mannequinParts'

const URLS = import.meta.glob('../../../mannequin/mobile/*/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
})
const urlOf = (dir, key) => URLS[`../../../mannequin/mobile/${dir}/${key}.glb`]

// 모자·가방·안경·마스크·보조기구는 응답에 색 키가 없어 미상 회색이다 (006 FR-029)
const UNKNOWN = '#9CA3AF'

let tools = null // Promise<{ loader, SkeletonUtils }>
const files = new Map() // 주소 → Promise<GLTF>

function loadTools() {
  if (!tools) {
    tools = Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/utils/SkeletonUtils.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
    ])
      .then(([{ GLTFLoader }, SkeletonUtils, { MeshoptDecoder }]) => ({
        loader: new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
        SkeletonUtils,
      }))
      .catch((e) => {
        tools = null
        throw e
      })
  }
  return tools
}

// 실패한 파일은 비워 두어 다음 상세에서 다시 시도한다
function loadFile(loader, url) {
  let p = files.get(url)
  if (!p) {
    p = loader.loadAsync(url).catch((e) => {
      files.delete(url)
      throw e
    })
    files.set(url, p)
  }
  return p
}

// 몸, 상의, 하의(원피스면 다리), 신발은 늘 하나씩, 모자·가방·안경·마스크·보조기구는 있을 때만 (006 FR-027)
export function outfitKeys(spec) {
  const { top, bottom, shoes, hat, bag, eyes, mask, aid } = spec.outfit
  return ['base', top, bottom, shoes, hat, bag, eyes, mask, aid].filter(Boolean)
}

export async function loadOutfit(spec) {
  const { loader, SkeletonUtils } = await loadTools()
  const dir = AGE_GROUPS[spec.ageGroup].dir
  const urls = outfitKeys(spec).map((key) => urlOf(dir, key))
  if (urls.some((u) => !u)) throw new Error('착장 파일이 없습니다')
  const gltfs = await Promise.all(urls.map((url) => loadFile(loader, url)))
  return { gltfs, SkeletonUtils }
}

// 슬롯마다 칠할 색. 주 재질만 이 색으로 칠한다 (006 data-model "재질 슬롯")
function colorsOf(spec) {
  return {
    body: spec.body,
    top: spec.top.color,
    bottom: spec.bottom.color,
    shoes: spec.shoes,
    hat: UNKNOWN,
    bag: UNKNOWN,
    eyes: UNKNOWN,
    mask: UNKNOWN,
    aid: UNKNOWN,
  }
}

// 몸과 파츠를 복제해 조립하고 파츠별 새 재질, 체형, 키 배율을 입힌다. 공유 원본의 재질과 가중치는 바꾸지 않는다.
// 같은 재질 이름이라도 파츠마다 뜻이 달라(가디건의 Leather는 단추, 구두의 Leather는 몸통) 메시가 온 파츠로 판정한다.
export function createOutfit(THREE, { gltfs, SkeletonUtils }, spec) {
  const keys = outfitKeys(spec)
  const [base, ...parts] = gltfs.map((g, i) => {
    const scene = SkeletonUtils.clone(g.scene)
    scene.traverse((o) => {
      if (o.isMesh) o.userData.partKey = keys[i]
    })
    return { scene, animations: g.animations }
  })
  const model = assemble(base, parts, spec.level)
  const colors = colorsOf(spec)
  const made = new Map()
  model.scene.traverse((o) => {
    if (!o.isMesh) return
    // assemble()가 보조기구를 일반 Mesh로 새로 만들어 표시가 사라지므로 이름으로 되찾는다
    const key = o.userData.partKey ?? (PROP_MESHES.includes(o.name) ? spec.outfit.aid : 'base')
    const source = o.material
    const name = source?.name
    // 드러난 팔·다리·발은 assemble()이 몸 재질로 묶어 둔다. 몸 재질은 늘 중립 마네킹 색이다
    const slot = name === 'Body' ? 'body' : PART_MATERIAL[key]?.slot
    const paint = name === 'Body' || PART_MATERIAL[key]?.material === name
    const id = paint ? `${slot}/${name}` : `${key}/${name}`
    let m = made.get(id)
    if (!m) {
      // 장식 재질(지퍼, 단추, 밑창 등)은 복제해 모형 색 그대로 둔다
      m = source ? source.clone() : new THREE.MeshStandardMaterial()
      if (paint) m.color.set(colors[slot] ?? spec.body)
      made.set(id, m)
    }
    o.material = m
    // 걷는 동안 움직이는 팔다리가 정지 자세 기준 시야 판정으로 잘려 사라지지 않게 한다
    o.frustumCulled = false
  })
  // 도형 인형용 폭·키 배율(spec.width·height)은 쓰지 않고 연령 기준 키 대비 배율만 한 번 반영한다
  model.scene.scale.setScalar(spec.modelScale)
  return { group: model.scene, clip: model.clip ?? null }
}

// 복제본의 재질과 뼈 자원은 버리고, 함께 쓰는 기하는 렌더러의 GPU 버퍼만 돌려준다(원본 데이터는 남아 다음 상세에서 다시 올린다)
export function disposeOutfit(group) {
  const skeletons = new Set()
  group.traverse((o) => {
    if (!o.isMesh) return
    o.material?.dispose()
    o.geometry?.dispose()
    if (o.skeleton) skeletons.add(o.skeleton)
  })
  for (const s of skeletons) s.dispose()
}
