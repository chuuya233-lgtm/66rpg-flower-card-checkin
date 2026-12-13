import nodemailer from 'nodemailer';
import { getBeijingTimeStr, loadConfig } from './config.mjs';

export async function sendEmail({ subject, text, html, config }) {
  if (!config.qqEmail || !config.qqAuthCode) {
    console.warn('[WARN] 未配置 QQ_EMAIL 或 QQ_AUTH_CODE，跳过发送邮件提醒。');
    return { sent: false, reason: 'missing_credentials' };
  }

  const to = config.notifyTo || config.qqEmail;
  const transporter = nodemailer.createTransport({
    host: 'smtp.qq.com',
    port: 465,
    secure: true,
    auth: {
      user: config.qqEmail,
      pass: config.qqAuthCode,
    },
  });

  const info = await transporter.sendMail({
    from: `"橙光鲜花卡签到助手" <${config.qqEmail}>`,
    to,
    subject,
    text,
    html,
  });

  console.log(`[MAIL] 邮件已发送至 ${to} (messageId: ${info.messageId})`);
  return { sent: true, messageId: info.messageId };
}

export async function notifyLogout(config, detail) {
  const now = getBeijingTimeStr();
  const subject = '[橙光鲜花卡签到] 登录已失效，请重新导出登录态';
  const text = [
    `检测时间（北京时间）：${now}`,
    `目标网站：${config.targetUrl}`,
    `异常原因：${detail}`,
    '',
    '恢复步骤：',
    '1. 在电脑上双击运行 login.bat，在弹出的浏览器里重新登录橙光。',
    '2. 登录完成后按回车，新的 SESSION_B64 会自动复制到剪贴板。',
    '3. 打开你的 GitHub 私有仓库 -> Settings -> Secrets and variables -> Actions -> 更新 SESSION_B64。',
    '4. 到 Actions 页面手动点一次 Run workflow 验证恢复正常。',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Microsoft YaHei', sans-serif; line-height: 1.7; color: #222;">
      <h2 style="color: #d93025; margin-bottom: 12px;">橙光鲜花卡自动签到：登录已失效</h2>
      <p><strong>检测时间（北京时间）：</strong>${now}</p>
      <p><strong>目标网站：</strong><a href="${config.targetUrl}">${config.targetUrl}</a></p>
      <p><strong>原因说明：</strong>${detail}</p>
      <hr style="border: none; border-top: 1px solid #eee; margin: 16px 0;" />
      <p><strong>恢复步骤：</strong></p>
      <ol>
        <li>在电脑上双击运行 <code>login.bat</code>，在弹出的浏览器中重新登录橙光。</li>
        <li>登录完成后回到命令行按回车，脚本会自动复制新的 <code>SESSION_B64</code>。</li>
        <li>进入你的 GitHub 私有仓库 → <code>Settings</code> → <code>Secrets and variables</code> → <code>Actions</code>，更新 <code>SESSION_B64</code>。</li>
        <li>在 <code>Actions</code> 页面手动运行一次确认恢复。</li>
      </ol>
    </div>
  `;

  return sendEmail({ subject, text, html, config });
}

export async function notifyError(config, detail) {
  const now = getBeijingTimeStr();
  const subject = '[橙光鲜花卡签到] 云端运行异常，请检查';
  const text = [
    `运行时间（北京时间）：${now}`,
    `目标网站：${config.targetUrl}`,
    `错误信息：${detail}`,
    '',
    '可能原因：海外网络临时波动、页面结构变化或会话数据损坏。',
    '建议前往 GitHub 私有仓库的 Actions 页面查看本次运行日志。',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Microsoft YaHei', sans-serif; line-height: 1.7; color: #222;">
      <h2 style="color: #e37400; margin-bottom: 12px;">橙光鲜花卡自动签到运行异常</h2>
      <p><strong>运行时间（北京时间）：</strong>${now}</p>
      <p><strong>目标网站：</strong><a href="${config.targetUrl}">${config.targetUrl}</a></p>
      <p><strong>错误信息：</strong>${detail}</p>
      <p style="color: #666;">建议打开你的 GitHub 私有仓库 <code>Actions</code> 页面查看详细日志。</p>
    </div>
  `;

  return sendEmail({ subject, text, html, config });
}

export async function notifySuccess(config, detail) {
  const now = getBeijingTimeStr();
  const subject = '[橙光鲜花卡签到] 今日登录签到成功';
  const text = [
    `执行时间（北京时间）：${now}`,
    `目标网站：${config.targetUrl}`,
    `执行结果：${detail}`,
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Microsoft YaHei', sans-serif; line-height: 1.7; color: #222;">
      <h2 style="color: #188038; margin-bottom: 12px;">橙光鲜花卡今日签到成功</h2>
      <p><strong>执行时间（北京时间）：</strong>${now}</p>
      <p><strong>目标网站：</strong><a href="${config.targetUrl}">${config.targetUrl}</a></p>
      <p><strong>执行结果：</strong>${detail}</p>
    </div>
  `;

  return sendEmail({ subject, text, html, config });
}

// 独立命令行测试：node src/notifier.mjs --test
if (process.argv.includes('--test')) {
  const config = loadConfig();
  if (!config.qqEmail || !config.qqAuthCode) {
    console.error('[ERROR] 请先在 .env 文件或环境变量中填写 QQ_EMAIL 和 QQ_AUTH_CODE。');
    process.exit(1);
  }

  sendEmail({
    subject: '[橙光鲜花卡签到] QQ 邮箱通知测试成功',
    text: `这是一封来自橙光鲜花卡签到助手的测试邮件。\n发送时间（北京时间）：${getBeijingTimeStr()}`,
    html: `<p>这是一封来自<strong>橙光鲜花卡签到助手</strong>的测试邮件。</p><p>发送时间（北京时间）：${getBeijingTimeStr()}</p><p>看到这封邮件说明你的 QQ 邮箱 SMTP 授权码配置正确！</p>`,
    config,
  })
    .then(() => {
      console.log('[OK] 测试邮件发送成功，请检查你的 QQ 邮箱收件箱（或垃圾箱）。');
    })
    .catch((err) => {
      console.error('[ERROR] 测试邮件发送失败：', err.message);
      console.error('请确认已在 QQ 邮箱网页版开启 POP3/SMTP 服务，并填写 16 位授权码（不是 QQ 登录密码）。');
      process.exit(1);
    });
}
