// Runs in memory. No demo profile, PostgreSQL password or live class data needed.
import { chromium } from 'playwright-core'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { hashPassword } from '../server/security.mjs'
import { browserHost, browserPath } from './browser-host.mjs'

const host = await browserHost()
const browser = await chromium.launch({
  executablePath: browserPath(),
  args: ['--disable-gpu', '--disable-dev-shm-usage'],
})
host.use('dist')
const folder = 'research/output/campus-' + new Date().toISOString().replace(/[:.]/g, '-')
await mkdir(folder, { recursive: true })
const axe = await readFile('node_modules/axe-core/axe.min.js', 'utf8')
let issues = []
const errors = []
const viewport = { width: 1366, height: 880 }
async function open() {
  const p = await browser.newPage({ viewport, acceptDownloads: true })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(8000)
  return p
}
const admin = await open(),
  learner = await open()
const password = randomUUID()
const role = (name, type = 'button', p = admin) => p.getByRole(type, { name, exact: true })
const visit = (path, p = admin) => p.goto(host.url + path)
const field = (name, p = admin) => p.getByLabel(name, { exact: true })
async function send(p, path, data) {
  const response = await p.request.post(host.url + '/api/' + path, {
    headers: { Origin: host.url, 'X-AccessLearn': '1' },
    data,
  })
  const result = await response.json()
  assert.ok(response.ok(), path + ' ' + JSON.stringify(result))
  return result
}
async function checkWidth(p, width, label) {
  await p.setViewportSize({ width, height: 880 })
  await p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  )
  const excess = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (excess > 0) {
    console.error(
      'Overflow',
      label,
      width,
      excess,
      await p.evaluate(() =>
        [...document.querySelectorAll('main *')]
          .filter((x) => x.getBoundingClientRect().right > innerWidth + 1)
          .slice(0, 6)
          .map((x) => [x.tagName, x.className, Math.ceil(x.getBoundingClientRect().right)])
      )
    )
    issues.push('Overflow ' + label + ' ' + width)
  }
}
async function scan(label, p = admin) {
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(460)
  if (!(await p.evaluate(() => !!window.axe))) await p.evaluate(axe + ';void 0')
  const result = await p.evaluate(async (scope) => {
    const data = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      iframes: false,
    })
    const compact = (items) =>
      items.map(({ id, help, nodes }) => ({
        id,
        help,
        nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
      }))
    return {
      tool: 'axe',
      stage: 'optimized',
      experiment: 'AccessLearn Campus teaching tools',
      page: location.pathname,
      conditions: 'Headless ' + navigator.userAgent + ' | 1366 x 880 | ' + scope,
      measured_at: new Date().toISOString(),
      metrics: { violations: data.violations.length, incomplete: data.incomplete.length },
      details: {
        axeVersion: data.testEngine.version,
        scope,
        violations: compact(data.violations),
        incomplete: compact(data.incomplete),
      },
    }
  }, label)
  await writeFile(folder + '/axe-campus-' + label + '.json', JSON.stringify(result, null, 2) + '\n')
  console.log(label, result.metrics)
  if (result.metrics.violations) {
    issues.push(label)
    console.error(JSON.stringify(result.details.violations).slice(0, 940))
  }
  for (const width of [320, 390, 768, 1024, 1366]) await checkWidth(p, width, label)
}
async function csv(label, match) {
  const [file] = await Promise.all([admin.waitForEvent('download'), role(label).click()])
  const csv = await readFile(await file.path(), 'utf8')
  assert.match(csv, match)
  return csv
}
try {
  const owner = 'teacher@example.invalid',
    email = 'learner@example.invalid'
  await host.db.query(
    "INSERT INTO users(id,name,email,password_hash,role) VALUES($1,'Test Owner',$2,$3,'admin')",
    [randomUUID(), owner, await hashPassword(password)]
  )
  await send(admin, 'auth/login', { email: owner, password })
  const title = 'Applied web design'
  const course = await send(admin, 'admin/courses', {
    title,
    description: 'Practise building pages for different screens.',
    level: 'Beginner',
    published: true,
  })
  const id = course.id
  await send(admin, 'admin/courses/' + id + '/modules', { title: 'Page structure', position: 1 })
  await visit('/admin/dashboard')
  await admin.locator('.stat').first().waitFor()
  await scan('overview')
  await admin.setViewportSize({ width: 320, height: 768 })
  const toggle = admin.locator('.workspace-menu')
  await toggle.focus()
  await admin.keyboard.press('Enter')
  await role('Attendance', 'link').waitFor()
  await toggle.click()
  await admin.setViewportSize(viewport)
  console.log('PASS open the compact workspace menu using the keyboard')
  await visit('/admin/quizzes?course=' + id)
  await role('Create test', 'link').click()
  await field('Quiz title').fill('Page structure test')
  await field('Pass percentage').fill('75')
  await field('Question text').fill('Which element identifies the primary content?')
  await field('Option 1').fill('main')
  await field('Option 2').fill('aside')
  await scan('test-editor')
  const [saved] = await Promise.all([
    admin.waitForResponse((r) => r.url().endsWith('/quiz') && r.request().method() === 'PUT'),
    role('Save quiz').click(),
  ])
  assert.ok(saved.ok())
  const quiz = (await saved.json()).id
  assert.ok(quiz)
  console.log('PASS create a test in the module editor')
  for (const [name, address, assign] of [
    ['Test Learner', email, true],
    ['Second Learner', 'second@example.invalid', false],
  ]) {
    await visit('/admin/students?new=1')
    await field('Full name').fill(name)
    await field('Email address').fill(address)
    await field('Initial password').fill(password)
    if (assign) {
      await role(title, 'checkbox').check()
      await scan('new-student')
    }
    await role('Create student').click()
    await admin.getByText(address, { exact: true }).first().waitFor()
  }
  await visit('/admin/roster?course=' + id)
  await role('Restrict to assigned students').click()
  await role('Allow self-enrolment').waitFor()
  await role('Add students').click()
  await role('Select Second Learner', 'checkbox').check()
  await role('Assign selected (1)').click()
  await admin.getByText('2 enrolled', { exact: true }).waitFor()
  await admin.getByLabel('Enrolment status').selectOption('enrolled')
  await admin.getByText('Second Learner', { exact: true }).first().waitFor()
  await scan('roster')
  await csv('Class list CSV', /second@example.invalid/)
  console.log('PASS create and assign students, restrict enrolment, and export a class list')
  await visit('/admin/attendance?course=' + id)
  await field('Class name').fill('Web lab')
  await role('Generate register').click()
  await role('Attendance for Test Learner', 'group')
    .getByRole('button', { name: 'Late', exact: true })
    .click()
  await role('Mark remaining present').click()
  await field('Note for Test Learner').fill('Joined in period 2')
  await role('Save attendance').click()
  await role('Register CSV').waitFor()
  await scan('register')
  const exported = await csv('Register CSV', /Joined in period 2/)
  assert.ok(exported.includes('Late') && exported.includes('Present'))
  await admin.reload()
  await admin
    .getByRole('button', { name: /Open register/ })
    .first()
    .click()
  await admin.locator('.register-entry').first().waitFor()
  assert.equal(await field('Note for Test Learner').inputValue(), 'Joined in period 2')
  console.log('PASS generate, mark, save, export and reopen a class register')
  await send(learner, 'auth/login', { email, password })
  await visit('/student/attendance', learner)
  await learner.getByText('Joined in period 2').waitFor()
  assert.equal(await learner.locator('main article').count(), 1)
  await scan('my-attendance', learner)
  await visit('/student/quizzes/' + quiz, learner)
  await role('main', 'radio', learner).check()
  await role('Submit quiz', 'button', learner).click()
  await learner.waitForURL('**/student/results/*')
  await visit('/admin/reports?course=' + id)
  await admin.locator('tbody tr').first().waitFor()
  assert.equal(await admin.locator('tbody tr').count(), 2)
  await scan('summary')
  await csv('Summary CSV', /learner@example.invalid/)
  await role('Class records').click()
  await csv('Attendance CSV', /Joined in period 2/)
  await role('Test results').click()
  await admin.getByText('Review answers').click()
  await admin.getByText('Selected — main').waitFor()
  await csv('Results CSV', /Passed/)
  await scan('test-results')
  console.log('PASS student mark privacy, test submission, answer inspection and report downloads')
  await visit('/accessibility', learner)
  await role('Quiet focus', 'button', learner).click()
  assert.ok(await field('Reduce motion', learner).isChecked())
  assert.ok(await field('Solid backgrounds instead of glass', learner).isChecked())
  await field('Larger controls', learner).check()
  await learner.getByRole('slider').press('End')
  await role('Save to account', 'button', learner).first().click()
  await learner.getByText('Preferences saved to your account.').first().waitFor()
  await learner.reload()
  await learner.getByRole('slider').waitFor()
  assert.equal(await learner.getByRole('slider').inputValue(), '2')
  assert.ok(await field('Larger controls', learner).isChecked())
  for (const width of [320, 390, 1366]) await checkWidth(learner, width, 'large preferences')
  await visit('/student/attendance', learner)
  await learner.getByText('Joined in period 2').waitFor()
  for (const width of [320, 390, 1366]) await checkWidth(learner, width, 'large attendance')
  console.log('PASS save and reload quiet focus, larger controls and 200% text')
  assert.deepEqual(errors, [])
  assert.deepEqual(issues, [])
  console.log('PASS Campus interface scans and page widths')
} catch (e) {
  console.error(
    'Last admin page',
    await admin
      .locator('main')
      .innerText()
      .then((s) => s.slice(-480))
      .catch(() => ''),
    'Errors',
    errors
  )
  throw e
} finally {
  await browser.close()
  await host.close()
}
