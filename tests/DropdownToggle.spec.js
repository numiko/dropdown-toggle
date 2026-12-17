import { test, expect } from '@playwright/test';

const STANDALONE = 'standalone';
const groups = [
  { mode: 'multiple', ids: ['accordion1', 'accordion2', 'accordion3'] },
  { mode: 'single', ids: ['accordion4', 'accordion5', 'accordion6'] },
  { mode: 'single-await', ids: ['accordion7', 'accordion8', 'accordion9'] },
];

/**
 * Browser-side helper. Used with page.waitForFunction to obtain a JSHandle to the
 * DropdownToggle instance once it's been attached to its button.
 * @param {string} id - The dropdown panel id.
 * @returns {DropdownToggle | undefined} The DropdownToggle instance attached to the button
 * that controls the panel, or undefined if not yet attached.
 */
const getDropdownInstance = id => document.querySelector(`[aria-controls="${id}"]`)?.dropdownToggleInstance;

/**
 * Browser-side helper. Whether a dropdown's animation has finished.
 * @param {string} id - The dropdown panel id.
 * @returns {boolean}
 */
const isAnimationFinished = id => !document.querySelector(`[aria-controls="${id}"]`).dropdownToggleInstance.isAnimating();

/**
 * Browser-side helper. Records on window.otherWasAnimating whether one dropdown was still
 * animating at the moment another dropdown opened.
 * @param {{ openingId: string, otherId: string }} ids
 */
const recordOtherAnimatingWhenOpened = ({ openingId, otherId }) => {
  const openingButton = document.querySelector(`[aria-controls="${openingId}"]`);
  const otherInstance = document.querySelector(`[aria-controls="${otherId}"]`).dropdownToggleInstance;

  new MutationObserver((mutations, observer) => {
    if (openingButton.getAttribute('aria-expanded') === 'true') {
      window.otherWasAnimating = otherInstance.isAnimating();
      observer.disconnect();
    }
  }).observe(openingButton, { attributeFilter: ['aria-expanded'] });
};

/**
 * Loads the demo page with its default options and waits for every DropdownToggle to be attached.
 * Used with test.beforeEach in suites that don't need an options preset.
 * @param {{ page: import('@playwright/test').Page }} fixtures
 */
const loadDemoPage = async ({ page }) => {
  await page.goto('/');
  // The standalone dropdown is initialised last
  await page.waitForFunction(getDropdownInstance, STANDALONE);
};

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The dropdown panel id.
 */
const getButton = (page, id) => page.locator(`[aria-controls="${id}"]`);

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The dropdown panel id.
 */
const getPanel = (page, id) => page.locator(`#${id}`);

/**
 * Waits for the dropdown to finish animating, then checks it's open and showing all of its content.
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The dropdown panel id.
 */
const expectOpen = async (page, id) => {
  const panel = getPanel(page, id);

  await expect(getButton(page, id)).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toHaveAttribute('aria-hidden', 'false');
  await expect.poll(() => page.evaluate(isAnimationFinished, id)).toBe(true);
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(el => el.offsetHeight)).toBe(await panel.evaluate(el => el.scrollHeight));
};

/**
 * Waits for the dropdown to finish animating, then checks it's closed and hidden.
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The dropdown panel id.
 */
const expectClosed = async (page, id) => {
  await expect(getButton(page, id)).toHaveAttribute('aria-expanded', 'false');
  await expect(getPanel(page, id)).toHaveAttribute('aria-hidden', 'true');
  await expect.poll(() => page.evaluate(isAnimationFinished, id)).toBe(true);
  await expect(getPanel(page, id)).toBeHidden();
};

