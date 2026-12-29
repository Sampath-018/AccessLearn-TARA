import { writeFile, mkdir } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { platform, release, arch, cpus } from 'node:os'
import lighthouse from 'lighthouse'
import puppeteer from 'puppeteer-core'
import { browserHost, browserPath } from '../../scripts/browser-host.mjs'
import { normalizeRun } from '../../server/routes/research.mjs'
import { compareRuns, runsCsv } from '../../shared/research.mjs'

const rounds = Number(process.argv[2] || 5)
if (!Number.isInteger(rounds) || rounds < 1 || rounds > 20)
  throw new Error('Specify 1 to 20 pairs of runs.')
const output = 'research/output/lighthouse-' + new Date().toISOString().replace(/[:.]/g, '-')
const save = (name, data) => writeFile(output + '/' + name, JSON.stringify(data, null, 2) + '\n')
const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const executablePath = browserPath()
const runs = [],
  failures = []
await mkdir(output, { recursive: true })
console.log(output)
const host = await browserHost()
try {
  await save('builds.json', {
    node: process.version,
    system: [platform(), release(), arch()],
    cpu: cpus()[0]?.model,
    sha256: Object.fromEntries(
      [
        'package-lock.json',
        'research/tools/package-lock.json',
        'dist/index.html',
        'dist-baseline/index.html',
        'shared/content.mjs',
      ].map((path) => [path, hash(path)])
    ),
  })
  for (let i = 0; i < rounds; i++) {
    for (const stage of ['baseline', 'optimized']) {
      host.use(stage === 'baseline' ? 'dist-baseline' : 'dist')
      const file = String(i + 1).padStart(2, '0') + '-' + stage + '.json'
      const browser = await puppeteer.launch({
        executablePath,
        headless: true,
        args: ['--disable-dev-shm-usage', '--disable-gpu'],
      })
      try {
        const page = await browser.newPage()
        const { lhr } = await lighthouse(
          host.url + '/courses',
          {
            output: 'json',
            onlyCategories: ['performance', 'accessibility'],
            logLevel: 'error',
            formFactor: 'mobile',
            throttlingMethod: 'simulate',
            disableStorageReset: false,
          },
          undefined,
          page
        )
        await save(file, lhr)
        if ((await page.$$eval('.course-card', (nodes) => nodes.length)) !== 3)
          throw new Error('Expected the three public sample courses.')
        const c = lhr.configSettings
        const conditions = [
          platform(),
          release(),
          arch(),
          cpus()[0]?.model,
          await browser.version(),
          'Lighthouse ' + lhr.lighthouseVersion,
          'cold, fresh headless process, GPU disabled',
          'public catalogue, seed courses on local PGlite',
          'production build, mobile simulation',
          JSON.stringify(c.screenEmulation),
          JSON.stringify(c.throttling),
        ].join(' | ')
        const entry = normalizeRun({
          report: lhr,
          stage,
          tool: 'lighthouse',
          experiment: 'AccessLearn catalogue',
          page: '/courses',
          measured_at: lhr.fetchTime,
          conditions,
        })
        const { details, ...row } = entry
        runs.push({ ...row, id: file })
        console.log(file, row.metrics)
      } catch (error) {
        failures.push({ file, error: error.message })
        console.error(file, error.message)
        process.exitCode = 1
      } finally {
        await browser.close()
      }
    }
  }
} finally {
  await host.close()
  await save('summary.json', { runs, failures, comparison: compareRuns(runs) })
  await writeFile(output + '/metrics.csv', runsCsv(runs))
}
