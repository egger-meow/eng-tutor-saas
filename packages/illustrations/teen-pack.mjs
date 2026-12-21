// PaperBond • paper-cut/2.1 teen-interest subject pack.
// Keeps the 12 frozen paper-cut/1 modules untouched while adding 18 crisp teen subjects.
import { at, box, colors, dot, group, oval, paint, path, radial, repeat, star, stroke } from './ink.mjs'
import { skies, horizons } from './landscape.mjs'
import { venues } from './venues.mjs'
import { frames } from './frames.mjs'
import { details } from './people.mjs'
import { layers as baseLayers, planes } from './bank.mjs'

const water = ['bay', 'harbor', 'beach', 'lake', 'river']
const built = ['street', 'rails', 'terminal', 'rooftop', 'lab', 'studio', 'library', 'cafe', 'museum', 'stage']
const dry = ['desert', 'dunes']

// Each entry: [zhName, spaceSeparatedValidVenueIds, svgArtCenteredAt(0,0)]
const teenEntries = {
  esports: [
    '電競',
    'studio stage rooftop',
    box(-112, -88, 224, 134, 'ink', 14) +
      box(-98, -74, 196, 102, 'mint', 8) +
      path('M-64 46H64L78 72H-78Z', 'ink') +
      box(-22, 46, 44, 16, 'mid') +
      box(-64, -52, 58, 42, 'paper', 6) +
      box(8, -52, 56, 42, 'gold', 6) +
      stroke('M-48 -24L-32 -40L-18 -20', 'red', 5) +
      dot(36, -31, 13, 'red') +
      box(-88, 86, 176, 30, 'paper', 15) +
      box(-74, 94, 24, 14, 'ink', 4) +
      stroke('M-62 94V108M-69 101H-55', 'paper', 3) +
      dot(46, 98, 6, 'red') +
      dot(62, 104, 6, 'gold'),
  ],
  synth: [
    '合成器',
    'studio stage rooftop',
    box(-126, -42, 252, 136, 'ink', 12) +
      box(-112, -28, 224, 42, 'mid', 6) +
      repeat(5, (i) => dot(-88 + i * 28, -7, 8, i % 2 ? 'gold' : 'red')) +
      box(48, -22, 56, 30, 'mint', 5) +
      stroke('M54 -7Q64 -20 74 -7T94 -7', 'ink', 3) +
      box(-112, 24, 224, 60, 'paper', 5) +
      repeat(10, (i) => box(-109 + i * 22, 24, 3, 60, 'ink')) +
      [0, 1, 3, 4, 5, 7, 8].map((i) => box(-94 + i * 22, 24, 14, 36, 'ink', 3)).join('') +
      box(-118, 94, 18, 22, 'far', 4) +
      box(100, 94, 18, 22, 'far', 4),
  ],
  vinyl: [
    '黑膠唱片',
    'studio cafe library',
    box(-122, -62, 244, 152, 'gold', 12) +
      box(-108, -48, 216, 124, 'paper', 8) +
      dot(-20, 14, 64, 'ink') +
      stroke('M-20 -36A50 50 0 0 1 30 14', 'mid', 3) +
      stroke('M-20 -24A38 38 0 0 1 18 14', 'mid', 3) +
      dot(-20, 14, 22, 'red') +
      dot(-20, 14, 5, 'paper') +
      stroke('M72 -32L52 28L24 38', 'ink', 8) +
      dot(74, -32, 12, 'ink') +
      dot(74, -32, 5, 'gold') +
      box(62, 54, 34, 12, 'red', 4),
  ],
  anime_desk: [
    '動畫書桌',
    'studio library rooftop',
    path('M-126 96L-98 -68H98L126 96Z', 'gold') +
      path('M-94 82L-74 -52H74L94 82Z', 'paper') +
      box(-56, -24, 112, 82, 'mint', 6) +
      dot(0, 6, 26, 'gold') +
      path('M-56 58L-8 14L56 58Z', 'mid') +
      stroke('M-34 -36H34', 'red', 5) +
      repeat(3, (i) => dot(-22 + i * 22, -36, 4, 'ink')) +
      at(96, -54, box(-8, -46, 16, 78, 'red', 6) + path('M-8 32L0 52L8 32Z', 'paper'), 1, 22) +
      box(-132, 96, 264, 18, 'ink', 5),
  ],
  manga_panel: [
    '漫畫分鏡',
    'studio cafe library',
    box(-112, -92, 224, 200, 'paper', 8) +
      box(-112, -92, 224, 200, 'none', 8) +
      stroke('M-104 -84H104V100H-104Z', 'ink', 8) +
      box(-94, -74, 112, 84, 'gold', 2) +
      box(26, -74, 68, 84, 'mint', 2) +
      box(-94, 18, 188, 72, 'red', 2) +
      stroke('M-82 -60L-20 -10M-88 -34L-32 -8M-10 -66L-58 -24', 'ink', 4) +
      oval(-42, -38, 22, 16, 'paper') +
      path('M-22 -24L-8 -16L-20 -14Z', 'paper') +
      star +
      at(58, -32, dot(0, 0, 18, 'paper') + dot(0, 0, 7, 'ink'), 0.9) +
      repeat(5, (i) => stroke(`M${-78 + i * 38} 26L${-58 + i * 34} 82`, 'paper', 4)),
  ],
  boba: [
    '珍珠奶茶',
    'street cafe park',
    path('M-56 -38H56L42 104H-42Z', 'paper') +
      path('M-52 -10H52L42 104H-42Z', 'gold') +
      box(-64, -52, 128, 16, 'red', 8) +
      box(-60, -38, 120, 8, 'ink', 3) +
      at(16, -98, box(-9, 0, 18, 128, 'mint', 5), 1, 10) +
      repeat(9, (i) => dot(-24 + (i % 3) * 24 + (i > 5 ? 6 : -3), 86 - Math.floor(i / 3) * 19, 8.5, 'ink')) +
      oval(-20, 12, 10, 26, 'paper') +
      path('M-34 -32Q0 -50 34 -32', 'ink'),
  ],
  sneakers: [
    '球鞋',
    'hoop street stadium',
    path('M-118 46Q-114 -36 -58 -68L-30 -24Q24 -12 88 22Q126 42 118 76H-118Z', 'red') +
      path('M-122 72H122V94Q122 106 104 106H-104Q-122 106 -122 94Z', 'paper') +
      box(-120, 86, 240, 8, 'ink', 3) +
      path('M-60 -62L-26 -16Q10 -6 46 10L24 38Q-38 24 -76 -18Z', 'paper') +
      repeat(4, (i) => stroke(`M${-44 + i * 16} ${-38 + i * 12}L${-26 + i * 16} ${-48 + i * 12}`, 'gold', 6)) +
      path('M-56 42Q-12 68 48 42L24 56Q-22 68 -56 54Z', 'gold'),
  ],
  pitcher_mound: [
    '投手丘',
    'stadium park campus',
    oval(0, 92, 148, 30, 'gold') +
      box(-32, 82, 64, 12, 'paper', 4) +
      dot(-22, -74, 24, 'ink') +
      path('M-46 -42Q-8 -58 26 -30L42 28L-4 44L-32 4Z', 'red') +
      stroke('M-4 32L-48 86M18 28L56 88', 'ink', 18) +
      stroke('M12 -28L66 -62', 'paper', 14) +
      dot(74, -68, 12, 'paper') +
      stroke('M68 -74Q74 -68 68 -62M80 -74Q74 -68 80 -62', 'red', 2) +
      stroke('M-34 -24L-78 -6', 'ink', 14) +
      dot(-84, -2, 16, 'gold'),
  ],
  three_pointer: [
    '三分球',
    'hoop stadium park',
    path('M-136 92Q-42 -118 92 -52', 'none') +
      stroke('M-136 92Q-42 -118 92 -52', 'gold', 7) +
      dot(-78, -28, 34, 'red') +
      stroke('M-112 -28H-44M-78 -62V6M-100 -50Q-78 -28 -100 -6M-56 -50Q-78 -28 -56 -6', 'ink', 4) +
      box(66, -78, 72, 58, 'paper', 5) +
      box(82, -62, 40, 28, 'red', 2) +
      box(48, -24, 52, 8, 'ink', 3) +
      stroke('M54 -16L62 24H86L94 -16M64 -16L70 24M84 -16L78 24', 'paper', 4) +
      at(-116, 48, star, 0.7),
  ],
  street_dance: [
    '街舞',
    'stage street park',
    dot(-6, -86, 22, 'ink') +
      box(-32, -96, 52, 12, 'red', 5) +
      path('M-24 -56L28 -42L12 18L-36 4Z', 'gold') +
      stroke('M-18 -46L-82 -76M20 -34L86 -68', 'ink', 14) +
      stroke('M-24 10L-74 72L-106 60M4 14L62 54L104 92', 'ink', 16) +
      dot(-84, -78, 9, 'paper') +
      dot(88, -70, 9, 'paper') +
      stroke('M-104 28Q-118 12 -106 -6M104 28Q118 12 106 -6', 'mint', 5) +
      oval(0, 102, 118, 12, 'mid'),
  ],
  podcast_mic: [
    '播客麥克風',
    'studio cafe library',
    box(-38, -96, 76, 116, 'ink', 38) +
      repeat(5, (i) => box(-32, -74 + i * 16, 64, 4, 'mid', 2)) +
      stroke('M-56 -22A56 56 0 0 0 56 -22', 'gold', 10) +
      box(-6, 34, 12, 46, 'ink') +
      box(-52, 80, 104, 16, 'red', 8) +
      stroke('M-84 -68Q-106 -38 -84 -8M-104 -80Q-132 -38 -104 4', 'mint', 6) +
      stroke('M84 -68Q106 -38 84 -8M104 -80Q132 -38 104 4', 'mint', 6) +
      dot(-30, 88, 4, 'paper') +
      dot(30, 88, 4, 'paper'),
  ],
  coding_screen: [
    '程式螢幕',
    'studio lab campus',
    box(-116, -84, 232, 134, 'ink', 12) +
      box(-102, -70, 204, 106, 'paper', 6) +
      box(-102, -70, 204, 20, 'mid', 4) +
      dot(-88, -60, 4, 'red') +
      dot(-74, -60, 4, 'gold') +
      dot(-60, -60, 4, 'mint') +
      box(-88, -36, 56, 10, 'red', 4) +
      box(-22, -36, 74, 10, 'mint', 4) +
      box(-74, -16, 108, 10, 'ink', 4) +
      box(-74, 4, 62, 10, 'gold', 4) +
      box(-2, 4, 82, 10, 'far', 4) +
      box(-88, 22, 44, 10, 'red', 4) +
      path('M-132 58H132L144 90H-144Z', 'gold') +
      box(-32, 66, 64, 10, 'ink', 4),
  ],
  pixel_blocks: [
    '方塊世界',
    'studio rooftop park',
    path('M-84 8L0 -36L84 8L0 52Z', 'mint') +
      path('M-84 8L0 52V112L-84 68Z', 'mid') +
      path('M84 8L0 52V112L84 68Z', 'ink') +
      path('M-44 -58L18 -90L80 -58L18 -26Z', 'gold') +
      path('M-44 -58L18 -26V24L-44 -8Z', 'red') +
      path('M80 -58L18 -26V24L80 -8Z', 'paper') +
      path('M-118 46L-64 18L-10 46L-64 74Z', 'paper') +
      path('M-118 46L-64 74V112L-118 84Z', 'gold') +
      path('M-10 46L-64 74V112L-10 84Z', 'far'),
  ],
  skate_ramp: [
    '滑板坡道',
    'park street rooftop',
    path('M-136 102V-12Q-82 76 136 92V102Z', 'gold') +
      path('M-136 -12H-110Q-62 66 136 82V92Q-82 76 -136 -12Z', 'ink') +
      at(-48, -14, box(-54, -8, 108, 14, 'red', 7) + dot(-30, 12, 9, 'ink') + dot(30, 12, 9, 'ink') + stroke('M-40 -8H40', 'paper', 3), 1, -24) +
      at(44, -56, dot(0, 0, 16, 'ink') + star, 0.8) +
      stroke('M-126 -38L-98 -56M-112 -22L-88 -34', 'mint', 5),
  ],
  concert_light: [
    '應援燈海',
    'stage stadium rooftop',
    repeat(5, (i) => {
      const x = -96 + i * 48
      const y = i % 2 ? -10 : 8
      return at(
        x,
        y,
        box(-8, 12, 16, 74, 'ink', 6) +
          oval(0, -14, 24, 30, i % 2 ? 'gold' : 'red') +
          oval(0, -14, 12, 16, 'paper'),
        1,
        (i - 2) * 9,
      )
    }) +
      at(-86, -68, star, 0.9) +
      at(0, -82, star, 1.1) +
      at(86, -64, star, 0.8) +
      box(-132, 82, 264, 24, 'mid', 8),
  ],
  ramen_bowl: [
    '拉麵',
    'street cafe studio',
    path('M-108 4H108Q96 102 0 102Q-96 102 -108 4Z', 'red') +
      box(-114, -8, 228, 16, 'ink', 8) +
      oval(0, -4, 96, 18, 'gold') +
      dot(-34, -12, 22, 'paper') +
      dot(-34, -12, 10, 'gold') +
      oval(30, -8, 28, 12, 'mid') +
      box(48, -42, 34, 42, 'ink', 4) +
      stroke('M-14 -24Q0 -62 -16 -96M22 -28Q36 -64 18 -96', 'paper', 5) +
      at(64, -52, box(-4, -54, 8, 104, 'gold', 4), 1, 24) +
      at(78, -50, box(-4, -54, 8, 104, 'ink', 4), 1, 28) +
      box(-58, 98, 116, 12, 'ink', 4),
  ],
  night_market: [
    '夜市攤位',
    'street park harbor',
    box(-112, -34, 224, 126, 'gold', 8) +
      box(-96, -18, 192, 54, 'paper', 6) +
      path('M-132 -32L-108 -84H108L132 -32Z', 'red') +
      repeat(5, (i) => box(-108 + i * 48, -84, 22, 52, 'paper', 2)) +
      repeat(4, (i) => at(-78 + i * 52, 6, oval(0, 0, 14, 18, i % 2 ? 'red' : 'gold') + box(-6, -22, 12, 6, 'ink', 2), 1)) +
      box(-122, 40, 244, 16, 'ink', 4) +
      repeat(3, (i) => dot(-64 + i * 64, 68, 12, 'paper')),
  ],
  comic_book: [
    '漫畫書',
    'library cafe studio',
    path('M-124 -52Q-62 -76 0 -46Q62 -76 124 -52V78Q62 56 0 84Q-62 56 -124 78Z', 'paper') +
      path('M-124 -52Q-62 -76 0 -46V84Q-62 56 -124 78Z', 'gold') +
      stroke('M0 -46V84', 'ink', 8) +
      box(-104, -34, 82, 44, 'red', 4) +
      box(-104, 20, 82, 34, 'paper', 4) +
      box(22, -34, 82, 52, 'mint', 4) +
      box(22, 28, 82, 26, 'ink', 4) +
      at(-62, -12, star, 0.9) +
      dot(63, -8, 16, 'gold') +
      stroke('M-126 78Q-62 58 0 88Q62 58 126 78', 'ink', 8),
  ],
}

