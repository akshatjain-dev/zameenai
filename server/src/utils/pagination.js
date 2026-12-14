async function findPage(Model, filter, options) {
  const { page, limit, skip, sort } = options
  const [data, total] = await Promise.all([
    Model.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Model.countDocuments(filter),
  ])
  return { data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
}

module.exports = { findPage }
