import { useState } from 'react'
import { TextShimmer } from '../motion/TextShimmer'
import { handleInternalLink } from '../../app/use-route'
import type { Route } from '../../app/routes'
import type { SeasonalTheme } from '../../lib/seasonal-theme'

type RouteName = Route['name']

const EXCLUDED_ROUTES = new Set<RouteName>([
  'study',
  'study-material',
  'material',
  'authenticated-material',
  'pay',
  'auth-callback',
])

type LunarNewYearDecorProps = {
  theme: SeasonalTheme
  routeName: RouteName
}

/**
 * Editorial Lunar New Year festive ribbon and subtle SVG paper-cut lantern accent.
 * Excluded on study/reading surfaces so student focus is never disrupted.
 */
export function LunarNewYearDecor({ theme, routeName }: LunarNewYearDecorProps) {
  const [dismissed, setDismissed] = useState(false)

  if (theme !== 'lunar-new-year' || EXCLUDED_ROUTES.has(routeName)) {
    return null
  }

  return (
    <>
      {!dismissed && (
        <aside className="cny-launch-ribbon" aria-label="新春釋出公告">
          <span className="cny-ribbon-badge">
            <TextShimmer>新春特別企劃</TextShimmer>
          </span>
          <p className="cny-ribbon-copy">
            紙屬英文新春大釋出｜每位孩子第一份個人化英文教材免費體驗、免綁卡。
          </p>
          <a
            className="cny-ribbon-cta"
            href="/#onboarding"
            onClick={handleInternalLink}
          >
            立即領取體驗 →
          </a>
          <button
            type="button"
            className="cny-ribbon-close"
            aria-label="關閉新春公告"
            onClick={() => setDismissed(true)}
          >
            ×
          </button>
        </aside>
      )}

      <svg
        className="cny-corner-ornament"
        viewBox="0 0 64 104"
        fill="none"
        aria-hidden="true"
      >
        <line x1="32" y1="0" x2="32" y2="14" stroke="#c4933f" strokeWidth="1.5" />
        <rect x="23" y="14" width="18" height="4" rx="1.5" fill="#c4933f" />
        <ellipse cx="32" cy="40" rx="18" ry="22" fill="#a82824" stroke="#e8c373" strokeWidth="1.5" />
        <ellipse cx="32" cy="40" rx="9" ry="22" stroke="#e8c373" strokeWidth="1" strokeOpacity="0.65" />
        <line x1="14" y1="40" x2="50" y2="40" stroke="#e8c373" strokeWidth="1" strokeOpacity="0.5" />
        <rect x="24" y="62" width="16" height="4" rx="1.5" fill="#c4933f" />
        <line x1="28" y1="66" x2="26" y2="88" stroke="#c4933f" strokeWidth="1.2" />
        <line x1="32" y1="66" x2="32" y2="94" stroke="#a82824" strokeWidth="1.4" />
        <line x1="36" y1="66" x2="38" y2="88" stroke="#c4933f" strokeWidth="1.2" />
      </svg>
    </>
  )
}
