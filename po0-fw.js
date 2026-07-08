/*
 * po0 防火墙自动加白 —— 自控版（自写，不依赖任何第三方 raw 脚本）
 * ---------------------------------------------------------------
 * 端点（本机实测确认）:
 *   GET https://124.221.69.228/api/firewall/<token>/add
 *   → 200 {enabled:true, whitelist:[...], limit:5, currentIp:"x.x.x.x", tokenAvailable:true}
 *   证书: Let's Encrypt 对该裸 IP 有效（SAN 含 IP）→ 无需 insecure
 *   无独立只读端点（/status、/list 均 302），故"查即是加"，靠服务端幂等兜底
 * 触发: cron 每 10 分钟 + network-changed 事件（见 .sgmodule）
 * token: 经模块参数 tokens 注入（| 分隔多台），绝不写死在脚本里
 */

var API_BASE = "https://124.221.69.228/api/firewall/";
var STORE_PREFIX = "po0fw_"; // persistentStore key 前缀，按 token 隔离

// ---- 存储 / 通知封装（跨端兼容 + 便于调试）----
function storeRead(key) {
  return (typeof $persistentStore !== "undefined") ? $persistentStore.read(key) : null;
}
function storeWrite(val, key) {
  if (typeof $persistentStore !== "undefined") $persistentStore.write(val, key);
}
function notify(title, subtitle, body) {
  if (typeof $notification !== "undefined") $notification.post(title, subtitle, body);
  console.log("[po0fw] " + title + " | " + subtitle + " | " + body);
}

// ---- 解析模块参数里的 tokens（支持 | , ; 空格 分隔）----
function parseTokens() {
  var raw = (typeof $argument !== "undefined" && $argument) ? String($argument) : "";
  var m = raw.match(/tokens=([^&]*)/); // 形如 tokens=pgnfw_a|pgnfw_b
  var val = m ? decodeURIComponent(m[1]) : raw;
  return val.split(/[|,;\s]+/).filter(function (t) { return t.indexOf("pgnfw_") === 0; });
}

// ---- 对单个 token 调 /add，完成后回调 finish() ----
function addOne(token, finish) {
  var url = API_BASE + encodeURIComponent(token) + "/add";
  $httpClient.get({ url: url, timeout: 12 }, function (err, resp, body) {
    if (err) { notify("po0 加白失败", "网络错误", String(err)); return finish(); }

    var status = resp ? (resp.status || resp.statusCode || 0) : 0;
    var data;
    try { data = JSON.parse(body); }
    catch (e) { notify("po0 加白异常", "HTTP " + status + "，响应无法解析", String(body).slice(0, 120)); return finish(); }

    var storeKey = STORE_PREFIX + token.slice(0, 12); // 每 token 独立记忆
    var lastIp = storeRead(storeKey);

    // ---- 判断加白结果 + 按需通知 + 记忆状态 ----
    // applied: 防火墙启用 且 currentIp 确实出现在白名单里 = 真的加进去了
    var applied = data.enabled === true &&
                  !!data.currentIp &&
                  Array.isArray(data.whitelist) &&
                  data.whitelist.indexOf(data.currentIp) !== -1;

    var used = (data.whitelist ? data.whitelist.length : 0) + "/" + (data.limit || "?");
    // 把"当前IP + 成功标记"编码成一个字符串，与上次(lastIp)比：出口IP变了 或 成败翻转 都算变化
    var stateNow = (data.currentIp || "null") + "|" + (applied ? "1" : "0");
    var changed = stateNow !== lastIp;

    if (changed) {
      if (applied) {
        // 成功且状态有变（例行同 IP 会被 changed 挡掉，保持安静，满足"已在就不打扰"）
        notify("po0 加白成功", data.currentIp, "白名单 " + used + "：" + data.whitelist.join(", "));
      } else if (!data.currentIp) {
        // 服务端拿不到来源 IP：多半纯 v6/NAT64 出口
        notify("po0 加白失败", "拿不到来源 IP", "疑似纯 IPv6/NAT64；换 v4 网络，或确认 124.221.69.228 走了 DIRECT");
      } else {
        // currentIp 有值却没进白名单：几乎肯定满槽被拒（这正是 po0fw 静默"没用"之处）
        notify("po0 加白失败", data.currentIp + " 未进白名单", "白名单 " + used + " 可能已满：" + data.whitelist.join(", ") + " —— 去面板删一个再试");
      }
    }

    storeWrite(stateNow, storeKey); // 记住这次状态，供下次对比
    finish();
  });
}

// ---- 主流程: 遍历所有 token，全部结束才 $done() ----
(function main() {
  var tokens = parseTokens();
  if (!tokens.length) {
    notify("po0 加白", "未配置 token", "在模块「编辑参数」里把 tokens 填成你的 pgnfw_ 令牌");
    return $done();
  }
  var pending = tokens.length;
  function finish() { if (--pending === 0) $done(); }
  tokens.forEach(function (t) { addOne(t, finish); });
})();
