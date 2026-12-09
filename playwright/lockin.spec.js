import { test, expect } from '@playwright/test'

const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toLocaleDateString('en-CA') }

test.beforeEach(async ({ page }) => {
  await page.addInitScript(([today]) => {
    if (localStorage.getItem('what-to-do-tracker')) return
    localStorage.setItem('what-to-do-tracker', JSON.stringify({
      onboarded: true, userName: 'Test', xp: 10,
      tasks: [
        { id: 'a', name: 'Write essay', due: `${today}T00:01`, tier: 3, done: false, subtasks: [] },
        { id: 'b', name: 'Read chapter', due: `${today}T00:02`, tier: 2, done: false, subtasks: [] },
      ],
    }))
  }, [day()])
  await page.goto('/')
  const go = page.getByRole('button', { name: /continue|let's go|start/i }).first()
  if (await go.isVisible().catch(() => false)) await go.click()
})

test('top three, focus mode and end-of-day review', async ({ page }) => {
  await page.getByRole('button', { name: "Add Write essay to today's top three" }).click()
  await expect(page.getByText("★ TODAY'S 1: 0/1 DONE")).toBeVisible()

  await page.getByRole('button', { name: /focus mode/i }).click()
  const dialog = page.getByRole('dialog', { name: 'Focus mode' })
  await expect(dialog.getByLabel('Task to focus on')).toHaveValue('a')
  await dialog.getByRole('button', { name: /mark done/i }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByText("★ TODAY'S 1: 1/1 DONE · 🔥 1-DAY STREAK")).toBeVisible()

  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k')
  await page.getByRole('button', { name: 'End-of-day review' }).click()
  await page.getByRole('button', { name: 'Move Read chapter to tomorrow' }).click()
  await page.getByRole('button', { name: 'DONE FOR TODAY' }).click()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('what-to-do-tracker')))
  expect(saved.tasks.find((t) => t.id === 'b').due).toBe(`${day(1)}T00:02`)
  expect(saved.lastShutdown).toBe(day())
})
