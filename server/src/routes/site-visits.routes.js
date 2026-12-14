const express = require('express')
const controller = require('../controllers/site-visits.controller')

const router = express.Router()
router.route('/').post(controller.create).get(controller.list)
router.route('/:id').get(controller.getById).patch(controller.update).delete(controller.remove)

module.exports = router
