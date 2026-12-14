const formatCurrency = (amount) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(amount)

function questionForMissing(requirements, language) {
  if (!requirements.preferredLocation) {
    if (language === 'hi') return '\u0906\u092a\u0915\u093e \u092a\u0938\u0902\u0926\u0940\u0926\u093e \u0936\u0939\u0930 \u092f\u093e \u0907\u0932\u093e\u0915\u093e \u0915\u094c\u0928 \u0938\u093e \u0939\u0948\u003f'
    if (language === 'hinglish') return 'Aap kis city ya area mein property dekh rahe hain?'
    return 'Which city or area would you prefer?'
  }
  if (requirements.budget?.max == null && requirements.budget?.min == null) {
    if (language === 'hi') return '\u0906\u092a\u0915\u093e \u0905\u0928\u0941\u092e\u093e\u0928\u093f\u0924 \u092c\u091c\u091f \u0915\u093f\u0924\u0928\u093e \u0939\u0948\u003f'
    if (language === 'hinglish') return 'Aapka approximate budget kya hai?'
    return 'What budget range would you like to stay within?'
  }
  if (!requirements.propertyType && !requirements.bhk) {
    if (language === 'hi') return '\u0906\u092a \u0915\u093f\u0938 \u0924\u0930\u0939 \u0915\u0940 \u092a\u094d\u0930\u0949\u092a\u0930\u094d\u091f\u0940 \u0914\u0930 \u0915\u093f\u0924\u0928\u0947 BHK \u0926\u0947\u0916 \u0930\u0939\u0947 \u0939\u0948\u0902\u003f'
    if (language === 'hinglish') return 'Aapko kis type ki property aur kitne BHK chahiye?'
    return 'What property type and BHK would suit you?'
  }
  if (!requirements.purpose) {
    if (language === 'hi') return '\u0915\u094d\u092f\u093e \u0906\u092a \u092a\u094d\u0930\u0949\u092a\u0930\u094d\u091f\u0940 \u0916\u0930\u0940\u0926\u0928\u093e \u091a\u093e\u0939\u0924\u0947 \u0939\u0948\u0902 \u092f\u093e \u0915\u093f\u0930\u093e\u090f \u092a\u0930 \u0932\u0947\u0928\u093e\u003f'
    if (language === 'hinglish') return 'Aap property buy karna chahte hain ya rent?'
    return 'Are you looking to buy or rent?'
  }
  if (!requirements.timeline || requirements.timeline === 'Undecided') {
    if (language === 'hi') return '\u0906\u092a \u0915\u092c \u0924\u0915 \u0936\u093f\u092b\u094d\u091f \u0939\u094b\u0928\u0947 \u0915\u0940 \u0938\u094b\u091a \u0930\u0939\u0947 \u0939\u0948\u0902\u003f'
    if (language === 'hinglish') return 'Aap kab tak move karne ka soch rahe hain?'
    return 'When are you hoping to move?'
  }
  if (!requirements.phone) {
    if (language === 'hi') return '\u092c\u094d\u0930\u094b\u0915\u0930 \u0938\u0947 \u092c\u093e\u0924 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0905\u092a\u0928\u093e \u092b\u094b\u0928 \u0928\u0902\u092c\u0930 \u0938\u093e\u091d\u093e \u0915\u0930\u0947\u0902\u003f'
    if (language === 'hinglish') return 'Broker follow-up chahiye toh apna phone number share karein.'
    return 'If you would like a broker to follow up, please share your phone number.'
  }
  if (language === 'hi') return '\u0915\u094d\u092f\u093e \u0906\u092a \u0915\u094b\u0908 \u0914\u0930 \u092a\u094d\u0930\u093e\u0925\u092e\u093f\u0915\u0924\u093e \u0938\u093e\u091d\u093e \u0915\u0930\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947\u003f'
  if (language === 'hinglish') return 'Koi aur preference share karna chahenge?'
  return 'Is there another preference you would like to share?'
}

function formatRecommendations(items, language) {
  const entries = items.slice(0, 3).map((property) => {
    const location = [property.location?.locality, property.location?.city].filter(Boolean).join(', ')
    const facts = [property.bhk ? property.bhk + ' BHK' : property.propertyType, location, formatCurrency(property.price)]
    return property.title + ' (' + property.referenceCode + ') — ' + facts.join(' · ')
  })
  if (language === 'hi') return '\u0906\u092a\u0915\u0940 \u092a\u0938\u0902\u0926 \u0938\u0947 \u092e\u0947\u0932 \u0916\u093e\u0924\u0940 \u0909\u092a\u0932\u092c\u094d\u0927 \u092a\u094d\u0930\u0949\u092a\u0930\u094d\u091f\u0940\u003a\n' + entries.join('\n') + '\n\u0915\u094d\u092f\u093e \u0906\u092a \u0907\u0928\u092e\u0947\u0902 \u0938\u0947 \u0915\u093f\u0938\u0940 \u0915\u0947 \u0932\u093f\u090f \u0935\u093f\u091c\u093c\u093f\u091f \u0905\u0928\u0941\u0930\u094b\u0927 \u0915\u0930\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947\u003f'
  if (language === 'hinglish') return 'Aapki preferences se match karti available property:\\n' + entries.join('\\n') + '\\nKya aap inmein se kisi property ke liye visit request karna chahenge?'
  return 'Here are available listings matching your preferences:\\n' + entries.join('\n') + '\\nWould you like to request a visit for one of these?'
}

