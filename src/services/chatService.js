const { state, createChatMessageId } = require('./store');

const CHANNELS = {
  GLOBAL: 'GLOBAL',
  SECTOR: 'SECTOR',
  CLAN: 'CLAN'
};

function normalizeChannel(input) {
  const value = String(input || '').trim().toUpperCase();
  if (value === CHANNELS.GLOBAL || value === CHANNELS.SECTOR || value === CHANNELS.CLAN) {
    return value;
  }
  return CHANNELS.SECTOR;
}

function normalizeText(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function createMessage(character, { channel, text }) {
  if (!character) {
    throw new Error('Character not found.');
  }

  const normalizedText = normalizeText(text);
  if (!normalizedText || normalizedText.length < 1) {
    throw new Error('Message is empty.');
  }
  if (normalizedText.length > 280) {
    throw new Error('Message too long (max 280 characters).');
  }

  const normalizedChannel = normalizeChannel(channel);
  const message = {
    messageId: createChatMessageId(),
    channel: normalizedChannel,
    text: normalizedText,
    fromCharacterId: character.characterId,
    fromPilot: character.name,
    faction: character.faction,
    clanId: character.clanId || null,
    sectorCode: character.sectorCode,
    createdAt: Date.now()
  };

  state.chatMessages.push(message);
  state.chatMessages = state.chatMessages.slice(-600);
  return { ...message };
}

function canDeliverToCharacter(message, character) {
  if (!message || !character) {
    return false;
  }
  if (message.channel === CHANNELS.GLOBAL) {
    return true;
  }
  if (message.channel === CHANNELS.SECTOR) {
    return String(message.sectorCode || '').toUpperCase() === String(character.sectorCode || '').toUpperCase();
  }
  if (message.channel === CHANNELS.CLAN) {
    if (message.clanId || character.clanId) return message.clanId === character.clanId;
    return String(message.faction || '').toUpperCase() === String(character.faction || '').toUpperCase();
  }
  return false;
}

function listHistory(character, { channel = null, limit = 50 } = {}) {
  if (!character) {
    return [];
  }

  const requested = channel ? normalizeChannel(channel) : null;
  const max = Math.min(120, Math.max(1, Number(limit || 50)));

  const filtered = state.chatMessages.filter((message) => {
    if (requested && message.channel !== requested) {
      return false;
    }
    return canDeliverToCharacter(message, character);
  });

  return filtered.slice(-max).map((message) => ({ ...message }));
}

module.exports = {
  CHANNELS,
  normalizeChannel,
  createMessage,
  canDeliverToCharacter,
  listHistory
};
