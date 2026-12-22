// 의상 파츠 키마다 칠할 주 재질과 슬롯 (006 data-model "재질 슬롯", research 20).
// 파츠 41종은 재질 이름이 슬롯을 알려 주지 않는다. 주 재질만 슬롯 색으로 칠하고, Body(드러난 팔·다리·발)와
// 장식 재질(지퍼, 단추, 밑창 등)은 모형 색 그대로 둔다. three·Vite에 기대지 않아 node --test로 파일과 대조한다.
// 파일 키 이름은 모형 브랜치 mannequin/mobile.mjs의 slots와 같다.

export const SLOTS = ['top', 'bottom', 'shoes', 'hat', 'bag', 'eyes', 'mask', 'aid']

const part = (slot, material) => ({ slot, material })
const tops = [
  'long',
  'tee',
  'sleeveless',
  'shirt',
  'sweater',
  'hoodie',
  'ziphood',
  'jacket',
  'jumper',
  'puffer',
  'longpuffer',
  'coat',
  'cardigan',
  'vest',
  'uniform',
  'dress',
]

export const PART_MATERIAL = {
  base: part('body', 'Body'),
  ...Object.fromEntries(tops.map((k) => [k, part('top', 'Top_LongSleeve')])),
  pants: part('bottom', 'Bottom_Pants'),
  shorts: part('bottom', 'Bottom_Pants'),
  skirt: part('bottom', 'Bottom_Pants'),
  training: part('bottom', 'Bottom_Pants'),
  leggings: part('bottom', 'Bottom_Pants'),
  jeans: part('bottom', 'Denim'),
  slacks: part('bottom', 'Suit'),
  // 원피스 아래 다리는 피부뿐이라 칠할 재질이 없다
  legs: part('bottom', null),
  sneakers: part('shoes', 'Shoes'),
  slides: part('shoes', 'Shoes'),
  dress_shoes: part('shoes', 'Leather'),
  boots: part('shoes', 'Leather'),
  sandals: part('shoes', 'Leather'),
  crocs: part('shoes', 'Top_LongSleeve'),
  cap: part('hat', 'Hat'),
  bucket: part('hat', 'Hat'),
  beanie: part('hat', 'Trim'),
  backpack: part('bag', 'Bag'),
  crossbody: part('bag', 'Leather'),
  handbag: part('bag', 'Leather'),
  glasses: part('eyes', 'Rubber'),
  sunglasses: part('eyes', 'Rubber'),
  mask: part('mask', 'Cotton'),
  cane: part('aid', 'Leather'),
  walker: part('aid', 'Metal'),
}

// assemble()가 일반 Mesh로 바꿔 몸의 부모에 붙이는 보조기구 메시 이름 (모형 브랜치 assemble.mjs)
export const PROP_MESHES = ['Walker', 'Wheels', 'Cane']
