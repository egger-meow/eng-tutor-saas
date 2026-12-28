import { useRef, useState, useEffect } from 'react'
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion'
import { easings } from '../motion/motion-tokens'

interface StageInfo {
  step: string
  title: string
  desc: string
  highlight: 'input' | 'core' | 'reading' | 'delivery'
}

const stages: StageInfo[] = [
  {
    step: '01',
    title: '上週卡在哪裡？',
    desc: '明明看得懂 roof 和 door，孩子卻把「屋頂上」和「門後」選反了。',
    highlight: 'input',
  },
  {
    step: '02',
    title: '找出混淆的線索',
    desc: '先確認名詞讀得懂，再把注意力移到名詞前面的介系詞。',
    highlight: 'core',
  },
  {
    step: '03',
    title: '把方位放回遊戲裡',
    desc: '讀一段遊戲音效的文章，圈出 on 和 behind，判斷腳步聲從哪裡來。',
    highlight: 'reading',
  },
  {
    step: '04',
    title: '換個場景，再看一次',
    desc: '提交後對照原句。下次換成球場，看看孩子能不能自己說出球的位置。',
    highlight: 'delivery',
  },
]

export function PersonalizationStory() {
  const containerRef = useRef<HTMLDivElement>(null)
  const programmaticLockUntilRef = useRef(0)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const reduceMotion = useReducedMotion()
  const [activeStage, setActiveStage] = useState(0)
  const [isDesktop, setIsDesktop] = useState(false)

  useEffect(() => {
    const checkDesktop = () => {
      if (typeof window !== 'undefined') {
        setIsDesktop(window.innerWidth >= 960 && window.innerHeight >= 640)
      }
    }
    checkDesktop()
    window.addEventListener('resize', checkDesktop)
    return () => window.removeEventListener('resize', checkDesktop)
  }, [])

  // Track scroll progress within the story track
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  })

  // Continuous paper transforms (compositor-only transform & opacity)
  const paperY = useTransform(scrollYProgress, [0, 0.12, 0.88, 1], [24, 0, 0, -8])
  const paperRotate = useTransform(scrollYProgress, [0, 0.15, 0.85, 1], [-0.8, 0, 0, 0.4])

  // Continuous stage property scrubbing
  const focusOpacity = useTransform(scrollYProgress, [0.22, 0.34, 0.65, 0.74], [0.45, 1, 1, 0.65])
  const focusScale = useTransform(scrollYProgress, [0.22, 0.35, 0.68, 0.74], [0.98, 1.01, 1.01, 0.99])
  const readingOpacity = useTransform(scrollYProgress, [0.44, 0.56, 0.82, 0.92], [0.5, 1, 1, 0.85])
  const readingScale = useTransform(scrollYProgress, [0.44, 0.58, 0.82, 0.92], [0.98, 1.01, 1.01, 0.99])

  // Stage 4 Unbundling (Parent sheet sliding out from underneath)
  const parentX = useTransform(scrollYProgress, [0.72, 0.90], [0, 36])
  const parentY = useTransform(scrollYProgress, [0.72, 0.90], [0, 20])
  const parentRotate = useTransform(scrollYProgress, [0.72, 0.90], [0, 2.4])
  const parentOpacity = useTransform(scrollYProgress, [0.70, 0.82], [0, 1])

  useEffect(() => {
    if (reduceMotion || !isDesktop) return
    const unsubscribe = scrollYProgress.on('change', (v) => {
      if (Date.now() < programmaticLockUntilRef.current) return
      if (v < 0.24) {
        setActiveStage(0)
      } else if (v < 0.50) {
        setActiveStage(1)
      } else if (v < 0.74) {
        setActiveStage(2)
      } else {
        setActiveStage(3)
      }
    })
    return () => unsubscribe()
  }, [scrollYProgress, reduceMotion, isDesktop])

  const handleStageClick = (idx: number) => {
    const clamped = Math.max(0, Math.min(stages.length - 1, idx))
    setActiveStage(clamped)
    if (!reduceMotion && typeof window !== 'undefined' && containerRef.current) {
      if (window.innerWidth >= 960 && window.innerHeight >= 640) {
        const rect = containerRef.current.getBoundingClientRect()
        const scrollTop = window.scrollY || document.documentElement.scrollTop
        const targetFractions = [0.08, 0.35, 0.62, 0.88]
        const scrollDistance = rect.height - window.innerHeight
        if (scrollDistance > 0) {
          programmaticLockUntilRef.current = Date.now() + 750
          const targetY = scrollTop + rect.top + targetFractions[clamped] * scrollDistance
          window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' })
        }
      }
    }
  }

  const handlePaperTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (isDesktop || event.touches.length !== 1) return
    const touch = event.touches[0]
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }

  const handlePaperTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (isDesktop || !touchStartRef.current || event.changedTouches.length !== 1) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - touchStartRef.current.x
    const dy = touch.clientY - touchStartRef.current.y
    touchStartRef.current = null
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      handleStageClick(dx < 0 ? activeStage + 1 : activeStage - 1)
    }
  }

  const useScrollMotion = isDesktop && !reduceMotion
  const currentStage = stages[activeStage]

  return (
    <div ref={containerRef} className="personalization-story-track" data-active-stage={activeStage}>
      <div className="personalization-story-sticky">
        <div className="story-layout-grid">
          {/* Left Column: Progress Narrator & Semantic Step Navigation */}
          <div className="story-control-column">
            <div className="story-badge-wrap">
              <span className="story-kicker">PERSONALIZATION LIFECYCLE</span>
              <span className="story-live-indicator">
                <span className="pulse-dot" />
                每週動態生成
              </span>
            </div>

            <h3 className="story-headline">
              一個孩子的狀況，
              <br />
              如何變成這一份的專屬教材？
            </h3>
            <p className="story-lede">
              合成示例 · 從上週的一題錯誤，看這週怎麼練、下週怎麼確認進步。
            </p>

            {/* Semantic Step Navigation */}
            <nav
              className="story-stages-nav"
              aria-label="個人化教材生成四個步驟"
              style={{ '--stage-progress': (activeStage + 1) / stages.length } as React.CSSProperties}
            >
              <div className="story-progress-rail" aria-hidden="true">
                <motion.span
                  className="story-progress-fill"
                  style={
                    useScrollMotion
                      ? { scaleY: scrollYProgress }
                      : undefined
                  }
                />
              </div>
              <ol className="story-stages-list">
                {stages.map((stage, idx) => {
                  const isActive = activeStage === idx
                  return (
                    <li key={stage.step} className="story-stage-item">
                      <button
                        type="button"
                        className={`story-stage-btn ${isActive ? 'is-active' : ''}`}
                        aria-current={isActive ? 'step' : undefined}
                        onClick={() => handleStageClick(idx)}
                      >
                        <span className="stage-step-num">{stage.step}</span>
                        <div className="stage-text-block">
                          <strong className="stage-title">{stage.title}</strong>
                          <span className="stage-desc">{stage.desc}</span>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </nav>

            <div className="story-mobile-caption" aria-live="polite">
              <div className="story-mobile-caption__copy">
                <span className="story-mobile-caption__step">{currentStage.step} / 0{stages.length} · {currentStage.title}</span>
                <p className="story-mobile-caption__desc">{currentStage.desc}</p>
              </div>
              <div className="story-mobile-caption__controls">
                <button
                  type="button"
                  className="story-mobile-step-btn"
                  aria-label="上一步"
                  disabled={activeStage === 0}
                  onClick={() => handleStageClick(activeStage - 1)}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="story-mobile-step-btn"
                  aria-label="下一步"
                  disabled={activeStage === stages.length - 1}
                  onClick={() => handleStageClick(activeStage + 1)}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Physical Paper Stack with Unbundling */}
          <div className="story-paper-column">
            <div
              className="paper-stack-container"
              onTouchStart={handlePaperTouchStart}
              onTouchEnd={handlePaperTouchEnd}
            >
              {/* Secondary Sheet (Parent Answer PDF) — Slides out underneath at Stage 4 */}
              <motion.div
                className={`paper-artifact-sheet parent-sheet ${activeStage === 3 ? 'is-unbundled' : ''}`}
                style={
                  !useScrollMotion
                    ? undefined
                    : {
                        x: parentX,
                        y: parentY,
                        rotate: parentRotate,
                        opacity: parentOpacity,
                      }
                }
                aria-hidden={activeStage < 3}
              >
                <div className="paper-sheet-header">
                  <div className="paper-identity">
                    <span className="paper-edition-tag parent-tag">PARENT ANSWER PDF</span>
                    <span className="paper-student-tag">家長專用 · 完整解答</span>
                  </div>
                  <div className="paper-date-mark">WEEK 03 GUIDE</div>
                </div>

                <div className="parent-guide-body">
                  <div className="parent-guide-callout">
                    <span className="guide-kicker">出題依據與觀察重點</span>
                    <h5 className="guide-title">先看位置，再看名詞</h5>
                    <p className="guide-text">
                      請孩子指出腳步聲的位置，比較
                      <em>on the roof</em>（接觸表面）與 <em>behind the door</em>（障礙物後方）。
                    </p>
                  </div>
                  <div className="parent-answer-key">
                    <span className="key-label">下週觀察</span>
                    <div className="key-item">
                      <strong>Where is the ball?</strong> 試著說出 on the bench 和 behind the bench 的不同。
                    </div>
                  </div>
                </div>

                <div className="paper-delivery-footer parent-footer">
                  <span className="parent-seal-tag">家長免備課 · 隨開即印</span>
                </div>
              </motion.div>

              {/* Primary Sheet (Student PDF) — Main Worksheet on top */}
              <motion.div
                className="paper-artifact-sheet student-sheet"
                style={
                  !useScrollMotion
                    ? undefined
                    : {
                        y: paperY,
                        rotate: paperRotate,
                      }
                }
                transition={{ ease: easings.paperSettle }}
              >
                {/* Top Meta Bar */}
                <div className="paper-sheet-header">
                  <div className="paper-identity">
                    <span className="paper-edition-tag">WEEK 03 · INDIVIDUAL EDITION</span>
                    <span className="paper-student-tag">國一 · 94 分鐘</span>
                  </div>
                  <div className="paper-date-mark">STUDENT WORKSHEET</div>
                </div>

                {/* Stage 1 Injected Signals */}
                <div className={`paper-signals-panel ${activeStage === 0 ? 'is-active' : ''}`}>
                  <span className="signals-label">上週錯題與本週選材</span>
                  <div className="signals-tags">
                    <span className="signal-chip alert-chip">錯題：混淆 on 和 behind</span>
                    <span className="signal-chip">方位描述</span>
                    <span className="signal-chip">空間音訊與科技</span>
                    <span className="signal-chip">籃球運動</span>
                  </div>
                </div>

                {/* Stage 2 Learning Plan Target */}
                <motion.div
                  className={`paper-focus-banner ${activeStage >= 1 ? 'focused' : ''}`}
                  style={!useScrollMotion ? undefined : { opacity: focusOpacity, scale: focusScale }}
                >
                  <span className="focus-kicker">本週學習核心目標</span>
                  <strong className="focus-title">
                    從文章辨認 on 和 behind
                  </strong>
                  <span className="focus-sub">長線對齊國中會考題型，以孩子有感的真實題材承載</span>
                </motion.div>

                {/* Stage 3 Reading Passage Preview */}
                <motion.div
                  className={`paper-reading-block ${activeStage >= 2 ? 'active-reading' : ''}`}
                  style={!useScrollMotion ? undefined : { opacity: readingOpacity, scale: readingScale }}
                >
                  <div className="reading-title-row">
                    <span className="reading-marker">READING 01</span>
                    <h4 className="reading-heading">How Does a Game Place Sound Around You?</h4>
                  </div>
                  <p className="reading-snippet">
                    When you play a competitive game, you can tell if footsteps are{' '}
                    <mark className="grammar-inline-target">on</mark> the roof or{' '}
                    <mark className="grammar-inline-target">behind</mark> the door. Your ears judge the tiny
                    time delay <mark className="grammar-inline-target">between</mark> the two audio channels...
                  </p>
                </motion.div>

                {/* Stage 4 Student Footer & Dual Delivery Stamp */}
                <div className={`paper-delivery-footer ${activeStage === 3 ? 'ready-delivery' : ''}`}>
                  <div className="dual-delivery-pills">
                    <div className="delivery-pill student">
                      <span className="pill-dot" />
                      <strong>Student PDF</strong>
                      <span>答案留空，保留獨立動筆思考</span>
                    </div>
                  </div>
                  <div className="paper-seal">
                    <span>線上讀與答 · 空白可列印</span>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
