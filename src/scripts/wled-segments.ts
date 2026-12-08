import logger from './logger.js';
import { PRE_SUFFIX } from './constants.js';
import { request } from './wled-client.js';
import type { SegmentUpdate, WledSegment, WledState } from './wled-types.js';

const DEFAULT_SEGMENT = { id: 0, start: 0, stop: 120 };
const BLANK: [number, number, number] = [0, 0, 0];

const FALLBACK_MAXSEG = 32;
let maxSegCache: number | undefined;

/** Test hook: forget the cached device limits. */
export function resetDeviceCache(): void {
    maxSegCache = undefined;
}

/** maxseg is a hardware constant, so it is cached (unlike segment ids). */
async function readMaxSeg(): Promise<number> {
    if (maxSegCache !== undefined) return maxSegCache;

    const info = await request<{ leds?: { maxseg?: unknown } }>('info');
    const value = info?.leds?.maxseg;
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
        return FALLBACK_MAXSEG;
    }
    maxSegCache = value;
    return value;
}

let tail: Promise<unknown> = Promise.resolve();

/**
 * Runs device operations strictly one after another. A failing operation is
 * logged and does not block the ones behind it.
 */
export function enqueue<T>(op: () => Promise<T>): Promise<T | undefined> {
    const run = tail.then(op).catch((error: unknown) => {
        logger.error('Queued WLED operation failed', error);
        return undefined;
    });
    tail = run;
    return run;
}

/** Fresh device state. Ids are valid only within the operation that read them. */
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

        // Last write wins when a name appears twice.
        const wanted = new Map<string, SegmentUpdate>();
        for (const update of segments) wanted.set(update.name, update);

        const creates: object[] = [];
        let maxSeg: number | undefined;
        if (!taken.has(DEFAULT_SEGMENT.id)) {
            taken.add(DEFAULT_SEGMENT.id);
            creates.push({ ...DEFAULT_SEGMENT });
        }

        for (const update of wanted.values()) {
            if (byName.has(update.name)) continue;

            maxSeg ??= await readMaxSeg();
            const id = nextFreeId(taken);
            if (id >= maxSeg) {
                logger.warn(
                    `No free WLED segment for "${update.name}" (maxseg ${maxSeg}); skipped`,
                );
                wanted.delete(update.name);
                continue;
            }
            byName.set(update.name, id);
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

        if (creates.length > 0 && (await request('state', { seg: creates })) === null) {
            logger.debug('WLED create failed; skipping update for this operation');
            return;
        }
        if (wanted.size === 0) return;

        const updates = [...wanted.values()].map((update) => ({
            id: byName.get(update.name),
            start: clampStart(update),
            stop: update.stop,
            on: update.on,
            col: [update.col, BLANK, BLANK],
        }));
        await request('state', { seg: updates });
    });
}

function clampStart(update: SegmentUpdate): number {
    return update.name.endsWith(PRE_SUFFIX) ? Math.max(0, update.start) : update.start;
}

/** Turns the named segments off; names the device does not have are ignored. */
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