test.describe('Toggling', () => {
  test.beforeEach(loadDemoPage);

  test('dropdown opens and closes when its button is clicked', async ({ page }) => {
    // Arrange
    const button = getButton(page, 'accordion1');

    // Act
    await button.click();

    // Assert
    await expectOpen(page, 'accordion1');

    // Act
    await button.click();

    // Assert
    await expectClosed(page, 'accordion1');
  });

  test('dropdown opens and closes with the keyboard', async ({ page }) => {
    // Arrange
    await getButton(page, 'accordion1').focus();

    // Act
    await page.keyboard.press('Enter');

    // Assert
    await expectOpen(page, 'accordion1');

    // Act
    await page.keyboard.press('Space');

    // Assert
    await expectClosed(page, 'accordion1');
  });

  test('open dropdown grows with its content when the viewport narrows', async ({ page }) => {
    // Arrange
    const panel = getPanel(page, 'accordion1');
    await getButton(page, 'accordion1').click();
    await expectOpen(page, 'accordion1');
    const heightBefore = await panel.evaluate(el => el.offsetHeight);

    // Act
    await page.setViewportSize({ width: 400, height: 720 });

    // Assert the text wrapped onto more lines and the panel grew to fit it, rather than clipping it
    const heightAfter = await panel.evaluate(el => el.offsetHeight);
    expect(heightAfter).toBeGreaterThan(heightBefore);
    expect(heightAfter).toBe(await panel.evaluate(el => el.scrollHeight));
  });

  test('links inside a closed dropdown are skipped when tabbing', async ({ page }) => {
    // Arrange
    const button = getButton(page, STANDALONE);
    await button.click();
    await expectOpen(page, STANDALONE);
    await button.click();
    await expectClosed(page, STANDALONE);

    // Act
    await page.keyboard.press('Tab');

    // Assert focus moved past the dropdown's links to the link after it
    await expect(page.getByRole('link', { name: 'Link after the dropdown' })).toBeFocused();
  });

  test('open() and close() do nothing when the dropdown is already in that state', async ({ page }) => {
    // Arrange
    const openInstance = await page.waitForFunction(getDropdownInstance, 'accordion1');
    const closedInstance = await page.waitForFunction(getDropdownInstance, 'accordion2');
    await getButton(page, 'accordion1').click();
    await expectOpen(page, 'accordion1');

    // Act
    const isAnimatingAfterOpen = await openInstance.evaluate(dropdown => {
      dropdown.open();
      return dropdown.isAnimating();
    });
    const isAnimatingAfterClose = await closedInstance.evaluate(dropdown => {
      dropdown.close();
      return dropdown.isAnimating();
    });

    // Assert neither call started an animation
    expect(isAnimatingAfterOpen).toBe(false);
    expect(isAnimatingAfterClose).toBe(false);
  });
});

/**
 * Test suite for each group's Show All button.
 * @param {{ mode: string, ids: string[] }} group - The group mode and its dropdown panel ids.
 */
groups.forEach(({ mode, ids }) => {
  test.describe(`${mode} group`, () => {
    test.beforeEach(loadDemoPage);

    test(`Show All opens every dropdown in the ${mode} group and Hide All closes them`, async ({ page }) => {
      // Arrange
      const toggleAll = page.locator(`[data-js-dropdown-toggle="${mode}"]`);

      // Act
      await toggleAll.click();

      // Assert every dropdown is open and the button has switched to Hide All
      for (const id of ids) {
        await expectOpen(page, id);
      }
      await expect(toggleAll).toHaveText('Hide All');
      await expect(toggleAll).toHaveAttribute('aria-pressed', 'true');

      // Act
      await toggleAll.click();

      // Assert every dropdown is closed and the button has switched back to Show All
      for (const id of ids) {
        await expectClosed(page, id);
      }
      await expect(toggleAll).toHaveText('Show All');
      await expect(toggleAll).toHaveAttribute('aria-pressed', 'false');
    });
  });
});

