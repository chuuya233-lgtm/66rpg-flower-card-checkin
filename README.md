# 橙光鲜花卡自动签到

基于 **GitHub Actions + Playwright + QQ 邮箱 SMTP** 的橙光（`66rpg.com`）鲜花卡云端自动签到工具。  
**免服务器、完全免费、电脑关机也能领**，同时支持橙光的 **每日卡** 与 **周末卡（周五/六/日）** 两种领取方式。

> [!WARNING]
> **隐私与安全必读**
> 1. 使用时请点击页面右上角绿色按钮 **`Use this template` → `Create a new repository`**，并**务必勾选 `Private`（私有仓库）**！切勿在公开（Public）仓库中运行自己的账号。
> 2. 你的登录态 `SESSION_B64` 和 QQ 邮箱授权码只能填写在仓库的加密 **`Secrets`** 里，绝对不要提交到代码文件中。

---

## 一、功能特性

- **双模式一键切换（无需改代码）**：
  | 模式 | `CHECKIN_MODE` 变量值 | 执行频率（北京时间 10:05） | 适用鲜花卡类型 |
  | :--- | :--- | :--- | :--- |
  | **每日卡模式** | `daily` | 周一至周日，**每天**自动登录签到 | 每日登录领取的鲜花卡 |
  | **周末卡模式（默认）** | `weekend` | **每周五、六、日**自动登录签到 + 可选**周三**静默保活（非签到日 2 秒跳过） | 每周五六日登录领取的年卡/周末卡 |
- **真实浏览器登录校验**：不只看网页能否打开，还会校验首页登录态元素并访问个人中心 `/home`，确认确实处于已登录状态。
- **QQ 邮箱精准掉线提醒**：平时成功静默不打扰；一旦登录态失效、触发验证或连续重试失败，立即发邮件到你的 QQ 邮箱提醒重新导出。
- **防 60 天静默停用**：内置每月 1 号仓库自动保活，不用担心 GitHub 因为仓库长期无提交自动禁用定时任务。
- **支持自动到期停止**：可配置 `STOP_AFTER_DATE`（如 `2028-12-31`），年卡到期后自动停止运行。
- **可选 Cookie 自动续期回写**：如配置仓库 `GH_PAT`，每次成功后可将续期后的新会话自动加密写回 Secrets。

---

## 二、零基础部署步骤（约 5 分钟）

### 第 1 步：用本模板创建你的【私有仓库】
1. 登录 GitHub，点击本页面右上角绿色按钮 **`Use this template` → `Create a new repository`**。
2. 仓库名随意填（例如 `my-66rpg-checkin`）。
3. **重点**：可见性**务必选择 `Private`（私有）**，点击 `Create repository`。

---

