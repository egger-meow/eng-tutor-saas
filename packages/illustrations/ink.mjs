// PaperBond • cut-paper primitives. Geometry is authored here, never from user text.
export const repeat = (n, draw) => Array.from({length:n}, (_, i) => draw(i)).join('')
export const path = (d, fill='ink') => `<path d="${d}" fill="${fill}"/>`
export const stroke = (d, color='ink', width=4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`
export const box = (x,y,w,h,fill='ink',r=0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
export const oval = (x,y,rx,ry,fill='ink') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`
export const dot = (x,y,r,c) => oval(x,y,r,r,c)
export const group = (transform,art,opacity=1) => `<g transform="${transform}" opacity="${opacity}">${art}</g>`
export const at = (x,y,art,scale=1,angle=0) => group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`,art)
export const radial = (n,art) => repeat(n,i=>group('rotate('+360*i/n+')',art))
export const star = path('M0-15Q2-2 12 0Q2 2 0 15Q-2 2-12 0Q-2-2 0-15','paper')
export const colors = {
  tide:'68bcb9 f9d892 478f90 235963 102f38 fff1d3 f8bf45 e85836 74d0bc',
  apricot:'f38c62 ffdf93 c36a59 793f49 352639 fff0ce ffca49 c63139 65b6ac',
  iris:'8789c9 ffd1ae 65649e 3c477f 202244 fff0dc ffa535 e45564 69cbce',
  spruce:'afc876 ffe2a4 629271 28635a 153e3a fff6db f6b341 e65c35 a6d894',
  lagoon:'529cd4 9de4cf 457eb2 225580 112e4b fff9dc ffd252 f16644 62d3c4',
  dusk:'3e487f f49b83 714f81 413964 211f40 ffeac4 ffb74a e55368 73c5c7',
  rose:'e692a5 ffe1b1 b36485 704868 372841 fff6dc ffb646 d2394d 6bcac4',
  glacier:'94cad9 fbf1c8 639bad 36617c 163452 fffff0 f1b03b d64233 65c6ac',
  midnight:'13274d 377fa0 275878 1b3959 0c1c34 fff1cc ffc460 fa7152 74ddd9',
  ochre:'f4b450 ffe2ab d77b43 934a39 40272c fff7d8 f9cc54 d63a24 5fc6b4',
}
export function paint(svg,key) {
  const palette = colors[key].split(' ')
  const tokens = ['sky','glow','far','mid','ink','paper','gold','red','mint']
  return svg.replace(/(fill|stroke|stop-color)="([a-z]+)"/g,(match,attr,name)=>
    tokens.includes(name) ? attr+'="#'+palette[tokens.indexOf(name)]+'"' : match)
}