test.describe('Group modes', () => {
  test.beforeEach(loadDemoPage);

  test('multiple: opening a dropdown leaves the others open', async ({ page }) => {
    // Arrange
    await getButton(page, 'accordion1').click();
    await expectOpen(page, 'accordion1');

    // Act
    await getButton(page, 'accordion2').click();

    // Assert
    await expectOpen(page, 'accordion2');
    await expectOpen(page, 'accordion1');
  });

  test('multiple: Show All changes to Hide All once every dropdown has been opened', async ({ page }) => {
    // Arrange
    const toggleAll = page.locator('[data-js-dropdown-toggle="multiple"]');

    // Act
    for (const id of ['accordion1', 'accordion2', 'accordion3']) {
      await getButton(page, id).click();
      await expectOpen(page, id);
    }

    // Assert
    await expect(toggleAll).toHaveText('Hide All');
    await expect(toggleAll).toHaveAttribute('aria-pressed', 'true');
  });

  test('single: opening a dropdown closes the open one at the same time', async ({ page }) => {
    // Arrange
    await getButton(page, 'accordion4').click();
    await expectOpen(page, 'accordion4');
    await page.evaluate(recordOtherAnimatingWhenOpened, { openingId: 'accordion5', otherId: 'accordion4' });

    // Act
    await getButton(page, 'accordion5').click();

    // Assert
    await expectOpen(page, 'accordion5');
    await expectClosed(page, 'accordion4');

    // Assert accordion 4 was still closing when accordion 5 started opening
    expect(await page.evaluate(() => window.otherWasAnimating)).toBe(true);
  });

  test('single-await: opening a dropdown waits for the open one to finish closing', async ({ page }) => {
    // Arrange
    await getButton(page, 'accordion7').click();
    await expectOpen(page, 'accordion7');
    await page.evaluate(recordOtherAnimatingWhenOpened, { openingId: 'accordion8', otherId: 'accordion7' });

    // Act
    await getButton(page, 'accordion8').click();

    // Assert
    await expectOpen(page, 'accordion8');
    await expectClosed(page, 'accordion7');

    // Assert accordion 7 had finished closing before accordion 8 started opening
    expect(await page.evaluate(() => window.otherWasAnimating)).toBe(false);
  });
});

test.describe('Animation', () => {
  test.beforeEach(async ({ page }) => {
    // Slows the animations to 2s, so clicks can be made while they're running
    await page.goto('/?test=slow');
    await page.waitForFunction(getDropdownInstance, STANDALONE);
  });

  test('open and close animations last as long as the openOptions and closeOptions durations', async ({ page }) => {
    // Arrange
    const button = getButton(page, 'accordion1');

    // Act
    const openStart = Date.now();
    await button.click();
    await expect.poll(() => page.evaluate(isAnimationFinished, 'accordion1')).toBe(true);

    // Assert the open animation took around 2s rather than the default 0.3s
    expect(Date.now() - openStart).toBeGreaterThan(1500);

    // Act
    const closeStart = Date.now();
    await button.click();
    await expect.poll(() => page.evaluate(isAnimationFinished, 'accordion1')).toBe(true);

    // Assert the close animation took around 2s rather than the default 0.3s
    expect(Date.now() - closeStart).toBeGreaterThan(1500);
  });

  test('clicking the button again is ignored until the animation has finished', async ({ page }) => {
    // Arrange
    const button = getButton(page, 'accordion1');
    await button.click();

    // Act
    await button.click();

    // Assert the second click didn't start closing the dropdown
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expectOpen(page, 'accordion1');
  });

  test('other dropdowns in the group can\'t be opened until the animation has finished', async ({ page }) => {
    // Arrange
    await getButton(page, 'accordion1').click();

    // Act
    await getButton(page, 'accordion2').click();

    // Assert accordion 2 stayed closed, and didn't open once accordion 1 had finished
    await expect(getButton(page, 'accordion2')).toHaveAttribute('aria-expanded', 'false');
    await expectOpen(page, 'accordion1');
    await expect(getButton(page, 'accordion2')).toHaveAttribute('aria-expanded', 'false');
  });
});

test.describe('Reduced motion', () => {
  test('animations are near-instant when the user prefers reduced motion', async ({ page }) => {
    // Arrange
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await loadDemoPage({ page });

    // Act
    await getButton(page, 'accordion1').click();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    // Assert the dropdown finished opening within two frames, rather than taking the default 0.3s
    expect(await page.evaluate(isAnimationFinished, 'accordion1')).toBe(true);
    await expectOpen(page, 'accordion1');
  });
});