function noPropertyReply(language) {
  if (language === 'hi') return '\u0905\u092d\u0940 \u0907\u0928 \u092a\u094d\u0930\u093e\u0925\u092e\u093f\u0915\u0924\u093e\u0913\u0902 \u0938\u0947 \u092e\u0947\u0932 \u0916\u093e\u0924\u0940 \u0915\u094b\u0908 \u092a\u094d\u0930\u0915\u093e\u0936\u093f\u0924 \u0914\u0930 \u0909\u092a\u0932\u092c\u094d\u0927 \u092a\u094d\u0930\u0949\u092a\u0930\u094d\u091f\u0940 \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u0940\u0964 \u092c\u094d\u0930\u094b\u0915\u0930 \u0938\u0939\u093e\u092f\u0924\u093e \u0915\u093e \u0905\u0928\u0941\u0930\u094b\u0927 \u0930\u093f\u0915\u0949\u0930\u094d\u0921 \u0915\u093f\u092f\u093e \u0939\u0948; \u0915\u093f\u0938\u0940 \u092c\u094d\u0930\u094b\u0915\u0930 \u0915\u094b \u0938\u0942\u091a\u093f\u0924 \u0928\u0939\u0940\u0902 \u0915\u093f\u092f\u093e\u0964 \u0915\u094d\u092f\u093e \u0906\u092a \u092c\u091c\u091f \u092f\u093e \u0907\u0932\u093e\u0915\u093e \u092c\u0926\u0932\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947\u003f'
  if (language === 'hinglish') return 'Abhi matching published aur available property nahi mili. Broker assistance request record ki hai; broker ko notify nahi kiya gaya. Kya aap budget ya area adjust karna chahenge?'
  return 'I could not find a published, available property matching those preferences. I recorded a request for broker assistance; no broker notification was sent. Would you like to adjust the budget or location?'
}

function handoffReply(language, reason) {
  if (language === 'hi') return '\u092e\u0948\u0902\u0928\u0947 \u092c\u094d\u0930\u094b\u0915\u0930 \u0938\u0939\u093e\u092f\u0924\u093e \u0915\u093e \u0905\u0928\u0941\u0930\u094b\u0927 \u0930\u093f\u0915\u0949\u0930\u094d\u0921 \u0915\u093f\u092f\u093e \u0939\u0948 (' + reason + ')\u0964 \u0905\u092d\u0940 \u0915\u093f\u0938\u0940 \u092c\u094d\u0930\u094b\u0915\u0930 \u0915\u094b \u0938\u0942\u091a\u093f\u0924 \u0928\u0939\u0940\u0902 \u0915\u093f\u092f\u093e \u0917\u092f\u093e\u0964'
  if (language === 'hinglish') return 'Broker assistance request record ki hai (' + reason + '). Abhi kisi broker ko notify nahi kiya gaya.'
  return 'I recorded a request for broker assistance (' + reason + '). No broker has been notified.'
}

function visitMissingReply(missing, language) {
  const field = missing[0]
  if (language === 'hi') {
    const hindi = {
      property: '\u0915\u0943\u092a\u092f\u093e \u092a\u094d\u0930\u0949\u092a\u0930\u094d\u091f\u0940 \u0915\u093e \u0930\u0947\u092b\u0930\u0947\u0902\u0938 \u0915\u094b\u0921 \u091a\u0941\u0928\u0947\u0902\u0964',
      date: '\u0906\u092a \u0915\u093f\u0938 \u0924\u093e\u0930\u0940\u0916 \u0915\u094b \u0935\u093f\u091c\u093c\u093f\u091f \u091a\u093e\u0939\u0947\u0902\u0917\u0947\u003f \u0924\u093e\u0930\u0940\u0916 YYYY-MM-DD \u092e\u0947\u0902 \u092d\u0947\u091c\u0947\u0902\u0964',
      time: '\u0906\u092a \u0915\u093f\u0938 \u0938\u092e\u092f \u0906\u0928\u093e \u091a\u093e\u0939\u0947\u0902\u0917\u0947\u003f \u0915\u0943\u092a\u092f\u093e AM/PM \u092c\u0924\u093e\u090f\u0902\u0964',
      phone: '\u0935\u093f\u091c\u093c\u093f\u091f \u0905\u0928\u0941\u0930\u094b\u0927 \u0915\u0947 \u0932\u093f\u090f \u0905\u092a\u0928\u093e \u0928\u093e\u092e \u0914\u0930 \u092b\u094b\u0928 \u0928\u0902\u092c\u0930 \u0938\u093e\u091d\u093e \u0915\u0930\u0947\u0902\u0964',
    }
    return hindi[field]
  }
  if (language === 'hinglish') {
    return ({
      property: 'Kaunsi property ka reference code select karna chahenge?',
      date: 'Aap kis date ko visit chahenge? Date YYYY-MM-DD format mein bhejein.',
      time: 'Aap kis time aana chahenge? AM/PM bhi batayein.',
      phone: 'Visit request ke liye apna naam aur phone number share karein.',
    })[field]
  }
  return ({
    property: 'Which property reference would you like to visit?',
    date: 'What date would you prefer? Please use YYYY-MM-DD.',
    time: 'What time would you prefer? Please include AM or PM.',
    phone: 'Please share your name and phone number to submit the visit request.',
  })[field]
}

module.exports = { questionForMissing, formatRecommendations, noPropertyReply, handoffReply, visitMissingReply }
