module.exports = [
  {
    code: 'ARMOR_PLATING',
    displayName: 'Armor Plating',
    description: '+15% hull HP',
    effect: 'hullBonus',
    effectValue: 0.15,
    price: 1500,
    slots: 1
  },
  {
    code: 'SHIELD_BOOSTER',
    displayName: 'Shield Booster',
    description: '+20% shield HP',
    effect: 'shieldBonus',
    effectValue: 0.20,
    price: 2000,
    slots: 1
  },
  {
    code: 'HULL_REPAIR_KIT',
    displayName: 'Hull Repair Kit',
    description: 'Passive hull regen (1 HP/tick when out of combat)',
    effect: 'hullRegen',
    effectValue: 1,
    price: 1200,
    slots: 1
  },
  {
    code: 'SHIELD_CAPACITOR',
    displayName: 'Shield Capacitor',
    description: 'Passive shield regen (2 HP/tick when out of combat)',
    effect: 'shieldRegen',
    effectValue: 2,
    price: 1800,
    slots: 1
  }
];
