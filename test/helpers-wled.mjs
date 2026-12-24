// Shared fakes for WLED tests (not a test file: the runner glob is *.test.mjs).
export function installGlobals({ uri = 'http://wled.local', isGM = true, isActiveGM = true } = {}) {
    const warnings = [];
    const settings = { uri };
    globalThis.game = {
        user: { isGM, isActiveGM },
        settings: { get: (_ns, key) => settings[key] },
        i18n: { localize: (key) => key },
    };
    globalThis.ui = {
        notifications: {
            warn: (msg) => {
                warnings.push(msg);
            },
        },
    };
    return { warnings, settings };
}

/**
 * A fake WLED device with a mutable segment list; records every request.
 */
// eslint-disable-next-line unicorn/prefer-options-parameter -- positional segment list keeps call sites short
export function fakeDevice(initialSegs = [{ id: 0, start: 0, stop: 120 }], { maxseg } = {}) {
    const device = {
        segs: initialSegs.map((s) => ({ ...s })),
        requests: [],
        reset(segs = [{ id: 0, start: 0, stop: 120 }]) {
            device.segs = segs.map((s) => ({ ...s }));
        },
    };
    device.fetch = async (url, init = {}) => {
        const method = init.method ?? 'GET';
        if (url.endsWith('/info')) {
            device.requests.push({ url, method, body: undefined });
            const info = maxseg === undefined ? {} : { leds: { maxseg } };
            return { ok: true, status: 200, json: async () => info };
        }
        const body = init.body ? JSON.parse(init.body) : undefined;
        device.requests.push({ url, method, body });
        // Yield so overlapping operations can interleave if the code allows it.
        await Promise.resolve();
        if (method === 'POST') {
            const patches = body.seg ?? [];
            for (const patch of patches) {
                const idx = device.segs.findIndex((s) => s.id === patch.id);
                if (patch.stop === 0 && Object.keys(patch).length === 2) {
                    if (idx !== -1) device.segs.splice(idx, 1);
                } else if (idx !== -1) {
                    Object.assign(device.segs[idx], patch);
                } else if (patch.stop <= patch.start) {
                    // WLED silently drops creates of empty segments.
                } else {
                    device.segs.push({ ...patch });
                }
            }
        }
        return {
            ok: true,
            status: 200,
            json: async () => ({ seg: device.segs.map((s) => ({ ...s })) }),
        };
    };
    return device;
}

/**
 * A users collection: iterable like Foundry's, with get(id). Each user gets its id.
 */
export function fakeUsers(map = {}) {
    const users = Object.entries(map).map(([id, user]) => ({ id, ...user }));
    return {
        get: (id) => users.find((u) => u.id === id),
        [Symbol.iterator]: () => users[Symbol.iterator](),
    };
}

/**
 * Actor.testUserPermission stand-in: OWNER when the user (or default) is level 3 in `this.ownership`.
 */
export function ownerPermission(user, level) {
    // eslint-disable-next-line unicorn/no-this-outside-of-class -- assigned to fake actors as a method
    const o = this.ownership ?? {};
    return level === 'OWNER' && (o[user.id] === 3 || (o[user.id] === undefined && o.default === 3));
}
