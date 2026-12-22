const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz'
const BASE32_MAP = Object.create(null)
for (let i = 0; i < BASE32.length; i += 1) {
  BASE32_MAP[BASE32[i]] = i
}

/**
 * Geohash precision 8 문자열을 { sw: { lat, lng }, ne: { lat, lng } } 경계로 변환한다.
 * 길이가 8이 아니거나 base32 외 문자가 포함되면 null을 반환한다.
 */
export function decodeGeohashBounds(hash) {
  if (typeof hash !== 'string' || hash.length !== 8) return null
  const normalized = hash.toLowerCase()

  let latMin = -90
  let latMax = 90
  let lngMin = -180
  let lngMax = 180
  let isEven = true

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i]
    const value = BASE32_MAP[ch]
    if (value === undefined) return null

    for (let bit = 4; bit >= 0; bit -= 1) {
      const mask = 1 << bit
      if (isEven) {
        const mid = (lngMin + lngMax) / 2
        if (value & mask) {
          lngMin = mid
        } else {
          lngMax = mid
        }
      } else {
        const mid = (latMin + latMax) / 2
        if (value & mask) {
          latMin = mid
        } else {
          latMax = mid
        }
      }
      isEven = !isEven
    }
  }

  return {
    sw: { lat: latMin, lng: lngMin },
    ne: { lat: latMax, lng: lngMax },
  }
}
