import logger from './logger.js';
import { PRE_SUFFIX } from './constants.js';
import { request } from './wled-client.js';
import type { SegmentUpdate, WledSegment, WledState } from './wled-types.js';

const DEFAULT_SEGMENT = { id: 0, start: 0, stop: 120 };
const BLANK: [number, number, number] = [0, 0, 0];

const FALLBACK_MAXSEG = 32;
let maxSegCache: number | undefined;

/**
 * Test hook: forget the cached device limits.
 */
export function resetDeviceCache(): void {
    // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- module-level state is intentional
    maxSegCache = undefined;
}

/**
 * maxseg is a hardware constant, so it is cached (unlike segment ids).
 */
async function readMaxSeg(): Promise<number> {
    if (maxSegCache !== undefined) return maxSegCache;

    const info = await request<{ leds?: { maxseg?: unknown } }>('info');
    const value = info?.leds?.maxseg;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
        return FALLBACK_MAXSEG;
    }
    // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- module-level state is intentional
    maxSegCache = value;
    return value;
}

let tail: Promise<unknown> = Promise.resolve();

/**
 * Runs device operations strictly one after another. A failing operation is
 * logged and does not block the ones behind it.
 */
export function enqueue<T>(op: () => Promise<T>): Promise<T | undefined> {
    // eslint-disable-next-line unicorn/prefer-await -- the chain must be built synchronously to keep queue order
    const run = tail.then(op).catch((error: unknown) => {
        logger.error('Queued WLED operation failed', error);
        return undefined;
    });
    // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- module-level state is intentional
    tail = run;
    return run;
}

/**
 * Fresh device state. Ids are valid only within the operation that read them.
 */
async function readSegments(): Promise<WledSegment[] | null> {
    const state = await request<WledState>('state');
    return state && Array.isArray(state.seg) ? state.seg : null;
}

function nextFreeId(taken: Set<number>): number {
    let id = 0;
    while (taken.has(id)) id++;
    taken.add(id);
    return id;
}

/**
 * Creates missing named segments (next free id), then updates every named
 * segment by the id resolved from a state fetched at the start of this call.
 */
export function applySegments(segments: SegmentUpdate[]): Promise<void> {
    return enqueue(async () => {
        if (segments.length === 0) return;

        const existing = await readSegments();
        if (!existing) return;

        const byName = new Map<string, number>();
        for (const seg of existing) {
            if (seg.n) byName.set(seg.n, seg.id);
        }
        const taken = new Set(existing.map((seg) => seg.id));

        // Last write wins when a name appears twice. Empty ranges (after the -pre clamp) are
        // never sent: WLED drops an empty create, which would shift the ids of later creates.
        const wanted = new Map<string, SegmentUpdate>();
        for (const update of segments) {
            if (update.stop <= clampStart(update)) {
                logger.debug(`Skipping empty segment "${update.name}"`);
                wanted.delete(update.name);
                continue;
            }
            wanted.set(update.name, update);
        }

        const creates: object[] = [];
        let maxSeg: number | undefined;
        if (wanted.size > 0 && !taken.has(DEFAULT_SEGMENT.id)) {
            taken.add(DEFAULT_SEGMENT.id);
            creates.push({ ...DEFAULT_SEGMENT });
        }

        for (const update of wanted.values()) {
            if (byName.has(update.name)) continue;

            maxSeg ??= await readMaxSeg();
            const id = nextFreeId(taken);
            if (id >= maxSeg) {
                logger.warn(
                    `No free WLED segment for "${update.name}" (maxseg ${String(maxSeg)}); skipped`,
                );
                // eslint-disable-next-line unicorn/no-loop-iterable-mutation -- deleting the current Map entry mid-iteration is safe
                wanted.delete(update.name);
                continue;
            }
            creates.push({
                id,
                start: clampStart(update),
                stop: update.stop,
                n: update.name,
                on: false,
                frz: false,
                col: [update.col, BLANK, BLANK],
            });
        }

        let current = existing;
        if (creates.length > 0) {
            // The response carries the full state; ids are resolved from it, not computed.
            const state = await request<WledState>('state', { seg: creates });
            if (!state || !Array.isArray(state.seg)) {
                logger.debug('WLED create failed; skipping update for this operation');
                return;
            }
            current = state.seg;
        }

        const ids = new Map<string, number>();
        for (const seg of current) {
            if (seg.n) ids.set(seg.n, seg.id);
        }

        const updates = [];
        for (const update of wanted.values()) {
            const id = ids.get(update.name);
            if (id === undefined) {
                logger.debug(`Segment "${update.name}" is not on the device; skipped`);
                continue;
            }
            updates.push({
                id,
                start: clampStart(update),
                stop: update.stop,
                on: update.on,
                col: [update.col, BLANK, BLANK],
            });
        }
        if (updates.length > 0) await request('state', { seg: updates });
    });
}

function clampStart(update: SegmentUpdate): number {
    return update.name.endsWith(PRE_SUFFIX) ? Math.max(0, update.start) : update.start;
}

/**
 * Turns the named segments off; names the device does not have are ignored.
 */
export function switchOff(names: string[]): Promise<void> {
    return enqueue(async () => {
        if (names.length === 0) return;

        const existing = await readSegments();
        if (!existing) return;

        const wanted = new Set(names);
        const seg = existing
            .filter((s) => s.n !== undefined && wanted.has(s.n))
            .map((s) => ({ id: s.id, on: false }));
        if (seg.length > 0) await request('state', { seg });
    });
}
