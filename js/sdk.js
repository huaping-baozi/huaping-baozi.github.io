// 网站端云函数调用封装（纯 HTTP 方式，无需 SDK 登录）
//
// 原理：通过 CloudBase 的 HTTP Access 端点直接调用云函数，
// 绕过 SDK 的 signInAnonymously 依赖（该功能需在控制台单独开启「登录授权」）。
//
// 前置条件（仅需一次）：
//   云开发控制台 → 设置 → 其他设置 → 找到「HTTP Access」或「环境域名」→ 开启
//   或使用环境自带的访问域名 {envId}.tcloudbaseapp.com

const ENV_ID = 'cloud1-d4gv18lpz1885e2b6'

// CloudBase HTTP Access 调用地址（SDK 内部也是调这个）
const BASE_URL = `https://${ENV_ID}.tcloudbaseapp.com`

/**
 * 调用云函数（纯 HTTP，无登录态）
 * @param {string} name 云函数名
 * @param {object} data 参数
 * @returns {Promise<any>}
 */
export async function callCloud(name, data = {}) {
  const url = `${BASE_URL}/tcb/invokecloudfunction?action=CallFunction&name=${encodeURIComponent(name)}&env=${ENV_ID}`

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  })

  if (!res.ok) {
    throw new Error(`网络请求失败(${res.status})`)
  }

  const json = await res.json()

  // CloudBase HTTP 返回格式: { respData: "{ JSON字符串 }" }
  // respData 是一个需要二次 parse 的 JSON 字符串
  let result
  try {
    if (json.respData) {
      result = typeof json.respData === 'string' ? JSON.parse(json.respData) : json.respData
    } else {
      result = json
    }
  } catch (e) {
    throw new Error('服务返回数据解析失败')
  }

  // 检查业务错误码
  const r = result.result || result
  if (r.code !== undefined && r.code !== 0 && r.code !== 'SUCCESS') {
    throw new Error(r.msg || ('云函数[' + name + ']返回错误'))
  }

  return r.data || r
}

/** 初始化（HTTP 模式无状态，此方法仅为接口兼容保留） */
export async function getApp() {
  return null
}
