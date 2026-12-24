import { GM_SEGMENT, INITIATIVE_LENGTH, MODULE_ID } from './constants.js';
import { gmColor, healthColor } from './colors.js';
import { type ActiveDescriptor, dedupeSegments } from './dedupe.js';
import { describeActor } from './segment-descriptor.js';
import { gmArea, hasUri, ignoredOwners, isEncounterEnabled } from './settings.js';
import { applySegments, switchOff } from './wled-segments.js';
import type { Rgb, SegmentUpdate } from './wled-types.js';
import { isWriter } from './writer.js';

/* global game, ui -- Foundry runtime globals, declared so optional chaining on them is not flagged */

// GM + Monk's Common Display are excluded by ownership.ts; the ignored-owners setting is read per call.
const describeOpts = () => ({ ignoredNames: ignoredOwners() });
const WHITE: Rgb = [255, 255, 255];

/**
 * Names of segments this client lit, per combat id, so one combat's end leaves the others lit.
 */
const lit = new Map<string, Set<string>>();

const keyOf = (combat?: { id?: string | null } | null): string => combat?.id ?? '';

function remember(combatId: string, updates: readonly SegmentUpdate[]): void {
    const names = lit.get(combatId) ?? new Set<string>();

    for (const { name } of updates) names.add(name);
    lit.set(combatId, names);
}

/**
 * Test hook: forget which segments were lit.
 */
export function resetEncounterState(): void {
    lit.clear();
}

interface CombatLike {
    id?: string | null;
    active?: boolean;
    turn?: number | null;
    turns: readonly { actor?: Actor | null }[];
}

function updatesFor(
    entry: ActiveDescriptor,
    gm: ReturnType<typeof gmArea>,
    isMainOnly = false,
): SegmentUpdate[] {
    if (entry.isGmArea || !entry.key || !entry.range) {
        return [
            {
                name: GM_SEGMENT,
                start: gm.start,
                stop: gm.stop,
                on: true,
                col: gmColor(entry.isActive, gm.inactive),
            },
        ];
    }

    const { key, range } = entry;
    const main: SegmentUpdate = {
        name: key.main,
        start: range.start,
        stop: range.stop,
        on: true,
        col: healthColor(entry.healthPercent),
    };

    if (isMainOnly) {
        return [main];
    }

    return [
        main,
        {
            name: key.pre,
            start: range.start - INITIATIVE_LENGTH,
            stop: range.start,
            on: entry.isActive,
            col: WHITE,
        },
        {
            name: key.post,
            start: range.stop,
            stop: range.stop + INITIATIVE_LENGTH,
            on: entry.isActive,
            col: WHITE,
        },
    ];
}

function describeCombat(combat: CombatLike, activeIndex: number): ActiveDescriptor[] {
    const descriptors = combat.turns.map((turn) =>
        describeActor(turn.actor ?? null, describeOpts()),
    );

    return dedupeSegments(descriptors, activeIndex);
}

async function switchOffKnown(combat: CombatLike): Promise<void> {
    const names = lit.get(keyOf(combat));

    lit.delete(keyOf(combat));

    if (names) {
        await switchOff([...names]);
    }
}

export async function onCombatUpdate(
    combat: CombatLike,
    update?: { turn?: number | null },
): Promise<void> {
    if (!isWriter() || !isEncounterEnabled()) {
        return;
    }

    if (combat.turns.length === 0) {
        await switchOffKnown(combat);
        return;
    }

    if (!combat.active) {
        return;
    }

    const activeIndex = update?.turn ?? combat.turn ?? 0;
    const entries = describeCombat(combat, activeIndex);

    if (entries.length === 0) {
        return;
    }

    const gm = gmArea();
    const updates = entries.flatMap((entry) => updatesFor(entry, gm));

    remember(keyOf(combat), updates);
    await applySegments(updates);
}

/**
 * The updateCombat hook (fires on every client): light when the turn, round or active state changed.
 */
export async function onUpdateCombat(combat: CombatLike, changed: object): Promise<void> {
    if (!('turn' in changed || 'round' in changed || 'active' in changed)) {
        return;
    }

    await onCombatUpdate(combat, changed as { turn?: number | null });
}

export async function onCombatDelete(combat: CombatLike): Promise<void> {
    if (!isWriter() || !isEncounterEnabled()) {
        return;
    }

    await switchOffKnown(combat);
}

export async function onActorUpdate(actor: Actor, changes: unknown): Promise<void> {
    if (!isWriter() || !isEncounterEnabled() || !game.combat?.isActive) {
        return;
    }

    const hp = (changes as { system?: { attributes?: { hp?: unknown } } } | null)?.system
        ?.attributes?.hp;

    if (hp === undefined) {
        return;
    }

    const descriptor = describeActor(actor, describeOpts());

    // HP changes never write the GM segment: it only reflects whose turn it is.
    if (!descriptor || descriptor.isGmArea) {
        return;
    }

    const updates = updatesFor({ ...descriptor, isActive: false }, gmArea(), true);

    remember(keyOf(game.combat), updates);
    await applySegments(updates);
}

/**
 * Tells the active GM once when encounters are on but there is no WLED address to talk to.
 */
export function warnIfNoUri(): void {
    if (!isWriter() || !isEncounterEnabled() || hasUri()) {
        return;
    }

    ui.notifications?.warn(game.i18n?.localize(`${MODULE_ID}.warnings.noUri`) ?? '');
}
