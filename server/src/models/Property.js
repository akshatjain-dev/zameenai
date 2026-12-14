const mongoose = require('mongoose')

const propertyLocationSchema = new mongoose.Schema(
  {
    locality: { type: String, required: true, trim: true, maxlength: 120 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    state: { type: String, required: true, trim: true, maxlength: 100 },
    country: { type: String, required: true, trim: true, maxlength: 100, default: 'India' },
    postalCode: {
      type: String,
      trim: true,
      validate: {
        validator(value) {
          return value == null || value === '' || /^[A-Za-z0-9 -]{3,12}$/.test(value)
        },
        message: 'Postal code has an invalid format',
      },
    },
  },
  { _id: false },
)

const residentialTypes = new Set(['Apartment', 'Villa', 'Independent House'])

const propertySchema = new mongoose.Schema(
  {
    referenceCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
      match: /^[A-Z0-9][A-Z0-9-]*$/,
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 5000 },
    price: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isFinite, message: 'Price must be a finite number' },
    },
    currency: { type: String, required: true, default: 'INR', uppercase: true, match: /^[A-Z]{3}$/ },
    location: { type: propertyLocationSchema, required: true },
    bhk: {
      type: Number,
      required() { return residentialTypes.has(this.propertyType) },
      min: 1,
      max: 20,
      validate: { validator: Number.isInteger, message: 'BHK must be a whole number' },
    },
    propertyType: {
      type: String,
      required: true,
      enum: ['Apartment', 'Villa', 'Plot', 'Independent House', 'Commercial', 'Other'],
    },
    availability: {
      type: String,
      enum: ['Available', 'Under Offer', 'Sold', 'Rented', 'Unavailable'],
      default: 'Available',
      required: true,
    },
    // Customer-facing search only returns listings explicitly marked for publication.
    isPublished: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
)

propertySchema.index({ referenceCode: 1 }, { unique: true })
propertySchema.index({ availability: 1, propertyType: 1, price: 1 })
propertySchema.index({ 'location.city': 1, 'location.locality': 1 })
propertySchema.index({ bhk: 1, price: 1, availability: 1 })

module.exports = mongoose.model('Property', propertySchema)
