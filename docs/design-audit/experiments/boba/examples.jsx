// Only Q1 and Q3 are transcribed from the screenshots. No keys or student data.
const cell=(responseUnitId,placeholder)=>({responseUnitId,placeholder})
export const examples=[
  {
    id:'events',
    prompt:'Put these four events from the article in order from earliest (1) to latest (4). Write the letter (A, B, C, or D) in each box. A. Anthropic tested ideas from the public in Collective Constitutional AI. B. Anthropic released Version 2 with role and character. C. Anthropic introduced Constitutional AI using written rules and AI feedback. D. Anthropic published Version 1 with four ranked values.',
    responseLayout:{type:'sequence',items:['Dec 2022','Oct 2023','Jan 2026','Dec 2026'].map((label,i)=>({
      label,...cell('date-'+i,'Letter A–D')
    }))}
  },
  {id:'choice',prompt:'Which phrase names a version?',options:['four values','Version 1','the public','a rule']},
  {
    id:'compare',
    prompt:'Compare Constitution v1 (Jan 2026) and Constitution v2 (Dec 2026) using facts from the reading. Complete the three blank boxes in the table.',
    responseLayout:{type:'table',headers:['Feature','Version 1 (Jan 2026)','Version 2 (Dec 2026)'],rows:[
      {label:'Core structure',cells:[{text:'Four ranked values'},cell('core','Two main ideas')]},
      {label:'Length comparison',cells:[cell('length','Longer or shorter?'),{text:'Shorter than v1'}]},
      {label:'New focus for agents',cells:[{text:'Not mentioned in this section'},cell('focus','One new rule for AI agents')]}
    ]}
  },
  {id:'notes',prompt:'Choose one event from Q1. Record the action and its purpose.',responseLayout:{
    type:'organizer',headers:['Event notes','In your own words'],rows:[
      {label:'Action',cells:[cell('action','What happened?')]},
      {label:'Purpose',cells:[cell('purpose','Why?')]}
    ]}},
  {id:'steps',prompt:'Describe two steps you use to compare two texts.',responseLayout:{
    type:'sequence',items:['First','Next'].map(label=>({label,...cell(label,'Write a step…')}))}},
  {id:'lines',prompt:'Which change matters most to you? Explain in two sentences.',responseLayout:{type:'lines',lineCount:3}},
  {id:'short',prompt:'Give your comparison a title.',writingLines:1},
  {id:'custom',prompt:'Write a new caption.',responseLayout:{type:'custom',caption:'From rules to character'}}
]
