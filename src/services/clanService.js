const { state, createClanId, createClanInviteId } = require('./store');
const playerService = require('./playerService');

const CLAN_ROLES = {
  LEADER: 'LEADER',
  OFFICER: 'OFFICER',
  MEMBER: 'MEMBER'
};

const CREATE_CLAN_COST = 5000;
const MAX_TAG_LENGTH = 4;
const MAX_NAME_LENGTH = 32;
const MIN_NAME_LENGTH = 3;
const MAX_CLAN_MEMBERS = 50;
const MAX_PENDING_INVITES_PER_CHARACTER = 10;

// Default lore factions (seeded at startup, not player-created clans)
const DEFAULT_CLANS = [
  {
    code: 'AURORA_LEAGUE',
    name: 'Aurora League',
    legion: 'Solar Wardens',
    backstory:
      'A coalition of explorers and civil engineers that rebuilt trade lanes after the Ember Collapse. They prioritize civilian protection and scientific expansion.',
    doctrine: 'Defend settlers, chart unknown sectors, stabilize markets.'
  },
  {
    code: 'IRON_SYNDICATE',
    name: 'Iron Syndicate',
    legion: 'Forge Fleet',
    backstory:
      'A heavy-industry war guild formed by station foundries. They turned corporate security wings into militarized convoys and now dominate deep-core extraction.',
    doctrine: 'Control supply chains, secure ore belts, overwhelm with firepower.'
  },
  {
    code: 'OUTLAND_COLLECTIVE',
    name: 'Outland Collective',
    legion: 'Rift Nomads',
    backstory:
      'Frontier pilots exiled from inner systems who survived by adapting to unstable fringe sectors. Fast raids and stealth routes are their trademark.',
    doctrine: 'Hit-and-fade tactics, frontier autonomy, opportunistic colonization.'
  }
];

// ── Lore faction helpers (unchanged from original) ──

function seedDefaultClans() {
  for (const clan of DEFAULT_CLANS) {
    if (!state.clans.has(clan.code)) {
      state.clans.set(clan.code, { ...clan, isLoreFaction: true });
    }
  }
}

function listLoreFactions() {
  seedDefaultClans();
  return Array.from(state.clans.values())
    .filter((clan) => clan.isLoreFaction)
    .map((clan) => ({ ...clan }));
}

function getClanByCode(code) {
  seedDefaultClans();
  const key = String(code || '').trim().toUpperCase();
  return state.clans.get(key) || null;
}

function getClanForCharacter(character) {
  if (!character) {
    return null;
  }
  return getClanByCode(character.faction);
}

// ── Player clan helpers ──

function listClans() {
  seedDefaultClans();
  return Array.from(state.clans.values()).map((clan) => ({ ...clan }));
}

function listPlayerClans() {
  return Array.from(state.clans.values())
    .filter((clan) => !clan.isLoreFaction)
    .map((clan) => toPublicClan(clan));
}

function toPublicClan(clan) {
  if (!clan) {
    return null;
  }
  return {
    clanId: clan.clanId,
    name: clan.name,
    tag: clan.tag,
    leaderId: clan.leaderId,
    leaderName: clan.leaderName,
    memberCount: clan.members ? clan.members.length : 0,
    createdAt: clan.createdAt
  };
}

function toPublicClanDetailed(clan) {
  if (!clan) {
    return null;
  }
  return {
    clanId: clan.clanId,
    name: clan.name,
    tag: clan.tag,
    leaderId: clan.leaderId,
    leaderName: clan.leaderName,
    members: (clan.members || []).map((member) => ({
      characterId: member.characterId,
      name: member.name,
      role: member.role,
      joinedAt: member.joinedAt
    })),
    memberCount: clan.members ? clan.members.length : 0,
    createdAt: clan.createdAt
  };
}

// ── Validation ──

function validateClanName(name) {
  const trimmed = String(name || '').trim();
  if (trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH) {
    throw new Error(`Clan name must be ${MIN_NAME_LENGTH}-${MAX_NAME_LENGTH} characters.`);
  }

  // Check uniqueness against player clans
  for (const clan of state.clans.values()) {
    if (!clan.isLoreFaction && clan.name && clan.name.toLowerCase() === trimmed.toLowerCase()) {
      throw new Error('A clan with that name already exists.');
    }
  }

  return trimmed;
}

function validateClanTag(tag) {
  const trimmed = String(tag || '').trim().toUpperCase();
  if (trimmed.length < 2 || trimmed.length > MAX_TAG_LENGTH) {
    throw new Error(`Clan tag must be 2-${MAX_TAG_LENGTH} characters.`);
  }
  if (!/^[A-Z0-9]+$/.test(trimmed)) {
    throw new Error('Clan tag must be alphanumeric.');
  }

  // Check uniqueness against player clans
  for (const clan of state.clans.values()) {
    if (!clan.isLoreFaction && clan.tag && clan.tag === trimmed) {
      throw new Error('A clan with that tag already exists.');
    }
  }

  return trimmed;
}

