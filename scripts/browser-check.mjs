import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { platform, release } from 'node:os'
import { chromium } from 'playwright-core'
import { browserHost, browserPath } from './browser-host.mjs'
import { hashPassword } from '../server/security.mjs'

const output = 'research/output/browser-' + new Date().toISOString().replace(/[:.]/g, '-')
await mkdir(output, { recursive: true })
const save = (name, value) => writeFile(output + '/' + name, JSON.stringify(value, null, 2) + '\n')
const browser = await chromium.launch({
  executablePath: browserPath(),
  headless: true,
  args: ['--disable-gpu', '--disable-dev-shm-usage'],
})
const host = await browserHost()
const report = {
  start: new Date().toISOString(),
  browser: browser.version(),
  os: platform() + ' ' + release(),
  node: process.version,
  database: 'Disposable PGlite',
  checks: [],
  scans: [],
  reflow: [],
  errors: [],
}
const ok = (text) => {
  report.checks.push(text)
  console.log('PASS', text)
}
const keyboard = async (target, key = 'Enter') => {
  await target.focus()
  await target.press(key)
}
const desktop = { width: 1366, height: 920 }
const narrow = { width: 320, height: 740 }
const password = randomUUID()
const p = await browser.newPage({ viewport: desktop, reducedMotion: 'reduce' })
p.setDefaultTimeout(7000)
p.on('pageerror', (err) => report.errors.push(err.message))
const role = (role, name, root = p) => root.getByRole(role, { name, exact: typeof name === 'string' })
const link = (name, root) => role('link', name, root)
const button = (name, root) => role('button', name, root)
const main = p.locator('#main-content')
const nav = p.locator('#main-navigation')
const goto = async (path) => {
  await p.goto(host.url + path)
  await p.locator('h1').waitFor()
}
const wait = async (text) => p.getByText(text, { exact: true }).first().waitFor()
const nextFrame = () =>
  p.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
  )
