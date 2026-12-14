function sendItem(res, data, status = 200) {
  return res.status(status).json({ success: true, data })
}

function sendPage(res, data, { page, limit, total }) {
  return res.json({
    success: true,
    data,
    meta: {
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  })
}

module.exports = { sendItem, sendPage }

