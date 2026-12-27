export * from '../../../../supabase/functions/_shared/billing-catalog'

export function serviceDeadline(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return null
  const parts = new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
    second: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Taipei',
  }).formatToParts(new Date(value))
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${p.year}年${p.month}月${p.day}日 ${p.hour}:${p.minute}:${p.second}（台灣時間）`
}
