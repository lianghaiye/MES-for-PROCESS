const TOKEN_KEY = 'i_doms_token'
const USER_KEY = 'i_doms_user'

/** 是否本地 Mock 登录（无真实鉴权服务） */
export function isMockToken(token = getToken()) {
  return String(token || '').startsWith('mock-token-')
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export function getUser() {
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function setUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function removeUser() {
  localStorage.removeItem(USER_KEY)
}

export function clearAuth() {
  removeToken()
  removeUser()
}

export function isLoggedIn() {
  return Boolean(getToken())
}
