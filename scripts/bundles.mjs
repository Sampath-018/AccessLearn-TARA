import { findings } from './findings.mjs'
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { basename } from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { bundlePath } from '../server/bundles.mjs'
import { compareRuns } from '../shared/research.mjs'
const source = 'research/evidence/'
const summary = JSON.parse(await readFile(source + 'lighthouse/summary.json', 'utf8'))
const results = JSON.parse(await readFile(source + 'browser/browser-summary.json', 'utf8'))
const browser = await readdir(source + 'browser')
const axe = browser.filter((name) => /^axe-[\w-]+\.json$/.test(name)).sort()
const profiler = browser.filter((name) => /^profiler-(baseline|optimized)\.json$/.test(name)).sort()
if (
  !axe.length ||
  !profiler.length ||
  !summary.runs.length ||
  summary.failures.length ||
  results.errors.length
)
  throw new Error('Check the staged measurement and browser outputs before bundling.')
if (!summary.runs.every((r) => /^\d{2}-(baseline|optimized)\.json$/.test(r.id)))
  throw new Error('Expected numbered Lighthouse reports.')
const groups = compareRuns(summary.runs)
const report = await findings({ groups, axe, results, folder: source })
await writeFile('research/Findings.html', report)
const manifest = {
  runCount: summary.runs.length,
  scans: axe.length,
  profiles: profiler.length,
  metrics: groups.length === 1 ? groups[0].metrics : [],
  bundles: [],
}
const pack = {
  accessibility: ['browser/browser-summary.json', ...axe.map((f) => 'browser/' + f)],
  performance: [
    'lighthouse/summary.json',
    'lighthouse/builds.json',
    'lighthouse/metrics.csv',
    ...summary.runs.map((r) => 'lighthouse/' + r.id),
  ],
  profiler: profiler.map((f) => 'browser/' + f),
}
pack.complete = [...new Set(Object.values(pack).flat())]
await mkdir('research/bundles', { recursive: true })
for (const [id, paths] of Object.entries(pack)) {
  const files = {
    'Protocol.md': await readFile('research/README.md'),
    'Findings.html': strToU8(report),
    'Read me.txt': strToU8(
      'AccessLearn Campus 9.0.0\nCollected against temporary accounts and the bundled courses. See Protocol.md for conditions, limitations and instructions for a new run.\n'
    ),
  }
  for (const path of paths) files[path] = await readFile(source + path)
  if (['complete', 'accessibility'].includes(id))
    files['Manual-review.csv'] = await readFile('research/manual-review.csv')
  if (id === 'complete')
    for (const path of ['docs/BUILD_REPORT.json', 'docs/VALIDATION.md'])
      files[path] = await readFile(path)
  const bytes = zipSync(files, { level: 6 })
  await writeFile(bundlePath(id), bytes)
  manifest.bundles.push({
    id,
    file: basename(bundlePath(id)),
    bytes: bytes.length,
    files: Object.keys(files).length,
  })
  console.log(id, Object.keys(files).length + ' files', bytes.length + ' bytes')
}
await writeFile('research/bundles/manifest.json', JSON.stringify(manifest, null, 2) + '\n')
