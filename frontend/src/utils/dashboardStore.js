// Cache selama tab terbuka supaya kembali ke dashboard tidak memuat ulang.
const ringkasan = new Map()
const insight = new Map()

export const getRingkasan = (kunci) => ringkasan.get(kunci) ?? null
export const setRingkasan = (kunci, data) => ringkasan.set(kunci, data)
export const getInsight = (kunci) => insight.get(kunci) ?? null
export const setInsight = (kunci, data) => insight.set(kunci, data)

export function notifyDataChanged() {
  ringkasan.clear()
  insight.clear()
  window.dispatchEvent(new Event('data-changed'))
}
