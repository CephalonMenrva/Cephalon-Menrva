import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { humanizePartName, mergeItemDb, type MergeInput } from "../../main/data/itemDb/merge";

const fixture = (p: string): unknown =>
  JSON.parse(readFileSync(path.join(process.cwd(), "tests", "fixtures", p), "utf8"));

function realInput(): MergeInput {
  return {
    wfcd: {
      warframe: fixture("wfcd/warframes-slice.json") as never,
      secondary: fixture("wfcd/secondary-slice.json") as never,
    },
    pep: {
      ...(fixture("pep/warframes-slice.json") as object),
      ...(fixture("pep/weapons-slice.json") as object),
    },
  };
}

describe("humanizePartName", () => {
  it("derives game-style display names", () => {
    expect(humanizePartName("/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisComponent")).toBe(
      "Ash Prime Chassis",
    );
    expect(humanizePartName("/Lotus/Types/Recipes/WarframeRecipes/AshPrimeHelmetComponent")).toBe(
      "Ash Prime Neuroptics", // PEP "Helmet" == game/drop "Neuroptics"
    );
    expect(humanizePartName("/x/BoarMK1Component")).toBe("Boar MK1");
    expect(humanizePartName("/x/Barrel2Component")).toBe("Barrel 2");
  });
});

describe("mergeItemDb — golden Ash/Prime/Dex list (M2.2)", () => {
  const entries = mergeItemDb(realInput());

  it("contains one entry per masterable uniqueName, sorted by name", () => {
    expect(entries.map((e) => e.name)).toEqual([
      "Afuris",
      "Ash",
      "Ash Prime",
      "Chroma Prime",
      "Dex Furis",
      "Excalibur Umbra",
      "Furis",
    ]);
  });

  it("Ash Prime is its own entry, variant-classified, with 3 parts and a base link", () => {
    const ashPrime = entries.find((e) => e.name === "Ash Prime")!;
    expect(ashPrime.uniqueName).toBe("/Lotus/Powersuits/Ninja/AshPrime");
    expect(ashPrime.category).toBe("warframe");
    expect(ashPrime.isPrime).toBe(true);
    expect(ashPrime.variantType).toBe("VT_PRIME");
    expect(ashPrime.baseUniqueName).toBe("/Lotus/Powersuits/Ninja/Ninja");
    expect(ashPrime.parts).toEqual([
      {
        uniqueName: "/Lotus/Types/Recipes/WarframeRecipes/AshPrimeChassisComponent",
        name: "Ash Prime Chassis",
        icon: null,
      },
      {
        uniqueName: "/Lotus/Types/Recipes/WarframeRecipes/AshPrimeHelmetComponent",
        name: "Ash Prime Neuroptics",
        icon: null,
      },
      {
        uniqueName: "/Lotus/Types/Recipes/WarframeRecipes/AshPrimeSystemsComponent",
        name: "Ash Prime Systems",
        icon: null,
      },
    ]);
    // No recipe data in this input -> empty foundry list (P2).
    expect(ashPrime.craftRequires).toEqual([]);
  });

  it("base Ash is tracked separately with its own parts", () => {
    const ash = entries.find((e) => e.name === "Ash")!;
    expect(ash.variantType).toBe("VT_NORMAL");
    expect(ash.baseUniqueName).toBeNull();
    expect(ash.parts.map((p) => p.name)).toEqual(["Ash Chassis", "Ash Neuroptics", "Ash Systems"]);
  });

  it("Dex and Umbra variants stay separate entries with parts=[] when not multi-part", () => {
    const dex = entries.find((e) => e.name === "Dex Furis")!;
    expect(dex.parts).toEqual([]);
    // PEP parents Dex Furis under Afuris — pairing follows PEP, quirk included.
    expect(dex.baseUniqueName).toBe("/Lotus/Weapons/Tenno/Akimbo/AkimboAutoPistols");
    expect(entries.find((e) => e.name === "Excalibur Umbra")!.parts).toEqual([]);
  });

  it("variants without a tracked VT_NORMAL sibling get baseUniqueName null", () => {
    const umbra = entries.find((e) => e.name === "Excalibur Umbra")!;
    expect(umbra.variantType).toBe("VT_VARIANT");
    expect(umbra.baseUniqueName).toBeNull();
  });

  it("non-multi-part weapons expose empty parts, resources ignored", () => {
    expect(entries.find((e) => e.name === "Furis")!.parts).toEqual([]);
    expect(entries.find((e) => e.name === "Afuris")!.parts).toEqual([]);
  });
});

