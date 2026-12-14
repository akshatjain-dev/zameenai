const crypto = require('node:crypto')
const ApiError = require('../../utils/api-error')
const Conversation = require('../../models/Conversation')

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

async function createSession(channel = 'Website') {
  const sessionToken = crypto.randomBytes(32).toString('base64url')
  const conversation = await Conversation.create({
    channel,
    sessionTokenHash: hashToken(sessionToken),
    messages: [],
  })
  return { conversation, sessionToken }
}

async function getSession(conversationId, sessionToken) {
  if (typeof conversationId !== 'string' || !/^[a-f\d]{24}$/i.test(conversationId)) {
    throw new ApiError(400, 'INVALID_CONVERSATION_ID', 'conversationId must be a valid conversation identifier.')
  }
  if (typeof sessionToken !== 'string' || sessionToken.length < 32 || sessionToken.length > 100) {
    throw new ApiError(401, 'AI_SESSION_UNAUTHORIZED', 'A valid conversation session token is required.')
  }
  const conversation = await Conversation.findById(conversationId).select('+sessionTokenHash')
  const suppliedHash = hashToken(sessionToken)
  if (!conversation?.sessionTokenHash
    || !crypto.timingSafeEqual(Buffer.from(conversation.sessionTokenHash), Buffer.from(suppliedHash))) {
    throw new ApiError(401, 'AI_SESSION_UNAUTHORIZED', 'The conversation session could not be verified.')
  }
  return conversation
}

async function appendMessage(conversation, { direction, sender, content }) {
  if (conversation.messages.length >= 1000) {
    throw new ApiError(409, 'CONVERSATION_LIMIT_REACHED', 'This conversation reached its message limit.')
  }
  conversation.messages.push({ direction, sender, content, deliveryStatus: 'Pending', sentAt: new Date() })
}

module.exports = { createSession, getSession, appendMessage, hashToken }
