# Website screenshots

The HTML references these filenames directly — drop real captures in with the
**same names** and the site updates everywhere (landing tabs, relics page).
Real captures so far: `dashboard.png`, `Warframes.png`, `Weapons.png`,
`WarframeParts.png`, `WeaponParts.png`, `parts.png`, `relics.png`,
`themes.png` and `Welcome_Screen.png`; the rest are still generated
placeholders (dark box with a gold diamond).

| File                | Capture                                                                       |
| ------------------- | ----------------------------------------------------------------------------- |
| `dashboard.png`     | Dashboard: headline %, per-category progress, pinned items                     |
| `Warframes.png`     | Warframes tile grid with completion status rings                               |
| `Weapons.png`       | Weapons tile grid with completion status rings                                 |
| `WarframeParts.png` | Warframe item detail popup (Atlas Prime): parts row + "Blueprint requires" grid |
| `WeaponParts.png`   | Weapon item detail popup (Amprex): parts row + "Blueprint requires" grid       |
| `checklist.png`     | Tile grid of frames/weapons with completion status rings                       |
| `item-detail.png`   | Item detail: ranked "Where to farm" + blueprint-requirement grid               |
| `parts.png`         | Parts & crafting-materials browser grid                                        |
| `relics.png`        | Relic tables: best-owned art, remaining Prime parts, missions                  |
| `overlay.png`       | Relic helper overlay in-game, picker open                                      |
| `themes.png`        | The Settings theme card in four presets (Orokin Gold/Light, Midnight Blue, Graphite) |
| `Welcome_Screen.png`| First-run welcome gate: scan-consent + color-blind questions over the dashboard |

Optional at this phase:

- `overlay.png` — relic helper overlay with the in-game picker open (the
  relics page links this one)
- the detail popup's ranked "Where to farm" tab — the two detail captures
  above show the parts / blueprint-requires tabs

Covered by a per-view capture but not wired up yet: the landing page's grid
and detail tabs still point at `checklist.png` / `item-detail.png`.
`Warframes.png` + `Weapons.png` fill the grid slot and `WarframeParts.png` +
`WeaponParts.png` the detail slot — rename them onto the slot names or
repoint the tabs (the detail tab can pick one, or split into a warframe and
a weapon capture).

Suggestions:

- ~1600×1000 (16:10), PNG.
- Dark background, consistent window state so the set looks like one family.
- Crop out the titlebar or keep it — just be consistent.
- The overlay shot can include a sliver of the game behind it for context.