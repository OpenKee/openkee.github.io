import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PROVINCES,
  buildOilPriceUrl,
  calculateFuelCost,
  calculateFuelLiters,
  fetchOilPrice,
  getFallbackOilPrice,
  isValidProvince,
  parseOilPriceResponse,
} from '../src/lib/oil-price.js'

const SAMPLE_RESPONSE = {
  code: 2000,
  msg: 'success',
  data: {
    province: '广东',
    92: { price: '8.04' },
    95: { price: '8.71' },
    98: { price: '10.71' },
    0: { price: '7.69' },
    update_date: null,
    next_adjustment: '下次油价12月24日24时调整',
    forecast: '变化率-7.26%、预计下调油价360元/吨',
    change_rate_as_of: '2026-12-17',
    working_day: 5,
    crude: { price: 82.01 },
  },
}

test('油价覆盖全国 31 个省（自治区、直辖市）', () => {
  assert.equal(PROVINCES.length, 31)
  assert.equal(new Set(PROVINCES).size, 31)
  assert.equal(isValidProvince('广东'), true)
  assert.equal(isValidProvince('香港'), false)
})

test('油价接口地址按省份编码', () => {
  assert.equal(buildOilPriceUrl('广东'), 'https://v1.apizero.cn/api/oil-price?province=%E5%B9%BF%E4%B8%9C')
})

test('解析油价接口返回的四种油号价格与调价信息', () => {
  const parsed = parseOilPriceResponse(SAMPLE_RESPONSE, '广东')
  assert.equal(parsed.province, '广东')
  assert.deepEqual(parsed.prices, { 92: 8.04, 95: 8.71, 98: 10.71, 0: 7.69 })
  assert.equal(parsed.nextAdjustment, '下次油价12月24日24时调整')
  assert.equal(parsed.forecast, '变化率-7.26%、预计下调油价360元/吨')
  assert.equal(parsed.crudePrice, 82.01)
})

test('缺少任一油号价格时解析失败', () => {
  const broken = JSON.parse(JSON.stringify(SAMPLE_RESPONSE))
  delete broken.data['95']
  assert.equal(parseOilPriceResponse(broken, '广东'), null)
  assert.equal(parseOilPriceResponse(null, '广东'), null)
})

test('接口可用时返回实时数据，失败时广东用已验证的备用价格', async () => {
  const live = await fetchOilPrice('广东', async () => ({
    ok: true,
    json: async () => SAMPLE_RESPONSE,
  }))
  assert.equal(live.ok, true)
  assert.equal(live.source, 'live')
  assert.equal(live.data.prices['92'], 8.04)

  const fallback = await fetchOilPrice('广东', async () => {
    throw new Error('network error')
  })
  assert.equal(fallback.ok, true)
  assert.equal(fallback.source, 'fallback')
  assert.equal(fallback.data.prices['92'], 8.04)

  const none = await fetchOilPrice('北京', async () => {
    throw new Error('network error')
  })
  assert.equal(none.ok, false)
  assert.equal(getFallbackOilPrice('北京'), null)
})

test('接口返回 4030 额度用完时，北京返回 quota-exceeded广东用备用价格', async () => {
  const quota = async () => ({
    ok: true,
    json: async () => ({ code: 4030, msg: 'quota exceeded', data: { limit_daily: 5, used: 7, need_key: 1 } }),
  })
  const beijing = await fetchOilPrice('北京', quota)
  assert.equal(beijing.ok, false)
  assert.equal(beijing.error, 'quota-exceeded')
  const guangdong = await fetchOilPrice('广东', quota)
  assert.equal(guangdong.ok, true)
  assert.equal(guangdong.source, 'fallback')
  const httpQuota = await fetchOilPrice('北京', async () => ({
    ok: false,
    status: 403,
    json: async () => ({ code: 4030, msg: 'quota exceeded', data: { limit_daily: 5, used: 14, need_key: 1 } }),
  }))
  assert.equal(httpQuota.ok, false)
  assert.equal(httpQuota.error, 'quota-exceeded')
})
test('加油费用计算：按升数算金额、按金额算升数', () => {
  assert.equal(calculateFuelCost(8.04, 40), 321.6)
  assert.equal(calculateFuelLiters(8.04, 321.6), 40)
  assert.equal(calculateFuelCost(8.04, 0), null)
  assert.equal(calculateFuelCost(8.04, -1), null)
  assert.equal(calculateFuelLiters(0, 100), null)
  assert.equal(calculateFuelCost('x', 40), null)
})
