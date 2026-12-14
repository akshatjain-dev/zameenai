const express = require('express')
const controller = require('../controllers/conversations.controller')

const router = express.Router()
router.route('/').post(controller.create).get(controller.list)
router.post('/:id/messages', controller.addMessage)
router.get('/:id', controller.getById)

module.exports = router
