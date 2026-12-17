export const OIL_PRICE_API_URL = 'https://v1.apizero.cn/api/oil-price'

export const PROVINCES = [
  '北京',
  '天津',
  '河北',
  '山西',
  '内蒙古',
  '辽宁',
  '吉林',
  '黑龙江',
  '上海',
  '江苏',
  '浙江',
  '安徽',
  '福建',
  '江西',
  '山东',
  '河南',
  '湖北',
  '湖南',
  '广东',
  '广西',
  '海南',
  '重庆',
  '四川',
  '贵州',
  '云南',
  '西藏',
  '陕西',
  '甘肃',
  '青海',
  '宁夏',
  '新疆',
]

export const OIL_GRADES = [
  { key: '92', label: '92# 汽油' },
  { key: '95', label: '95# 汽油' },
  { key: '98', label: '98# 汽油' },
  { key: '0', label: '0# 柴油' },
]

// 仅收录 2026-12-17 当天通过接口实测验证的广东价格。
// 其他省份不编造价格：接口不可用时如实提示，而不是用假数据填充。
export const FALLBACK_OIL_PRICES = [
  {
    province: '广东',
    date: '2026-12-17',
    prices: { 92: 8.04, 95: 8.71, 98: 10.71, 0: 7.69 },
    nextAdjustment: '下次油价12月24日24时调整',
    forecast: '变化率-7.26%、预计下调油价360元/吨',
  },
]

export function isValidProvince(province) {
  return PROVINCES.includes(province)
}

export function buildOilPriceUrl(province) {
  return `${OIL_PRICE_API_URL}?province=${encodeURIComponent(province)}`
}

export function parseOilPriceResponse(json, province) {
  const data = json && json.data
  if (!data || typeof data !== 'object') return null
  const prices = {}
  for (const grade of OIL_GRADES) {
    const raw = data[grade.key]
    const value = raw && raw.price !== undefined ? Number(raw.price) : Number.NaN
    if (!Number.isFinite(value)) return null
    prices[grade.key] = value
  }
  return {
    province: data.province || province,
    prices,
    updateDate: data.update_date || null,
    nextAdjustment: data.next_adjustment || null,
    forecast: data.forecast || null,
    changeRateAsOf: data.change_rate_as_of || null,
    workingDay: data.working_day ?? null,
    crudePrice: data.crude && data.crude.price !== undefined ? Number(data.crude.price) : null,
  }
}

export function getFallbackOilPrice(province) {
  const row = FALLBACK_OIL_PRICES.find((item) => item.province === province)
  if (!row) return null
  return {
    province: row.province,
    prices: { ...row.prices },
    updateDate: row.date,
    nextAdjustment: row.nextAdjustment,
    forecast: row.forecast,
    changeRateAsOf: row.date,
    workingDay: null,
    crudePrice: null,
  }
}

export async function fetchOilPrice(province, fetchImpl = fetch) {
  try {
    const response = await fetchImpl(buildOilPriceUrl(province))
    const json = await response.json()
    if (json.code === 4030) throw new Error('quota-exceeded')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const parsed = parseOilPriceResponse(json, province)
    if (!parsed) throw new Error('invalid response')
    return { ok: true, data: parsed, source: 'live' }
  } catch (error) {
    const fallback = getFallbackOilPrice(province)
    if (fallback) return { ok: true, data: fallback, source: 'fallback' }
    if (error.message === 'quota-exceeded') return { ok: false, data: null, source: 'none', error: 'quota-exceeded' }
    return { ok: false, data: null, source: 'none', error: error.message || 'request failed' }
  }
}

export function roundMoney(value) {
  return Math.round(value * 100) / 100
}

// 按升数算金额：升数 × 单价。
export function calculateFuelCost(price, liters) {
  const p = Number(price)
  const amount = Number(liters)
  if (!Number.isFinite(p) || !Number.isFinite(amount) || p <= 0 || amount <= 0) return null
  return roundMoney(p * amount)
}

// 按金额算升数：金额 ÷ 单价。
export function calculateFuelLiters(price, money) {
  const p = Number(price)
  const amount = Number(money)
  if (!Number.isFinite(p) || !Number.isFinite(amount) || p <= 0 || amount <= 0) return null
  return roundMoney(amount / p)
}
