const mongoose = require('mongoose')

const schema = new mongoose.Schema({
  siteVisit: { type: mongoose.Schema.Types.ObjectId, ref: 'SiteVisit', required: true, unique: true },
  status: { type: String, enum: ['Pending', 'Processing', 'Sent', 'Failed'], default: 'Pending', required: true },
  attempts: { type: Number, default: 0, min: 0, max: 5 },
  nextAttemptAt: { type: Date, default: Date.now, required: true },
  lockedAt: { type: Date },
  sentAt: { type: Date },
  lastError: { type: String, maxlength: 300 },
}, { timestamps: true })

schema.index({ status:  1, nextAttemptAt: 1 })

module.exports = mongoose.model('SiteVisitEmailOutbox', schema)