test.describe('Closing', () => {
  test.beforeEach(async ({ page }) => {
    await loadDemoPage({ page });
    await getButton(page, STANDALONE).click();
    await expectOpen(page, STANDALONE);
  });

  test('dropdown closes when Esc is pressed', async ({ page }) => {
    // Act
    await page.keyboard.press('Escape');

    // Assert
    await expectClosed(page, STANDALONE);
  });

  test('dropdown closes when clicking outside it, but not when clicking inside it', async ({ page }) => {
    // Act
    await getPanel(page, STANDALONE).locator('p').first().click();

    // Assert
    await expect(getButton(page, STANDALONE)).toHaveAttribute('aria-expanded', 'true');

    // Act
    await page.getByRole('heading', { name: 'Dropdown - Standalone' }).click();

    // Assert
    await expectClosed(page, STANDALONE);
  });

  test('dropdown closes when focus is tabbed out of it', async ({ page }) => {
    // Act
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');

    // Assert the dropdown stays open while focus is on the links inside it
    await expect(getPanel(page, STANDALONE).getByRole('link', { name: 'second link' })).toBeFocused();
    await expect(getButton(page, STANDALONE)).toHaveAttribute('aria-expanded', 'true');

    // Act
    await page.keyboard.press('Tab');

    // Assert
    await expect(page.getByRole('link', { name: 'Link after the dropdown' })).toBeFocused();
    await expectClosed(page, STANDALONE);
  });

  test('focus returns to the button when Esc closes the dropdown from inside it', async ({ page }) => {
    // Arrange
    await page.keyboard.press('Tab');
    await expect(getPanel(page, STANDALONE).getByRole('link', { name: 'First link' })).toBeFocused();

    // Act
    await page.keyboard.press('Escape');

    // Assert
    await expectClosed(page, STANDALONE);
    await expect(getButton(page, STANDALONE)).toBeFocused();
  });

  test('dropdown stays open when Shift+Tab moves focus back to its button', async ({ page }) => {
    // Arrange
    const button = getButton(page, STANDALONE);
    await page.keyboard.press('Tab');

    // Act
    await page.keyboard.press('Shift+Tab');

    // Assert
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
  });
});

test.describe('destroy()', () => {
  test('dropdown is reset and stops responding after destroy() is called', async ({ page }) => {
    // Arrange
    await page.goto('/');
    const dropdownInstance = await page.waitForFunction(getDropdownInstance, STANDALONE);

    const button = getButton(page, STANDALONE);
    const panel = getPanel(page, STANDALONE);
    await button.click();
    await expectOpen(page, STANDALONE);

    // Act
    await dropdownInstance.evaluate(dropdown => dropdown.destroy());

    // Assert the open state, label and inline styles have been cleared
    await expect(button).not.toHaveAttribute('aria-expanded');
    await expect(button).not.toHaveClass(/is-open/);
    await expect(button.locator('[data-js-dropdown-label]')).toHaveText('Show details');
    await expect(panel).not.toHaveAttribute('style');
    await expect(panel).toBeHidden();

    // Act
    await button.click();

    // Assert clicking the button no longer opens the dropdown
    await expect(button).not.toHaveAttribute('aria-expanded');
    await expect(panel).toBeHidden();
  });

  test('dropdown opens on the first click when init() is called after destroying it while open', async ({ page }) => {
    // Arrange
    await page.goto('/');
    const dropdownInstance = await page.waitForFunction(getDropdownInstance, STANDALONE);

    const button = getButton(page, STANDALONE);
    await button.click();
    await expectOpen(page, STANDALONE);

    // Act
    await dropdownInstance.evaluate(dropdown => {
      dropdown.destroy();
      dropdown.init();
    });
    await button.click();

    // Assert
    await expectOpen(page, STANDALONE);
  });

  test('dropdown still responds when init() is called after destroying it mid-close', async ({ page }) => {
    // Arrange
    await page.goto('/?test=slow');
    const dropdownInstance = await page.waitForFunction(getDropdownInstance, STANDALONE);

    const button = getButton(page, STANDALONE);
    await button.click();
    await expectOpen(page, STANDALONE);
    await button.click();

    // Act
    await dropdownInstance.evaluate(dropdown => {
      dropdown.destroy();
      dropdown.init();
    });
    await button.click();

    // Assert
    await expectOpen(page, STANDALONE);
  });
});