function getPlayerClan(clanId) {
  const id = Number(clanId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  for (const clan of state.clans.values()) {
    if (!clan.isLoreFaction && clan.clanId === id) {
      return clan;
    }
  }
  return null;
}

function getMemberEntry(clan, characterId) {
  if (!clan || !clan.members) {
    return null;
  }
  return clan.members.find((member) => member.characterId === characterId) || null;
}

function getCharacterClan(characterId) {
  const character = playerService.getCharacter(characterId);
  if (!character || !character.clanId) {
    return null;
  }
  return getPlayerClan(character.clanId);
}

// ── Core clan operations ──

function createClan(characterId, clanName, clanTag) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  if (character.clanId) {
    throw new Error('You must leave your current clan before creating a new one.');
  }

  if (character.coin < CREATE_CLAN_COST) {
    throw new Error(`Creating a clan costs ${CREATE_CLAN_COST} coin.`);
  }

  const name = validateClanName(clanName);
  const tag = validateClanTag(clanTag);

  character.coin -= CREATE_CLAN_COST;

  const clanId = createClanId();
  const clanKey = `PLAYER_CLAN_${clanId}`;
  const clan = {
    clanId,
    code: clanKey,
    name,
    tag,
    leaderId: character.characterId,
    leaderName: character.name,
    isLoreFaction: false,
    members: [
      {
        characterId: character.characterId,
        name: character.name,
        role: CLAN_ROLES.LEADER,
        joinedAt: Date.now()
      }
    ],
    createdAt: Date.now()
  };

  state.clans.set(clanKey, clan);
  character.clanId = clanId;

  return toPublicClanDetailed(clan);
}

function inviteToClan(clanId, inviterId, targetCharacterId) {
  const clan = getPlayerClan(clanId);
  if (!clan) {
    throw new Error('Clan not found.');
  }

  const inviterMember = getMemberEntry(clan, inviterId);
  if (!inviterMember) {
    throw new Error('You are not a member of this clan.');
  }

  if (inviterMember.role !== CLAN_ROLES.LEADER && inviterMember.role !== CLAN_ROLES.OFFICER) {
    throw new Error('Only leaders and officers can invite players.');
  }

  const target = playerService.getCharacter(targetCharacterId);
  if (!target) {
    throw new Error('Target character not found.');
  }

  if (target.clanId) {
    throw new Error('Target is already in a clan.');
  }

  if (clan.members.length >= MAX_CLAN_MEMBERS) {
    throw new Error(`Clan is full (max ${MAX_CLAN_MEMBERS} members).`);
  }

  // Check for duplicate pending invite
  for (const invite of state.clanInvites.values()) {
    if (invite.clanId === clanId && invite.targetCharacterId === targetCharacterId && invite.status === 'PENDING') {
      throw new Error('An invite is already pending for this player.');
    }
  }

  // Check pending invite limit for target
  let pendingCount = 0;
  for (const invite of state.clanInvites.values()) {
    if (invite.targetCharacterId === targetCharacterId && invite.status === 'PENDING') {
      pendingCount += 1;
    }
  }
  if (pendingCount >= MAX_PENDING_INVITES_PER_CHARACTER) {
    throw new Error('Target has too many pending invites.');
  }

  const inviteId = createClanInviteId();
  const invite = {
    inviteId,
    clanId,
    clanName: clan.name,
    clanTag: clan.tag,
    inviterId,
    inviterName: playerService.getCharacter(inviterId)?.name || 'Unknown',
    targetCharacterId,
    targetName: target.name,
    status: 'PENDING',
    createdAt: Date.now()
  };

  state.clanInvites.set(inviteId, invite);
  return { ...invite };
}

function acceptInvite(characterId, clanId) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  if (character.clanId) {
    throw new Error('You must leave your current clan before accepting an invite.');
  }

  // Find matching pending invite
  let matchedInvite = null;
  for (const invite of state.clanInvites.values()) {
    if (invite.clanId === clanId && invite.targetCharacterId === characterId && invite.status === 'PENDING') {
      matchedInvite = invite;
      break;
    }
  }

  if (!matchedInvite) {
    throw new Error('No pending invite found for this clan.');
  }

  const clan = getPlayerClan(clanId);
  if (!clan) {
    throw new Error('Clan no longer exists.');
  }

  if (clan.members.length >= MAX_CLAN_MEMBERS) {
    throw new Error(`Clan is full (max ${MAX_CLAN_MEMBERS} members).`);
  }

  matchedInvite.status = 'ACCEPTED';

  clan.members.push({
    characterId: character.characterId,
    name: character.name,
    role: CLAN_ROLES.MEMBER,
    joinedAt: Date.now()
  });

  character.clanId = clanId;

  // Expire any other pending invites for this character
  for (const invite of state.clanInvites.values()) {
    if (invite.targetCharacterId === characterId && invite.status === 'PENDING') {
      invite.status = 'EXPIRED';
    }
  }

  return toPublicClanDetailed(clan);
}

