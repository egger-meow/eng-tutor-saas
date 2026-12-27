import { founderContent } from '../../content/site'

export function FounderIntro({ lazy = false }: { lazy?: boolean }) {
  return (
    <div className="teacher-intro">
      <div className="teacher-identity">
        <p className="overline">國中英文家教・紙屬英文創作者</p>
        <p className="teacher-name"><strong>JJmow 老師</strong> {founderContent.name}</p>
        <p className="teacher-motto">我可以，<br />你也可以。</p>
      </div>
      <div className="teacher-photo">
        <img className="founder-brand-art" src={founderContent.portraitPath} alt="侯均頲（JJmow 老師）" width="1024" height="1536" loading={lazy ? 'lazy' : 'eager'} />
      </div>
      <div className="teacher-background">
        <ul>{founderContent.credentials.map(item => <li key={item}>{item}</li>)}</ul>
        <p>陽明交通大學數據科學與工程研究所碩士班<br />管理科學與資訊工程雙主修</p>
      </div>
    </div>
  )
}