test.describe('Options', () => {
  test('button label and open classes change as the dropdown opens and closes', async ({ page }) => {
    // Arrange
    await loadDemoPage({ page });

    const button = getButton(page, STANDALONE);
    const label = button.locator('[data-js-dropdown-label]');

    // Act
    await button.click();

    // Assert closeLabel is shown and every class in openClass is added
    await expectOpen(page, STANDALONE);
    await expect(label).toHaveText('Hide details');
    await expect(button).toHaveClass(/\bis-open\b/);
    await expect(button).toHaveClass(/\bbg-orange-200\b/);

    // Act
    await button.click();

    // Assert openLabel is shown and the open classes are removed
    await expect(label).toHaveText('Show details');
    await expect(button).not.toHaveClass(/\bis-open\b/);
    await expect(button).not.toHaveClass(/\bbg-orange-200\b/);
  });

  test('dropdown is open on load without animating when openOnLoad is true', async ({ page }) => {
    // Act
    await page.goto('/?test=open-on-load');
    await page.waitForFunction(getDropdownInstance, STANDALONE);

    // Assert
    expect(await page.evaluate(isAnimationFinished, STANDALONE)).toBe(true);
    await expectOpen(page, STANDALONE);
    await expect(getButton(page, STANDALONE).locator('[data-js-dropdown-label]')).toHaveText('Hide details');
  });

  test('dropdowns marked as expanded in the markup are open on load', async ({ page }) => {
    // Act
    await page.goto('/?test=open-in-markup');
    await page.waitForFunction(getDropdownInstance, STANDALONE);

    // Assert
    await expectOpen(page, 'accordion1');
    await expectOpen(page, 'accordion2');
    await expectClosed(page, 'accordion3');
  });

  test('Show All stays as Show All when only some dropdowns in the group are open on load', async ({ page }) => {
    // Act
    await page.goto('/?test=open-in-markup');
    await page.waitForFunction(getDropdownInstance, STANDALONE);

    // Assert accordion 3 is still closed, so the button should still offer to show all
    await expect(page.locator('[data-js-dropdown-toggle="multiple"]')).toHaveText('Show All');
    await expect(page.locator('[data-js-dropdown-toggle="multiple"]')).toHaveAttribute('aria-pressed', 'false');
  });

  test('dropdown can be closed and opened again when the durations are 0', async ({ page }) => {
    // Arrange
    await page.goto('/?test=no-animation');
    await page.waitForFunction(getDropdownInstance, STANDALONE);

    const button = getButton(page, 'accordion1');
    await button.click();
    await expectOpen(page, 'accordion1');

    // Act
    await button.click();
    await expectClosed(page, 'accordion1');
    await button.click();

    // Assert
    await expectOpen(page, 'accordion1');
  });

  test('custom tweens replace the default height animation', async ({ page }) => {
    // Arrange
    await page.goto('/?test=custom-tween');
    await page.waitForFunction(getDropdownInstance, STANDALONE);

    const button = getButton(page, 'accordion1');
    const panel = getPanel(page, 'accordion1');

    // Act
    await button.click();

    // Assert the panel faded in at its natural height, without a height being set
    await expectOpen(page, 'accordion1');
    await expect(panel).toHaveCSS('opacity', '1');
    expect(await panel.evaluate(el => el.style.height)).toBe('');

    // Act
    await button.click();

    // Assert
    await expectClosed(page, 'accordion1');
  });

  test('callbacks are called in order as the dropdown opens, closes and is destroyed', async ({ page }) => {
    // Arrange
    await page.goto('/?test=callbacks');
    const dropdownInstance = await page.waitForFunction(getDropdownInstance, STANDALONE);

    const button = getButton(page, STANDALONE);

    // Act
    await button.click();
    await expectOpen(page, STANDALONE);
    await button.click();
    await expectClosed(page, STANDALONE);
    await dropdownInstance.evaluate(dropdown => dropdown.destroy());

    // Assert
    await expect(getPanel(page, STANDALONE)).toHaveAttribute('data-callbacks', 'openStart openEnd closeStart closeEnd destroy');
  });
});
