import { expect, test } from '@playwright/test';
import { boot } from './gate';

const dois = [
  '10.1109/sp.2015.45',
  '10.14722/ndss.2017.23193',
  '10.14722/ndss.2018.23239',
];

test('Further reading is initially visible outside main with pinned links in order', async ({ page }) => {
  await boot(page, 'dark');
  const section = page.locator('#lecture-reading');
  await expect(section).toBeVisible();
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  expect(await section.evaluate((node) => node.closest('main'))).toBeNull();
  await expect(section.locator('li')).toHaveCount(4);
  const links = section.locator('a[href^="https://doi.org/"]');
  await expect(links).toHaveCount(dois.length);
  expect(await links.evaluateAll((nodes) => nodes.map((node) => ({ text: node.textContent, href: (node as HTMLAnchorElement).href })))).toEqual(
    dois.map((doi) => ({ text: `doi:${doi}`, href: `https://doi.org/${doi}` })),
  );
  await expect(section.locator('a[href="https://eprint.iacr.org/2016/086"]')).toHaveText('Official source (no DOI)');

  await page.getByRole('tab', { name: 'Challenge', exact: true }).click();
  await expect(page.locator('#challenge')).toBeVisible();
  await expect(section).toBeVisible();
});
