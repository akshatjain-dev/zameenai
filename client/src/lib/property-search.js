export function buildPropertySearchParams(filters, page = 1, limit = 9) {
  return Object.fromEntries([
    ['page', page],
    ['limit', limit],
    ...Object.entries(filters).filter(([, value]) => value !== '' && value != null),
  ])
}