export const teenSubjects = Object.fromEntries(
  Object.entries(teenEntries).map(([id, [name, sites, art]]) => {
    const siteList = sites.split(' ')
    for (const s of siteList) {
      if (!venues[s]) throw new RangeError(`Invalid venue "${s}" for teen subject "${id}"`)
    }
    return [id, { topic: 'teen', name, sites: siteList, art }]
  }),
)

export const teenSubjectIds = Object.keys(teenSubjects)

function allowed(key, list) {
  if (!list.includes(key)) throw new RangeError('Incompatible illustration layer: ' + key)
  return key
}

export function teenOptions(subject, venue) {
  const sites = teenSubjects[allowed(subject, teenSubjectIds)].sites
  allowed(venue, sites)
  allowed(venue, baseLayers.venue)
  const wet = water.includes(venue)
  const indoor = built.includes(venue)
  return {
    ...baseLayers,
    subject: teenSubjectIds,
    venue: sites,
    horizon: baseLayers.horizon.filter((h) => (wet ? !dry.includes(h) : h !== 'port')),
    frame: baseLayers.frame.filter(
      (f) => (wet || !['eddy', 'bank'].includes(f)) && (!indoor || !['grass', 'hedge', 'stones', 'fern', 'blooms'].includes(f)),
    ),
  }
}

