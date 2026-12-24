# foundry-wled

Shared standards live in `.claude/rules/` (loaded automatically); this file covers only what is specific to this package.

Those files and the lint/CI configs are copies managed by the jconabree/foundry-standards repo: edit them there, then run tools/sync. Check this repo against it with `node ../foundry-standards/tools/check.mjs .` (CI runs the same check as `standards`).

## What this is

Foundry VTT module (`id: foundry-wled`) that drives a real-world WLED LED strip from play: combat start, turn, round and end set segment lighting, and an actor's HP changes recolour its segment. TypeScript compiled to ES modules in `dist/`. Targets Foundry v13 minimum / v14 verified and dnd5e 5.3.3+ / 6.x (dnd5e 6.x behaviour is partly unverified; see Foundry integration).

## Commands

Node 24. `dist/` is git-ignored build output.

- `npm ci`: install dependencies.
- `npm run build:all`: clean, compile `src/scripts` (tsc) and copy `src/languages` to `dist/`. Foundry loads `dist/`, so rebuild after every source change.
- `npm run watch:all`: rebuild on change.
- `npm test`: `tsc` then `node --test "test/*.test.mjs"` (tests import from `dist/scripts/`, Foundry fakes on `globalThis`).
- `npm run check`: ESLint, Stylelint, format check, JSON validity, typecheck, tests. Must exit 0.
- `npm run lint` / `npm run lint:css`: ESLint / Stylelint (the repo has no CSS yet; an empty match passes).
- `npm run typecheck`: `tsc --noEmit`.
- `npm run lint:fix` and `npm run format`: apply fixes. Review what autofix changed before committing.
- Never install or build in a live Foundry mount (a bind-mounted module folder); build in a worktree and copy `dist/` over.
- `git diff --stat` before committing

## Layout

- `module.json`: manifest. Loads `dist/scripts/module.js` (esmodule) and `dist/languages/en.json`.
- `src/scripts/module.ts`: entry. Hook registration only; every handler goes through `guard`.
- `src/scripts/encounter.ts`: combat and HP handlers, builds segment updates from descriptors, `warnIfNoUri`.
- `src/scripts/settings.ts`: registers the six world settings and reads them (`ignoredOwners()` parses `ignored-owners` at call time).
- `src/scripts/header-control.ts` (hook entry, adds the sheet header control for owned characters) and `led-config.ts` (`validateLedInput`, `openLedConfig` DialogV2 form).
- `src/scripts/segment-descriptor.ts`, `dedupe.ts`, `segment-key.ts`, `colors.ts`, `summons.ts`, `ownership.ts`, `actor-data.ts`: pure logic (describe an actor, de-duplicate, key names, colours, summoner, player ownership).
- `src/scripts/wled-client.ts`: `request` (timeout, GM-only throttled warning, never throws). `wled-segments.ts`: single promise queue, `applySegments`, `switchOff`. `writer.ts`: `isWriter`.
- `src/scripts/constants.ts`, `logger.ts` (only place `console` is used), `guard.ts`, `wled-types.ts`.
- `src/languages/en.json`: all strings, namespaced `foundry-wled.*`.
- `test/*.test.mjs`: unit tests; `test/helpers-wled.mjs` has the fake game and fake WLED device.
- `.github/workflows/main.yml`: release workflow, runs `npm ci && npm run build:all`, zips `module.json README.md LICENSE dist/`.

## Foundry integration

- Hooks: `init` (settings), `ready` (missing-URI warning), `updateCombat` (fires on every client; lights on `turn`/`round`/`active` changes, so turns made by players or other GMs count), `deleteCombat`, `updateActor`, `getHeaderControlsApplicationV2` (header control; also pushes only for `ActorSheetV2` sheets of owned `character` actors, decided at hook time). These hooks run on every client but act only when `isWriter()` (the active GM). Do not use `combatStart`/`combatTurn`/`combatRound`: they fire only on the client that initiated the change. Lit segment names are tracked per combat id. LED `stop` is exclusive (WLED); empty ranges are never sent, and update ids are resolved from the create response.
- Settings (world scope, namespace `foundry-wled`): `enable-encounter`, `uri` (WLED address, includes `http://`), `gm-start`, `gm-end`, `gm-inactive`, `ignored-owners` (comma-separated user names ignored by `isPlayerOwned`).
- Actor flags: `flags.foundry-wled.startLed`, `stopLed`, `parentActorId` (read as numbers or numeric strings; `0` is valid). Read `flags.dnd5e.summon.origin` (another package's namespace: read only, never write); nothing writes `parentActorId` any more.
- Network: `fetch` to `<uri>/json/state` and `/json/info` in `wled-client.ts` only; the endpoint is the user-configured `uri` setting. The device resets segments at any time, so every queued operation reads fresh state and resolves segments by name.
- WLED segments are matched by name. Names derive from the actor: first word of the name, lowercased, non `[a-z1-9]` stripped, plus `-pre` and `-post`. The GM area uses segment `dm`. Two actors sharing a first word share a segment.
- dnd5e: `actor.system.attributes.hp` (`value`, `max`) is read directly; `max <= 0` counts as 0 %. Summoners resolve from dnd5e's summon origin; `parentActorId` is read only as a legacy fallback. dnd5e 6.x behaviour of these flags is unverified live.
- Only the active GM's client issues device requests. HP changes never write the `dm` segment.

## Known legacy patterns

- LED ranges are saved as numbers; clearing unsets both flags. DialogV2 number inputs may come back as numbers, null or "", so `openLedConfig` normalises to strings before `validateLedInput`.
- `typescript-refactor` branch on the remote (last commit 2025-01-01, WIP) is stale. Do not use as a reference or merge from it.

## Verification checklist

Static (report actual output):

1. `npm run check` and `npm run build:all` exit 0.
2. `git status --porcelain` shows only intended files.

Manual in Foundry (list them for the user; unverified until the user confirms):

1. WLED address: set `WLED Address` to a reachable device. Then set it to an unreachable one and confirm the failure is reported and combat/hooks do not break.
2. GM segment: set GM start/end LEDs and inactive strength; confirm the `dm` segment appears and dims when it is not the GM's turn.
3. Combat start, turn, round, and end (delete combat): enable `Enable Auto Encounter`, confirm lighting changes at each and segments switch off at end.
4. HP colour: damage and heal a PC and an NPC; confirm segment colour moves green to red with HP.
5. Summoned creature: summon with dnd5e, confirm it uses the summoner's segment (check on both dnd5e 5.3.3 and 6.x).
6. Initiative mode: a combatant with no LED range and a shared first name; confirm de-duplication and that the active turn is highlighted.
7. Two browsers (GM and a player/Table): only the GM's client sends WLED requests.
8. Browser console: no deprecation warnings.

## Gotchas

- The release workflow builds `dist/` and zips `module.json README.md LICENSE dist/`; its "Verify Archive Contents" step fails the release if a path referenced by `module.json` is missing. Add any new top-level folder to the `zip` step.
- `module.json` is a manifest-plus template: keep `#{VERSION}#`, `#{URL}#`, `#{MANIFEST}#`, `#{DOWNLOAD}#`.
- `module.json` `library` must be boolean `false`, not a string.
- Segment keys use the regex `[^a-z1-9]` (drops `0`) on the first word of the actor name; existing device segment names depend on it. Actors sharing a first word share a segment. Names that strip to nothing are skipped.
- Segment ids are never cached: they are valid only inside one queued operation. `maxseg` is cached.
