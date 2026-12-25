import { expect, test } from '@playwright/test';
import { permissionErrors, signedInPage } from './helpers';

/** A stand-in for the browser's speech recognition: "hears" a phrase a moment after starting. */
const fakeSpeech = () => {
  class FakeRecognition {
    lang = '';
    continuous = false;
    interimResults = false;
    onresult: ((e: unknown) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    onend: (() => void) | null = null;
    start() {
      const said = (window as unknown as { __say?: string }).__say ?? 'call the plumber';
      setTimeout(() => {
        const r = Object.assign([{ transcript: said }], { isFinal: true });
        this.onresult?.({ resultIndex: 0, results: [r] });
      }, 100);
    }
    stop() {
      setTimeout(() => this.onend?.(), 0);
    }
  }
  (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeRecognition;
};

test('voice typing: a Dictate button appears in any text box and types what was said', async ({
  browser,
}) => {
  const ada = await signedInPage(browser, 'ada@example.com', 'Ada Lovelace');
  await ada.addInitScript(fakeSpeech);
  await ada.goto('/new');
  await ada.getByLabel('Household name').fill(`Voice ${Date.now().toString(36)}`);
  await ada.getByRole('button', { name: 'Create household' }).click();
  await ada.getByRole('button', { name: 'Choose a template' }).click();
  await ada.getByRole('radio', { name: /Household chores/ }).click();
  await ada.getByRole('button', { name: 'Create list' }).click();
  await expect(ada.getByRole('grid')).toBeVisible();

  // nothing focused: no mic
  await expect(ada.getByRole('button', { name: /Voice typing/ })).toHaveCount(0);

  // a new item, dictated
  const add = ada.getByLabel('Add item to Daily');
  await add.click();
  await ada.getByRole('button', { name: /Voice typing/ }).click();
  await expect(add).toHaveValue('Call the plumber');
  await ada.getByRole('button', { name: 'Stop voice typing' }).click();
  await add.press('Enter');
  await expect(ada.getByRole('button', { name: 'Rename Call the plumber' })).toBeVisible();

  // a comment, dictated after typed text (with Alt+M)
  await ada.getByRole('button', { name: 'Open Dishes' }).click({ force: true });
  const box = ada.getByRole('combobox', { name: 'Write an update' });
  await box.fill('Note:');
  await ada.evaluate(() => ((window as unknown as { __say: string }).__say = 'buy more soap'));
  await box.press('Alt+KeyM');
  await expect(box).toHaveValue('Note: buy more soap');
  expect(permissionErrors(ada)).toEqual([]);
});
