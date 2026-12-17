import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildKuaidi100OfficialUrl,
  buildKuaidi100QueryUrl,
  detectCarrier,
  fetchExpressTracking,
  getCarrier,
  needsPhoneTail,
  normalizeTrackingNumber,
  parseKuaidi100Response,
} from '../src/lib/express.js'

const SAMPLE_RESPONSE = {
  message: 'ok',
  state: '3',
  status: '200',
  data: [
    { time: '2026-12-17 10:00:00', context: '已签收，感谢使用顺丰速运' },
    { time: '2026-12-16 18:20:00', context: '快件已到达深圳' },
  ],
}

test('运单号标准化：去空格、转大写、去连字符', () => {
  assert.equal(normalizeTrackingNumber(' sf-1234 5678 '), 'SF12345678')
  assert.equal(normalizeTrackingNumber(''), '')
})

test('自动识别快递公司：顺丰、中通、圆通、申通、EMS、京东、韵达', () => {
  assert.equal(detectCarrier('SF1234567890123').code, 'shunfeng')
  assert.equal(detectCarrier('7512345678').code, 'zhongtong')
  assert.equal(detectCarrier('YT1234567890').code, 'yuantong')
  assert.equal(detectCarrier('773012345678').code, 'shentong')
  assert.equal(detectCarrier('EE123456789CN').code, 'ems')
  assert.equal(detectCarrier('JD1234567890').code, 'jd')
  assert.equal(detectCarrier('1201234567890').code, 'yunda')
  assert.equal(detectCarrier('12345'), null)
  assert.equal(detectCarrier(''), null)
})

test('顺丰与中通的部分运单需要收件人手机号后四位', () => {
  assert.equal(needsPhoneTail('shunfeng'), true)
  assert.equal(needsPhoneTail('zhongtong'), true)
  assert.equal(needsPhoneTail('yunda'), false)
  assert.equal(getCarrier('shunfeng').name, '顺丰速运')
  assert.equal(getCarrier('unknown'), null)
})

test('解析快递100 返回的状态与物流轨迹', () => {
  const parsed = parseKuaidi100Response(SAMPLE_RESPONSE, 'shunfeng', 'SF1234567890123')
  assert.equal(parsed.state, '3')
  assert.equal(parsed.stateLabel, '已签收')
  assert.equal(parsed.events.length, 2)
  assert.equal(parsed.events[0].context, '已签收，感谢使用顺丰速运')
  assert.equal(parseKuaidi100Response(null, 'shunfeng', 'SF1'), null)
})

test('快递100 查询地址与官网查询地址包含运单号', () => {
  const queryUrl = buildKuaidi100QueryUrl({
    carrierCode: 'shunfeng',
    number: 'SF1234567890123',
    phoneTail: '1234',
  })
  assert.match(queryUrl, /^https:\/\/www\.kuaidi100\.com\/query\?/)
  assert.match(queryUrl, /type=shunfeng/)
  assert.match(queryUrl, /postid=SF1234567890123/)
  assert.match(queryUrl, /phone=1234/)
  const officialUrl = buildKuaidi100OfficialUrl({
    carrierCode: 'shunfeng',
    number: 'SF1234567890123',
  })
  assert.match(officialUrl, /nu=SF1234567890123/)
})

test('查询成功返回轨迹；跨域拦截如实返回 cors-blocked，不编造轨迹', async () => {
  const okResult = await fetchExpressTracking(
    { carrierCode: 'shunfeng', number: 'SF1234567890123' },
    async () => ({ ok: true, json: async () => SAMPLE_RESPONSE }),
  )
  assert.equal(okResult.ok, true)
  assert.equal(okResult.data.stateLabel, '已签收')

  const corsResult = await fetchExpressTracking(
    { carrierCode: 'shunfeng', number: 'SF1234567890123' },
    async () => {
      throw new TypeError('Failed to fetch')
    },
  )
  assert.equal(corsResult.ok, false)
  assert.equal(corsResult.error, 'cors-blocked')
  assert.equal(corsResult.data, null)

  const notFound = await fetchExpressTracking(
    { carrierCode: 'shunfeng', number: 'SF1234567890123' },
    async () => ({
      ok: true,
      json: async () => ({ message: '查无结果', state: '0', status: '201', data: [] }),
    }),
  )
  assert.equal(notFound.ok, false)
  assert.equal(notFound.error, 'not-found')
})
