import { founderContent } from '../../content/site'
import { FounderIntro } from './FounderIntro'

export function FounderSummary() {
  return (
    <section className="public-section founder-summary founder-composed" id="founder" aria-labelledby="founder-summary-title">
      <FounderIntro lazy />
      <div className="teacher-method">
        <div>
          <p className="overline">我的教學方式</p>
          <h2 id="founder-summary-title">從段考到會考，<br />練習讀懂每一句英文。</h2>
        </div>
        <div className="founder-story">
          <p>我是侯均頲，國中英文家教。教閱讀理解時，我重視孩子能不能指出支持答案的那一句話。同樣是選錯答案，有人卡在單字，有人沒看懂句型，也有人漏看了前後文的轉折。</p>
          <p>我把一對一教學的做法帶進紙屬英文。教材配合學校進度安排單字和文法，再依孩子的作答調整下一份練習，把容易出錯的觀念放進新文章，練習會考需要的閱讀推論。</p>
          <a href={founderContent.tutoringWebsite} target="_blank" rel="noreferrer">查看國中英文家教介紹與成績證明 ↗</a>
        </div>
      </div>
    </section>
  )
}
