// From repo root: node docs/design-audit/experiments/boba/build.cjs
const fs = require('node:fs')
const path = require('node:path')
const tsx = require.resolve('tsx', { paths: ['./packages/worker'] })
const { build } = require(require.resolve('esbuild', { paths: [tsx] }))
const packet = require('../../../../content/golden-week1/g7-support-boba-tapioca-v3.json')
const web = path.resolve('apps/web')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8')

async function preview() {
  const { outputFiles } = await build({
    entryPoints: [path.join(__dirname, 'page.jsx')],
    bundle: true, minify: true, write: false, outfile: 'preview.js',
    nodePaths: [path.join(web, 'node_modules')], jsx: 'automatic',
    define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
    plugins: [{ name: 'local-lesson', setup(ctx) {
      ctx.onResolve({filter: /^lesson$/}, () => ({path:'lesson', namespace:'student'}))
      ctx.onLoad({filter: /.*/, namespace:'student'}, () => ({
        contents: JSON.stringify({title:packet.title, lesson:packet.canonicalSource.studentLesson}), loader:'json'
      }))
      ctx.onResolve({filter:/^\.\/QuestionRenderer$/}, () => ({path:path.join(__dirname,'items.jsx')}))
      ctx.onResolve({filter:/^\/illustrations\//}, args => ({
        path:path.join(web,'public',args.path.split('#')[0]), suffix:args.path.includes('#')?'#still':''
      }))
      ctx.onResolve({filter:/.*/}, args => args.kind==='url-token' ? {path:'empty',namespace:'blank'} : undefined)
      ctx.onLoad({filter:/.*/,namespace:'blank'}, () => ({contents:'',loader:'dataurl'}))
    }}], loader:{'.svg':'dataurl'}
  })
  const get = ext => outputFiles.find(f => f.path.endsWith(ext)).text
  fs.mkdirSync('output',{recursive:true})
  for(const name of ['boba','templates']) fs.writeFileSync('output/'+name+'.html', `<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="connect-src 'none'">
<title>${name==='boba'?packet.title:'課堂實戰'} · 紙屬英文</title>
<style>${get('.css')}\n${read('ink.css')}</style><body><div id="root"></div>
<script>${get('.js').replaceAll('</script','<\\/script')}</script></body></html>`)
}
preview()
