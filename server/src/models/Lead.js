const mongoose = require('mongoose')

const budgetSchema = new mongoose.Schema(
  {
    min: {
      type: Number,
      min: 0,
      validate: { validator: Number.isFinite, message: 'Budget min must be a finite number' },
    },
    max: {
      type: Number,
      min: 0,
      validate: [
        { validator: Number.isFinite, message: 'Budget max must be a finite number' },
        {
          validator(value) {
            return value == null || this.min == null || value >= this.min
          },
          message: 'Budget max must be greater than or equal to budget min',
        },
      ],
    },
  },
  { _id: false },
)

const qualificationSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['Pending', 'Qualified', 'Disqualified', 'Needs Review'],
      default: 'Pending',
    },
    score: {
      type: Number,
      min: 0,
      max: 100,
      validate: { validator: Number.isInteger, message: 'Qualification score must be an integer' },
    },
    budgetConfirmed: { type: Boolean, default: false },
    timeline: {
      type: String,
      enum: ['Immediate', '1-3 months', '3-6 months', '6+ months', 'Undecided'],
      default: 'Undecided',
    },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  { _id: false },
)

const leadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator(value) {
          if (!/^\+?[\d\s().-]+$/.test(value)) return false
          const digits = value.replace(/\D/g, '')
          return digits.length >= 7 && digits.length <= 15
        },
        message: 'Phone must contain 7 to 15 digits and only common phone formatting characters',
      },
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      validate: {
        validator(value) {
          return value == null || value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
        },
        message: 'Email must be a valid email address',
      },
    },
    budget: { type: budgetSchema, default: undefined },
    preferredLocation: {
      type: String,
      trim: true,
      maxlength: 160,
    },
    propertyType: {
      type: String,
      enum: ['Apartment', 'Villa', 'Plot', 'Independent House', 'Other'],
      default: 'Other',
    },
    bhk: {
      type: Number,
      min: 0,
      max: 20,
      validate: { validator: Number.isInteger, message: 'BHK must be a whole number' },
    },
    purpose: {
      type: String,
      enum: ['Buy', 'Rent', 'Other'],
      default: 'Buy',
    },
    source: {
      type: String,
      enum: ['WhatsApp', 'Website', 'Manual', 'Other'],
      default: 'Other',
    },
    status: {
      type: String,
      enum: ['New', 'Qualified', 'Contacted', 'Converted', 'Lost'],
      default: 'New',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 3000,
    },
    qualification: { type: qualificationSchema, default: () => ({}) },
    integrationIdempotencyKeyHash: { type: String, select: false },
    integrationRequestHash: { type: String, select: false },
  },
  { timestamps: true },
)

// A phone can legitimately submit multiple enquiries, so this index is intentionally not unique.
leadSchema.index({ phone: 1, createdAt: -1 })
leadSchema.index({ integrationIdempotencyKeyHash: 1 }, { unique: true, sparse: true })
leadSchema.index({ status: 1, createdAt: -1 })
leadSchema.index({ 'qualification.status': 1, createdAt: -1 })
leadSchema.index({ preferredLocation: 1, status: 1 })

module.exports = mongoose.model('Lead', leadSchema)

