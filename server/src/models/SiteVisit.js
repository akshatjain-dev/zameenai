const mongoose = require('mongoose')
const activeStatuses = new Set(['Requested', 'Confirmed', 'Rescheduled'])

const siteVisitSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    visitDate: { type: Date, required: true },
    visitTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    timeZone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
      maxlength: 64,
      validate: {
        validator(value) {
          try {
            new Intl.DateTimeFormat('en-US', { timeZone: value })
            return true
          } catch {
            return false
          }
        },
        message: 'timeZone must be a valid IANA time zone',
      },
    },
    bookingStatus: {
      type: String,
      enum: ['Requested', 'Confirmed', 'Rescheduled', 'Completed', 'Cancelled', 'No Show'],
      default: 'Requested',
      required: true,
    },
    activeBookingKey: { type: String, select: false },
    notes: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true },
)

siteVisitSchema.pre('validate', function setActiveBookingKey() {
  if (!activeStatuses.has(this.bookingStatus)
    || !this.lead
    || !this.property
    || !(this.visitDate instanceof Date)
    || !Number.isFinite(this.visitDate.valueOf())
    || !this.visitTime) {
    this.activeBookingKey = undefined
    return
  }
  const date = this.visitDate.toISOString().slice(0, 10)
  this.activeBookingKey = [
    this.lead.toString(),
    this.property.toString(),
    date,
    this.visitTime,
    this.timeZone || 'Asia/Kolkata',
  ].join('|')
})

siteVisitSchema.index({ lead: 1, visitDate: 1 })
siteVisitSchema.index({ property: 1, visitDate: 1, bookingStatus: 1 })
siteVisitSchema.index({ activeBookingKey: 1 }, { unique: true, sparse: true })

module.exports = mongoose.model('SiteVisit', siteVisitSchema)
