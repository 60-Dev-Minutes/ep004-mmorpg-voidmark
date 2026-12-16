const { state, createMarketListingId } = require('./store');
const playerService = require('./playerService');
const { getEntitlements } = require('./membershipService');

function normalizeResourceCode(resourceCode) {
  return String(resourceCode || '').trim().toLowerCase();
}

function normalizeSectorCode(sectorCode) {
  return String(sectorCode || '').trim().toUpperCase();
}

function ensureTradingUnlocked(characterId) {
  const character = playerService.getCharacter(characterId);
  if (!character) {
    throw new Error('Character not found.');
  }
  if (character.level < 4) {
    throw new Error('Marketplace unlocks at pilot level 4.');
  }
}

function ensureDockedAtStation(characterId) {
  const nav = playerService.getNavigation(characterId);
  if (!nav || !nav.docked || nav.dockedNodeType !== 'station') {
    throw new Error('Marketplace actions require docking at a station.');
  }
}

function toPublicListing(listing) {
  return {
    listingId: listing.listingId,
    sellerCharacterId: listing.sellerCharacterId,
    resourceCode: listing.resourceCode,
    unitPrice: listing.unitPrice,
    amountRemaining: listing.amountRemaining,
    amountTotal: listing.amountTotal,
    sectorCode: listing.sectorCode,
    status: listing.status,
    createdAt: listing.createdAt,
    updatedAt: listing.updatedAt
  };
}

function listListings({ sectorCode = null } = {}) {
  const normalized = sectorCode ? normalizeSectorCode(sectorCode) : null;
  return Array.from(state.marketListings.values())
    .filter((listing) => listing.status === 'OPEN')
    .filter((listing) => (normalized ? listing.sectorCode === normalized : true))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(toPublicListing);
}

function createListing(characterId, { resourceCode, amount, unitPrice }) {
  ensureTradingUnlocked(characterId);
  ensureDockedAtStation(characterId);

  const character = playerService.getCharacter(characterId);
  const account = state.accounts.get(character.accountId);
  const active = listListings().filter(l => l.sellerCharacterId === characterId);
  if (account && active.length >= getEntitlements(account).marketListingLimit) throw new Error('Listing limit reached.');
  const resource = normalizeResourceCode(resourceCode);
  const listingAmount = Number(amount || 0);
  const price = Number(unitPrice || 0);

  if (!resource || !Number.isInteger(listingAmount) || listingAmount <= 0) {
    throw new Error('Invalid listing amount/resource.');
  }
  if (!Number.isInteger(price) || price <= 0 || price > 1000000) {
    throw new Error('Invalid listing price.');
  }

  const removed = playerService.removeResource(characterId, resource, listingAmount);
  if (!removed) {
    throw new Error('Insufficient inventory for listing.');
  }

  const listing = {
    listingId: createMarketListingId(),
    sellerCharacterId: character.characterId,
    sellerAccountId: character.accountId,
    resourceCode: resource,
    unitPrice: price,
    amountTotal: listingAmount,
    amountRemaining: listingAmount,
    sectorCode: normalizeSectorCode(character.sectorCode),
    status: 'OPEN',
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  state.marketListings.set(listing.listingId, listing);
  return toPublicListing(listing);
}

function cancelListing(characterId, listingId) {
  const listing = state.marketListings.get(Number(listingId));
  if (!listing) {
    throw new Error('Listing not found.');
  }
  if (listing.sellerCharacterId !== characterId) {
    throw new Error('Only listing owner can cancel.');
  }
  if (listing.status !== 'OPEN') {
    throw new Error('Listing is not open.');
  }

  const remaining = listing.amountRemaining;
  if (remaining > 0) {
    const added = playerService.addResource(characterId, listing.resourceCode, remaining);
    if (!added || added.accepted < remaining) {
      throw new Error('Not enough cargo space to reclaim listing inventory.');
    }
  }

  listing.status = 'CANCELLED';
  listing.amountRemaining = 0;
  listing.updatedAt = Date.now();

  return toPublicListing(listing);
}

function buyFromListing(characterId, listingId, amount) {
  ensureTradingUnlocked(characterId);
  ensureDockedAtStation(characterId);

  const listing = state.marketListings.get(Number(listingId));
  if (!listing || listing.status !== 'OPEN') {
    throw new Error('Listing unavailable.');
  }

  const buyer = playerService.getCharacter(characterId);
  const seller = playerService.getCharacter(listing.sellerCharacterId);
  if (!buyer || !seller) {
    throw new Error('Buyer or seller not found.');
  }
  if (buyer.characterId === seller.characterId) {
    throw new Error('Cannot buy your own listing.');
  }

  const buyAmount = Number(amount || 0);
  if (!Number.isInteger(buyAmount) || buyAmount <= 0) {
    throw new Error('Invalid purchase amount.');
  }
  if (buyAmount > listing.amountRemaining) {
    throw new Error('Requested amount exceeds listing quantity.');
  }

  const totalPrice = buyAmount * listing.unitPrice;
  if (buyer.coin < totalPrice) {
    throw new Error('Insufficient coin.');
  }

  const added = playerService.addResource(characterId, listing.resourceCode, buyAmount);
  if (!added || added.accepted < buyAmount) {
    throw new Error('Insufficient cargo capacity.');
  }

  buyer.coin -= totalPrice;
  seller.coin += totalPrice;
  listing.amountRemaining -= buyAmount;
  listing.updatedAt = Date.now();
  if (listing.amountRemaining <= 0) {
    listing.status = 'FILLED';
    listing.amountRemaining = 0;
  }

  return {
    listing: toPublicListing(listing),
    buyAmount,
    totalPrice,
    buyerCharacterId: buyer.characterId,
    sellerCharacterId: seller.characterId
  };
}

module.exports = {
  listListings,
  createListing,
  cancelListing,
  buyFromListing
};
