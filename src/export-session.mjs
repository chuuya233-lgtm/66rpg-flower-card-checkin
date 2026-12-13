import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import {
  USER_AGENT,
  inspectHomepageLoginState,
  launchBrowser,
} from './browser-helper.mjs';
import { ROOT_DIR, loadConfig } from './config.mjs';

const OUTPUT_FILE = path.join(ROOT_DIR, 'session_b64.txt');

function copyToClipboard(text) {
  if (process.platform === 'win32') {
    const res = spawnSync('clip', { input: text, encoding: 'utf8' });
    return res.status === 0;
  }
  if (process.platform === 'darwin') {
    const res = spawnSync('pbcopy', { input: text, encoding: 'utf8' });
    return res.status === 0;
  }
  return false;
}

async function main() {
  const config = loadConfig();
  const rl = readline.createInterface({ input, output });

  console.log('====================================================');
  console.log('     橙光鲜花卡自动签到 - 登录态一键导出工具');
  console.log('====================================================');
  console.log('1. 即将打开一个干净的浏览器窗口并访问橙光首页。');
  console.log('2. 请在浏览器里正常登录你的橙光账号（扫码/密码/短信均可）。');
  console.log('3. 确认右上角已经显示你的头像/用户名后，回到本窗口按【回车键】。');
  console.log('----------------------------------------------------\n');

  const browser = await launchBrowser({ headless: false, isGitHubActions: false });

  try {
    const context = await browser.newContext({
      userAgent: USER_AGENT,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      viewport: { width: 1366, height: 860 },
    });

    const page = await context.newPage();
    await page.goto(config.targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });

    while (true) {
      await rl.question('>>> 登录完成后请按【回车键】检测并导出登录态（按 Ctrl+C 取消）：');

      console.log('\n[INFO] 正在刷新橙光首页验证登录状态...');
      const checkPage = await context.newPage();
      try {
        await checkPage.goto(config.targetUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 45000,
        });
        const state = await inspectHomepageLoginState(checkPage);
        console.log(
          '[INFO] 检测结果：',
          JSON.stringify({
            url: state.url,
            userVisible: state.userVisible,
            loginVisible: state.loginVisible,
          }),
        );

        if (!state.userVisible || state.loginVisible) {
          console.warn('\n[WARN] 当前检测到仍是【未登录】状态！');
          console.warn('请先在浏览器窗口里完成登录并刷新确认右上角出现头像，再按回车重试。\n');
          continue;
        }
      } finally {
        await checkPage.close();
      }

      const storageState = await context.storageState();
      const b64 = Buffer.from(JSON.stringify(storageState), 'utf8').toString('base64');

      fs.writeFileSync(OUTPUT_FILE, b64, 'utf8');
      const copied = copyToClipboard(b64);

      console.log('\n====================================================');
      console.log('[OK] 登录态导出成功！');
      console.log(`- Cookies 数量：${storageState.cookies.length}`);
      console.log(`- 字符串长度：${b64.length}`);
      console.log(`- 已保存到本地：${OUTPUT_FILE}（切勿上传到任何仓库文件里！）`);
      if (copied) {
        console.log('- 已自动复制到剪贴板！可直接粘贴 (Ctrl+V) 到 GitHub Secrets 的 SESSION_B64。');
      } else {
        console.log('- 请手动打开 session_b64.txt 复制全部内容粘贴到 GitHub Secrets 的 SESSION_B64。');
      }
      console.log('====================================================\n');
      break;
    }
  } finally {
    rl.close();
    await browser.close();
  }
}

main().catch((err) => {
  console.error('\n[ERROR] 导出失败：', err.message || err);
  process.exit(1);
});
