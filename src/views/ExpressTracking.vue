<script setup>
import { computed, ref } from 'vue'
import { Search } from '@lucide/vue'
import {
  UiButton,
  UiCard,
  UiField,
  UiInput,
  UiPage,
  UiPageHead,
  UiSelect,
} from '../components/ui/index.js'
import { useT } from '../i18n.js'
import copy from '../copy/express-tracking.js'
import {
  CARRIERS,
  buildKuaidi100OfficialUrl,
  detectCarrier,
  fetchExpressTracking,
  getCarrier,
  needsPhoneTail,
  normalizeTrackingNumber,
} from '../lib/express.js'

const t = useT(copy)

const trackingNumber = ref('')
const carrierCode = ref('')
const phoneTail = ref('')
const loading = ref(false)
const error = ref('')
const result = ref(null)

const detectedCarrier = computed(() => detectCarrier(trackingNumber.value))
const effectiveCarrier = computed(() => {
  if (carrierCode.value) return getCarrier(carrierCode.value)
  return detectedCarrier.value
})
const carrierOptions = computed(() => [
  { value: '', label: t.value('carrierAuto') },
  ...CARRIERS.map((item) => ({ value: item.code, label: item.name })),
])
const showPhoneTailHint = computed(
  () => effectiveCarrier.value && needsPhoneTail(effectiveCarrier.value.code),
)
const officialUrl = computed(() => {
  const number = normalizeTrackingNumber(trackingNumber.value)
  if (!number) return ''
  return buildKuaidi100OfficialUrl({
    carrierCode: effectiveCarrier.value ? effectiveCarrier.value.code : '',
    number,
  })
})
const errorMessage = computed(() => {
  if (error.value === 'not-found') return t.value('notFound')
  if (error.value === 'need-carrier') return t.value('needCarrier')
  if (error.value === 'api-error') return t.value('error')
  return ''
})

async function track() {
  const number = normalizeTrackingNumber(trackingNumber.value)
  if (!number) return
  if (!effectiveCarrier.value) {
    error.value = 'need-carrier'
    return
  }
  loading.value = true
  error.value = ''
  result.value = null
  const response = await fetchExpressTracking({
    carrierCode: effectiveCarrier.value.code,
    number,
    phoneTail: phoneTail.value.trim() || undefined,
  })
  loading.value = false
  if (response.ok) {
    result.value = response.data
  } else {
    error.value = response.error
  }
}
</script>

<template>
  <UiPage>
    <UiPageHead :eyebrow="t('eyebrow')" :title="t('title')" :description="t('description')" />

    <UiCard>
      <form class="express-form" @submit.prevent="track">
        <UiField :label="t('trackingNumber')">
          <UiInput
            v-model="trackingNumber"
            :placeholder="t('trackingPlaceholder')"
            :aria-label="t('trackingNumber')"
            autocomplete="off"
          />
        </UiField>
        <UiField :label="t('carrier')">
          <UiSelect v-model="carrierCode" :options="carrierOptions" :aria-label="t('carrier')" />
        </UiField>
        <UiField :label="t('phoneTail')" :hint="showPhoneTailHint ? t('phoneTailHint') : ''">
          <UiInput
            v-model="phoneTail"
            inputmode="numeric"
            maxlength="4"
            :aria-label="t('phoneTail')"
            autocomplete="off"
          />
        </UiField>
        <UiButton type="submit" variant="primary" :loading="loading" :disabled="!trackingNumber.trim()">
          <Search />
          {{ t('track') }}
        </UiButton>
      </form>
      <p v-if="detectedCarrier && !carrierCode" class="express-detected">
        {{ t('detected') }}：{{ detectedCarrier.name }}
      </p>
      <p v-if="!result && !error" class="express-status">{{ t('empty') }}</p>
      <p v-if="loading" class="express-status">{{ t('loading') }}</p>
      <p v-if="errorMessage" class="express-status express-error">{{ errorMessage }}</p>
      <div v-if="error === 'cors-blocked'" class="express-cors">
        <p class="express-status">{{ t('corsNote') }}</p>
        <UiButton v-if="officialUrl" :href="officialUrl" target="_blank" rel="noopener">
          {{ t('openOfficial') }}
        </UiButton>
      </div>
    </UiCard>

    <UiCard v-if="result">
      <h2 class="express-heading">{{ t('status') }}</h2>
      <p class="express-state">
        <strong>{{ result.stateLabel || result.message }}</strong>
        <span v-if="effectiveCarrier"> · {{ effectiveCarrier.name }}</span>
        <span> · {{ result.number }}</span>
      </p>
      <h3 class="express-heading express-timeline-title">{{ t('timeline') }}</h3>
      <ol v-if="result.events.length" class="express-timeline">
        <li v-for="event in result.events" :key="event.time + event.context">
          <span class="express-time">{{ event.time }}</span>
          <span>{{ event.context }}</span>
        </li>
      </ol>
      <p v-else class="express-status">{{ t('noTimeline') }}</p>
      <p class="express-source">{{ t('source') }}：{{ t('sourceNote') }}</p>
    </UiCard>
  </UiPage>
</template>

<style scoped>
.express-form {
  display: grid;
  gap: 12px;
}
.express-status {
  margin: 12px 0 0;
  color: var(--text-muted);
  font-size: 14px;
}
.express-error {
  color: var(--danger);
}
.express-detected {
  margin: 12px 0 0;
  font-size: 14px;
}
.express-cors {
  margin-top: 12px;
}
.express-cors .express-status {
  margin: 0 0 12px;
}
.express-heading {
  margin: 0;
  font-size: 18px;
}
.express-state {
  margin: 10px 0 0;
  font-size: 15px;
}
.express-timeline-title {
  margin-top: 20px;
  font-size: 16px;
}
.express-timeline {
  display: grid;
  gap: 10px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
  font-size: 14px;
}
.express-timeline li {
  display: grid;
  gap: 2px;
  padding-left: 12px;
  border-left: 2px solid var(--line);
}
.express-time {
  color: var(--text-muted);
  font-size: 13px;
}
.express-source {
  margin: 16px 0 0;
  color: var(--text-muted);
  font-size: 13px;
}
</style>
