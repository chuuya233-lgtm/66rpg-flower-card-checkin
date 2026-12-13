import { chromium } from 'playwright-core';

export const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function launchBrowser({ headless = true, isGitHubActions = false } = {}) {
  const baseArgs = ['--disable-blink-features=AutomationControlled'];
  if (isGitHubActions) {
    return chromium.launch({
      headless: true,
      args: [...baseArgs, '--no-sandbox', '--disable-dev-shm-usage'],
    });
  }

  // 本地优先复用已安装的 Chrome / Edge，免去下载大型浏览器内核
  const attempts = [
    { label: 'Google Chrome', options: { channel: 'chrome', headless, args: baseArgs } },
    { label: 'Microsoft Edge', options: { channel: 'msedge', headless, args: baseArgs } },
    { label: 'Playwright Chromium', options: { headless, args: baseArgs } },
  ];

  let lastError;
  for (const attempt of attempts) {
    try {
      const browser = await chromium.launch(attempt.options);
      console.log(`[INFO] 已启动浏览器：${attempt.label}`);
      return browser;
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `无法启动任何可用浏览器（已尝试 Chrome / Edge / Playwright Chromium）：${lastError?.message || lastError}`,
  );
}

export async function inspectHomepageLoginState(page) {
  await page
    .waitForFunction(
      () => {
        const isVisible = (el) => {
          if (!el) return false;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
            return false;
          }
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };
        const userEl = document.querySelector('div.user');
        const loginEl = document.querySelector('div.login');
        const loginLink = document.querySelector('a.js_login_msg');
        return isVisible(userEl) || isVisible(loginEl) || isVisible(loginLink);
      },
      { timeout: 20000 },
    )
    .catch(() => {});

  // 额外等待片刻，确保异步用户信息模板完全渲染
  await sleep(2000);

  return page.evaluate(() => {
    const isVisible = (el) => {
      if (!el) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const userEl = document.querySelector('div.user');
    const loginEl = document.querySelector('div.login');
    const loginLink = document.querySelector('a.js_login_msg');
    const noLoginCard = document.querySelector('.freeArea-ticket.noLogin');
    const userText = (userEl?.innerText || '').replace(/\s+/g, ' ').trim();
    const hasHomeLink = Boolean(document.querySelector('a[href*="/home"]'));
    const hasAvatarImg = Boolean(document.querySelector('.user_headers, .user_head'));

    return {
      url: window.location.href,
      title: document.title,
      userVisible: isVisible(userEl),
      loginVisible: isVisible(loginEl) || isVisible(loginLink),
      noLoginCardVisible: isVisible(noLoginCard),
      hasHomeLink,
      hasAvatarImg,
      userText: userText.slice(0, 80),
    };
  });
}
