import { founderContent } from '../../content/site'
import { FounderIntro } from './FounderIntro'

export function FounderSummary() {
  return (
    <section className="public-section founder-summary founder-composed" id="founder" aria-labelledby="founder-summary-title">
      <FounderIntro lazy />
      <div className="teacher-method">
        <div>
          <p className="overline">教學理念</p>
          <h2 id="founder-summary-title">從段考到會考，<br />練習讀懂每一句英文。</h2>
        </div>
        <div className="founder-story">
          <p>我是侯均頲，國中英文家教。教閱讀時，我最重視孩子能不能指出支持答案的那一句。同樣選錯，有人卡在單字，有人沒看懂句型，也有人漏看了轉折。</p>
          <p>紙屬英文把一對一教學的做法放進每份教材：配合學校進度安排單字與文法，再依孩子的作答，把容易錯的觀念放進新文章裡重新練習。</p>
          <a href={founderContent.tutoringWebsite} target="_blank" rel="noreferrer">查看家教介紹與成績證明 ↗</a>
        </div>
      </div>
    </section>
  )
}
