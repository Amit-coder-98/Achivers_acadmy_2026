import { test, expect } from '@playwright/test'
import path from 'node:path'
import { createRouteFixtures, fixtureAttempt } from '../src/test/fixtures'

test('public, student and admin screens fit the device; enrollment credentials can be shared', async ({ page }, info) => {
  const fixtures = createRouteFixtures()
  const capture = (screen: string) => path.resolve(info.project.testDir, '../test-artifacts/devices', `${info.project.name}-${screen}.png`)
  fixtures.student.demo = false
  const polity = fixtures.admin.questions.filter(question => question.subject === 'POL')
  const fullPaper = Array.from({ length: 100 }, (_, index) => ({ ...polity[index % polity.length], id: `device-pol-${index}` }))
  fixtures.admin.questions = [...fixtures.admin.questions.filter(question => question.subject !== 'POL'), ...fullPaper]
  for (const paper of [...fixtures.student.tests, ...fixtures.admin.tests]) {
    paper.demo = false
    paper.status = 'PUBLISHED'
    if (paper.subject === 'POL') { paper.questionCount = 100; paper.questionIds = fullPaper.map(question => question.id) }
  }
  let role: 'admin' | 'student' | null = null
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    let data: unknown
    if (path === '/health') data = { service: 'Achivers Academy', demoEnabled: false, qaPreview: false }
    else if (path === '/auth/me') {
      if (!role) return route.fulfill({ status: 401, json: { message: 'Signed out' } })
      data = role === 'admin' ? fixtures.teacherUser : fixtures.studentUser
    } else if (path === '/auth/refresh') return route.fulfill({ status: 401, json: { message: 'Signed out' } })
    else if (path === '/student/dashboard') data = fixtures.student
    else if (path === '/student/history') data = fixtures.student.history
    else if (path === '/student/subscription') data = fixtures.student.subscription
    else if (path === '/admin/bootstrap') data = fixtures.admin
    else if (path === '/admin/students' && route.request().method() === 'POST') {
      const input = route.request().postDataJSON()
      data = { student: { username: input.username }, temporaryPassword: input.password }
    } else if (/\/students\/.+\/attempts$/.test(path)) data = fixtures.student.history
    else if (path.endsWith('/review')) data = fixtures.review
    else if (path.endsWith('/result')) data = fixtures.result
    else if (path.startsWith('/attempts/')) data = { ...fixtureAttempt(fixtures), demo: false }
    else if (path.endsWith('/start')) data = { ...fixtureAttempt(fixtures), demo: false }
    else if (/\/admin\/tests\/.+\/questions$/.test(path)) data = fixtures.admin.questions
    else return route.fulfill({ status: 404, json: { message: `Unmocked test API ${path}` } })
    return route.fulfill({ status: 200, json: data })
  })
  const fit = async (label: string) => {
    await expect(page.locator('.loading-screen')).toHaveCount(0)
    await expect(page.locator('h1, h2').first()).toBeVisible()
    // Recharts and web fonts finish measuring after the heading first appears.
    try {
      await expect.poll(async () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        { message: `${label} must fit the viewport after layout settles`, timeout: 5000 }).toBeLessThanOrEqual(1)
    } catch (error) {
      console.log(await page.evaluate(() => ({ inner: innerWidth, client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, x: scrollX,
        overflow: [...document.querySelectorAll('body *')].filter(element => !element.closest('.portal-navigation') && element.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 12).map(element => ({ tag: element.tagName, class: String(element.className), right: element.getBoundingClientRect().right, width: getComputedStyle(element).width })) })))
      await page.screenshot({ path: capture('overflow'), fullPage: true })
      throw error
    }
  }
  for (const path of ['/login', '/welcome', '/privacy', '/terms']) {
    await page.goto(path)
    await fit(path)
  }
  await page.goto('/login')
  await fit('login screenshot')
  await expect(page.getByRole('button', { name: /demo/i })).toHaveCount(0)
  await page.screenshot({ path: capture('login'), fullPage: true })
  role = 'student'
  for (const path of ['/', '/practice', '/mock-tests', '/performance', '/history', '/profile', `/results/${fixtures.result.id}`]) {
    await page.goto(path)
    await fit(path)
  }
  await page.goto('/exam/pol')
  await expect(page.locator('.question-card')).toBeVisible()
  if ((page.viewportSize()?.width || 0) <= 760) await page.getByRole('button', { name: /Question palette/ }).click()
  await fit('exam')
  await page.screenshot({ path: capture('exam'), fullPage: true })
  role = 'admin'
  for (const path of ['/admin', '/admin/students', '/admin/subscriptions', '/admin/payments', '/admin/questions', '/admin/tests', '/admin/reports', '/admin/audit', '/admin/settings']) {
    await page.goto(path)
    await fit(path)
  }
  await page.goto('/admin/students')
  await page.getByRole('button', { name: 'Enroll a student' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await fit('enrollment dialog')
  await dialog.getByLabel('Full name', { exact: true }).fill('Device Test Learner')
  await dialog.getByLabel('Username', { exact: true }).fill('device.learner')
  await dialog.getByLabel('Initial password', { exact: true }).fill('Device test password!2026')
  await dialog.getByLabel('Fee collected (₹)', { exact: true }).fill('1500')
  await dialog.getByRole('checkbox', { name: /received and verified/ }).check()
  await page.screenshot({ path: capture('enrollment'), fullPage: true })
  await dialog.getByRole('button', { name: 'Create student account' }).click()
  await expect(page.getByLabel('Message for the student')).toContainText('Username: device.learner')
  await expect(page.getByLabel('Message for the student')).toContainText('Password: Device test password!2026')
  await expect(page.getByLabel('Message for the student')).toContainText('/login')
  await fit('credentials dialog')
  await page.getByRole('button', { name: 'Copy sign-in details' }).click()
  await expect(page.locator('.credential-copy-status')).toContainText(/Copied|Select and copy/)
  expect(errors).toEqual([])
})
