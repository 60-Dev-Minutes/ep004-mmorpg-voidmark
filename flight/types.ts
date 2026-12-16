export type Point = { x: number; y: number; z: number };
export interface Entity extends Point {
  code: string;
  name: string;
  type: string;
  hp?: number;
  maxHp?: number;
  isPlayer?: boolean;
  faction?: string;
  shipCode?: string;
  paint?: string;
  intelLocked?: boolean;
  resources?: Record<string, { current: number; max: number }>;
  economy?: { population: number; priceList: { resourceCode: string; unitPrice: number }[] };
  ownership?: { ownerCharacterId: number; colonyLevel: number; taxRate: number };
}
export interface Sector {
  code: string;
  name: string;
  dangerLevel: number;
  pvpEnabled: boolean;
  edgeLinks: Record<string, string>;
}
export interface World {
  sectorCode: string;
  sectorName: string;
  dangerLevel: number;
  pvpEnabled: boolean;
  sectors: Sector[];
  nodes: Entity[];
  players: Entity[];
  hostiles: Entity[];
  jumpOptions: { toSectorCode: string; fuelCost: number }[];
  activeEvents: { description: string; signalX?: number; signalY?: number; eventId: number }[];
}
export interface Hardware {
  code: string;
  displayName: string;
  price: number;
  description: string;
  cargoCapacity: number;
  miningRate: number;
  moduleSlots: number;
  crewCapacity: number;
  hull: number;
  shield: number;
}
type Health = { hull: number; hullMax: number; shield: number; shieldMax: number };
export interface Lessons {
  tutorialCompleted: boolean;
  tutorialStage: number;
  dockedPlanets: number;
  minedUnits: number;
  soldUnits: number;
}
export interface Pilot {
  characterId: number;
  name: string;
  faction: string;
  sectorCode: string;
  clanId: number | null;
  level: number;
  xp: number;
  nextLevelXp: number;
  coin: number;
  paint: string;
  locationNode: string;
  position: Point;
  velocity: Point & { speed: number };
  navigation: {
    fuel: number;
    fuelMax: number;
    warpUntil: number;
    autopilotNodeCode: string;
    docked: boolean;
    dockedNodeType: string;
  };
  combat: {
    selectedWeaponCode: string;
    weapons: { code: string; name: string; readyInMs: number; range: number; damage: number }[];
    kills: number;
  };
  shipDurability?: Health;
  activeShip: Hardware & Health & { shipCode: string };
  modules: Hardware[];
  shipProgress: {
    skills: Record<string, number>;
    skillPoints: number;
    level: number;
    xp: number;
    nextLevelXp: number;
  };
  inventoryEntries: { resourceCode: string; amount: number }[];
  cargoUsed: number;
  cargoLimit: number;
  crew: { current: number; capacity: number };
  safety: { newbieProtectionUntil: number };
  totalQuestsCompleted: number;
  scanUntil: number;
  mineCooldownUntil: number;
  onboarding: Lessons & {
    practice?: Lessons | null;
    sectorsVisited: string[];
  };
  isRespawning: boolean;
  respawnRemainingMs: number;
  escort?: Point & { alive: boolean };
}
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
export const byId = (key: string) => document.getElementById(key)!;
export const readable = (name: string) =>
  name
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (m) => m.toUpperCase());
export const escapeText = (value: unknown) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
