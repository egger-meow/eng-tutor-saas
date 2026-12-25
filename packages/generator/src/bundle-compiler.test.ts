import { describe, it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  compileProductionBundle,
  computeFrozen201Hashes,
  computeFrozen210Hashes,
  computeFrozen220Hashes,
  computeFrozen230Hashes,
  computeFrozen240Hashes,
  computeFrozen250Hashes,
  computeFrozen260Hashes,
  computeFrozen270Hashes,
  computeFrozen280Hashes,
  computeFrozen2100Hashes,
  computeFrozen2101Hashes,
  computeFrozen2110Hashes,
  computeFrozen2120Hashes,
  computeFrozen2130Hashes,
  computeFrozen2131Hashes,
  computeFrozen2132Hashes,
  computeFrozen2140Hashes,
  computeFrozen2160Hashes,
  computeFrozen300Hashes,
  computeFrozen310Hashes,
  computeFrozen320Hashes,
  REPO_ROOT,
} from './bundle-compiler.js'

describe('bundle-compiler', () => {
  it('generates a compact deterministic 3.3.0 production bundle (<= 33KB) with no historical overlay sediment', async () => {
  const bundlePath = resolve(REPO_ROOT, 'packages/generator/bundles/production-authoring-bundle.md')
  const existingBundle = await readFile(bundlePath, 'utf8')
  const freshBundle = await compileProductionBundle(REPO_ROOT)

  expect(freshBundle.content.replace(/\r\n/g, '\n')).toBe(existingBundle.replace(/\r\n/g, '\n'))
  expect(freshBundle.content.length).toBeLessThanOrEqual(33000)
  expect(freshBundle.metadata.schemaVersion).toBe('3.0.0')
  expect(freshBundle.metadata.promptVersion).toBe('3.3.0')
  expect(freshBundle.metadata.bundleVersion).toBe('3.3.0-prod')
  expect(freshBundle.metadata.engineVersion).toBe('2.3.0')
  expect(Object.keys(freshBundle.metadata.sourceHashes).length).toBe(14)
  expect(freshBundle.metadata.sourceHashes).toHaveProperty('packages/generator/curriculum/constitution.md')
  expect(freshBundle.metadata.sourceHashes).toHaveProperty('packages/generator/src/compact-schema-contract.ts')
  expect(freshBundle.metadata.sourceHashes).toHaveProperty('packages/generator/quality-profiles/gpt-editorial.md')
  expect(freshBundle.metadata.sourceHashes).toHaveProperty('packages/generator/prompts/3.3.0/01-plan.md')
  expect(freshBundle.metadata.sourceHashes).toHaveProperty('packages/generator/prompts/3.3.0/03-critic.md')
  expect(freshBundle.metadata.sourceHashes).not.toHaveProperty('packages/generator/prompts/2.4.0/01-plan.md')
  expect(freshBundle.metadata.sourceHashes).not.toHaveProperty('packages/generator/prompts/2.10.1/03-critic.md')
  expect(freshBundle.content).toContain('Source -> Fact -> Claim')
  expect(freshBundle.content).toContain('exact entity/version/mode -> exact capability/behavior -> exact control flow/condition/limit/qualifier')
  expect(freshBundle.content).toContain('A source being broadly about the same product or organization is not enough')
  expect(freshBundle.content).toContain('Illustration Catalog (paper-cut/2.1')
  expect(freshBundle.content).toContain('hookPitch')
  expect(freshBundle.content).toContain('wtfFact')
  expect(freshBundle.content).toContain('reader-pull')
  expect(freshBundle.content).toContain('CAP is the quality floor, not a mold')
  expect(freshBundle.content).toContain('responseLayout')
  expect(freshBundle.content).toContain('### Canonical CAP Assessment Plan Contract')
  expect(freshBundle.content).not.toContain('Prompt 01 Overlay:')
  expect(freshBundle.content).not.toContain('Prompt 03 Overlay:')
  expect(freshBundle.content).not.toContain('Require ≥7 genuinely new lexical units')
  expect(freshBundle.content).not.toContain('Curriculum Version 2.2.0, Prompt Version 2.4.0')
  expect(freshBundle.content).not.toContain('copyGuardHashes')
})

  it('embeds the exact machine-readable CAP assessment-plan contract', async () => {
    const freshBundle = await compileProductionBundle(REPO_ROOT)
    expect(freshBundle.content).toContain('### Canonical CAP Assessment Plan Contract')
    for (const key of ['learningObjective', 'targetLanguageDifficulty', 'targetCognitiveDepth', 'intentionalRecall']) {
      expect(freshBundle.content).toContain(`"${key}"`)
    }
    expect(freshBundle.content).toContain('"borrowedDesignPrinciples"')
    expect(freshBundle.content).toContain('"synthesizedDesignPrinciples"')
    expect(freshBundle.content).toContain('"benchmarkQualities"')
    expect(freshBundle.content).toContain('"noveltyRationale"')
  })

  it('keeps privacy-safe public research in the local production contract', async () => {
    const schedule = await readFile(resolve(REPO_ROOT, 'docs/local-codex-production-authoring.md'), 'utf8')
    expect(schedule).toContain('Private contexts and candidate packages')
    expect(schedule).not.toContain('Supabase ChatGPT connector is required')
  })

  it('uses one authoritative claim as the first production mutation without catalog preflight', async () => {
    const runner = await readFile(resolve(REPO_ROOT, 'packages/worker/src/local-codex-authoring.ts'), 'utf8')
    expect(runner.match(/worker_claim_local_authoring_batch/gu)).toHaveLength(1)
    expect(runner).not.toContain('chatgpt_recover_claimed_generation_batch')
    expect(runner).not.toContain('OPENAI_API_KEY')
  })

  it('submits serialized text through v2 and keeps ambiguous recovery fail-closed', async () => {
    const runner = await readFile(resolve(REPO_ROOT, 'packages/worker/src/authoring-pipeline.ts'), 'utf8')
    expect(runner).toContain('worker_submit_local_curriculum_package')
    expect(runner).toContain('worker_local_curriculum_submission_status')
    expect(runner).toContain('worker_release_local_unsubmitted_claim')
    expect(runner).toContain('releaseConfirmedUnsubmitted')
  })

  it('verifies that prompts/2.0.1 baseline remains byte-for-byte frozen', async () => {
    const frozenHashes = await computeFrozen201Hashes(REPO_ROOT)
    expect(frozenHashes).toEqual({
      'packages/generator/prompts/2.0.1/01-plan.md': 'fa9dd2b29bfa54cd8bcfeb4115a463f9dd4065dd842b15aa9982c9bebb02d9a8',
      'packages/generator/prompts/2.0.1/02-author.md': 'ef21353e08423180dcafc5d2bc4e515cdc1935e8ecb4834115a96a2dbf29c847',
      'packages/generator/prompts/2.0.1/03-critic.md': '9dbbc507e862f999e13359ad0f390f07ba2817c60aedf2615560cbfa53a64596',
      'packages/generator/prompts/2.0.1/04-repair.md': '1aaf249579af52e4ce4539311c8409c95086e784aa1aa181b59861001710f4c0',
    })
  })

  it('verifies that prompts/2.1.0 baseline remains byte-for-byte frozen', async () => {
    const frozenHashes = await computeFrozen210Hashes(REPO_ROOT)
    expect(frozenHashes).toEqual({
      'packages/generator/prompts/2.1.0/01-plan.md': 'e82f88755f5b876480113f90c6ead823dc6ba7a950fc2ca238041ef24478bdf0',
      'packages/generator/prompts/2.1.0/02-author.md': 'f45d4301456f1a467ffad74627511da304ed4aa2781bc4eee338736fc19fc878',
      'packages/generator/prompts/2.1.0/03-critic.md': '56c0df7b3ccb82290202135c4c6bbd2acfdbb890fd3b31ae768babff259cac39',
      'packages/generator/prompts/2.1.0/04-repair.md': 'e32889d085e1c7c87fed7b7f1ff415b84f63da97de363bd86598a152d0878e5f',
    })
  })

  it('verifies that prompts/2.2.0 baseline remains byte-for-byte frozen', async () => {
    const frozenHashes = await computeFrozen220Hashes(REPO_ROOT)
    expect(frozenHashes).toEqual({
      'packages/generator/prompts/2.2.0/01-plan.md': '16f6f55b7380c45bfc8ffdad0c7077697aff55cb6dc6df1ba3cda3dd90d93144',
      'packages/generator/prompts/2.2.0/02-author.md': '8c0e5f1ecedc8b46d400ab722e1fa260dacf67b3c7f2d67939cc59e5d711c839',
      'packages/generator/prompts/2.2.0/03-critic.md': '84012691fb93653988582e14f410aa533eb123196bcd818e4cca01814c0ad88b',
      'packages/generator/prompts/2.2.0/04-repair.md': 'e32889d085e1c7c87fed7b7f1ff415b84f63da97de363bd86598a152d0878e5f',
    })
  })

  it('verifies that prompts/2.3.0 baseline remains byte-for-byte frozen', async () => {
    const frozenHashes = await computeFrozen230Hashes(REPO_ROOT)
    expect(frozenHashes).toEqual({
      'packages/generator/prompts/2.3.0/01-plan.md': 'ae0be587f56872f21d328105d2af85fb066a4977b38412abefbb7a06e853ed9b',
      'packages/generator/prompts/2.3.0/02-author.md': '9e23182a87c863f8d28ee98b176bb95b5ec67c7c0317952f75fe9236bdf1291a',
      'packages/generator/prompts/2.3.0/03-critic.md': '0aa7812f7cc8d163123cf2b98cb926f151bb22156aab9db7c775011d147638e6',
      'packages/generator/prompts/2.3.0/04-repair.md': 'd3165f6d70dbd12abc9ec08e7f72c811a02ad6324c1dbf25ca086824789dcd28',
    })
  })

  it('verifies that prompts/2.4.0 baseline remains byte-for-byte frozen', async () => {
    expect(await computeFrozen240Hashes(REPO_ROOT)).toEqual({
      'packages/generator/prompts/2.4.0/01-plan.md': '35db191f7e011c54f087114fffa1e9350b3d89b138e499bef45b6e581dbf0853',
      'packages/generator/prompts/2.4.0/02-author.md': '592198831ffbdf16ffbe6708bc11c6df9c571d925299982f81bd452327e68b8a',
      'packages/generator/prompts/2.4.0/03-critic.md': '51061cde89dd0daf38a31602373079dfd642f734572260a4559fb2674f5362d7',
      'packages/generator/prompts/2.4.0/04-repair.md': 'bbc436ce2df940425f1259cb74ec00bd566e5bb7fdd9f68058301cac51a77702',
    })
  })

  it('verifies that prompts/2.5.0 grounding overlay remains byte-for-byte frozen', async () => {
    expect(await computeFrozen250Hashes(REPO_ROOT)).toEqual({
      'packages/generator/prompts/2.5.0/01-plan.md': 'bfad89bdbb0fa64d821cf86a57a606dd12adee2d1508861a7e9abfae85884bc5',
      'packages/generator/prompts/2.5.0/02-author.md': 'fcdfe17881606f4830dbac5d7edd5123dbfd5fda7acdd1518d4b985b89db9822',
      'packages/generator/prompts/2.5.0/03-critic.md': '2b4b8c75ac52548f8e4ad3a1de13370bd9b7f143dbcbcdb26392d768eb210f05',
      'packages/generator/prompts/2.5.0/04-repair.md': 'ca13d399df2438d75af21c2b9dcb3416d386aac64d8cdce725c552571d556d1c',
    })
  })

  it('verifies that prompts/2.6.0 workload overlay remains byte-for-byte frozen', async () => {
    expect(await computeFrozen260Hashes(REPO_ROOT)).toEqual({
      'packages/generator/prompts/2.6.0/01-plan.md': 'a3e75601b5013d7098aa0c9fdcb60cb3e4cee534e3ca2538235315c2433d449a',
      'packages/generator/prompts/2.6.0/02-author.md': '48bddaff5ba7ced05f20c99ba221e728882c86e877ce88608c1f9dbf80183ff7',
      'packages/generator/prompts/2.6.0/03-critic.md': '5519a35438e1b91fc77b4690d3d5362e8687299761f89dbc7dfaecaaf0998db3',
      'packages/generator/prompts/2.6.0/04-repair.md': 'e227397c176db4b05a2b8c48943f1c7210771797c4353df23d85cc1c58baa16f',
    })
  })

  it('verifies that prompts/2.7.0 MCQ overlay remains byte-for-byte frozen', async () => {
    expect(await computeFrozen270Hashes(REPO_ROOT)).toEqual({
      'packages/generator/prompts/2.7.0/01-plan.md': '559687e5df14844a5171e21f690e695e9c7608553931ffbf6d077f1ffdda47ce',
      'packages/generator/prompts/2.7.0/02-author.md': 'df7034db3aee85bc1260fac17bc6c0b2f91cef1298074a555d98d33fbecf5695',
      'packages/generator/prompts/2.7.0/03-critic.md': '0cbce4661fd86238a708fca205d7468a1cf8014155a9ab89b005286c4d207458',
      'packages/generator/prompts/2.7.0/04-repair.md': '2c8564e6131002e44f392887996197e624984e3c24360f9b296de1ce778cb16b',
    })
  })

  it('verifies that prompts/2.8.0 recency overlay remains byte-for-byte frozen', async () => {
    expect(await computeFrozen280Hashes(REPO_ROOT)).toEqual({
      'packages/generator/prompts/2.8.0/01-plan.md': '23286427fd1b7cc9c6cca1509304d7d4a7e5627c562432150bc56b242fd43954',
      'packages/generator/prompts/2.8.0/02-author.md': 'b2c72237b77a437747107818483ac3fa5e5ec08748d4a91aae1ef69118a229f1',
      'packages/generator/prompts/2.8.0/03-critic.md': '325b34e097bc1b49fb30368515fad9814fa5d9f9a101b1a4d4ee3974ee2dcca5',
      'packages/generator/prompts/2.8.0/04-repair.md': 'bc2b923eac5ccf231fede5c5717a995cf206cd77a3495b8a55adc9df0e9e33f2',
    })
  })

  it('verifies that prompts/2.10.0 quality overlay remains byte-for-byte frozen', async () => {
    const hashes = await computeFrozen2100Hashes(REPO_ROOT)
    expect(hashes).toEqual({
      'packages/generator/prompts/2.10.0/01-plan.md': '9290b2d412dabd3a1fc4a96afa6d34a247219ccb9e083d1bb6596ef7c374fede',
      'packages/generator/prompts/2.10.0/02-author.md': 'a57038ca6f6807fa78a5657c95439ce9b65a08caf1fd3fb710e27b735b2157d9',
      'packages/generator/prompts/2.10.0/03-critic.md': 'eeaa28caaebafb87a16e6e074963493488b0d261c91bfbdad8eceb52350056f1',
      'packages/generator/prompts/2.10.0/04-repair.md': '1f08a6b147926b374a4ca546ff919848b0b29c19881cd1b45d28aec8f055b5b3',
    })
  })

  it('keeps compiled bundle size within grounded-production budget (< 15000 words)', async () => {
    const freshBundle = await compileProductionBundle(REPO_ROOT)
    const wordCount = freshBundle.content.trim().split(/\s+/u).length
    expect(wordCount).toBeLessThan(15000)
  })

it('verifies that prompts/2.10.1 final overlay remains byte-for-byte frozen after consolidation', async () => {
  expect(await computeFrozen2101Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/2.10.1/01-plan.md': '6059eacfbda5ddd37fd398220538e6f86111d9366f1679b935a40e67dae63e68',
    'packages/generator/prompts/2.10.1/02-author.md': '2b8b74e0f9ba840e7037089083aad6f07bff50c9c52c4dc05ef0a91ba7629d4a',
    'packages/generator/prompts/2.10.1/03-critic.md': '2027d1291f7caa3df9c5b0062f42c573a2eab5a131320e13ecaa0d420810d7fd',
    'packages/generator/prompts/2.10.1/04-repair.md': '38e3b5080c44d76531f9948ecf71d6fc4d606a580e3490672c8b1ef6d7ee4941',
  })
})

it('verifies that prompts/2.11.0 consolidated baseline remains byte-for-byte frozen after the patch bump', async () => {
  expect(await computeFrozen2110Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/2.11.0/01-plan.md': '0c835b600d403d01e4e48051573b86ea13034fdbdeb44d0a4a3509c357096590',
    'packages/generator/prompts/2.11.0/02-author.md': '44bcff6f7933343670d901a59b749a01e0c31bb79dfbda63d71ca7478105413b',
    'packages/generator/prompts/2.11.0/03-critic.md': '9326e2708447474b14644ad6c664bd773fe0896bc8286fc6580da981360f9c99',
    'packages/generator/prompts/2.11.0/04-repair.md': 'd2178ee0c0e1b202211533f0724b686576bba1124e3d2961977870571e109286',
  })
})