describe("mergeItemDb — filters & fallbacks", () => {
  it("drops non-masterable and nameless rows", () => {
    const out = mergeItemDb({
      wfcd: {
        melee: [
          { uniqueName: "/a", name: "No", masterable: false },
          { uniqueName: "/b", masterable: true },
          { name: "No id", masterable: true },
          { uniqueName: "/ok", name: "Ok", masterable: true },
        ],
      },
      pep: {},
    });
    expect(out.map((e) => e.uniqueName)).toEqual(["/ok"]);
  });

  it("unknown PEP variant strings become null; missing PEP row is fine", () => {
    const out = mergeItemDb({
      wfcd: { melee: [{ uniqueName: "/x", name: "X", masterable: true }], primary: undefined },
      pep: { "/x": { variantType: "VT_WHATEVER" } },
    } as never);
    expect(out.map((e) => e.uniqueName)).toEqual(["/x"]); // undefined row list -> no entries
    expect(out[0].variantType).toBeNull();
    expect(out[0].baseUniqueName).toBeNull();
    expect(out[0].type).toBe("melee"); // type fallback when wfcd lacks type
    expect(out[0].buildPrice).toBeNull();
    expect(out[0].icon).toBeNull();
    expect(out[0].tradable).toBe(false);
  });

  it("PEP DE asset paths become entry icons; entries without one stay null", () => {
    const out = mergeItemDb({
      wfcd: {
        warframe: [
          { uniqueName: "/a", name: "A", masterable: true },
          { uniqueName: "/b", name: "B", masterable: true },
        ],
      },
      pep: { "/a": { icon: "/Lotus/Interface/Icons/StoreIcons/Warframes/A.png" } },
    });
    expect(out.find((e) => e.uniqueName === "/a")?.icon).toBe(
      "/Lotus/Interface/Icons/StoreIcons/Warframes/A.png",
    );
    expect(out.find((e) => e.uniqueName === "/b")?.icon).toBeNull();
  });

  it("variant without a parentName keeps baseUniqueName null", () => {
    const out = mergeItemDb({
      wfcd: { warframe: [{ uniqueName: "/v", name: "V", masterable: true }] },
      pep: { "/v": { variantType: "VT_PRIME" } }, // no parentName
    });
    expect(out[0].variantType).toBe("VT_PRIME");
    expect(out[0].baseUniqueName).toBeNull();
  });

  it("same-name entries are tie-broken by uniqueName", () => {
    const out = mergeItemDb({
      wfcd: {
        melee: [
          { uniqueName: "/b/Dup", name: "Dup", masterable: true },
          { uniqueName: "/a/Dup", name: "Dup", masterable: true },
        ],
      },
      pep: {},
    });
    expect(out.map((e) => e.uniqueName)).toEqual(["/a/Dup", "/b/Dup"]);
  });

  it("carries wfcd metadata through", () => {
    const out = mergeItemDb({
      wfcd: {
        primary: [
          {
            uniqueName: "/y",
            name: "Y",
            masterable: true,
            type: "Rifle",
            tradable: true,
            buildPrice: 15000,
            components: [{ uniqueName: "/r/YResource" }, { uniqueName: "/r/YBarrelComponent" }],
          },
        ],
      },
      pep: { "/y": { icon: "/Lotus/Interface/Icons/y.png" } },
    });
    expect(out[0]).toMatchObject({
      type: "Rifle",
      tradable: true,
      buildPrice: 15000,
      icon: "/Lotus/Interface/Icons/y.png",
      parts: [{ uniqueName: "/r/YBarrelComponent", name: "Y Barrel", icon: null }],
    });
  });
});

