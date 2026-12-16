import { chromium } from 'playwright-core';
import { cardHtml } from './cards/template.js';
import { createImageLoader } from './images.js';

const browserEnvKeys = [
  'HOME', 'USERPROFILE', 'SystemRoot', 'WINDIR', 'PATH', 'PATHEXT',
  'LOCALAPPDATA', 'APPDATA', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'LC_ALL',
];

function launchOptions() {
  const executablePath = process.env.CHROMIUM_PATH || (process.platform === 'linux' ? '/usr/bin/chromium' : undefined);
  const env = Object.fromEntries(browserEnvKeys
    .map((key) => [key, process.env[key]])
    .filter(([, value]) => value !== undefined));
  return {
    headless: true,
    timeout: 8000,
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    args: ['--disable-dev-shm-usage', '--disable-lcd-text'],
    env,
  };
}

export function createRenderer({
  launch = (options) => chromium.launch(options),
  html = cardHtml,
  image = createImageLoader(),
  maxQueued = 8,
  waitMs = 12_000,
} = {}) {
  const queue = [];
  let browser;
  let active;
  let closing;

  async function screenshot(model) {
    const content = await html(model, image);
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!browser?.isConnected()) browser = await launch(launchOptions());
      let context;
      try {
        context = await browser.newContext({
          viewport: { width: 980, height: 600 },
          deviceScaleFactor: 2,
          offline: true,
          serviceWorkers: 'block',
        });
        await context.route('**/*', (route) => route.abort());
        await context.routeWebSocket('**/*', (socket) => socket.close());
        const page = await context.newPage();
        await page.setContent(content, { waitUntil: 'load', timeout: 4000 });
        await page.waitForFunction(() => window.readyView === true, undefined, { timeout: 6000 });
        return await page.locator('#card').screenshot({ type: 'png', timeout: 4000 });
      } catch (error) {
        if (attempt || browser.isConnected()) throw error;
      } finally {
        await context?.close().catch(() => {});
      }
    }
  }

  function startNext() {
    if (active || closing || !queue.length) return;
    const job = queue.shift();
    clearTimeout(job.timer);
    active = screenshot(job.model)
      .then(job.resolve, () => job.reject(new Error('Не удалось создать изображение карточки.')))
      .finally(() => {
        active = undefined;
        startNext();
      });
  }

  async function render(model) {
    if (closing) throw new Error('Создание карточек остановлено.');
    if (active && queue.length >= maxQueued) throw new Error('Очередь карточек заполнена. Попробуйте позже.');
    return new Promise((resolve, reject) => {
      const job = { model, resolve, reject };
      job.timer = setTimeout(() => {
        queue.splice(queue.indexOf(job), 1);
        reject(new Error('Время ожидания карточки истекло. Попробуйте позже.'));
      }, waitMs);
      queue.push(job);
      startNext();
    });
  }

  function close() {
    if (closing) return closing;
    for (const job of queue.splice(0)) {
      clearTimeout(job.timer);
      job.reject(new Error('Создание карточек остановлено.'));
    }
    closing = Promise.resolve(active).then(() => browser?.close()).then(() => undefined);
    return closing;
  }

  return { render, close };
}
