// Drop/farm data pipeline (SPEC §5, M2.3): flatten drops.warframestat.us
// all.json into rows, join to the item DB by normalized name, rank farm
// spots. Pure functions over parsed JSON — 100% coverage; fetch/cache glue
// lives in scripts/ and (M4) an Electron service.

export type DropSource =
  "mission" | "relic" | "enemyBlueprint" | "sortie" | "key" | "bounty" | "transient";

export interface DropRow {
  itemName: string;
  /** Join key: normalized display name (drop tables carry no uniqueNames). */
  key: string;
  rarity: string | null;
  chance: number | null;
  rotation: "A" | "B" | "C" | null;
  place: string;
  gameMode: string | null;
  enemyName: string | null;
  relicTier: string | null;
  relicName: string | null;
  source: DropSource;
}

interface RawReward {
  itemName?: string;
  rarity?: string;
  chance?: number;
  rotation?: string;
}

/** Some tables store rewards as a plain array, others as A/B/C rotation maps. */
type RewardsShape = RawReward[] | Record<string, RawReward[]>;

interface RawMissionNode {
  gameMode?: string;
  rewards?: Record<string, RawReward[]>;
}

interface RawRelic {
  tier?: string;
  relicName?: string;
  state?: string;
  rewards?: RawReward[];
}

interface RawEnemyDrop {
  enemyName?: string;
  chance?: number;
}

interface RawBlueprintLocation {
  itemName?: string;
  enemies?: RawEnemyDrop[];
}

interface RawKeyReward {
  keyName?: string;
  rewards?: RewardsShape;
}

interface RawBounty {
  /** Upstream ships a display string ("Level 5 - 15 Cetus Bounty"), not a
   *  number — it goes into `place` verbatim (whitespace collapsed). */
  bountyLevel?: string;
  rewards?: RewardsShape;
}

interface RawTransient {
  objectiveName?: string;
  rewards?: RewardsShape;
}

export interface RawDropData {
  /** system name -> node name -> node data */
  missionRewards?: Record<string, Record<string, RawMissionNode>>;
  relics?: RawRelic[];
  blueprintLocations?: RawBlueprintLocation[];
  sortieRewards?: RawReward[];
  keyRewards?: RawKeyReward[];
  cetusBountyRewards?: RawBounty[];
  solarisBountyRewards?: RawBounty[];
  deimosRewards?: RawBounty[];
  zarimanRewards?: RawBounty[];
  entratiLabRewards?: RawBounty[];
  hexRewards?: RawBounty[];
  transientRewards?: RawTransient[];
}

