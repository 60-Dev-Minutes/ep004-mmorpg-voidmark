const express = require('express');
const security = require('../middleware/security');
const playerService = require('../services/playerService');
const worldService = require('../services/worldService');
const onboardingService = require('../services/onboardingService');
const planetService = require('../services/planetService');
const marketService = require('../services/marketService');
const achievementService = require('../services/achievementService');
const eventService = require('../services/eventService');
const dbPersistenceService = require('../services/dbPersistenceService');
const { fireAndForget } = require('../services/persist');
const { requireAccount, parseCharacterId, parseOptionalCharacter } = require('./access');

const router = express.Router();

router.post('/market/sell', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const resourceCode = security.validateStringLength(req.body?.resourceCode, 60, 'Resource code');
    const amount = security.validatePositiveInt(req.body?.amount, 'Amount', 100_000);

    if (!resourceCode) {
      throw new Error('Invalid sell payload.');
    }

    const nav = playerService.getNavigation(character.characterId);
    if (!nav || !nav.docked || nav.dockedNodeType !== 'station') {
      throw new Error('You must dock at a station to sell resources.');
    }

    const removed = playerService.removeResource(character.characterId, resourceCode, amount);
    if (!removed) {
      throw new Error('Not enough resources in cargo.');
    }

    const priceByResource = {
      iron_ore: 7,
      copper_ore: 9,
      silica: 6,
      water_ice: 8,
      titanium_ore: 16,
      uranium_ore: 24,
      xenon_gas: 20,
      cobalt_ore: 18,
    };

    const baseUnitPrice = priceByResource[resourceCode] || 5;
    const tradeBoomMultiplier = eventService.getSellPriceMultiplier(resourceCode);
    const unitPrice = Math.round(baseUnitPrice * tradeBoomMultiplier);
    const coin = unitPrice * amount;
    playerService.addCoin(character.characterId, coin);
    onboardingService.onSell(character.characterId, amount);
    achievementService.recordMarketSale(character.characterId);
    const newAchievements = achievementService.checkAchievements(character.characterId);
    fireAndForget(dbPersistenceService.saveInventory(character.characterId));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));

    res.json({
      sold: { resourceCode, amount, unitPrice, coin },
      newAchievements: newAchievements.length ? newAchievements : undefined,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/market/listings', requireAccount, (req, res) => {
  try {
    const sectorScope = String(req.query?.scope || 'global')
      .trim()
      .toLowerCase();
    const character =
      parseOptionalCharacter(req, req.query.characterId) ||
      playerService.getCharactersForAccount(req.account.accountId)[0];
    const sectorCode = sectorScope === 'sector' ? character?.sectorCode : null;
    const listings = marketService.listListings({ sectorCode });
    res.json({ listings, scope: sectorScope, sectorCode: sectorCode || null });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/market/listings/create', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const resourceCode = security.validateStringLength(req.body?.resourceCode, 60, 'Resource code');
    const amount = security.validatePositiveInt(req.body?.amount, 'Amount', 100_000);
    const unitPrice = security.validatePositiveInt(req.body?.unitPrice, 'Unit price', 1_000_000);
    const listing = marketService.createListing(character.characterId, {
      resourceCode,
      amount,
      unitPrice,
    });
    onboardingService.onMarketListingCreated(character.characterId);
    fireAndForget(dbPersistenceService.saveListing(listing.listingId));
    fireAndForget(dbPersistenceService.saveInventory(character.characterId));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.status(201).json({
      listing,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/market/listings/buy', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const listingId = security.validatePositiveInt(req.body?.listingId, 'Listing ID');
    const amount = security.validatePositiveInt(req.body?.amount, 'Amount', 100_000);
    const result = marketService.buyFromListing(character.characterId, listingId, amount);
    fireAndForget(dbPersistenceService.saveListing(result.listing.listingId));
    fireAndForget(dbPersistenceService.saveInventory(character.characterId));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    fireAndForget(dbPersistenceService.saveCharacter(result.sellerCharacterId));
    res.json({
      purchase: result,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/market/listings/cancel', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const listingId = security.validatePositiveInt(req.body?.listingId, 'Listing ID');
    const listing = marketService.cancelListing(character.characterId, listingId);
    fireAndForget(dbPersistenceService.saveListing(listing.listingId));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.json({
      listing,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/planets/owned', requireAccount, (req, res) => {
  res.json({
    planets: planetService.listOwnedPlanets().filter((p) => p.ownerAccountId === req.account.accountId),
  });
});

router.post('/planets/claim', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const dockedNode = worldService.getDockedNode(character.characterId);
    if (!dockedNode || dockedNode.type !== 'planet') {
      throw new Error('You must be docked on a planet to claim it.');
    }

    const ownership = planetService.claimPlanet(character.characterId, character.sectorCode, dockedNode.code);
    onboardingService.onPlanetClaim(character.characterId);
    const newAchievements = achievementService.checkAchievements(character.characterId);
    fireAndForget(dbPersistenceService.savePlanetOwnership(ownership.key));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.status(201).json({
      ownership,
      newAchievements: newAchievements.length ? newAchievements : undefined,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/planets/upgrade-colony', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const dockedNode = worldService.getDockedNode(character.characterId);
    if (!dockedNode || dockedNode.type !== 'planet') {
      throw new Error('You must be docked on your planet to upgrade colony.');
    }
    const ownership = planetService.upgradeColony(
      character.characterId,
      character.sectorCode,
      dockedNode.code,
    );
    if (ownership.colonyLevel >= 2) {
      onboardingService.onColonyUpgrade(character.characterId);
    }
    fireAndForget(dbPersistenceService.savePlanetOwnership(ownership.key));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));
    res.json({
      ownership,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/colony/sell', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const resourceCode = security.validateStringLength(req.body?.resourceCode, 60, 'Resource code');
    const amount = security.validatePositiveInt(req.body?.amount, 'Amount', 100_000);
    const dockedNode = worldService.getDockedNode(character.characterId);
    if (!dockedNode || dockedNode.type !== 'planet') {
      throw new Error('You must be docked at a planet to sell to colony.');
    }

    const result = planetService.sellToColony(
      character.characterId,
      character.sectorCode,
      dockedNode.code,
      resourceCode,
      amount,
    );
    onboardingService.onSell(character.characterId, amount);
    achievementService.recordMarketSale(character.characterId);
    achievementService.checkAchievements(character.characterId);
    fireAndForget(dbPersistenceService.saveInventory(character.characterId));
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));

    res.json({
      sold: result,
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/colony/info', requireAccount, (req, res) => {
  try {
    const sectorCode = security.validateStringLength(req.query?.sectorCode, 30, 'Sector code');
    const nodeCode = security.validateStringLength(req.query?.nodeCode, 60, 'Node code');
    if (!planetService.hasPlanetIntel(req.account.accountId, sectorCode, nodeCode)) {
      throw new Error('Planet not surveyed.');
    }
    const economy = planetService.getPlanetEconomy(sectorCode, nodeCode);
    if (!economy) {
      throw new Error('No economy data for this location.');
    }
    const ownership = planetService.getPlanetOwnership(sectorCode, nodeCode);
    const priceList = planetService.getColonyPriceList(sectorCode, nodeCode);
    res.json({ economy, ownership: ownership || null, priceList });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/crew/recruit', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const amount = security.validatePositiveInt(req.body?.amount || 1, 'Crew amount', 1000);

    const nav = playerService.getNavigation(character.characterId);
    if (!nav || !nav.docked || nav.dockedNodeType !== 'station') {
      throw new Error('You must be docked at a station to recruit crew.');
    }

    const cost = amount * planetService.CREW_RECRUIT_COST;
    if (character.coin < cost) {
      throw new Error(`Recruiting ${amount} crew costs ${cost} coin.`);
    }

    playerService.addCrew(character.characterId, amount);
    character.coin -= cost;
    achievementService.recordCrewRecruited(character.characterId, amount);
    achievementService.checkAchievements(character.characterId);
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));

    res.json({
      recruited: amount,
      cost,
      crew: playerService.getCrewState(character.characterId),
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/crew/drop', requireAccount, (req, res) => {
  try {
    const character = parseCharacterId(req, req.body?.characterId);
    const amount = security.validatePositiveInt(req.body?.amount || 1, 'Crew amount', 1000);

    const dockedNode = worldService.getDockedNode(character.characterId);
    if (!dockedNode || dockedNode.type !== 'planet') {
      throw new Error('You must be docked at a planet to drop crew as colonists.');
    }

    playerService.removeCrew(character.characterId, amount);
    const newPop = planetService.addPopulation(character.sectorCode, dockedNode.code, amount);
    fireAndForget(dbPersistenceService.saveCharacter(character.characterId));

    res.json({
      dropped: amount,
      planetPopulation: newPop,
      crew: playerService.getCrewState(character.characterId),
      character: playerService.summarizeCharacter(character.characterId),
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
