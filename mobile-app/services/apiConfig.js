import Constants from 'expo-constants'
import { Platform } from 'react-native'

const isPrivateOrLocalUrl = (url) =>
  /\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:|\/|$)/i.test(
    url || ''
  )

const extractMetroHostIp = () => {
  const rawHost =
    Constants.expoConfig?.hostUri ||
    Constants.manifest2?.extra?.expoClient?.hostUri ||
    Constants.manifest?.debuggerHost ||
    Constants.experienceUrl ||
    ''
  const hostIp = String(rawHost)
    .replace(/^[a-z]+:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostIp) && hostIp !== '127.0.0.1') {
    return hostIp
  }
  return null
}

export const getApiUrl = () => {
  const envUrl = process.env.EXPO_PUBLIC_API_URL

  // 1. Deployed / public backend URL always wins
  if (envUrl && !isPrivateOrLocalUrl(envUrl)) {
    return envUrl
  }

  const portMatch = envUrl ? envUrl.match(/:(\d+)\//) : null
  const port = portMatch ? portMatch[1] : '5000'

  // 2. In development on a device, follow the laptop IP Metro is served from,
  //    so switching Wi-Fi / hotspot networks never leaves a stale IP behind.
  if (__DEV__ && Platform.OS !== 'web') {
    const hostIp = extractMetroHostIp()
    if (hostIp) {
      return `http://${hostIp}:${port}/api`
    }
  }

  // 3. Configured LAN URL (e.g. when running Expo with --tunnel)
  if (envUrl && !/localhost|127\.0\.0\.1/.test(envUrl)) {
    return envUrl
  }

  // 4. Android emulator fallback
  if (Platform.OS === 'android') {
    return `http://10.0.2.2:${port}/api`
  }

  return envUrl || 'http://localhost:5000/api'
}

export const API_BASE_URL = getApiUrl()

export default API_BASE_URL