describe("mergeItemDb — part icons & craftRequires (P2)", () => {
  const WF = [
    {
      uniqueName: "/Lotus/Warframes/Wf",
      name: "Wf",
      masterable: true,
      components: [
        { uniqueName: "/r/WfChassisComponent" },
        { uniqueName: "/r/Ore" }, // resource, not part-status
      ],
    },
  ];

  it("joins part icons through PEP ExportResources", () => {
    const out = mergeItemDb({
      wfcd: { warframe: WF },
      pep: {},
      resources: {
        "/r/WfChassisComponent": { icon: "/Lotus/Icons/GenericWarframeChassis.png" },
      },
    });
    expect(out[0].parts).toEqual([
      {
        uniqueName: "/r/WfChassisComponent",
        name: "Wf Chassis",
        icon: "/Lotus/Icons/GenericWarframeChassis.png",
      },
    ]);
  });

  it("sums ingredients across the item's own and each part's blueprint recipe", () => {
    const out = mergeItemDb({
      wfcd: { warframe: WF },
      pep: {},
      recipes: {
        // The item's own blueprint.
        "/Lotus/Types/Recipes/WarframeRecipes/WfBlueprint": {
          ingredients: [
            { ItemType: "/Lotus/Resources/Ore", ItemCount: 300 },
            { ItemType: "/Lotus/Resources/Gallium", ItemCount: 150 },
          ],
        },
        // The part's component blueprint (base minus "Component").
        "/Lotus/Types/Recipes/WarframeRecipes/WfChassisBlueprint": {
          ingredients: [
            { ItemType: "/Lotus/Resources/Ore", ItemCount: 1500 },
            { ItemType: "/Lotus/Resources/Crab", ItemCount: 25 },
          ],
        },
      },
      resources: {
        "/Lotus/Resources/Ore": { icon: "/Lotus/Icons/Ore.png" },
        "/Lotus/Resources/Gallium": { icon: "/Lotus/Icons/Gallium.png" },
        // Crab has no resource row -> letter-tile fallback (null icon).
      },
    });
    expect(out[0].craftRequires).toEqual([
      { uniqueName: "/Lotus/Resources/Crab", name: "Crab", icon: null, count: 25 },
      {
        uniqueName: "/Lotus/Resources/Gallium",
        name: "Gallium",
        icon: "/Lotus/Icons/Gallium.png",
        count: 150,
      },
      {
        uniqueName: "/Lotus/Resources/Ore",
        name: "Ore",
        icon: "/Lotus/Icons/Ore.png",
        count: 1800,
      },
      // The item's own blueprint is a row of its own build grid (P3 fix).
      { uniqueName: "/Lotus/Warframes/Wf", name: "Wf", icon: null, count: 1 },
    ]);
  });

  it("drops ambiguous duplicate recipe basenames entirely", () => {
    const out = mergeItemDb({
      wfcd: { warframe: WF },
      pep: {},
      recipes: {
        "/a/WfBlueprint": { ingredients: [{ ItemType: "/r/FromA", ItemCount: 1 }] },
        "/b/WfBlueprint": { ingredients: [{ ItemType: "/r/FromB", ItemCount: 1 }] },
      },
    });
    expect(out[0].craftRequires).toEqual([]); // same basename twice -> no guess
  });

  it("ignores malformed ingredients and non-positive counts", () => {
    const out = mergeItemDb({
      wfcd: { warframe: WF },
      pep: {},
      recipes: {
        "/r/WfChassisBlueprint": {}, // recipe with no ingredients list at all
        "/r/WfBlueprint": {
          ingredients: [
            { ItemCount: 5 }, // no ItemType
            { ItemType: "/r/Zero", ItemCount: 0 }, // non-positive
            { ItemType: "/r/Neg", ItemCount: -3 },
            { ItemType: "/r/Ok", ItemCount: 2 },
          ],
        },
      },
    });
    // Resolved own blueprint adds the item row next to the surviving ingredient.
    expect(out[0].craftRequires.map((c) => c.uniqueName)).toEqual(["/r/Ok", "/Lotus/Warframes/Wf"]);
  });
});

