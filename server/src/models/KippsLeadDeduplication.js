const mongoose = require('mongoose')

const kippsLeadDeduplicationSchema = new mongoose.Schema(
  {
    fingerprintHash: { type: String, required: true },
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
)

// The fingerprint is reserved atomically; MongoDB removes expired reservations asynchronously.
kippsLeadDeduplicationSchema.index({ fingerprintHash: 1 }, { unique: true })
kippsLeadDeduplicationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

module.exports = mongoose.model('KippsLeadDeduplication', kippsLeadDeduplicationSchema)