it('verifies that prompts/2.12.0 consolidated baseline remains byte-for-byte frozen after the 2.13.0 bump', async () => {
  expect(await computeFrozen2120Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/2.12.0/01-plan.md': 'ba6172299aa64932a5ab306fcf6b28298793e532dcd407fbae81275ce317bccb',
    'packages/generator/prompts/2.12.0/02-author.md': 'bf38249f383a11438c8812f31739f4f1a638949ed6e93d09b98bd1be461f33e1',
    'packages/generator/prompts/2.12.0/03-critic.md': 'ff6f59636bce31a44923fdd0d939c58d83a6adbf9c27a80ce3c9ec27a9b32c82',
    'packages/generator/prompts/2.12.0/04-repair.md': 'c8dae311dadf0a83de64fa7b26d47afde66c796698aecd9f67f5f609e321ee30',
  })
})

it('verifies that prompts/2.13.0 consolidated baseline remains byte-for-byte frozen after the 2.13.1 bump', async () => {
  expect(await computeFrozen2130Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/2.13.0/01-plan.md': 'd8a4b566b44b69a75e704779cf82dcc53b9444d9e1c37f6dc6274b7516a7afdb',
    'packages/generator/prompts/2.13.0/02-author.md': '4e7fb84a0dbbd7ad26d13aee0b1b93cd4b08095a0f9d79d8d80edfc7dcafe07f',
    'packages/generator/prompts/2.13.0/03-critic.md': 'bed86ec5d8db1ea4a27952b6c463a2effe8a6e2dc3f84168866403ee9f979f07',
    'packages/generator/prompts/2.13.0/04-repair.md': 'c47a2b0e7246765798ae7def1bd2a52cacc993655436eac0f969c249e0805294',
  })
})