describe("mergeItemDb — resultType join & blueprint tie-breaks (P3 fix)", () => {
  it("resolves by recipe resultType when the blueprint basename differs (Cedo Prime)", () => {
    const entry = "/Lotus/Weapons/Tenno/LongGuns/PrimeCedo/PrimeCedoWeapon";
    const out = mergeItemDb({
      wfcd: { secondary: [{ uniqueName: entry, name: "Cedo Prime", masterable: true }] },
      pep: { [entry]: { icon: "/Lotus/Icons/Weapons/CedoPrime.png" } },
      recipes: {
        // Real shape: the recipe key shares no basename with the weapon.
        "/Lotus/Types/Recipes/Weapons/CedoPrimeBlueprint": {
          resultType: entry,
          ingredients: [
            {
              ItemType: "/Lotus/Types/Recipes/Weapons/WeaponParts/CedoPrimeReceiver",
              ItemCount: 1,
            },
            { ItemType: "/Lotus/Types/Items/MiscItems/OrokinCell", ItemCount: 10 },
          ],
        },
      },
    });
    expect(out[0].craftRequires).toEqual([
      {
        uniqueName: entry,
        name: "Cedo Prime",
        icon: "/Lotus/Icons/Weapons/CedoPrime.png",
        count: 1,
      },
      {
        uniqueName: "/Lotus/Types/Recipes/Weapons/WeaponParts/CedoPrimeReceiver",
        name: "Cedo Prime Receiver",
        icon: null,
        count: 1,
      },
      {
        uniqueName: "/Lotus/Types/Items/MiscItems/OrokinCell",
        name: "Orokin Cell",
        icon: null,
        count: 10,
      },
    ]);
  });

  it("multi-producer resultType: prefers the canonical <Target>Blueprint (Dragon Nikana)", () => {
    const entry = "/Lotus/Weapons/Tenno/Melee/Swords/KatanaAndWakizashi/LowKatana";
    const out = mergeItemDb({
      wfcd: { melee: [{ uniqueName: entry, name: "Dragon Nikana", masterable: true }] },
      pep: {},
      recipes: {
        "/x/ConvertKatanaBlueprint": {
          resultType: entry,
          ingredients: [{ ItemType: "/r/FromConvert", ItemCount: 1 }],
        },
        "/x/LowKatanaBlueprint": {
          resultType: entry,
          ingredients: [{ ItemType: "/r/FromLow", ItemCount: 2 }],
        },
      },
    });
    expect(out[0].craftRequires.map((c) => [c.uniqueName, c.count])).toEqual([
      [entry, 1], // own blueprint row
      ["/r/FromLow", 2], // the canonical producer wins
    ]);
  });

  it("multi-producer resultType: falls back to a display-name slug match (Brakk)", () => {
    // Entry base "GrineerHandCannon" vs recipe "BrakkBlueprint": no exact
    // basename match, but "Brakk" slug-matches the item's display name.
    const entry = "/Lotus/Weapons/Grineer/Pistols/GrineerHandShotgun/GrineerHandCannon";
    const out = mergeItemDb({
      wfcd: { secondary: [{ uniqueName: entry, name: "Brakk", masterable: true }] },
      pep: {},
      recipes: {
        "/x/BrakkBlueprint": {
          resultType: entry,
          ingredients: [{ ItemType: "/r/FromBrakk", ItemCount: 1 }],
        },
        "/x/GrineerHandcannonBlueprint": {
          resultType: entry,
          ingredients: [{ ItemType: "/r/FromHandcannon", ItemCount: 1 }],
        },
      },
    });
    expect(out[0].craftRequires.map((c) => c.uniqueName)).toEqual([entry, "/r/FromBrakk"]);
  });

  it("multi-producer resultType: a key without the Blueprint suffix still slug-matches", () => {
    const entry = "/Lotus/Weapons/Grineer/Pistols/GrineerHandShotgun/GrineerHandCannon";
    const out = mergeItemDb({
      wfcd: { secondary: [{ uniqueName: entry, name: "Brakk", masterable: true }] },
      pep: {},
      recipes: {
        "/x/Brakk": {
          resultType: entry,
          ingredients: [{ ItemType: "/r/FromBrakkRaw", ItemCount: 1 }],
        },
        "/x/OtherThingBlueprint": {
          resultType: entry,
          ingredients: [{ ItemType: "/r/FromOther", ItemCount: 1 }],
        },
      },
    });
    expect(out[0].craftRequires.map((c) => c.uniqueName)).toEqual([entry, "/r/FromBrakkRaw"]);
  });

  it("multi-producer resultType with no matching rule resolves to nothing", () => {
    const entry = "/x/Zeta";
    const out = mergeItemDb({
      wfcd: { melee: [{ uniqueName: entry, name: "Zeta", masterable: true }] },
      pep: {},
      recipes: {
        "/x/AlphaBlueprint": {
          resultType: entry,
          ingredients: [{ ItemType: "/r/FromAlpha", ItemCount: 1 }],
        },
        "/x/BetaBlueprint": {
          resultType: entry,
          ingredients: [{ ItemType: "/r/FromBeta", ItemCount: 1 }],
        },
      },
    });
    expect(out[0].craftRequires).toEqual([]); // no guess, no own row
  });

  it("omits the own-blueprint row when the recipe lists the item as its own ingredient", () => {
    const out = mergeItemDb({
      wfcd: { melee: [{ uniqueName: "/r/Self", name: "Self", masterable: true }] },
      pep: {},
      recipes: {
        "/x/SelfBlueprint": {
          resultType: "/r/Self",
          ingredients: [
            { ItemType: "/r/Self", ItemCount: 2 },
            { ItemType: "/r/Other", ItemCount: 1 },
          ],
        },
      },
    });
    expect(out[0].craftRequires).toEqual([
      { uniqueName: "/r/Other", name: "Other", icon: null, count: 1 },
      { uniqueName: "/r/Self", name: "Self", icon: null, count: 2 },
    ]);
  });

  it("own-blueprint icon falls back to PEP resources when the entry has no icon", () => {
    const out = mergeItemDb({
      wfcd: { melee: [{ uniqueName: "/r/NoPep", name: "No Pep", masterable: true }] },
      pep: {},
      recipes: { "/x/NoPepBlueprint": { resultType: "/r/NoPep", ingredients: [] } },
      resources: { "/r/NoPep": { icon: "/Lotus/Icons/NoPep.png" } },
    });
    expect(out[0].craftRequires).toEqual([
      { uniqueName: "/r/NoPep", name: "No Pep", icon: "/Lotus/Icons/NoPep.png", count: 1 },
    ]);
  });

  it("resolves part recipes by resultType even when no basename matches", () => {
    const out = mergeItemDb({
      wfcd: {
        warframe: [
          {
            uniqueName: "/Lotus/Warframes/Wf2",
            name: "Wf2",
            masterable: true,
            components: [{ uniqueName: "/r/Wf2ChassisComponent" }],
          },
        ],
      },
      pep: {},
      recipes: {
        "/deep/path/ChassisOfWf2Blueprint": {
          resultType: "/r/Wf2ChassisComponent",
          ingredients: [{ ItemType: "/r/Galli", ItemCount: 3 }],
        },
      },
    });
    // Part ingredients count; no own recipe for Wf2 -> no own row.
    expect(out[0].craftRequires).toEqual([
      { uniqueName: "/r/Galli", name: "Galli", icon: null, count: 3 },
    ]);
  });
});