export function deckTeen({ subject, venue, seed = 0 } = {}) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid seed')
  const ids = subject === undefined ? teenSubjectIds : [allowed(subject, teenSubjectIds)]
  const pool = ids.flatMap((id) =>
    teenSubjects[id].sites
      .filter((site) => venue === undefined || venue === site)
      .map((site) => {
        const choices = teenOptions(id, site)
        const count = choices.detail.length * choices.sky.length * choices.frame.length * choices.horizon.length
        return { subject: id, venue: site, choices, count }
      }),
  )
  if (!pool.length) throw new RangeError('No matching teen illustration')
  const size = Math.min(...pool.map((slot) => slot.count)) * pool.length
  return {
    size,
    at(i) {
      if (!Number.isSafeInteger(i) || i < 0 || i >= size) throw new RangeError('Outside deck')
      const slot = pool[((i % pool.length) * 1009 + seed) % pool.length]
      let n = (Math.floor(i / pool.length) * 10009 + seed) % slot.count
      const take = (list) => {
        const v = list[n % list.length]
        n = Math.floor(n / list.length)
        return v
      }
      return {
        subject: slot.subject,
        venue: slot.venue,
        detail: take(slot.choices.detail),
        sky: take(slot.choices.sky),
        horizon: take(slot.choices.horizon),
        frame: take(slot.choices.frame),
        palette: baseLayers.palette[(i * 7 + seed) % baseLayers.palette.length],
        facing: baseLayers.facing[(Math.floor(i / 3) + seed) % 2],
      }
    },
  }
}