it('verifies that prompts/2.13.1 consolidated baseline remains byte-for-byte frozen after the 2.13.2 bump', async () => {
  expect(await computeFrozen2131Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/2.13.1/01-plan.md': 'd8a4b566b44b69a75e704779cf82dcc53b9444d9e1c37f6dc6274b7516a7afdb',
    'packages/generator/prompts/2.13.1/02-author.md': '4e7fb84a0dbbd7ad26d13aee0b1b93cd4b08095a0f9d79d8d80edfc7dcafe07f',
    'packages/generator/prompts/2.13.1/03-critic.md': 'bed86ec5d8db1ea4a27952b6c463a2effe8a6e2dc3f84168866403ee9f979f07',
    'packages/generator/prompts/2.13.1/04-repair.md': 'c47a2b0e7246765798ae7def1bd2a52cacc993655436eac0f969c249e0805294',
  })
})

it('verifies that prompts/2.13.2 consolidated baseline remains byte-for-byte frozen', async () => {
  expect(await computeFrozen2132Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/2.13.2/01-plan.md': '728395e2890e051cc2a1223dac1509520ad0c4b4e06c9a02318520002686ad05',
    'packages/generator/prompts/2.13.2/02-author.md': '627960504ff8f04cf9ea39b13665f9785acb66b37aac8648cebcb25fe4e03e57',
    'packages/generator/prompts/2.13.2/03-critic.md': '6674390f129c23b187d2a4706e61ec8bab7c8596339a65cb070c0234d5691a92',
    'packages/generator/prompts/2.13.2/04-repair.md': 'e4b826f640e93590dab0c7a61739e040dda74c25b49bf2f9bdfe435fbca2327e',
  })
})

