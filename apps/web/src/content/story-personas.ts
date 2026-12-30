export const STUDENT_PERSONAS = [
  {
    topic: '籃球', skill: '從情境猜字義', grade: '國一', childName: '小宇', illustration: 'last-shot',
    title: 'The Last Shot',
    before: 'Two seconds left. Leo wanted to shoot, but he saw Mia near the basket. He didn’t ',
    focus: 'hesitate', after: '. He passed her the ball.',
    note: '上週小宇忘了 hesitate（猶豫）。這次，從他最愛的球賽裡猜猜看。',
    hintTrigger: 'hesitate 是什麼意思？打開閱讀提示',
    hintBody: '先看前後兩句：剩下兩秒想投籃，看到隊友在籃下「沒有猶豫」就傳球了。',
    parentView: {
      headline: '剩兩秒，他猶豫了嗎？',
      observation: '上週小宇忘了 hesitate。這次改成最後兩秒的傳球情境，讓他從前後文猜出「猶豫」的意思。',
      nextFocus: '下週延續動詞搭配練習，看他在沒有提示時能否辨識語意。',
    },
  },
  {
    topic: '動漫', skill: '找出代名詞指誰', grade: '國二', childName: '晴晴', illustration: 'last-train',
    title: 'One More Frame',
    before: 'The train doors close. In the window, we see a girl ',
    focus: 'who is waving', after: ' goodbye. Why does the animator hold this shot for three more seconds?',
    note: '晴晴讀長句時容易漏掉主詞。這次，從動畫分鏡找出 who 指的是誰。',
    hintTrigger: '誰在揮手？打開閱讀提示',
    hintBody: '從 who 往前找，它指的是前面的 a girl。把這兩處連起來，就知道道別的人是誰。',
    parentView: {
      headline: '車窗裡，誰在揮手？',
      observation: '晴晴讀長句時容易漏掉主詞。這次把 who is waving 接在 a girl 後面，用分鏡畫面看懂誰在揮手。',
      nextFocus: '下週換成其他修飾子句，確認她能自己抓出句子主幹。',
    },
  },
  {
    topic: '海洋', skill: '讀懂語意轉折', grade: '國三', childName: '翔翔', illustration: 'deep-blue',
    title: 'A Breath of Air',
    before: '', focus: 'Although', after: ' whales spend their lives in water, they must surface to breathe. How do they manage to sleep without missing the next breath?',
    note: '翔翔上次沒看出句意轉折。這次，讀讀 although 前後有哪些反差。',
    hintTrigger: 'Although 帶來什麼轉折？打開閱讀提示',
    hintBody: '前半句「一生都在水裡」，後半句卻「必須浮上來呼吸」，although 把兩個相反的事實連起來。',
    parentView: {
      headline: '鯨魚為什麼得浮上來？',
      observation: '翔翔上次沒看出句意轉折。這次用鯨魚住在水裡卻要浮出水面換氣，讓他看見 although 的語氣反差。',
      nextFocus: '下週加入閱讀推論題，練習抓住轉折詞後面的重點。',
    },
  },
] as const
