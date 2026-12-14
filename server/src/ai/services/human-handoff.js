function recordHandoff(conversation, reason, now = new Date()) {
  if (!conversation.handoff || conversation.handoff.status === 'Resolved') {
    conversation.handoff = {
      status: 'Pending',
      reason: String(reason).trim().slice(0, 500),
      requestedAt: now,
      brokerNotified: false,
    }
  }
  return conversation.handoff
}

function publicHandoff(handoff) {
  if (!handoff) return null
  return {
    status: handoff.status,
    reason: handoff.reason,
    requestedAt: handoff.requestedAt,
    brokerNotified: Boolean(handoff.brokerNotified),
  }
}

module.exports = { recordHandoff, publicHandoff }
