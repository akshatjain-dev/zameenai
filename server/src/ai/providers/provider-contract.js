class AIProvider {
  /**
   * Implement in a provider adapter. Return generated text and honor AbortSignal.
   * @param {{ systemPrompt: string, messages: Array<{role: string, content: string}>, model?: string, apiKey?: string, baseUrl?: string, signal: AbortSignal }} input
   * @returns {Promise<string>}
   */
  async generateText(_input) {
    throw new Error('AI provider must implement generateText().')
  }
}

module.exports = AIProvider