function leaveClan(characterId) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }

  if (!character.clanId) {
    throw new Error('You are not in a clan.');
  }

  const clan = getPlayerClan(character.clanId);
  if (!clan) {
    // Orphaned clanId reference -- just clear it
    character.clanId = null;
    return { left: true };
  }

  const member = getMemberEntry(clan, characterId);
  if (member && member.role === CLAN_ROLES.LEADER) {
    // If leader leaves and there are other members, promote the next officer or longest member
    const otherMembers = clan.members.filter((m) => m.characterId !== characterId);
    if (otherMembers.length > 0) {
      const successor =
        otherMembers.find((m) => m.role === CLAN_ROLES.OFFICER) || otherMembers[0];
      successor.role = CLAN_ROLES.LEADER;
      clan.leaderId = successor.characterId;
      clan.leaderName = successor.name;
    } else {
      // Last member leaving -- disband clan
      state.clans.delete(clan.code);
      // Clean up any pending invites for this clan
      for (const [inviteId, invite] of state.clanInvites.entries()) {
        if (invite.clanId === clan.clanId) {
          state.clanInvites.delete(inviteId);
        }
      }
      character.clanId = null;
      return { left: true, disbanded: true };
    }
  }

  clan.members = clan.members.filter((m) => m.characterId !== characterId);
  character.clanId = null;

  return { left: true };
}

function kickMember(clanId, officerId, targetCharacterId) {
  const clan = getPlayerClan(clanId);
  if (!clan) {
    throw new Error('Clan not found.');
  }

  const kicker = getMemberEntry(clan, officerId);
  if (!kicker) {
    throw new Error('You are not a member of this clan.');
  }

  if (kicker.role !== CLAN_ROLES.LEADER && kicker.role !== CLAN_ROLES.OFFICER) {
    throw new Error('Only leaders and officers can kick members.');
  }

  if (officerId === targetCharacterId) {
    throw new Error('You cannot kick yourself. Use leave instead.');
  }

  const target = getMemberEntry(clan, targetCharacterId);
  if (!target) {
    throw new Error('Target is not a member of this clan.');
  }

  // Officers cannot kick the leader or other officers
  if (kicker.role === CLAN_ROLES.OFFICER && target.role !== CLAN_ROLES.MEMBER) {
    throw new Error('Officers can only kick regular members.');
  }

  // Leader cannot kick themselves (handled above), but can kick anyone else
  clan.members = clan.members.filter((m) => m.characterId !== targetCharacterId);

  const targetCharacter = playerService.getCharacter(targetCharacterId);
  if (targetCharacter) {
    targetCharacter.clanId = null;
  }

  return toPublicClanDetailed(clan);
}

function promoteMember(clanId, leaderId, targetCharacterId, newRole) {
  const clan = getPlayerClan(clanId);
  if (!clan) {
    throw new Error('Clan not found.');
  }

  const leader = getMemberEntry(clan, leaderId);
  if (!leader) {
    throw new Error('You are not a member of this clan.');
  }

  if (leader.role !== CLAN_ROLES.LEADER) {
    throw new Error('Only the clan leader can promote members.');
  }

  if (leaderId === targetCharacterId) {
    throw new Error('You cannot change your own role.');
  }

  const normalizedRole = String(newRole || '').trim().toUpperCase();
  if (normalizedRole !== CLAN_ROLES.OFFICER && normalizedRole !== CLAN_ROLES.MEMBER) {
    throw new Error('Role must be OFFICER or MEMBER.');
  }

  const target = getMemberEntry(clan, targetCharacterId);
  if (!target) {
    throw new Error('Target is not a member of this clan.');
  }

  target.role = normalizedRole;

  return toPublicClanDetailed(clan);
}

function getClanInfo(clanId) {
  const clan = getPlayerClan(clanId);
  if (!clan) {
    throw new Error('Clan not found.');
  }

  return toPublicClanDetailed(clan);
}

function getPendingInvites(characterId) {
  const invites = [];
  for (const invite of state.clanInvites.values()) {
    if (invite.targetCharacterId === characterId && invite.status === 'PENDING') {
      invites.push({ ...invite });
    }
  }
  return invites;
}

module.exports = {
  CLAN_ROLES,
  CREATE_CLAN_COST,
  seedDefaultClans,
  listClans,
  listLoreFactions,
  listPlayerClans,
  getClanByCode,
  getClanForCharacter,
  getPlayerClan,
  getCharacterClan,
  createClan,
  inviteToClan,
  acceptInvite,
  leaveClan,
  kickMember,
  promoteMember,
  getClanInfo,
  getPendingInvites
};
