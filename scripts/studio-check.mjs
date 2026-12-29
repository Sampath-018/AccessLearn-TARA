import { chromium } from 'playwright-core'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { unzipSync, strFromU8 } from 'fflate'
import assert from 'node:assert/strict'
import { hashPassword } from '../server/security.mjs'
import { browserHost, browserPath } from './browser-host.mjs'

const browser = await chromium.launch({
  executablePath: browserPath(),
  headless: true,
  args: ['--disable-gpu', '--disable-dev-shm-usage'],
})
const host = await browserHost()
host.use('dist')
const page = await browser.newPage({ viewport: { width: 1366, height: 880 }, acceptDownloads: true })
page.setDefaultTimeout(10000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const by = (role, name) => page.getByRole(role, { name, exact: typeof name === 'string' })
const btn = (name) => by('button', name)
const goto = (path) => page.goto(host.url + path)
const rendered = (text) => page.getByText(text, { exact: true }).first().waitFor()
async function download(locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), locator.click()])
  const data = unzipSync(await readFile(await file.path()))
  return Object.fromEntries(Object.entries(data).map(([key, val]) => [key, strFromU8(val)]))
}
const example = page.frameLocator('iframe[title="Project preview"]')
const assertScreen = async (width) => {
  await page.setViewportSize({ width, height: 770 })
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
}
const openFile = async (name) =>
  page.locator('.file-tabs').getByRole('button', { name, exact: true }).click()
