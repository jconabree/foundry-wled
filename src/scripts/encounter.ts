import { GM_SEGMENT, INITIATIVE_LENGTH, MODULE_ID } from './constants.js';
import { gmColor, healthColor } from './colors.js';
import { type ActiveDescriptor, dedupeSegments } from './dedupe.js';
import { describeActor } from './segment-descriptor.js';
import { gmArea, hasUri, ignoredOwners, isEncounterEnabled } from './settings.js';
import { applySegments, switchOff } from './wled-segments.js';
import type { Rgb, SegmentUpdate } from './wled-types.js';
import { isWriter } from './writer.js';

// GM + Monk's Common Display are excluded by ownership.ts; the ignored-owners setting is read per call.
const describeOpts = () => ({ ignoredNames: ignoredOwners() });
const WHITE: Rgb = [255, 255, 255];

/** Names of segments this client lit, so a combat with no turns can still switch them off. */
const lit = new Set<string>();

/** Test hook: forget which segments were lit. */
export function resetEncounterState(): void {
    lit.clear();
}

interface CombatLike {
    active?: boolean;
    turn?: number | null;
    turns: readonly { actor?: Actor | null }[];
}

function namesOf(entry: ActiveDescriptor): string[] {
    if (entry.isGmArea || !entry.key) {
        return [GM_SEGMENT];
    }

    return [entry.key.main, entry.key.pre, entry.key.post];
}

function updatesFor(
    entry: ActiveDescriptor,
    gm: ReturnType<typeof gmArea>,
    mainOnly = false,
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

    if (mainOnly) {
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

async function switchOffKnown(entries: ActiveDescriptor[]): Promise<void> {
    const names = new Set(lit);

    for (const entry of entries) {
        namesOf(entry).forEach((name) => names.add(name));
    }

    lit.clear();
    await switchOff([...names]);
}

export async function onCombatUpdate(
    combat: CombatLike,
    update?: { turn?: number | null },
): Promise<void> {
    if (!isWriter() || !isEncounterEnabled()) {
        return;
    }

    if (combat.turns.length === 0) {
        await switchOffKnown([]);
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

    updates.forEach(({ name }) => lit.add(name));
    await applySegments(updates);
}

/** The updateCombat hook (fires on every client): light when the turn, round or active state changed. */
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

    await switchOffKnown(describeCombat(combat, -1));
}

export async function onActorUpdate(actor: Actor, changes: unknown): Promise<void> {
    if (!isWriter() || !isEncounterEnabled()) {
        return;
    }

    if (!game.combat?.isActive) {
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

    updates.forEach(({ name }) => lit.add(name));
    await applySegments(updates);
}

/** Tells the active GM once when encounters are on but there is no WLED address to talk to. */
export function warnIfNoUri(): void {
    if (!isWriter() || !isEncounterEnabled() || hasUri()) {
        return;
    }

    ui.notifications?.warn(game.i18n?.localize(`${MODULE_ID}.warnings.noUri`) ?? '');
}
