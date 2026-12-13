import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

let refreshRequest: Promise<unknown> | null = null
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config
    if (
      error.response?.status === 401 &&
      config &&
      !config._retried &&
      !/\/auth\/(login|refresh|logout)/.test(config.url || '')
    ) {
      config._retried = true
      try {
        if (!refreshRequest)
          refreshRequest = api.post('/auth/refresh').finally(() => {
            refreshRequest = null
          })
        await refreshRequest
        return await api(config)
      } catch {
        window.dispatchEvent(new Event('academy:unauthorized'))
      }
    }
    return Promise.reject(error)
  },
)
export function errorMessage(error: unknown) {
  if (axios.isAxiosError(error))
    return (
      error.response?.data?.message ||
      'We couldn’t connect to the academy. Please try again shortly.'
    )
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}
