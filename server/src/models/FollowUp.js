const mongoose = require('mongoose')

const followUpSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation' },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property' },
    siteVisit: { type: mongoose.Schema.Types.ObjectId, ref: 'SiteVisit' },
    type: {
      type: String,
      enum: ['Call', 'Message', 'Email', 'Site Visit', 'Other'],
      required: true,
    },
    scheduledAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Completed', 'Cancelled', 'Snoozed'],
      default: 'Pending',
      required: true,
      validate: {
        validator(value) {
          return value !== 'Completed' || this.completedAt instanceof Date
        },
        message: 'completedAt is required when a follow-up is completed',
      },
    },
    completedAt: { type: Date },
    priority: { type: String, enum: ['Low', 'Normal', 'High'], default: 'Normal' },
    notes: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true },
)

followUpSchema.index({ lead: 1, scheduledAt: 1, status: 1 })
followUpSchema.index({ status: 1, scheduledAt: 1 })
followUpSchema.index({ property: 1, scheduledAt: 1 })
followUpSchema.index({ conversation: 1, scheduledAt: 1 })
followUpSchema.index({ siteVisit: 1 })

module.exports = mongoose.model('FollowUp', followUpSchema)
