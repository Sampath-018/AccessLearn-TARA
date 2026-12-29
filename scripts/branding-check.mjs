// Tests the built website with an isolated, temporary practice database.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { browserHost, browserPath } from './browser-host.mjs'
import { hashPassword } from '../server/security.mjs'

assert.equal(existsSync('public/college-logo.png'), false, 'Remove the old public asset')
assert.equal(existsSync('dist/college-logo.png'), false, 'Remove the old compiled asset')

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
