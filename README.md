# po0_whitelist

自动把 iOS / Shadowrocket 设备的当前出口 IP 加入 penguin 防火墙（`124.221.69.228`）白名单。
`cron` 每 10 分钟 + 网络切换（`network-changed`）触发；服务端对已在白名单的 IP 幂等（不占坑）。

## 文件

- `po0-fw.js` —— 加白逻辑（**不含 token**，token 靠模块参数注入）
- `po0-fw.sgmodule` —— Shadowrocket 模块

## 安装

1. Shadowrocket → 配置 → 模块 → 从 URL 添加：
   `https://raw.githubusercontent.com/Find-Yit/po0_whitelist/main/po0-fw.sgmodule`
2. 点开模块 →「编辑参数」→ `tokens` 填你的 `pgnfw_...` 令牌（多台机器用 `|` 分隔）
3. 勾选启用；保持 Shadowrocket **"已连接"**（脚本引擎依附隧道才会跑 cron / event）

## 注意

- ⚠️ **token 绝不要写进本 public 仓库的任何文件**——会泄露（别人能占满你的白名单、看到你所有服务器 IP）。只在 App 的模块参数里填。
- 白名单上限 **5**，满了新 IP 加不进 → 先登 `console.po0.com` 面板删 1~2 个旧 IP 腾位。
- 验证：Shadowrocket 脚本页手动运行 `po0-fw-cron`，或切一次飞行模式，看通知。
