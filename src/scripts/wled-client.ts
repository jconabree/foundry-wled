import logger from './logger.js';
import { MODULE_ID, REQUEST_TIMEOUT_MS, SETTINGS, WARN_THROTTLE_MS } from './constants.js';

/* global game, ui -- Foundry runtime globals, declared so optional chaining on them is not flagged */

let lastWarnAt = -Infinity;

/**
 * Test hook: forget the last warning time.
 */
export function resetWarnThrottle(): void {
    // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- module-level state is intentional
    lastWarnAt = -Infinity;
}

function warnGm(): void {
    if (game.user?.isGM !== true) return;

    const now = Date.now();
    if (now - lastWarnAt < WARN_THROTTLE_MS) return;

    // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- module-level state is intentional
    lastWarnAt = now;
    ui.notifications?.warn(game.i18n?.localize(`${MODULE_ID}.warnings.unreachable`) ?? '');
}

function fail(reason: string, error?: unknown): null {
    logger.warn(`WLED request failed: ${reason}`, error);
    warnGm();
    return null;
}

/**
 * Calls the WLED JSON API. Never throws.
 * @param path `state` or `info`.
 * @param body When given, sent as a POST with `"v": true` so WLED returns the full state.
 * @returns The parsed response, or null when unconfigured, unreachable, slow, or invalid.
 */
export async function request<T>(path: 'state' | 'info', body?: object): Promise<T | null> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
        const settings = game.settings as unknown as {
            get(namespace: string, key: string): unknown;
        };
        const configured = settings.get(MODULE_ID, SETTINGS.URI);
        const uri = (typeof configured === 'string' ? configured : '').trim().replace(/\/+$/, '');
        if (!uri) return null;

        timer = setTimeout(() => {
            controller.abort();
        }, REQUEST_TIMEOUT_MS);
        const init: RequestInit = { signal: controller.signal };
        if (body) {
            init.method = 'POST';
            init.headers = { 'Content-Type': 'application/json' };
            init.body = JSON.stringify({ ...body, v: true });
        }

        const response = await fetch(`${uri}/json/${path}`, init);
        return response.ok
            ? ((await response.json()) as T)
            : fail(`HTTP ${String(response.status)}`);
    } catch (error) {
        return fail(controller.signal.aborted ? 'timeout' : 'error', error);
    } finally {
        if (timer !== undefined) clearTimeout(timer);
    }
}