const defs = `<defs>
<linearGradient id="air" x2="0" y2="1"><stop stop-color="sky"/><stop offset="1" stop-color="glow"/></linearGradient>
<pattern id="print" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="2" cy="2" r="1.05" fill="ink"/></pattern>
</defs>`

export function renderTeen(recipe, only) {
  const { subject, venue, sky, horizon, frame, palette, facing, detail } = recipe
  const choices = teenOptions(subject, venue)
  for (const [key, list] of Object.entries(choices)) allowed(recipe[key], list)
  if (only !== undefined) allowed(only, planes)
  const art = {
    sky: box(0, 0, 720, 260, 'url(#air)') + skies[sky],
    horizon: horizons[horizon],
    venue:
      venues[venue] +
      path('M0 308L720 288V400H0Z', 'mid') +
      path('M0 335L720 296V400H0Z') +
      path('M0 350L720 300V400H0Z', 'far'),
    detail: detail === 'quiet' ? '' : oval(205, 317, 49, 5) + at(205, 315, details[detail], 0.87),
    subject:
      oval(489, 363, 147, 10) +
      at(493, 222, facing === 'west' ? group('scale(-1 1)', teenSubjects[subject].art) : teenSubjects[subject].art),
    frame: frames[frame],
    grain: group('', box(0, 0, 720, 400, 'url(#print)'), 0.21),
  }
  const scene = only === undefined ? planes.map((key) => art[key]).join('') : art[only]
  return paint(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 400" stroke-linecap="round" stroke-linejoin="round">' +
      defs +
      (facing === 'west' ? group('translate(720 0) scale(-1 1)', scene) : scene) +
      '</svg>',
    palette,
  )
}
