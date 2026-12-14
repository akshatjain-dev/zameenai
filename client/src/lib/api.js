import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env?.VITE_API_BASE_URL || '/api',
  headers: { Accept: 'application/json' },
  timeout: 15000,
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.data?.error?.message) {
      error.message = error.response.data.error.message
    } else if (error.code === 'ECONNABORTED') {
      error.message = 'The request took too long. Please try again.'
    } else if (!error.response) {
      error.message = 'Could not reach ZameenAi. Please try again shortly.'
    }
    return Promise.reject(error)
  },
)

export default api
