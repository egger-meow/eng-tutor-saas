// Zero-dependency, XSS-safe, grayscale-printable deterministic SVG Concept Infographics.
// Supports 4 layouts: timeline | compare | process | stat.

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function truncate(text, max) {
  const s = String(text ?? '').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

function renderTimeline(diagram) {
  const items = Array.isArray(diagram.items) ? diagram.items.slice(0, 6) : []
  if (items.length === 0) return null
  const W = 640
  const rowH = 54
  const H = 68 + items.length * rowH
  const nodes = items.map((item, idx) => {
    const y = 70 + idx * rowH
    return [
      idx < items.length - 1 ? `<line x1="48" y1="${y + 10}" x2="48" y2="${y + rowH - 10}" stroke="#173e37" stroke-width="2" stroke-dasharray="3 3"/>` : '',
      `<circle cx="48" cy="${y}" r="8" fill="#173e37"/>`,
      `<text x="48" y="${y + 4}" text-anchor="middle" font-size="9" font-weight="700" fill="#ffffff">${idx + 1}</text>`,
      `<text x="72" y="${y - 4}" font-size="12.5" font-weight="700" fill="#172d29">${esc(truncate(item.label, 38))}</text>`,
      `<text x="72" y="${y + 14}" font-size="11" fill="#4a4640">${esc(truncate(item.detail, 64))}</text>`,
    ].join('')
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(diagram.titleZh)}">
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="8" fill="#faf8f3" stroke="#173e37" stroke-width="1.5"/>
  <rect x="1" y="1" width="${W - 2}" height="38" rx="8" fill="#173e37"/>
  <rect x="1" y="25" width="${W - 2}" height="14" fill="#173e37"/>
  <text x="18" y="25" font-size="13" font-weight="700" fill="#ffffff" font-family="Noto Sans TC, Microsoft JhengHei, Arial, sans-serif">TIMELINE · ${esc(truncate(diagram.titleZh, 44))}</text>
  <g font-family="Noto Sans TC, Microsoft JhengHei, Arial, sans-serif">${nodes}</g>
</svg>`
}

function renderCompare(diagram) {
  const rows = Array.isArray(diagram.rows) ? diagram.rows.slice(0, 6) : []
  if (rows.length === 0) return null
  const W = 640
  const rowH = 44
  const H = 88 + rows.length * rowH
  const body = rows.map((row, idx) => {
    const y = 78 + idx * rowH
    const bg = idx % 2 === 0 ? '#ffffff' : '#f3efe6'
    return [
      `<rect x="12" y="${y}" width="${W - 24}" height="${rowH - 4}" rx="4" fill="${bg}" stroke="#d8cdbd" stroke-width="1"/>`,
      `<text x="24" y="${y + 24}" font-size="11.5" font-weight="700" fill="#173e37">${esc(truncate(row.aspect, 16))}</text>`,
      `<text x="164" y="${y + 24}" font-size="11" fill="#1f2421">${esc(truncate(row.left, 28))}</text>`,
      `<line x1="398" y1="${y + 6}" x2="398" y2="${y + rowH - 10}" stroke="#c9bfb0" stroke-width="1"/>`,
      `<text x="410" y="${y + 24}" font-size="11" fill="#1f2421">${esc(truncate(row.right, 28))}</text>`,
    ].join('')
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(diagram.titleZh)}">
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="8" fill="#faf8f3" stroke="#173e37" stroke-width="1.5"/>
  <rect x="1" y="1" width="${W - 2}" height="38" rx="8" fill="#173e37"/>
  <rect x="1" y="25" width="${W - 2}" height="14" fill="#173e37"/>
  <text x="18" y="25" font-size="13" font-weight="700" fill="#ffffff" font-family="Noto Sans TC, Microsoft JhengHei, Arial, sans-serif">COMPARE · ${esc(truncate(diagram.titleZh, 44))}</text>
  <g font-family="Noto Sans TC, Microsoft JhengHei, Arial, sans-serif">
    <text x="24" y="64" font-size="11" font-weight="700" fill="#6c645c">面向</text>
    <text x="164" y="64" font-size="12" font-weight="700" fill="#173e37">${esc(truncate(diagram.leftTitle, 24))}</text>
    <text x="410" y="64" font-size="12" font-weight="700" fill="#765d42">${esc(truncate(diagram.rightTitle, 24))}</text>
    ${body}
  </g>
</svg>`
}

function renderProcess(diagram) {
  const steps = Array.isArray(diagram.steps) ? diagram.steps.slice(0, 6) : []
  if (steps.length === 0) return null
  const W = 640
  const pad = 16
  const gap = 14
  const count = steps.length
  const boxW = Math.floor((W - pad * 2 - gap * (count - 1)) / count)
  const H = count <= 4 ? 156 : 172
  const cards = steps.map((item, idx) => {
    const x = pad + idx * (boxW + gap)
    const arrow = idx < count - 1
      ? `<polygon points="${x + boxW + 2},92 ${x + boxW + gap - 2},98 ${x + boxW + 2},104" fill="#765d42"/>`
      : ''
    return [
      `<rect x="${x}" y="54" width="${boxW}" height="${H - 70}" rx="6" fill="#ffffff" stroke="#173e37" stroke-width="1.3"/>`,
      `<circle cx="${x + 18}" cy="74" r="10" fill="#173e37"/>`,
      `<text x="${x + 18}" y="78" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">${idx + 1}</text>`,
      `<text x="${x + 10}" y="102" font-size="11.5" font-weight="700" fill="#172d29">${esc(truncate(item.step, Math.max(8, Math.floor(boxW / 10))))}</text>`,
      item.detail ? `<text x="${x + 10}" y="122" font-size="9.5" fill="#4a4640">${esc(truncate(item.detail, Math.max(10, Math.floor(boxW / 7))))}</text>` : '',
      arrow,
    ].join('')
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(diagram.titleZh)}">
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="8" fill="#faf8f3" stroke="#173e37" stroke-width="1.5"/>
  <rect x="1" y="1" width="${W - 2}" height="38" rx="8" fill="#173e37"/>
  <rect x="1" y="25" width="${W - 2}" height="14" fill="#173e37"/>
  <text x="18" y="25" font-size="13" font-weight="700" fill="#ffffff" font-family="Noto Sans TC, Microsoft JhengHei, Arial, sans-serif">PROCESS · ${esc(truncate(diagram.titleZh, 44))}</text>
  <g font-family="Noto Sans TC, Microsoft JhengHei, Arial, sans-serif">${cards}</g>
</svg>`
}

function renderStat(diagram) {
  const stats = Array.isArray(diagram.stats) ? diagram.stats.slice(0, 6) : []
  if (stats.length === 0) return null
  const W = 640
  const rowH = 44
  const H = 64 + stats.length * rowH
  const barMaxW = 280
  const rows = stats.map((st, idx) => {
    const y = 60 + idx * rowH
    const pct = typeof st.barPercent === 'number' ? Math.max(4, Math.min(100, st.barPercent)) : 65
    const barW = Math.round((pct / 100) * barMaxW)
    const fill = idx % 2 === 0 ? '#173e37' : '#765d42'
    return [
      `<text x="20" y="${y + 20}" font-size="11.5" font-weight="700" fill="#1f2421">${esc(truncate(st.label, 24))}</text>`,
      `<rect x="220" y="${y + 8}" width="${barMaxW}" height="16" rx="4" fill="#e6dfd2"/>`,
      `<rect x="220" y="${y + 8}" width="${barW}" height="16" rx="4" fill="${fill}"/>`,
      `<text x="514" y="${y + 21}" font-size="12.5" font-weight="700" fill="${fill}">${esc(truncate(st.value, 16))}</text>`,
    ].join('')
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(diagram.titleZh)}">
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="8" fill="#faf8f3" stroke="#173e37" stroke-width="1.5"/>
  <rect x="1" y="1" width="${W - 2}" height="38" rx="8" fill="#173e37"/>
  <rect x="1" y="25" width="${W - 2}" height="14" fill="#173e37"/>
  <text x="18" y="25" font-size="13" font-weight="700" fill="#ffffff" font-family="Noto Sans TC, Microsoft JhengHei, Arial, sans-serif">DATA SNAPSHOT · ${esc(truncate(diagram.titleZh, 40))}</text>
  <g font-family="Noto Sans TC, Microsoft JhengHei, Arial, sans-serif">${rows}</g>
</svg>`
}

export function renderConceptDiagramSvg(diagram) {
  if (!diagram || typeof diagram !== 'object' || diagram.type !== 'diagram') return null
  switch (diagram.kind) {
    case 'timeline': return renderTimeline(diagram)
    case 'compare': return renderCompare(diagram)
    case 'process': return renderProcess(diagram)
    case 'stat': return renderStat(diagram)
    default: return null
  }
}

export function conceptDiagramUrl(diagram) {
  const svg = renderConceptDiagramSvg(diagram)
  return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null
}