const setCode = async (text) => {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(text)
}
const identity = async () => {
  const pw = randomUUID()
  await host.db.query(
    "INSERT INTO users(id,name,email,password_hash,role) VALUES($1,'Test Owner','owner@example.invalid',$2,'admin')",
    [randomUUID(), await hashPassword(pw)]
  )
  const res = await page.request.post(host.url + '/api/auth/login', {
    headers: { Origin: host.url, 'X-AccessLearn': '1' },
    data: { email: 'owner@example.invalid', password: pw },
  })
  assert.equal(res.status(), 200)
}
try {
  await goto('/')
  await btn('Add one').click()
  assert.equal(await page.locator('.mini-preview output').innerText(), '1')
  await btn('Reset click count').click()
  await by('link', 'All courses →')
    .or(page.locator('.section-heading a[href="/courses"]'))
    .first()
    .click()
  await page.locator('.course-card').first().waitFor()
  await page.getByLabel('Search courses').fill('react')
  assert.equal(await page.locator('.course-card').count(), 1)
  await page.getByLabel('Course level').selectOption('Beginner')
  await rendered('No matching courses. Try a different topic or clear the filters.')
  await btn('Clear filters').click()
  await page.getByLabel('Sort courses').selectOption('alphabetical')
  assert.equal(await page.locator('.course-card').count(), 3)
  console.log('PASS counter, catalogue search, level, empty results, clear and sort')
  await by('link', 'Code studio').click()
  await rendered('Counter ready')
  // Audit only the Studio interface. A learner's project is separate content.
  await page.evaluate((await readFile('node_modules/axe-core/axe.min.js', 'utf8')) + ';void 0')
  const scan = await page.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      iframes: false,
    })
    const rules = (items) =>
      items.map(({ id, help, nodes }) => ({
        id,
        help,
        nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
      }))
    return {
      tool: 'axe',
      stage: 'optimized',
      experiment: 'AccessLearn Campus editor',
      measured_at: new Date().toISOString(),
      page: '/studio',
      conditions: 'Headless ' + navigator.userAgent + ' | 1366 x 880 | HTML starter open',
      metrics: { violations: result.violations.length, incomplete: result.incomplete.length },
      details: {
        axeVersion: result.testEngine.version,
        scope: 'Code studio host interface only. Excludes user-authored preview content.',
        violations: rules(result.violations),
        incomplete: rules(result.incomplete),
      },
    }
  })
  const folder = 'research/output/studio-' + scan.measured_at.replace(/[:.]/g, '-')
  await mkdir(folder, { recursive: true })
  await writeFile(folder + '/axe-studio.json', JSON.stringify(scan, null, 2) + '\n')
  assert.deepEqual(scan.details.violations, [])
  console.log('PASS editor interface axe check, pending manual rules', scan.metrics.incomplete)

  await example.getByRole('button', { name: 'Add one' }).click()
  await rendered('Count 1')
  assert.equal(await example.locator('output').innerText(), '1')
  assert.equal(await page.locator('iframe').getAttribute('sandbox'), 'allow-scripts')
  await openFile('app.js')
  await setCode(
    "document.querySelector('h1').textContent = 'Studio tested'\nconsole.log('Edit confirmed')\ntry{void parent.document}catch(e){console.log('Isolated')}"
  )
  await page.keyboard.press('ControlOrMeta+Enter')
  await rendered('Edit confirmed')
  await rendered('Isolated')
  await example.getByRole('heading', { name: 'Studio tested' }).waitFor()
  await btn('Clear console').click()
  await rendered('Console output will appear here.')
  await btn('Stop').click()
  await rendered('Press Run to preview index.html.')
  await btn('Find in file').click()
  await page.locator('.cm-search input[name=search]').waitFor()
  await page.keyboard.press('Escape')
  await page.getByLabel('Project name').fill('Browser example')
  await page.keyboard.press('ControlOrMeta+s')
  await rendered('Saved in this browser')
  await page.reload()
  await rendered('Project opened')
  assert.equal(await page.locator('iframe').count(), 0)
  await btn('Run').click()
  await rendered('Edit confirmed')
  const files = await download(btn('Download ZIP'))
  assert.match(files['app.js'], /Edit confirmed/)
  assert.equal(JSON.parse(files['Project.code-workspace']).folders[0].path, '.')
  console.log(
    'PASS guest save, reload, edit, run, isolation, console, stop, find, keyboard and source ZIP'
  )
  page.once('dialog', (d) => d.accept('example.md'))
  await btn('New file').click()
  await setCode('# Research notes')
  page.once('dialog', (d) => d.accept('notes.md'))
  await btn('Rename').click()
  assert.equal((await download(btn('Download ZIP')))['notes.md'], '# Research notes')
  page.once('dialog', (d) => d.accept())
  await btn('Remove file').click()
  assert.ok(!Object.hasOwn(await download(btn('Download ZIP')), 'notes.md'))
  await btn(/^Save/).click()
  await rendered('Saved in this browser')
  await btn('New').click()
  await btn(/Quick quiz/).click()
  await example.getByRole('button', { name: '<a>' }).click()
  await rendered('<a> true')
  await page
    .locator('input[type="file"]')
    .setInputFiles([
      { name: 'index.html', mimeType: 'text/html', buffer: Buffer.from('<h1>From file</h1>') },
    ])
  await rendered('Unsaved changes')
  assert.equal(await page.locator('iframe').count(), 0)
  await btn('Run').click()
  await example.getByRole('heading', { name: 'From file' }).waitFor()
  await btn(/^Save/).click()
  await rendered('Saved in this browser')
  await page.getByLabel('Open saved project').selectOption({ label: 'Browser example' })
  await rendered('Project opened')
  await assertScreen(320)
  await assertScreen(1366)
  console.log(
    'PASS create, rename and remove files, quiz template, import local source, switch projects and narrow view'
  )
  await identity()
  await goto('/studio')
  await rendered('Counter ready')
  await page.getByLabel('Project name').fill('Account example')
  await btn(/^Save/).click()
  await rendered('Saved to your account')
  await page.reload()
  await rendered('Project opened')
  assert.equal(await page.getByLabel('Project name').inputValue(), 'Account example')
  await openFile('app.js')
  await setCode("console.log('Second revision')")
  await btn(/^Save/).click()
  await rendered('Saved to your account')
  await page.reload()
  await rendered('Project opened')
  await btn('Run').click()
  await rendered('Second revision')
  page.once('dialog', (d) => d.accept())
  await btn('Delete project').click()
  await rendered('Project deleted')
  console.log('PASS account-backed save, reopen, update, run and delete independently of guest files')
  await goto('/admin/research')
  await btn('Export recorded runs as ZIP').waitFor()
  const items = page.locator('.bundle a[download]')
  await items.first().waitFor()
  assert.equal(await items.count(), 4)
  for (let i = 0; i < 4; i++) {
    const archive = await download(items.nth(i))
    assert.ok(archive['Protocol.md'])
    assert.ok(Object.keys(archive).length > 3)
  }
  const meta = await (await page.request.get(host.url + '/api/research/bundles')).json()
  const n = meta.runCount
  assert.ok(n > 0)
  await btn(/Import .* reference runs/).click()
  await rendered('Added ' + n + ' reference runs. Skipped 0 already recorded.')
  await btn(/Import .* reference runs/).click()
  await rendered('Added 0 reference runs. Skipped ' + n + ' already recorded.')
  await page.getByLabel('Exact experiment name (optional)').fill('AccessLearn Campus reference')
  const zip = await download(btn('Export recorded runs as ZIP'))
  assert.equal(JSON.parse(zip['runs.json']).runs.length, n)
  assert.deepEqual(JSON.parse(zip['comparison.json'])[0].metrics, meta.metrics)
  assert.match(zip['metrics.csv'], /lcp_ms/)
  await assertScreen(320)
  await assertScreen(1366)
  console.log(
    'PASS all four report archives, duplicate protection, filtered export and identical benchmark statistics'
  )
  assert.deepEqual(errors, [])
  console.log('PASS no page exceptions')
} finally {
  await browser.close()
  await host.close()
}
