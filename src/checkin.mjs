import fs from 'node:fs';
import path from 'node:path';
import {
  USER_AGENT,
  inspectHomepageLoginState,
  launchBrowser,
  sleep,
} from './browser-helper.mjs';
import {
  ROOT_DIR,
  getBeijingDateStr,
  getBeijingTimeStr,
  getBeijingWeekdayName,
  isPastStopDate,
  loadConfig,
} from './config.mjs';
import { updateGitHubSecret } from './github-secret.mjs';
import { notifyError, notifyLogout, notifySuccess } from './notifier.mjs';

const ARTIFACTS_DIR = path.join(ROOT_DIR, 'artifacts');
const LOCAL_SESSION_FILE = path.join(ROOT_DIR, 'session_b64.txt');

function loadSessionState(config) {
  let rawB64 = config.sessionB64;
  let source = '环境变量 SESSION_B64';

  if (!rawB64 && !config.isGitHubActions && fs.existsSync(LOCAL_SESSION_FILE)) {
    rawB64 = fs.readFileSync(LOCAL_SESSION_FILE, 'utf8').trim();
    source = '本地文件 session_b64.txt';
  }

  if (!rawB64) {
    throw new Error('未提供 SESSION_B64（请先运行 login.bat 导出登录态，并配置到 GitHub Secrets 或本地 session_b64.txt）。');
  }

  let parsed;
  try {
    const jsonStr = Buffer.from(rawB64.replace(/\s+/g, ''), 'base64').toString('utf8');
    parsed = JSON.parse(jsonStr);
  } catch (err) {
    throw new Error(`解析 ${source} 失败，请确认粘贴完整无截断：${err.message}`);
  }

  if (!parsed || !Array.isArray(parsed.cookies)) {
    throw new Error(`${source} 格式异常：缺少 cookies 字段，请重新导出登录态。`);
  }

  console.log(`[INFO] 已加载登录态（来源：${source}，Cookies 数量：${parsed.cookies.length}）`);
  return { storageState: parsed, fromLocalFile: source.includes('session_b64.txt') };
}

async function saveScreenshot(page, config, filename = 'last-run.png') {
  if (config.isGitHubActions && !config.uploadScreenshot) {
    return;
  }
  try {
    fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
    const fullPath = path.join(ARTIFACTS_DIR, filename);
    await page.screenshot({ path: fullPath, fullPage: false });
    console.log(`[INFO] 已保存现场截图：${fullPath}`);
  } catch (err) {
    console.warn(`[WARN] 截图保存失败：${err.message}`);
  }
}

async function runSingleAttempt(config, storageState) {
  const browser = await launchBrowser({
    headless: true,
    isGitHubActions: config.isGitHubActions,
  });

  try {
    const context = await browser.newContext({
      storageState,
      userAgent: USER_AGENT,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      viewport: { width: 1440, height: 900 },
    });

    const page = await context.newPage();
    page.setDefaultTimeout(30000);

    console.log(`[INFO] 正在访问首页：${config.targetUrl}`);
    await page.goto(config.targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    });

    const state = await inspectHomepageLoginState(page);
    console.log(
      '[INFO] 首页检测结果：',
      JSON.stringify({
        url: state.url,
        title: state.title,
        userVisible: state.userVisible,
        loginVisible: state.loginVisible,
        noLoginCardVisible: state.noLoginCardVisible,
        hasHomeLink: state.hasHomeLink,
        hasAvatarImg: state.hasAvatarImg,
      }),
    );

    if (state.url.includes('passport.66rpg.com')) {
      await saveScreenshot(page, config);
      return {
        status: 'logged_out',
        reason: `访问首页被跳转至登录/验证页 (${state.url})`,
      };
    }

    if (state.loginVisible || (!state.userVisible && state.noLoginCardVisible)) {
      await saveScreenshot(page, config);
      return {
        status: 'logged_out',
        reason: '首页显示“未登录”状态（登录按钮可见，原会话已过期或被登出）',
      };
    }

    if (!state.userVisible) {
      await saveScreenshot(page, config);
      return {
        status: 'uncertain',
        reason: `未检测到已登录用户区域，也未检测到登录按钮（标题: ${state.title}，可能网络加载不完整或页面结构变更）`,
      };
    }

    // 确认首页已登录后停留数秒，让站点自身统计/签到接口自然完成
    await sleep(3000);

    // 顺带访问个人中心等附加页面，双重验证登录态并促使 Cookie 续期
    for (const extraUrl of config.extraUrls) {
      console.log(`[INFO] 正在访问附加页面以确认并续期会话：${extraUrl}`);
      await page.goto(extraUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 45000,
      });
      await sleep(3000);

      const currentUrl = page.url();
      console.log(`[INFO] 附加页面实际 URL：${currentUrl}`);
      if (currentUrl.includes('passport.66rpg.com/user/login')) {
        await saveScreenshot(page, config);
        return {
          status: 'logged_out',
          reason: `访问个人中心 (${extraUrl}) 时被跳转至登录页 (${currentUrl})，登录态已失效`,
        };
      }
    }

    await saveScreenshot(page, config);

    const refreshedState = await context.storageState();
    const refreshedB64 = Buffer.from(JSON.stringify(refreshedState), 'utf8').toString('base64');

    const modeLabel = config.checkinMode === 'daily' ? '每日卡模式 (daily)' : '周末卡模式 (weekend)';
    return {
      status: 'ok',
      detail: `已确认登录状态正常（模式：${modeLabel}，首页标题：${state.title}）`,
      refreshedB64,
    };
  } finally {
    await browser.close();
  }
}