export function normalizeItemKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+blueprint$/g, "")
    .replace(/\s+component$/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const BOUNTY_LABELS: Record<string, string> = {
  cetusBountyRewards: "Plains of Eidolon",
  solarisBountyRewards: "Fortuna",
  deimosRewards: "Deimos",
  zarimanRewards: "Zariman",
  entratiLabRewards: "Entrati Lab",
  hexRewards: "Duviri",
};

function row(
  partial: Partial<DropRow> & { itemName: string; source: DropSource; place: string },
): DropRow {
  return {
    rarity: null,
    chance: null,
    rotation: null,
    gameMode: null,
    enemyName: null,
    relicTier: null,
    relicName: null,
    ...partial,
    key: normalizeItemKey(partial.itemName),
  };
}

const ROTATIONS = ["A", "B", "C"] as const;
type Rotation = (typeof ROTATIONS)[number];

function asRotation(value: string | undefined | null): Rotation | null {
  return value === "A" || value === "B" || value === "C" ? value : null;
}

/** Normalize the two reward shapes (array | A/B/C rotation map) into rows. */
function rewardEntries(
  rewards: RewardsShape | undefined,
): { item: RawReward; rotation: Rotation | null }[] {
  if (!rewards) return [];
  if (Array.isArray(rewards))
    return rewards.map((item) => ({ item, rotation: asRotation(item.rotation) }));
  const out: { item: RawReward; rotation: Rotation | null }[] = [];
  for (const rotation of ROTATIONS)
    for (const item of rewards[rotation] ?? []) out.push({ item, rotation });
  return out;
}

/** Flatten the (whitelisted) tables of all.json into generic drop rows. */
export function flattenDropData(raw: RawDropData): DropRow[] {
  const rows: DropRow[] = [];

  for (const [_system, nodes] of Object.entries(raw.missionRewards ?? {})) {
    for (const [node, nodeData] of Object.entries(nodes)) {
      for (const { item, rotation } of rewardEntries(nodeData.rewards)) {
        if (!item.itemName) continue;
        rows.push(
          row({
            itemName: item.itemName,
            source: "mission",
            place: node,
            gameMode: nodeData.gameMode ?? null,
            rotation,
            rarity: item.rarity ?? null,
            chance: typeof item.chance === "number" ? item.chance : null,
          }),
        );
      }
    }
  }

  for (const relic of raw.relics ?? []) {
    for (const { item } of rewardEntries(relic.rewards)) {
      if (!item.itemName) continue;
      rows.push(
        row({
          itemName: item.itemName,
          source: "relic",
          place: `${relic.tier ?? "?"} ${relic.relicName ?? "?"} (${relic.state ?? "Intact"})`,
          rarity: item.rarity ?? null,
          chance: typeof item.chance === "number" ? item.chance : null,
          relicTier: relic.tier ?? null,
          relicName: relic.relicName ?? null,
        }),
      );
    }
  }

  for (const bp of raw.blueprintLocations ?? []) {
    if (!bp.itemName) continue;
    for (const enemy of bp.enemies ?? []) {
      rows.push(
        row({
          itemName: bp.itemName,
          source: "enemyBlueprint",
          place: enemy.enemyName ?? "enemy",
          enemyName: enemy.enemyName ?? null,
          rarity: "Uncommon",
          chance: typeof enemy.chance === "number" ? enemy.chance : null,
        }),
      );
    }
  }

  for (const item of raw.sortieRewards ?? []) {
    if (!item.itemName) continue;
    rows.push(
      row({
        itemName: item.itemName,
        source: "sortie",
        place: "Sortie",
        rarity: item.rarity ?? null,
        chance: typeof item.chance === "number" ? item.chance : null,
      }),
    );
  }

  for (const key of raw.keyRewards ?? []) {
    for (const { item, rotation } of rewardEntries(key.rewards)) {
      if (!item.itemName) continue;
      rows.push(
        row({
          itemName: item.itemName,
          source: "key",
          place: `${key.keyName ?? "?"} Key`,
          rotation,
          rarity: item.rarity ?? null,
          chance: typeof item.chance === "number" ? item.chance : null,
        }),
      );
    }
  }

  for (const [table, label] of Object.entries(BOUNTY_LABELS)) {
    const bounties = (raw as Record<string, RawBounty[] | undefined>)[table] ?? [];
    for (const bounty of bounties) {
      for (const { item, rotation } of rewardEntries(bounty.rewards)) {
        if (!item.itemName) continue;
        rows.push(
          row({
            itemName: item.itemName,
            source: "bounty",
            // bountyLevel already reads "Level 5 - 15 Cetus Bounty"; an old
            // "L" prefix here produced "LLevel" typos in every bounty place.
            place: `${label} Bounty ${(bounty.bountyLevel ?? "?").replace(/\s+/g, " ")}`,
            rotation,
            rarity: item.rarity ?? null,
            chance: typeof item.chance === "number" ? item.chance : null,
          }),
        );
      }
    }
  }

  for (const objective of raw.transientRewards ?? []) {
    for (const { item, rotation } of rewardEntries(objective.rewards)) {
      if (!item.itemName) continue;
      rows.push(
        row({
          itemName: item.itemName,
          source: "transient",
          place: objective.objectiveName ?? "event",
          rotation,
          rarity: item.rarity ?? null,
          chance: typeof item.chance === "number" ? item.chance : null,
        }),
      );
    }
  }

  return rows;
}

export function indexDropRows(rows: DropRow[]): Map<string, DropRow[]> {
  const map = new Map<string, DropRow[]>();
  for (const r of rows) {
    const list = map.get(r.key) ?? [];
    list.push(r);
    map.set(r.key, list);
  }
  return map;
}

// "Best place to farm" ranking (SPEC §5): rotation specificity, then chance,
// then a static duration proxy (shorter mission = better for farming runs).
const ROTATION_RANK: Record<"A" | "B" | "C", number> = { A: 3, B: 2, C: 1 };
const DURATION_PROXY: Record<string, number> = {
  Exterminate: 3,
  Capture: 3,
  Interception: 4,
  Spy: 4,
  Defense: 5,
  Survival: 6,
  Excavation: 5,
  Alchemy: 4,
  Disruption: 5,
};
const DEFAULT_DURATION = 5;

function rankScore(r: DropRow): [number, number, number] {
  return [
    r.rotation ? ROTATION_RANK[r.rotation] : 0,
    r.chance ?? 0,
    -(DURATION_PROXY[r.gameMode ?? ""] ?? DEFAULT_DURATION),
  ];
}

/**
 * Extension point for display-name mismatches between drop tables and the
 * item DB (keys are normalizeItemKey output). Kept intentionally small: most
 * joins already match after normalizeItemKey + part-name humanization.
 */
export const NAME_ALIASES: Record<string, string> = {};

export function resolveKey(name: string, aliases: Record<string, string> = NAME_ALIASES): string {
  const key = normalizeItemKey(name);
  return aliases[key] ?? key;
}

/** Best `limit` farm rows for one display name; [] when unknown. */
export function bestFarmSources(
  index: Map<string, DropRow[]>,
  displayName: string,
  limit = 3,
  aliases: Record<string, string> = NAME_ALIASES,
): DropRow[] {
  const rows = index.get(resolveKey(displayName, aliases));
  if (!rows) return [];
  return [...rows]
    .sort((a, b) => {
      const [ra, ca, da] = rankScore(a);
      const [rb, cb, db] = rankScore(b);
      return rb - ra || cb - ca || db - da;
    })
    .slice(0, limit);
}
