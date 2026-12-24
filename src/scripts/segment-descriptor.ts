import { actorData, readModuleFlag } from './actor-data.js';
import { FLAGS } from './constants.js';
import { isPlayerOwned } from './ownership.js';
import { type SegmentKeys, segmentKeysFor } from './segment-key.js';
import logger from './logger.js';
import { isSummon, resolveSummoner } from './summons.js';

export interface LedRange {
    start: number;
    stop: number;
}

export interface SegmentDescriptor {
    /**
     * Null for GM-area descriptors (the writer uses the GM segment).
     */
    key: SegmentKeys | null;
    isGmArea: boolean;
    isCharacter: boolean;
    healthPercent: number;
    /**
     * Null for GM-area descriptors (the writer uses the GM settings range).
     */
    range: LedRange | null;
}

function toLedNumber(value: unknown): number | null {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? Math.trunc(value) : null;
    }

    if (typeof value === 'string' && value.trim() !== '') {
        // eslint-disable-next-line unicorn/prefer-number-coercion -- lenient parse: "10px" must still read as 10
        const parsed = Number.parseInt(value, 10);

        return Number.isNaN(parsed) ? null : parsed;
    }

    return null;
}

export function readLedRange(actor: Actor): LedRange | null {
    const start = toLedNumber(readModuleFlag(actor, FLAGS.START));
    const stop = toLedNumber(readModuleFlag(actor, FLAGS.STOP));

    return start === null || stop === null ? null : { start, stop };
}

function healthPercentOf(actor: Actor): number | null {
    const hp = actorData(actor).system?.attributes?.hp;

    if (!hp) {
        return null;
    }

    const percent = hp.max > 0 ? (hp.value / hp.max) * 100 : 0;

    return Number.isNaN(percent) ? null : percent;
}

export function describeActor(
    actor: Actor | null,
    opts: { ignoredNames?: readonly string[] },
): SegmentDescriptor | null {
    if (!actor) {
        return null;
    }

    const healthPercent = healthPercentOf(actor);

    if (healthPercent === null) {
        return null;
    }

    let segmentActor = actor;

    if (isSummon(actor)) {
        const summoner = resolveSummoner(actor);

        if (!summoner) {
            logger.debug(`Skipping summon "${actor.name}": no summoner found`);
            return null;
        }

        segmentActor = summoner;
    }

    const isCharacter = actorData(actor).type === 'character';
    const range = readLedRange(segmentActor);

    if (!range) {
        if (isPlayerOwned(segmentActor, opts.ignoredNames)) {
            logger.debug(`Skipping "${segmentActor.name}": player owned without an LED range`);
            return null;
        }

        return { key: null, isGmArea: true, isCharacter, healthPercent, range: null };
    }

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- runtime fallback kept; fvtt-types claims non-null
    const key = segmentKeysFor(segmentActor.name ?? '');

    if (!key) {
        logger.debug(`Skipping "${segmentActor.name}": name yields no segment key`);
        return null;
    }

    return { key, isGmArea: false, isCharacter, healthPercent, range };
}
