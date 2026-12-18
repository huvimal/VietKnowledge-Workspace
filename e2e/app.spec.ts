import { expect, test, type Page } from '@playwright/test'

const outside: string[] = []
test.beforeEach(({ page }) => { outside.length = 0; page.on('request', (r) => { if (!/^(http:\/\/localhost|blob:|data:)/.test(r.url())) outside.push(r.url()) }) })
const ask = async (page: Page, question: string) => { await page.getByRole('searchbox').fill(question); await page.getByRole('button', { name: 'Tìm', exact: true }).click() }

test('answers from the sample set and opens the source', async ({ page }) => {
  await page.goto('/?lang=vi')
  await page.getByRole('button', { name: 'Mất hóa đơn thì làm sao?' }).click()
  await expect(page.locator('.hit').first()).toContainText('Công tác phí mẫu')
  await expect(page.locator('.hit mark').first()).toContainText('Mất hóa đơn thì làm giải trình')
  await page.getByRole('button', { name: 'Mở trong tài liệu' }).first().click()
  await expect(page.locator('.reader .target')).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(page.locator('.reader')).toHaveCount(0)
  expect(outside).toEqual([])
})

for (const kind of ['docx', 'pdf'])
  test(`adds a ${kind} file, finds it, keeps it after a reload, and removes it`, async ({ page }) => {
    await page.goto('/?lang=vi')
    await page.getByTestId('files').setInputFiles(`tests/fixtures/noi-quy.${kind}`)
    const spine = page.getByRole('button', { name: 'noi-quy', exact: true })
    await expect(spine).toBeVisible()
    await page.reload()
    await ask(page, 'gửi xe máy ở tầng hầm mấy')
    await expect(page.locator('.hit').first()).toContainText('tầng hầm B2')
    if (kind === 'pdf') await expect(page.locator('.hit').first()).toContainText('Trang 2')
    await spine.click()
    await page.getByRole('button', { name: 'Bỏ khỏi kệ' }).click()
    await expect(spine).toHaveCount(0)
    await page.getByRole('button', { name: 'Hoàn tác' }).click()
    await expect(spine).toBeVisible()
  })

test('explains a file it cannot read and shows markup as text', async ({ page }) => {
  await page.goto('/?lang=vi')
  await page.getByTestId('files').setInputFiles([{ name: 'hong.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a zip') }, { name: 'la.txt', mimeType: 'text/plain', buffer: Buffer.from('Zeppelin <img src=x onerror=document.title=1> bay cao.') }])
  await expect(page.getByRole('alert')).toContainText('hong.docx không đọc được')
  await ask(page, 'zeppelin')
  await expect(page.locator('.hit')).toContainText('<img src=x')
})

test('opens and searches without a connection', async ({ page, context }) => {
  await page.goto('/?lang=vi')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await ask(page, 'phụ cấp ăn uống')
  await expect(page.locator('.hit').first()).toContainText('250.000')
})

test('a synonym of your own changes what is found', async ({ page }) => {
  await page.goto('/?lang=vi')
  await page.getByText('Từ đồng nghĩa', { exact: true }).click()
  await page.getByRole('textbox', { name: /Mỗi dòng/ }).fill('cơm bụi = phụ cấp ăn uống')
  await page.getByRole('button', { name: 'Lưu' }).click()
  await ask(page, 'cơm bụi')
  await expect(page.locator('.hit').first()).toContainText('250.000')
})

/** Downloads the real model, so it runs only where Hugging Face can be reached. */
test('meaning search runs in the browser', async ({ page }) => {
  test.skip(!process.env.MODEL, 'set MODEL=1')
  test.setTimeout(900_000)
  page.on('console', (m) => { if (m.type() === 'error') console.log(m.text()) })
  await page.goto('/?lang=vi')
  for (const name of ['Bộ luật Lao động 2019']) { await page.getByRole('button', { name }).click(); await page.getByRole('button', { name: 'Bỏ khỏi kệ' }).click() }
  const start = Date.now()
  await page.getByRole('button', { name: 'Bật', exact: true }).click()
  await expect(page.getByText('Đang dùng cả từ ngữ và nghĩa.')).toBeVisible({ timeout: 600_000 })
  console.log(`ready after ${Date.now() - start} ms`)
  await ask(page, 'laptop bị rơi vỡ')
  await expect(page.locator('.hit').first()).toContainText('máy tính xách tay', { timeout: 60_000 })
  expect(outside.every((u) => /^https:\/\/([\w-]+\.)*(huggingface\.co|hf\.co)\//.test(u)), outside.join('\n')).toBe(true)
})
