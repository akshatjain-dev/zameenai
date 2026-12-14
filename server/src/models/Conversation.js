const mongoose = require('mongoose')

const messageSchema = new mongoose.Schema(
  {
    direction: {
      type: String,
      enum: ['Inbound', 'Outbound'],
      required: true,
    },
    sender: {
      type: String,
      enum: ['Customer', 'Assistant', 'Broker', 'System'],
      required: true,
    },
    content: { type: String, required: true, trim: true, maxlength: 10000 },
    externalMessageId: { type: String, trim: true, maxlength: 200, minlength: 1 },
    sentAt: { type: Date, required: true, default: Date.now },
    deliveryStatus: {
      type: String,
      enum: ['Pending', 'Sent', 'Delivered', 'Read', 'Failed'],
      default: 'Pending',
    },
  },
  { timestamps: true },
)

const requirementsSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 100 },
    phone: { type: String, trim: true, maxlength: 30 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    budget: {
      min: { type: Number, min: 0 },
      max: { type: Number, min: 0 },
    },
    preferredLocation: { type: String, trim: true, maxlength: 160 },
    city: { type: String, trim: true, maxlength: 100 },
    locality: { type: String, trim: true, maxlength: 120 },
    bhk: { type: Number, min: 1, max: 20, validate: Number.isInteger },
    propertyType: { type: String, enum: ['Apartment', 'Villa', 'Plot', 'Independent House', 'Other'] },
    purpose: { type: String, enum: ['Buy', 'Rent', 'Other'] },
    timeline: { type: String, enum: ['Immediate', '1-3 months', '3-6 months', '6+ months', 'Undecided'] },
    preferences: { type: [String], default: [], validate: (values) => values.length <= 20 },
    selectedProperty: { type: mongoose.Schema.Types.ObjectId, ref: 'Property' },
    selectedPropertyRef: { type: String, trim: true, uppercase: true, maxlength: 40 },
    visitDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    visitTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  },
  { _id: false },
)

const handoffSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['Pending', 'Resolved'], default: 'Pending' },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    requestedAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date },
    brokerNotified: { type: Boolean, default: false },
  },
  { _id: false },
)

const conversationSchema = new mongoose.Schema(
  {
    // Anonymous AI sessions may begin before the customer shares contact details.
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead' },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property' },
    channel: {
      type: String,
      enum: ['WhatsApp', 'Website', 'Phone', 'Email', 'Other'],
      required: true,
    },
    externalConversationId: {
      type: String,
      trim: true,
      maxlength: 200,
      minlength: 1,
    },
    sessionTokenHash: { type: String, select: false, minlength: 64, maxlength: 64, match: /^[a-f\d]{64}$/i },
    aiRequirements: { type: requirementsSchema, default: undefined },
    handoff: { type: handoffSchema, default: undefined },
    messages: {
      type: [messageSchema],
      default: [],
      validate: {
        validator(messages) {
          return messages.length <= 1000
        },
        message: 'A conversation cannot contain more than 1000 messages',
      },
    },
  },
  { timestamps: true },
)

conversationSchema.index({ lead: 1, updatedAt: -1 })
conversationSchema.index({ property: 1, updatedAt: -1 })
conversationSchema.index({ channel: 1, updatedAt: -1 })
conversationSchema.index({ sessionTokenHash: 1 }, { unique: true, sparse: true })
conversationSchema.index(
  { channel: 1, externalConversationId: 1 },
  {
    unique: true,
    partialFilterExpression: { externalConversationId: { $type: 'string' } },
  },
)
conversationSchema.index(
  { channel: 1, 'messages.externalMessageId': 1 },
  {
    unique: true,
    partialFilterExpression: { 'messages.externalMessageId': { $type: 'string' } },
  },
)

module.exports = mongoose.model('Conversation', conversationSchema)
