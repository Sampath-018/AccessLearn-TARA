// Tests the built website with an isolated, temporary practice database.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { browserHost, browserPath } from './browser-host.mjs'
import { hashPassword } from '../server/security.mjs'

assert.equal(existsSync('public/college-logo.png'), false, 'Remove the old public asset')
assert.equal(existsSync('dist/college-logo.png'), false, 'Remove the old compiled asset')
assert.equal(existsSync('dist/accesslearn-mark.svg'), true, 'Build must include the chosen logo')
assert.deepEqual(readFileSync('dist/accesslearn-mark.svg'), readFileSync('public/accesslearn-mark.svg'))

const host = await browserHost()
let browser
try {
  host.use('dist')
  browser = await chromium.launch({
    executablePath: browserPath(),
    headless: true,
    args: ['--disable-gpu', '--disable-dev-shm-usage'],
  })
  const password = randomUUID()
  for (const role of ['student', 'admin']) {
    await host.db.query(
      'INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,$5)',
      [randomUUID(), 'Branding test ' + role, role + '@example.invalid', await hashPassword(password), role]
    )
  }
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  const logoRequests = []
  page.on('request', (request) => {
    if (/college-logo\.png/i.test(request.url())) logoRequests.push(request.url())
  })
  async function checkRoute(route, { shell = true } = {}) {
    await page.goto(host.url + route)
    await page.locator('#main-content').waitFor()
    if (shell) {
      await page.getByRole('link', { name: 'AccessLearn home', exact: true }).waitFor()
      await page.locator('footer.footer').waitFor()
      assert.doesNotMatch(await page.locator('footer.footer').innerText(), /ramachandra/i)
    }
    const marks = page.locator(shell ? '.wordmark img.accesslearn-mark, .footer-brand img.accesslearn-mark' : '.studio-back img.accesslearn-mark')
    await marks.first().waitFor({state:'visible'})
    assert.equal(await marks.count(), shell ? 2 : 1, route + ': branding slots')
    await page.waitForFunction(() => [...document.querySelectorAll('img.accesslearn-mark')].every(img => img.complete && img.naturalWidth > 0))
    for (const mark of await marks.all()) {
      assert.equal(await mark.getAttribute('alt'), '', 'Decorative mark must not duplicate the wordmark')
      assert.match(await mark.getAttribute('src'), /accesslearn-mark\.svg$/)
    }
    assert.match(await page.locator('link[rel="icon"]').getAttribute('href'), /accesslearn-mark\.svg$/)
    assert.equal(await page.locator(
      'img[src*="college-logo"], img[alt*="Ramachandra" i], link[href*="college-logo"]'
    ).count(), 0, route + ': old branding remains')
    assert.doesNotMatch(await page.title(), /ramachandra/i)
    assert.equal(logoRequests.length, 0, 'The browser must not request the old image')
    console.log('PASS', route)
  }
  for (const route of ['/', '/courses', '/about', '/accessibility', '/login', '/register']) {
    await checkRoute(route)
  }
  await page.goto(host.url + '/accessibility')
  await page.getByLabel('Dark mode', { exact: true }).check()
  await page.waitForFunction(() => document.documentElement.classList.contains('dark-mode'))
  await checkRoute('/')
  await page.goto(host.url + '/accessibility')
  await page.getByLabel('High contrast', { exact: true }).check()
  await page.waitForFunction(() => document.documentElement.classList.contains('high-contrast'))
  await checkRoute('/')
  await page.goto(host.url + '/accessibility')
  await page.getByRole('button', {name:'Restore defaults',exact:true}).click()
  console.log('PASS dark mode and high contrast branding')
  await checkRoute('/studio', { shell: false })
  for (const role of ['student', 'admin']) {
    await checkRoute('/login')
    await page.getByLabel('Email', { exact: true }).fill(role + '@example.invalid')
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.waitForURL('**/' + role + '/dashboard')
    await checkRoute('/' + role + '/dashboard')
    await checkRoute('/' + role + '/courses')
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.waitForURL('**/login')
  }
  await page.setViewportSize({ width: 360, height: 780 })
  await checkRoute('/')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('#main-navigation').getByRole('link', { name: 'Courses', exact: true }).click()
  await page.waitForURL('**/courses')
  await checkRoute('/courses')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await page.getByRole('link', { name: 'AccessLearn home', exact: true }).click()
  await page.waitForURL(host.url + '/')
  console.log('PASS responsive navigation and AccessLearn home link')
} finally {
  await browser?.close()
  await host.close()
}