it('verifies that activated prompts/2.14.0 remain byte-for-byte frozen after the 2.14.1 release', async () => {
  expect(await computeFrozen2140Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/2.14.0/01-plan.md': '8f439f001f9f38a5d095c823805a8f157415672ffd20202fd0f968f7f04fd419',
    'packages/generator/prompts/2.14.0/02-author.md': '120cd6e8f89941dc7effd6c0b848943d4a98e54adcd66c4759334ddb4c4e5274',
    'packages/generator/prompts/2.14.0/03-critic.md': 'e4f3e48e5fa307e8869af49f73e53e5ac83060ccadb6585f7192d639f77f6df5',
    'packages/generator/prompts/2.14.0/04-repair.md': '32ea8c4abd81665614084544e76eadfde46bc7b6dd318ac42b6a6eee0ba80c39',
  })
})

it('verifies that activated prompts/2.16.0 remain byte-for-byte frozen after the 3.0.0 release', async () => {
  expect(await computeFrozen2160Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/2.16.0/01-plan.md': '845096f9d1abf049793df764a04631722f1b4e933e475b1aa920de8954c7173a',
    'packages/generator/prompts/2.16.0/02-author.md': '82c569dc317b086216101a07b3833eb817f5fe16f0dc44920909faac30bea790',
    'packages/generator/prompts/2.16.0/03-critic.md': 'b75954283ff7a1955483eca96b37c6d6b6c1d043a864b5284ff59fc34c1eebd0',
    'packages/generator/prompts/2.16.0/04-repair.md': 'fd7c44276d3d52279374a8216169f3ae69e7322ee39194dee47c971271fdbbe8',
  })
})

