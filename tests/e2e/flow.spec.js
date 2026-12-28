'use strict';
const { test, expect } = require('@playwright/test');

async function enter(page, role) {
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp('Enter as ' + role) }).click();
  await page.waitForURL(new RegExp('/' + role.toLowerCase()));
  await page.waitForLoadState('load');
}

test.beforeEach(async ({ page }) => {
  const problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  page.problems = problems;
});

test.afterEach(async ({ page }, info) => {
  if (!/404/.test(info.title)) expect(page.problems).toEqual([]);
});

test('sign-in sends each role to its own portal', async ({ page }) => {
  await enter(page, 'Admin');
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Sanction ledger' })).toBeVisible();
});

test('a hold placed by the admin reaches the citizen and the auditor can release it, across reloads', async ({ page }) => {
  await enter(page, 'Admin');
  await page.goto('/admin/flags');
  await page.locator('#hold-FLAG-001').click();
  await page.getByLabel('Reason').fill('Five payments to linked vendors, checking the contract.');
  await page.getByRole('button', { name: 'Place hold' }).click();
  await expect(page.locator('#hold-FLAG-001')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('#hold-FLAG-001')).toHaveCount(0);

  // Citizen view of one of the held payments.
  await page.evaluate(() => localStorage.setItem('pramaanik-session', JSON.stringify({ role: 'citizen', at: Date.now() })));
  await page.goto('/citizen/trace?id=PMT-1101');
  await expect(page.getByText('On hold').first()).toBeVisible();

  // Auditor releases it.
  await page.evaluate(() => localStorage.setItem('pramaanik-session', JSON.stringify({ role: 'auditor', at: Date.now() })));
  await page.goto('/auditor/frozen');
  const release = page.getByRole('button', { name: /^Release HOLD-/ });
  await expect(release.first()).toBeVisible();
  const holdsBefore = await release.count();
  const mine = page.getByRole('button', { name: 'Release HOLD-02' });
  await expect(mine).toBeVisible();
  await mine.click();
  await expect(release).toHaveCount(holdsBefore - 1);

  await page.reload();
  await expect(release).toHaveCount(holdsBefore - 1);

  await page.goto('/citizen/trace?id=PMT-1101');
  await expect(page.getByText('On hold')).toHaveCount(0);
});

test('/admin works with and without a trailing slash', async ({ page }) => {
  await enter(page, 'Admin');
  for (const url of ['/admin', '/admin/']) {
    await page.goto(url);
    await expect(page.getByRole('heading', { name: 'Sanction ledger' })).toBeVisible();
    const hrefs = await page.locator('nav[aria-label="Admin"] a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
    for (const href of hrefs) {
      const res = await page.request.get(href);
      expect(res.status(), href).toBe(200);
    }
  }
});

test('public trace works without choosing a role', async ({ page }) => {
  await page.goto('/citizen/trace?id=PMT-2006');
  await expect(page.getByRole('heading', { name: 'Trace a payment' })).toBeVisible();
  await expect(page.getByText('Harish Lal').first()).toBeVisible();
});

test('a protected page asks for a role and returns to it afterwards', async ({ page }) => {
  await page.goto('/auditor/frozen');
  await expect(page).toHaveURL(/\/\?redirect=/);
  await page.getByRole('button', { name: /Enter as Auditor/ }).click();
  await expect(page).toHaveURL(/\/auditor\/frozen$/);
});

test('an off-site redirect is ignored', async ({ page }) => {
  await page.goto('/?redirect=https://example.com/steal');
  await page.getByRole('button', { name: /Enter as Citizen/ }).click();
  await expect(page).toHaveURL(/127\.0\.0\.1/);
});

test('amounts are visible on the register at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await enter(page, 'Admin');
  await page.goto('/admin/disbursements');
  const amount = page.locator('td[data-label="Amount"]').first();
  await expect(amount).toBeVisible();
  const box = await amount.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(360);
});

test('reduced motion shows the finished thread', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const steps = page.locator('#sample li');
  await expect(steps.first()).toBeVisible();
  const opacities = await steps.evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity));
  expect(opacities.every((o) => o === '1')).toBe(true);
});

test('unknown paths show the 404 page', async ({ page }) => {
  const res = await page.goto('/nowhere');
  expect(res.status()).toBe(404);
  await expect(page.getByRole('heading').first()).toBeVisible();
});