async function main() {
  const config = loadConfig();
  const modeLabel = config.checkinMode === 'daily' ? '每日卡 (daily)' : '周末卡 (weekend)';
  console.log(
    `[START] 橙光鲜花卡自动签到启动（北京时间：${getBeijingTimeStr()} ${getBeijingWeekdayName()}，模式：${modeLabel}）`,
  );

  if (isPastStopDate(config.stopAfterDate)) {
    console.log(
      `[STOP] 当前日期 (${getBeijingDateStr()}) 已超过设定的自动停止日期 (${config.stopAfterDate})，跳过执行。`,
    );
    process.exit(0);
  }

  let sessionInfo;
  try {
    sessionInfo = loadSessionState(config);
  } catch (err) {
    console.error(`[ERROR] ${err.message}`);
    await notifyLogout(config, err.message).catch((e) =>
      console.error('[WARN] 发送邮件失败：', e.message),
    );
    process.exit(1);
  }

  let lastFailureReason = '';

  for (let attempt = 1; attempt <= config.maxRetries; attempt++) {
    console.log(`[INFO] 第 ${attempt}/${config.maxRetries} 次尝试...`);
    try {
      const result = await runSingleAttempt(config, sessionInfo.storageState);

      if (result.status === 'ok') {
        console.log(`[OK] ${result.detail}`);

        // 如果配置了 GH_PAT，将本次续期后的新会话写回 GitHub Secret
        if (config.isGitHubActions && config.ghPat && config.githubRepository) {
          try {
            await updateGitHubSecret({
              repo: config.githubRepository,
              token: config.ghPat,
              secretName: 'SESSION_B64',
              secretValue: result.refreshedB64,
            });
            console.log('[INFO] 已自动将续期后的 SESSION_B64 回写至 GitHub Secrets。');
          } catch (err) {
            console.warn(`[WARN] 自动回写 SESSION_B64 失败（不影响本次签到成功）：${err.message}`);
          }
        } else if (sessionInfo.fromLocalFile) {
          fs.writeFileSync(LOCAL_SESSION_FILE, result.refreshedB64, 'utf8');
          console.log('[INFO] 已同步刷新本地 session_b64.txt。');
        }

        if (config.notifyOnSuccess) {
          await notifySuccess(config, result.detail).catch((e) =>
            console.error('[WARN] 发送成功通知邮件失败：', e.message),
          );
        }

        process.exit(0);
      }

      if (result.status === 'logged_out') {
        console.error(`[LOGOUT] ${result.reason}`);
        await notifyLogout(config, result.reason).catch((e) =>
          console.error('[WARN] 发送掉线提醒邮件失败：', e.message),
        );
        process.exit(1);
      }

      lastFailureReason = result.reason;
      console.warn(`[WARN] 第 ${attempt} 次尝试未确认登录状态：${result.reason}`);
    } catch (err) {
      lastFailureReason = err.message || String(err);
      console.warn(`[WARN] 第 ${attempt} 次尝试发生异常：${lastFailureReason}`);
    }

    if (attempt < config.maxRetries) {
      const waitSec = attempt * 10;
      console.log(`[INFO] 等待 ${waitSec} 秒后重试...`);
      await sleep(waitSec * 1000);
    }
  }

  const finalError = `连续 ${config.maxRetries} 次尝试均未成功，最后一次原因：${lastFailureReason}`;
  console.error(`[FAIL] ${finalError}`);
  await notifyError(config, finalError).catch((e) =>
    console.error('[WARN] 发送异常提醒邮件失败：', e.message),
  );
  process.exit(1);
}

main();
