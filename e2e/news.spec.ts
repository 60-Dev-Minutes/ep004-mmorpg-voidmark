import { test, expect } from '@playwright/test';

test('visitors can find project news without a login on both clients', async ({ page }) => {
  for (const path of ['/', '/classic']) {
    await page.goto(path);
    await page.getByRole('link', { name: 'Get updates' }).click();
    await expect(page).toHaveURL(/\/news$/);
    await expect(page.getByRole('link', { name: 'Subscribe to 60 Dev Minutes' })).toHaveAttribute(
      'href',
      /^https:\/\//,
    );
    await expect(page.locator('section')).toContainText('does not grant game access');
    await expect(page.locator('canvas')).toHaveCount(0);
  }
});

test('mobile news: no false success without storage; explicit opt-in and opt-out', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/news');
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByLabel('Email address').fill('test@example.org');
  const button = page.getByRole('button', { name: 'Subscribe' });
  await button.click();
  await expect(page.getByRole('status')).toContainText('unavailable');
  const bodies: unknown[] = [];
  await page.route('**/api/news/*', async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true } });
  });
  await button.click();
  await expect(page.getByRole('status')).toContainText('on the list');
  expect(bodies).toEqual([{ email: 'test@example.org', consent: true }]);
  const token = 'a'.repeat(64);
  await page.goto('/news#unsubscribe=' + token);
  await page.reload();
  const remove = page.getByRole('button', { name: 'Unsubscribe' });
  await expect(remove).toBeVisible();
  expect(bodies).toHaveLength(1);
  await remove.click();
  await expect(page.getByRole('status')).toContainText('unsubscribed');
  expect(bodies[1]).toEqual({ token });
  await expect(page).toHaveURL(/\/news$/);
});
