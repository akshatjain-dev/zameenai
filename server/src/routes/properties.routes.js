const express = require('express')
const controller = require('../controllers/properties.controller')

const router = express.Router()
router.get('/search/match', controller.match)
router.route('/').post(controller.create).get(controller.list)
router.route('/:id').get(controller.getById).patch(controller.update).delete(controller.remove)

module.exports = router
