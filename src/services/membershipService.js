const { membershipDurationMs } = require('../config');

const entitlements = {
  FREE: {
    characterSlots: 1,
    shipSlots: 1,
    activeQuestLimit: 2,
    marketListingLimit: 10,
    queuePriority: 0
  },
  ENHANCED: {
    characterSlots: 1,
    shipSlots: 1,
    activeQuestLimit: 5,
    marketListingLimit: 35,
    queuePriority: 1
  }
};

function getTier(account) {
  if (!account.membership || account.membership.tier === 'FREE') {
    return 'FREE';
  }

  if (account.membership.expiresAt && account.membership.expiresAt < Date.now()) {
    account.membership = { tier: 'FREE', expiresAt: null };
    return 'FREE';
  }

  return account.membership.tier;
}

function getEntitlements(account) {
  return entitlements[getTier(account)] || entitlements.FREE;
}

function upgradeToEnhanced(account) {
  account.membership = {
    tier: 'ENHANCED',
    expiresAt: Date.now() + membershipDurationMs
  };

  return {
    tier: account.membership.tier,
    expiresAt: account.membership.expiresAt,
    entitlements: getEntitlements(account)
  };
}

module.exports = {
  entitlements,
  getTier,
  getEntitlements,
  upgradeToEnhanced
};
