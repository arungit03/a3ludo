import { expect, test } from '@playwright/test';

test.describe('LUDO ARENA End-to-End Platform Verification', () => {
  test('renders landing page without horizontal overflow and navigates into Guest Pass & Play match', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /ludo arena/i })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    // Website bottom install strip & APK download endpoint work cleanly
    const footerInstall = page.locator('#install-app');
    await footerInstall.scrollIntoViewIfNeeded();
    await expect(footerInstall.getByRole('button', { name: /^install app$/i })).toBeVisible();
    await expect(footerInstall.getByRole('button', { name: /^android apk$/i })).toBeVisible();
    await footerInstall.getByRole('button', { name: /^install app$/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    const apkHead = await page.request.head('/downloads/ludo-arena.apk');
    expect(apkHead.status()).toBe(200);
    expect(apkHead.headers()['content-type']).toContain('application/vnd.android.package-archive');

    // Enter Guest mode via Auth page
    await page.goto('/auth');
    await page.getByRole('button', { name: /continue as guest/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('heading', { name: /guest challenger/i })).toBeVisible();

    // Launch 2-player Pass & Play from Lobby
    await page.goto('/lobby');
    await page.getByRole('button', { name: /local pass & play/i }).click();
    await page.getByRole('button', { name: /2 players/i }).click();
    await page.getByRole('button', { name: /start pass & play/i }).click();

    await expect(page).toHaveURL(/\/play\/local/);
    await expect(
      page.getByRole('img', { name: /ludo arena interactive 15 by 15 game board/i })
    ).toBeVisible();

    // Roll dice interactively and verify 2.5s 3D tumbling cube activates and settles cleanly
    const rollBtn = page.getByRole('button', { name: /roll dice/i });
    await expect(rollBtn).toBeVisible();
    await rollBtn.click();
    await expect(page.locator('.ludo-dice-cube.is-rolling')).toBeVisible();
    await expect(page.locator('.ludo-dice-cube.is-rolling')).toBeHidden({ timeout: 6500 });

    // Verify zero uncaught JS errors
    expect(pageErrors).toEqual([]);

    const gameOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(gameOverflow).toBe(false);
  });

  test('enforces route protection on /admin and renders public leaderboard, tournaments, and offline routes', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Unauthenticated access to /admin redirects to /auth
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/auth/);

    // Guest attempting /admin is redirected to /dashboard (not Admin Console)
    await page.getByRole('button', { name: /continue as guest/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto('/leaderboard');
    await expect(page.getByRole('heading', { name: /ludo arena leaderboards/i })).toBeVisible();

    await page.goto('/tournaments');
    await expect(page.getByRole('heading', { name: /ludo arena tournaments/i })).toBeVisible();

    await page.goto('/offline');
    await expect(page.getByRole('heading', { name: /you are currently offline/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
