export const KUAIDI100_QUERY_URL = 'https://www.kuaidi100.com/query'
export const KUAIDI100_AUTO_URL = 'https://www.kuaidi100.com/autonumber/autoComNum'

export const CARRIERS = [
  { code: 'shunfeng', name: '顺丰速运', nameEn: 'SF Express' },
  { code: 'zhongtong', name: '中通快递', nameEn: 'ZTO Express' },
  { code: 'yuantong', name: '圆通速递', nameEn: 'YTO Express' },
  { code: 'shentong', name: '申通快递', nameEn: 'STO Express' },
  { code: 'yunda', name: '韵达速递', nameEn: 'Yunda Express' },
  { code: 'jd', name: '京东快递', nameEn: 'JD Logistics' },
  { code: 'ems', name: 'EMS', nameEn: 'EMS' },
  { code: 'debang', name: '德邦快递', nameEn: 'Deppon Express' },
  { code: 'jtexpress', name: '极兔速递', nameEn: 'J&T Express' },
  { code: 'baishi', name: '百世快递', nameEn: 'Best Express' },
]

// 顺丰与中通的部分运单需要收件人手机号后四位才能查询。
export const CARRIERS_NEEDING_PHONE_TAIL = ['shunfeng', 'zhongtong']

export function needsPhoneTail(carrierCode) {
  return CARRIERS_NEEDING_PHONE_TAIL.includes(carrierCode)
}

export function getCarrier(code) {
  return CARRIERS.find((carrier) => carrier.code === code) || null
}

export function normalizeTrackingNumber(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '')
}

// 启发式识别：只用运单号前缀与长度判断，用户可手动更正快递公司。
export function detectCarrier(raw) {
  const number = normalizeTrackingNumber(raw)
  if (!number) return null
  if (/^SF\d{13}$/.test(number)) return getCarrier('shunfeng')
  if (/^[A-Z]{2}\d{9}CN$/.test(number)) return getCarrier('ems')
  if (/^JD[A-Z0-9]{8,}$/.test(number)) return getCarrier('jd')
  if (/^YT\d{8,}$/.test(number)) return getCarrier('yuantong')
  if (/^DP\d{6,}$/.test(number)) return getCarrier('debang')
  if (/^JT\d{10,}$/.test(number)) return getCarrier('jtexpress')
  if (/^77[34]\d{8,10}$/.test(number)) return getCarrier('shentong')
  if (/^(75|76|77|78)\d{8}$/.test(number) || /^(75|76|77|78)\d{10}$/.test(number)) {
    return getCarrier('zhongtong')
  }
  if (/^8[012]\d{8}$/.test(number)) return getCarrier('yuantong')
  if (/^1[23]0\d{10}$/.test(number) || /^43\d{10}$/.test(number)) return getCarrier('yunda')
  if (/^\d{13}$/.test(number)) return getCarrier('yunda')
  return null
}

export const EXPRESS_STATE_LABELS = {
  0: '在途',
  1: '已揽收',
  2: '疑难件',
  3: '已签收',
  4: '已退签',
  5: '派件中',
  6: '已退回',
  7: '转投',
}

export function buildKuaidi100QueryUrl({ carrierCode, number, phoneTail }) {
  const params = new URLSearchParams({
    type: carrierCode,
    postid: number,
    temp: String(Math.random()),
  })
  if (phoneTail) params.set('phone', phoneTail)
  return `${KUAIDI100_QUERY_URL}?${params.toString()}`
}

export function buildKuaidi100OfficialUrl({ carrierCode, number }) {
  const params = new URLSearchParams({ nu: number })
  if (carrierCode) params.set('com', carrierCode)
  return `https://www.kuaidi100.com/chaxun?${params.toString()}`
}

export function parseKuaidi100Response(json, carrierCode, number) {
  if (!json || typeof json !== 'object') return null
  const state = String(json.state ?? '')
  const events = Array.isArray(json.data)
    ? json.data.map((item) => ({ time: item.time || item.ftime || '', context: item.context || '' }))
    : []
  return {
    carrierCode,
    number,
    status: json.status || null,
    message: json.message || '',
    state,
    stateLabel: EXPRESS_STATE_LABELS[state] || '',
    events,
  }
}

export async function fetchExpressTracking(
  { carrierCode, number, phoneTail },
  fetchImpl = fetch,
) {
  const cleanNumber = normalizeTrackingNumber(number)
  if (!cleanNumber || !carrierCode) {
    return { ok: false, data: null, error: 'missing-input' }
  }
  try {
    const response = await fetchImpl(
      buildKuaidi100QueryUrl({ carrierCode, number: cleanNumber, phoneTail }),
    )
    if (!response.ok) return { ok: false, data: null, error: 'api-error' }
    const parsed = parseKuaidi100Response(await response.json(), carrierCode, cleanNumber)
    if (!parsed) return { ok: false, data: null, error: 'api-error' }
    if (parsed.status && parsed.status !== '200') {
      return { ok: false, data: parsed, error: 'not-found' }
    }
    return { ok: true, data: parsed, error: null }
  } catch (error) {
    // 浏览器跨域拦截会以 TypeError 失败：不编造物流轨迹，如实告知。
    if (error instanceof TypeError) return { ok: false, data: null, error: 'cors-blocked' }
    return { ok: false, data: null, error: 'api-error' }
  }
}
