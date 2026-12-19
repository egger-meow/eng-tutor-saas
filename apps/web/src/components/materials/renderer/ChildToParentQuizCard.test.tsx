import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChildToParentQuizCard, readChildToParentQuiz } from './ChildToParentQuizCard'

describe('ChildToParentQuizCard', () => {
  it('validates and renders a real child-to-parent quiz payload', () => {
    const quiz = readChildToParentQuiz({
      childToParentQuiz: {
        questionZh: '為什麼飛機窗戶大多設計成圓角？',
        optionsZh: ['比較好看', '減少應力集中', '比較省玻璃'],
        correctIndex: 1,
        funFactZh: '方角在高空壓力變化下容易產生裂縫，圓角可以分散應力。',
      },
    })
    expect(quiz).not.toBeNull()

    const html = renderToStaticMarkup(<ChildToParentQuizCard quiz={quiz} />)
    expect(html).toContain('🏆 換你當老師！')
    expect(html).toContain('為什麼飛機窗戶大多設計成圓角？')
    expect(html).toContain('減少應力集中')
  })

  it('returns null when quiz payload is missing or invalid', () => {
    expect(readChildToParentQuiz({})).toBeNull()
    expect(readChildToParentQuiz({ childToParentQuiz: { questionZh: 'x', optionsZh: ['only one'], correctIndex: 0 } })).toBeNull()
    expect(renderToStaticMarkup(<ChildToParentQuizCard quiz={null} />)).toBe('')
  })
})
