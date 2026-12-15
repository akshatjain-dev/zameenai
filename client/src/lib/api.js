import axios from 'axios'

const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL
  || (import.meta.env?.PROD ? 'https://zameen-ai.onrender.com/api' : '/api')

function createApi(baseURL) {
  const client = axios.create({
    baseURL,
    headers: { Accept: 'application/json' },
    timeout: 15000,
  })

  client.interceptors.response.use(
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

  return client
}

const api = createApi(apiBaseUrl)
export const inquiryApi = createApi('/')

export default api