### 第 2 步：在本机导出橙光登录态（仅需首次或掉线时操作）
本机只需安装 [Node.js](https://nodejs.org/)（18 及以上版本）以及 Chrome 或 Edge 浏览器：

1. 在你刚建好的私有仓库点击 `Code → Download ZIP` 下载并解压到本地（或用 git clone）。
2. Windows 用户直接双击 **`login.bat`**（macOS / Linux 用户在目录内运行 `npm install && npm run export-session`）。
3. 弹出的浏览器会自动打开 `https://www.66rpg.com/`，请用你平时的方式（扫码 / 密码 / 短信验证码）正常登录橙光。
4. 看到页面右上角出现你的头像后，回到命令行黑框按一下 **回车键**。
5. 看到 **`[OK] 登录态导出成功！`** 后，登录态字符串已自动保存到本地 `session_b64.txt` 并**复制到剪贴板**。

---

### 第 3 步：获取 QQ 邮箱 16 位授权码
1. 登录 [QQ 邮箱网页版](https://mail.qq.com/)。
2. 点击顶部 **设置 → 账号与安全**，找到 **POP3/IMAP/SMTP/Exchange/CardDAV/CalDAV 服务**。
3. 开启 **POP3/SMTP 服务**（按提示手机验证），记下生成的 **16 位授权码**（注意：这不是你的 QQ 登录密码）。

---

### 第 4 步：在你的私有仓库填写配置
打开你自己的私有仓库 → **Settings → Secrets and variables → Actions**：

#### 1) 在 `Secrets` 标签页点击 `New repository secret`（添加 3 个必填项）
| Name | Value | 说明 |
| :--- | :--- | :--- |
| `SESSION_B64` | 粘贴 `session_b64.txt` 全部内容 | 橙光登录态（必填） |
| `QQ_EMAIL` | 如 `12345678@qq.com` | 你的 QQ 邮箱（必填） |
| `QQ_AUTH_CODE` | 16 位 QQ 邮箱授权码 | 第 3 步获取的授权码（必填） |

> **可选 Secrets**：
> - `NOTIFY_TO`：如果想把提醒发到其他邮箱而不是 `QQ_EMAIL` 自己，可填此项。
> - `GH_PAT`（进阶自动续期）：生成仅限当前私有仓库、`Secrets: Read and write` 权限的 Fine-grained Token 填在这里，每次签到成功后可自动回写续期后的新 Cookie。不填也完全能正常用。

#### 2) 在 `Variables` 标签页点击 `New repository variable`（按需配置）
| Name | 推荐 Value | 说明 |
| :--- | :--- | :--- |
| `CHECKIN_MODE` | `daily` 或 `weekend` | **每日卡填 `daily`，周末卡填 `weekend`**（不填默认 `weekend`） |
| `STOP_AFTER_DATE` | 如 `2028-12-31` | 可选：卡到期日期，过该日期后自动停止运行；不填则一直跑到手动关闭 |
| `KEEPALIVE_WEDNESDAY` | `true`（默认）或 `false` | 仅周末卡模式生效：是否顺带每周三静默访问一次保活防掉线 |
| `NOTIFY_ON_SUCCESS` | `false`（默认）或 `true` | 默认仅掉线/异常发邮件；想每次成功都收邮件可改为 `true` |
| `EXTRA_URLS` | 默认 `https://www.66rpg.com/home` | 可选：如需额外访问特定活动/鲜花卡页，可填逗号分隔的 URL |
| `UPLOAD_SCREENSHOT` | `false`（默认）或 `true` | 排查问题时可临时设为 `true`，上传最近一次运行截图（保留 7 天） |

---

### 第 5 步：首次手动测试
1. 进入你私有仓库顶部的 **`Actions`** 页面（如果提示启用 Workflows，点击启用）。
2. 左侧点击 **`橙光鲜花卡自动签到`** → 右侧点击 **`Run workflow`**（默认已勾选“成功时发送确认邮件”）→ 点击绿色 **`Run workflow`**。
3. 等待约 1 分钟，看到绿色对勾并且 QQ 邮箱收到 **“今日登录签到成功”** 邮件，就部署完成了！

---

## 三、常见问题（FAQ）

### 1. 收到“登录已失效”邮件怎么办？
只需 30 秒：
1. 双击本机的 `login.bat`，扫码重登橙光后按回车（新的 `SESSION_B64` 会自动复制到剪贴板）；
2. 打开你私有仓库 `Settings → Secrets and variables → Actions`，点 `SESSION_B64` 右边的编辑图标粘贴保存；
3. 到 `Actions` 页面点一次 `Run workflow` 确认恢复绿勾即可。

### 2. 想提前暂停或彻底停止怎么办？
- 临时暂停：进入仓库 `Actions` → 左侧点击对应工作流 → 右上角 `...` → **`Disable workflow`**。
- 到期自动停：在 `Variables` 设置 `STOP_AFTER_DATE`（格式 `YYYY-MM-DD`）。
- 彻底停止：直接删除你创建的私有仓库。

### 3. 本地怎么单独测试发信或登录态？
- 复制 `.env.example` 为 `.env`，填入 `QQ_EMAIL` 和 `QQ_AUTH_CODE`，双击 `test_mail.bat` 可测试 QQ 邮箱发信。
- 导出登录态后，双击 `test_local.bat` 可在本机直接试跑一次签到流程。

---

## 四、免责声明与开源协议

- 本项目仅用于个人已购买权益的日常常规登录辅助，**不包含也不提供任何验证码识别、破解或反爬绕过功能**（遇到验证或登录失效时会通过邮件提醒用户本人手动重新登录）。
- 请妥善保管个人 Cookie 与授权码，切勿在公开仓库中暴露敏感凭证。
- 本项目基于 [MIT License](./LICENSE) 开源。
