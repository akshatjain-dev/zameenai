const { Resend } = require('resend')
const SiteVisitEmailOutbox = require('../models/SiteVisitEmailOutbox')
const SiteVisit = require('../models/SiteVisit')
const config = require('../config/env')

const MAX_ATTEMPTS = 5
const MAX_PER_RUN = 25
const BACKOFF_MS = [60_000, 300_000, 1_800_000, 7_200_000, 21_600_000]
const STALE_LOCK_MS = 5 * 60_000
let clientOverride

function getClient() {
  if (clientOverride) return clientOverride
  if (!config.resendApiKey) return null
  return new Resend(config.resendApiKey)
}

function buildEmail(visit) {
  const lead = visit.lead || {}
  const property = visit.property || {}
  const location = property.location || {}
  return {
    from: config.emailFrom,
    to: [config.brokerNotificationEmail],
    subject: 'New site visit request — REQUESTED, NOT CONFIRMED',
    text: [
      'REQUESTED — NOT CONFIRMED',
      '',
      `Customer: ${lead.name || 'Name not provided'}`,
      `Phone: ${lead.phone || 'Phone not available'}`,
      `Property: ${property.title || 'Property'} (${property.referenceCode || visit.property?._id || 'Unknown reference'})`,
      `Location: ${[location.locality, location.city, location.state].filter(Boolean).join(', ') || 'Location not available'}`,
      `Visit date: ${new Date(visit.visitDate).toISOString().slice(0, 10)}`,
      `Visit time: ${visit.visitTime} ${visit.timeZone || 'Asia/Kolkata'}`,
      'Status: Requested — this visit is not confirmed.',
    ].join('\n'),
  }
}

async function enqueue(siteVisitId) {
  try {
    const record = await SiteVisitEmailOutbox.findOneAndUpdate(
      { siteVisit: siteVisitId },
      { $setOnInsert: { siteVisit: siteVisitId, status: 'Pending', attempts: 0, nextAttemptAt: new Date() } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )
    return record
  } catch (error) {
    if (error.code !== 11000) throw error
    return SiteVisitEmailOutbox.findOne({ siteVisit: siteVisitId })
  }
}

async function deliver(record) {
  if (!config.brokerNotificationEmail) throw new Error('Broker email recipient is not configured')
  const client = getClient()
  if (!client) throw new Error('Resend is not configured')
  const visit = await SiteVisit.findById(record.siteVisit).populate('lead').populate('property').lean()
  if (!visit) throw new Error('Site visit record is unavailable')
  const result = await client.emails.send(buildEmail(visit), { idempotencyKey: `site-visit/${record.siteVisit}` })
  if (result?.error) throw new Error('Resend rejected the site visit email')
}

async function claimOne(filter, now) {
  return SiteVisitEmailOutbox.findOneAndUpdate(
    filter,
    { $set: { status: 'Processing', lockedAt: now }, $inc: { attempts: 1 } },
    { sort: { nextAttemptAt: 1, createdAt: 1 }, returnDocument: 'after' },
  )
}

async function processRecord(record) {
  try {
    await deliver(record)
    await SiteVisitEmailOutbox.updateOne({ _id: record._id, status: 'Processing' }, { $set: { status: 'Sent', sentAt: new Date(), lastError: undefined }, $unset: { lockedAt: 1 } })
    return 'sent'
  } catch (error) {
    const terminal = record.attempts >= MAX_ATTEMPTS
    const delay = BACKOFF_MS[Math.min(record.attempts - 1, BACKOFF_MS.length - 1)]
    await SiteVisitEmailOutbox.updateOne({ _id: record._id, status: 'Processing' }, {
      $set: {
        status: terminal ? 'Failed' : 'Pending',
        nextAttemptAt: new Date(Date.now() + delay),
        lastError: 'Email delivery failed',
      },
      $unset: { lockedAt: 1 },
    })
    return 'failed'
  }
}

async function sendImmediately(siteVisitId) {
  const record = await enqueue(siteVisitId)
  if (record.status === 'Sent' || record.status === 'Processing' || record.attempts > 0) return record
  const claimed = await SiteVisitEmailOutbox.findOneAndUpdate(
    { _id: record._id, status: 'Pending', attempts: 0 },
    { $set: { status: 'Processing', lockedAt: new Date() }, $inc: { attempts: 1 } },
    { returnDocument: 'after' },
  )
  if (claimed) await processRecord(claimed)
  return SiteVisitEmailOutbox.findById(record._id)
}

async function retryDue(limit = MAX_PER_RUN, now = new Date()) {
  const boundedLimit = Math.min(MAX_PER_RUN, Math.max(1, Number.isInteger(limit) ? limit : MAX_PER_RUN))
  let sent = 0
  let failed = 0
  for (let index = 0; index < boundedLimit; index += 1) {
    const record = await claimOne({
      attempts: { $lt: MAX_ATTEMPTS },
      $or: [
        { status: 'Pending', nextAttemptAt: { $lte: now } },
        { status: 'Processing', lockedAt: { $lte: new Date(now.getTime() - STALE_LOCK_MS) } },
      ],
    }, now)
    if (!record) break
    if (await processRecord(record) === 'sent') sent += 1
    else failed += 1
  }
  return { processed: sent + failed, sent, failed }
}

function setClientForTests(client) { clientOverride = client }

module.exports = { enqueue, sendImmediately, retryDue, buildEmail, setClientForTests, MAX_ATTEMPTS, MAX_PER_RUN }
