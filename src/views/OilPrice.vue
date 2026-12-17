<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RefreshCw } from '@lucide/vue'
import { UiButton, UiCard, UiField, UiInput, UiPage, UiPageHead, UiSelect } from '../components/ui/index.js'
import { useT } from '../i18n.js'
import copy from '../copy/oil-price.js'
import { OIL_GRADES, PROVINCES, calculateFuelCost, calculateFuelLiters, fetchOilPrice } from '../lib/oil-price.js'

const t = useT(copy)

const province = ref('广东')
const grade = ref('92')
const mode = ref('liters')
const amount = ref('40')
const loading = ref(false)
const error = ref('')
const result = ref(null)
const source = ref('live')

const provinceOptions = computed(() => PROVINCES.map((name) => ({ value: name, label: name })))
const gradeOptions = computed(() => OIL_GRADES.map((item) => ({ value: item.key, label: item.label })))
const modeOptions = computed(() => [
  { value: 'liters', label: t.value('modeLiters') },
  { value: 'money', label: t.value('modeMoney') },
])

const selectedPrice = computed(() => {
  if (!result.value) return null
  return result.value.prices[grade.value] ?? null
})

const calcResult = computed(() => {
  if (selectedPrice.value === null) return null
  if (mode.value === 'liters') {
    const cost = calculateFuelCost(selectedPrice.value, amount.value)
    return cost === null ? null : { label: t.value('costIs'), value: `${cost.toFixed(2)} ${t.value('moneyUnit')}` }
  }
  const litres = calculateFuelLiters(selectedPrice.value, amount.value)
  return litres === null ? null : { label: t.value('litresIs'), value: `${litres.toFixed(2)} ${t.value('litresUnit')}` }
})

async function load() {
  loading.value = true
  error.value = ''
  const response = await fetchOilPrice(province.value)
  loading.value = false
  if (response.ok) {
    result.value = response.data
    source.value = response.source
  } else {
    result.value = null
    error.value = response.error === 'quota-exceeded' ? t.value('quotaExceeded') : t.value('error')
  }
}

watch(province, load)
onMounted(load)
</script>

<template>
  <UiPage>
    <UiPageHead :eyebrow="t('eyebrow')" :title="t('title')" :description="t('description')">
      <template #actions>
        <UiButton :loading="loading" @click="load">
          <RefreshCw />
          {{ t('refresh') }}
        </UiButton>
      </template>
    </UiPageHead>

    <UiCard>
      <UiField :label="t('province')">
        <UiSelect v-model="province" :options="provinceOptions" :aria-label="t('province')" />
      </UiField>

      <p v-if="loading" class="oil-status">{{ t('loading') }}</p>
      <p v-else-if="error" class="oil-status oil-error">{{ error }}</p>

      <div v-if="result" class="oil-prices">
        <div v-for="item in OIL_GRADES" :key="item.key" class="oil-price">
          <span class="oil-grade">{{ item.label }}</span>
          <span class="oil-value">{{ result.prices[item.key].toFixed(2) }}</span>
          <span class="oil-unit">{{ t('perLitre') }}</span>
        </div>
      </div>

      <dl v-if="result" class="oil-meta">
        <div>
          <dt>{{ t('updateDate') }}</dt>
          <dd>{{ result.updateDate || result.changeRateAsOf || t('unknown') }}</dd>
        </div>
        <div v-if="result.nextAdjustment">
          <dt>{{ t('nextAdjustment') }}</dt>
          <dd>{{ result.nextAdjustment }}</dd>
        </div>
        <div v-if="result.forecast">
          <dt>{{ t('forecast') }}</dt>
          <dd>{{ result.forecast }}</dd>
        </div>
        <div v-if="result.crudePrice">
          <dt>{{ t('crude') }}</dt>
          <dd>${{ result.crudePrice }}/桶</dd>
        </div>
        <div>
          <dt>{{ t('source') }}</dt>
          <dd>{{ source === 'fallback' ? t('sourceFallback') : t('sourceLive') }}</dd>
        </div>
      </dl>
      <p v-if="result && source === 'fallback'" class="oil-status">{{ t('fallbackNote') }}</p>
    </UiCard>

    <UiCard>
      <h2 class="oil-heading">{{ t('calculatorTitle') }}</h2>
      <p class="oil-hint">{{ t('calculatorHint') }}</p>
      <div class="oil-form">
        <UiField :label="t('grade')">
          <UiSelect v-model="grade" :options="gradeOptions" :aria-label="t('grade')" />
        </UiField>
        <UiField :label="t('result')">
          <UiSelect v-model="mode" :options="modeOptions" :aria-label="t('result')" />
        </UiField>
        <UiField :label="mode === 'liters' ? t('inputLitres') : t('inputMoney')">
          <UiInput
            v-model="amount"
            type="number"
            inputmode="decimal"
            min="0"
            step="0.01"
            :aria-label="mode === 'liters' ? t('inputLitres') : t('inputMoney')"
          />
        </UiField>
      </div>
      <p v-if="calcResult" class="oil-result">
        {{ calcResult.label }}：<strong>{{ calcResult.value }}</strong>
      </p>
    </UiCard>
  </UiPage>
</template>

<style scoped>
.oil-status {
  margin: 12px 0 0;
  color: var(--text-muted);
  font-size: 14px;
}
.oil-error {
  color: var(--danger);
}
.oil-prices {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}
@media (max-width: 640px) {
  .oil-prices {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.oil-price {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface-2);
}
.oil-grade {
  color: var(--text-muted);
  font-size: 13px;
}
.oil-value {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;
}
.oil-unit {
  color: var(--text-muted);
  font-size: 12px;
}
.oil-meta {
  display: grid;
  gap: 8px;
  margin: 16px 0 0;
  font-size: 14px;
}
.oil-meta > div {
  display: flex;
  gap: 12px;
}
.oil-meta dt {
  flex-shrink: 0;
  color: var(--text-muted);
}
.oil-meta dd {
  margin: 0;
}
.oil-heading {
  margin: 0;
  font-size: 18px;
}
.oil-hint {
  margin: 6px 0 0;
  color: var(--text-muted);
  font-size: 14px;
}
.oil-form {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}
@media (max-width: 640px) {
  .oil-form {
    grid-template-columns: minmax(0, 1fr);
  }
}
.oil-result {
  margin: 16px 0 0;
  font-size: 16px;
}
</style>