const signIn = async (email) => {
  await p.getByLabel('Email', { exact: true }).fill(email)
  await p.getByLabel('Password', { exact: true }).fill(password)
  await keyboard(button('Sign in'))
}
async function exportData(page, name) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name }).click(),
  ])
  return JSON.parse(await readFile(await download.path(), 'utf8'))
}
async function tools(page, experiment, task) {
  const panel = page.locator('#research-tools')
  if (!(await panel.evaluate((el) => el.open))) await panel.locator('summary').click()
  await panel.getByLabel('Experiment name').fill(experiment)
  await panel
    .getByLabel('Test conditions')
    .fill(
      [
        report.os,
        report.browser,
        JSON.stringify(page.viewportSize()),
        'reduced motion',
        'sample database',
        task,
      ].join(' | ')
    )
}
async function scan(label) {
  await tools(p, 'AccessLearn review', label)
  const run = await exportData(p, /Run axe/)
  assert.equal(run.page, new URL(p.url()).pathname)
  await save('axe-' + label + '.json', run)
  report.scans.push({ label, page: run.page, ...run.metrics })
  console.log(label, run.metrics)
  if (run.metrics.violations) console.log(JSON.stringify(run.details.violations).slice(0, 1800))
  await p.locator('#research-tools summary').click()
  await p.evaluate(() => window.scrollTo(0, 0))
  return run
}
async function reflow(label) {
  await nextFrame()
  const data = await p.evaluate(() => ({
    viewport: innerWidth,
    width: document.documentElement.scrollWidth,
    font: getComputedStyle(document.documentElement).fontSize,
    clipped: [...document.querySelectorAll('main a,main button,header a,header button,main h1,main h2')]
      .filter(
        (el) =>
          el.offsetWidth &&
          el.scrollWidth - el.clientWidth > 3 &&
          getComputedStyle(el).display !== 'inline'
      )
      .map((el) => el.textContent.trim().slice(0, 60)),
  }))
  report.reflow.push({ label, ...data })
  if (data.width > data.viewport || data.clipped.length) console.log('CHECK REFLOW', label, data)
}
try {
  console.log(output)
  host.use('dist')
  await host.db.query(
    "INSERT INTO users(id,name,email,password_hash,role) VALUES($1,'Demo Admin','admin@example.invalid',$2,'admin')",
    [randomUUID(), await hashPassword(password)]
  )
  await goto('/')
  await p.locator('.course-card').first().waitFor()
  await p.keyboard.press('Tab')
  assert.equal(await p.evaluate(() => document.activeElement.className), 'skip-link')
  await p.keyboard.press('Enter')
  assert.equal(await p.evaluate(() => document.activeElement.id), 'main-content')
  ok('Tab reaches the skip link first and Enter moves focus to main')
  await scan('home')
  await p.setViewportSize(narrow)
  await keyboard(button('Menu'))
  await p.keyboard.press('Tab')
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Home')
  await p.keyboard.press('Escape')
  assert.equal(await button('Menu').evaluate((e) => e === document.activeElement), true)
  ok('Mobile menu opens by keyboard and Escape restores focus')
  await reflow('home')
  await p.setViewportSize(desktop)
  await keyboard(link(/Explore courses/))
  await wait('Find your next course')
  await p.locator('.course-card').first().waitFor()
  assert.equal(await p.evaluate(() => document.activeElement.id), 'main-content')
  await scan('courses')
  await keyboard(link('C Programming'))
  await button('Sign in to enroll').waitFor()
  const original = p.url()
  await keyboard(button('Sign in to enroll'))
  await scan('login')
  await keyboard(link('Create an account'))
  await p.getByLabel('Full name').fill('Demo Learner')
  await p.getByLabel('Email', { exact: true }).fill('learner@example.invalid')
  await p.getByLabel('Password', { exact: true }).fill(password)
  await keyboard(button('Create account'))
  await button('Enroll in this course').waitFor()
  assert.equal(p.url(), original)
  ok('Anonymous selection survives login to registration and account creation')
  await keyboard(button('Enroll in this course'))
  await link('Start lesson').waitFor()
  assert.match(p.url(), /\/student\/courses\//)
  await scan('enrolled')
  await keyboard(link('Start lesson'))
  await wait('Your first C program')
  await button('Mark lesson complete').click()
  await wait('Lesson complete. Your progress has been saved.')
  await p.reload()
  await button(/Completed/).waitFor()
  await scan('lesson')
  await keyboard(link('Back to course'))
  await wait('1 of 6 lessons')
  await keyboard(link('My workspace', nav))
  await link(/Resume lesson/).waitFor()
  await scan('dashboard')
  await keyboard(link(/Resume lesson/))
  await wait('Variables, operators and input')
  ok('Saved progress survives reload and the dashboard opens the next incomplete lesson')
  await keyboard(link(/Previous lesson/))
  await wait('Your first C program')
  await button(/Completed/).click()
  await wait('Lesson marked incomplete.')
  await button('Mark lesson complete').click()
  await wait('Lesson complete. Your progress has been saved.')
  await keyboard(link(/Next lesson/))
  await wait('Variables, operators and input')
  await keyboard(link('Take module quiz'))
  await keyboard(button('Submit quiz'))
  await wait('Answer question 1 before submitting.')
  assert.equal(await p.evaluate(() => document.activeElement.type), 'radio')
  await scan('quiz-error')
  await keyboard(role('radio', 'main'), 'Space')
  await keyboard(button('Submit quiz'))
  await wait('100%')
  await p.reload()
  await wait('1 / 1 correct · Passed')
  await scan('result')
  ok('Previous, next, undo completion, quiz error focus, scoring and result reload work')
  await keyboard(link('Quizzes', nav))
  await link(/Last result/, main).waitFor()
  await scan('quizzes')
  await keyboard(link(/Last result/, main))
  await wait('1 / 1 correct · Passed')
  await keyboard(link('Lessons', nav))
  await wait('Completed')
  await scan('lessons')
  assert.equal(await p.locator('.resource-list li').count(), 6)
  ok('Lesson and quiz lists show saved activity and reopen the last result')
  await keyboard(link('Accessibility', nav))
  await p.getByLabel('Dark mode').check()
  await p.getByLabel('Reduce motion').check()
  await button('Save to account').click()
  await wait('Preferences saved to your account.')
  await scan('dark-preferences')
  await button('Sign out').click()
  await p.waitForURL('**/login')
  assert.equal(await p.locator('html').evaluate((e) => e.classList.contains('dark-mode')), false)
  await goto('/student/lessons')
  await p.waitForURL('**/login')
  await signIn('learner@example.invalid')
  await wait('Completed')
  assert.match(p.url(), /\/student\/lessons$/)
  await p.locator('html.dark-mode.reduce-motion').waitFor({ state: 'attached' })
  ok('Saved settings restore on sign-in and a protected link returns to its destination')
  await keyboard(link('Accessibility', nav))
  await p.getByRole('slider').press('End')
  await p.getByLabel('High contrast').check()
  await p.getByLabel('Letter spacing').selectOption('.12')
  await p.getByLabel('Line spacing').selectOption('2.2')
  await button('Save to account').click()
  await wait('Preferences saved to your account.')
  await p.setViewportSize(narrow)
  await reflow('preferences-200')
  await scan('contrast-large')
  for (const [path, selector, label] of [
    ['/', '.course-card', 'home'],
    ['/courses', '.course-card', 'catalogue'],
    ['/student/dashboard', '.course-card', 'dashboard'],
    ['/student/lessons', '.resource-list', 'lessons'],
    ['/student/quizzes', '.resource-list', 'quizzes'],
    ['/student/progress', 'progress', 'progress'],
    ['/student/results', '.result-list', 'results'],
    ['/student/profile', 'form', 'profile'],
    [new URL(original).pathname, '.module', 'outline'],
  ]) {
    await goto(path)
    await p.locator('html.large-type.high-contrast').waitFor({ state: 'attached' })
    await p.locator(selector).first().waitFor()
    await reflow(label + '-200')
  }
  await link('Resume lesson').click()
  await wait('Variables, operators and input')
  await reflow('lesson-200')
  await link('Take module quiz').click()
  await button('Submit quiz').waitFor()
  await reflow('quiz-200')
  await scan('quiz-large')
  await p.setViewportSize(desktop)
  await goto('/accessibility')
  await button('Restore defaults').click()
  await button('Save to account').click()
  await wait('Preferences saved to your account.')
  await button('Sign out').click()
  await p.waitForURL('**/login')
  await signIn('admin@example.invalid')
  await wait('Learning at a glance')
  await scan('admin')
  await link('Students').click()
  await wait('Demo Learner')
  await scan('admin-students')
  await p.setViewportSize(narrow)
  await reflow('admin-students')
  await p.setViewportSize(desktop)
  await link('Courses', p.locator('.sidebar')).click()
  await p.getByText('Create a new course', { exact: true }).click()
  await p.getByLabel('Course title').fill('Demo draft')
  await p.getByLabel('Description').fill('A draft created during the browser test.')
  await button('Create course').click()
  await wait('Demo draft')
  assert.equal(await p.getByLabel('Published', { exact: false }).isChecked(), false)
  await p.getByLabel('Module title').fill('Getting started')
  await button('Add module').click()
  await wait('Module added.')
  await button('Add lesson').click()
  await p.getByLabel('Lesson title').fill('A first lesson')
  await p
    .getByLabel('Lesson text', { exact: false })
    .fill('This is lesson content for the browser test.')
  await button('Save lesson').click()
  await button(/Edit A first lesson/).waitFor()
  await scan('course-editor')
  await p.setViewportSize(narrow)
  await reflow('course-editor')
  await p.setViewportSize(desktop)
  ok('Administrator sees the student and creates a draft course, module and lesson')
  await link('Accessibility audits').click()
  await p.getByLabel('Import a JSON file').setInputFiles(output + '/axe-lesson.json')
  await wait('Loaded: axe-lesson.json')
  await button('Record measurement').click()
  await wait('Measurement recorded. Keep the original report with your project evidence.')
  await wait('AccessLearn review')
  const exported = await exportData(p, /Export JSON/)
  assert.equal(exported.runs[0].tool, 'axe')
  assert.match(exported.runs[0].page, /^\/student\/lessons\//)
  await link('Research comparison').click()
  await wait('0 baseline runs · 1 optimized runs')
  await scan('comparison')
  ok('A real lesson scan imports, exports and appears in the comparison')
  await link('Research bundles').click()
  await button('Export recorded runs as ZIP').waitFor()
  await p.locator('.bundle a[download]').first().waitFor()
  await scan('research-bundles')
  await p.setViewportSize(narrow)
  await reflow('research-bundles')
  await p.setViewportSize(desktop)
  for (const dir of ['dist-baseline-profile', 'dist-profile']) {
    host.use(dir)
    const page = await browser.newPage({ viewport: desktop, reducedMotion: 'reduce' })
    page.setDefaultTimeout(8000)
    await page.goto(host.url)
    await page.locator('.course-card').first().waitFor()
    await tools(page, 'Render smoke check', 'Home to catalogue navigation')
    await page.getByRole('button', { name: 'Reset profiling buffer' }).click()
    await page.getByRole('link', { name: 'Courses', exact: true }).click()
    await page.getByRole('heading', { name: 'Find your next course' }).waitFor()
    await page.locator('.course-card').first().waitFor()
    const run = await exportData(page, /Export React profiling/)
    assert.ok(run.metrics.commit_count > 0)
    assert.equal(run.page, '/courses')
    assert.equal(run.stage, dir === 'dist-profile' ? 'optimized' : 'baseline')
    await save('profiler-' + run.stage + '.json', run)
    await page.close()
    ok(dir + ' captured React commits after a buffer reset')
  }
  assert.deepEqual(report.errors, [])
  assert.ok(
    report.scans.every((row) => !row.violations),
    'Inspect axe findings'
  )
  assert.ok(
    report.reflow.every((row) => row.width <= row.viewport && !row.clipped.length),
    'Inspect reflow findings'
  )
  ok('No page exceptions, axe violations or detected horizontal overflow in sampled states')
  report.passed = true
} catch (error) {
  report.passed = false
  report.errors.push(error.message)
  console.error(error.stack, p.url(), (await main.innerText().catch(() => '')).slice(-700))
  process.exitCode = 1
} finally {
  await save('browser-summary.json', report)
  await browser.close()
  await host.close()
}