it('verifies that prompts/3.0.0 remain byte-for-byte frozen after the 3.1.0 release', async () => {
  expect(await computeFrozen300Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/3.0.0/01-plan.md': 'd0b7193ea6537feb4ce17a6c71ed9c44e4e86650c628fce5bff739fed5c8dea7',
    'packages/generator/prompts/3.0.0/02-author.md': 'f7ce748f70d8f3fc24fb93784737b5827477de9e085c7d6e494fb6ff3019bb4b',
    'packages/generator/prompts/3.0.0/03-critic.md': '3b9d77aad69c02253abe3f26f0be2faabb7472ee2aa5d909e25931729e026fb3',
    'packages/generator/prompts/3.0.0/04-repair.md': '89de37bd5b93982bce9a219e506a144d6a8680b0973214f5fc2ad25adceb03a2',
  })
})

it('verifies that prompts/3.1.0 remain byte-for-byte frozen after the 3.2.0 release', async () => {
  expect(await computeFrozen310Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/3.1.0/01-plan.md': 'c056941a706d20bd55df96fb7fc73ddfacb19de6f6410ca41cd2ea3bb387eaa1',
    'packages/generator/prompts/3.1.0/02-author.md': '32bbb1537323bea5256e3288f084da56c19958505370dba03c6457501b98e52b',
    'packages/generator/prompts/3.1.0/03-critic.md': 'c17c09a6382a57617d07d2c1598335c658798a505f3bef014faad33fe8bc0356',
    'packages/generator/prompts/3.1.0/04-repair.md': '5c3e62c6234b55cf4b22f424ab3c15170f50dc12cdd645eb281abfa21d384adb',
  })
})

it('verifies that prompts/3.2.0 remain byte-for-byte frozen after the 3.3.0 release', async () => {
  expect(await computeFrozen320Hashes(REPO_ROOT)).toEqual({
    'packages/generator/prompts/3.2.0/01-plan.md': 'e43ed4d066f4e58ab975d76c10117bc3378339efe10382b369319240278c2cf3',
    'packages/generator/prompts/3.2.0/02-author.md': '51eee63258a0f01635545a10a85c117bf0bd72ad9cceebe2aec15e1d9d97b19b',
    'packages/generator/prompts/3.2.0/03-critic.md': '46d1f7037c2dccb3f58cfbf004adb3128701b58e23df98eff3b1f03913875e7c',
    'packages/generator/prompts/3.2.0/04-repair.md': '3784f8b3e4c57e448c491469d8b01d5a9d387b4c3318fd4b5636547cedbf6026',
  })
})

})

