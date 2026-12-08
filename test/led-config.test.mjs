import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { openLedConfig, validateLedInput } from '../dist/scripts/led-config.js';

const realGame = globalThis.game;
const realFoundry = globalThis.foundry;
const realDocument = globalThis.document;
let dialogArgs;
let dialogResult;
let groups;
let numberInputs;

class FakeDiv {
    constructor() {
        this.children = [];
    }
    append(...nodes) {
        this.children.push(...nodes);
    }
}

function actorWith(flags = {}) {
    const store = { ...flags };
    const calls = { set: [], unset: [] };
    return {
        name: 'Hero',
        flags: {},
        calls,
        getFlag: (scope, key) => (scope === 'foundry-wled' ? store[key] : undefined),
        setFlag: async (scope, key, value) => {
            calls.set.push([scope, key, value]);
        },
        unsetFlag: async (scope, key) => {
            calls.unset.push([scope, key]);
        },
    };
}

beforeEach(() => {
    dialogArgs = undefined;
    dialogResult = { startLed: 3, stopLed: 9 };
    groups = [];
    numberInputs = [];
    globalThis.document = { createElement: () => new FakeDiv() };
    globalThis.game = {
        i18n: { localize: (k) => k, format: (k, d) => `${k}|${d.name}` },
    };
    globalThis.ui = { notifications: { warn: () => {} } };
    globalThis.foundry = {
        applications: {
            api: {
                DialogV2: {
                    input: async (args) => {
                        dialogArgs = args;
                        return dialogResult;
                    },
                },
            },
            fields: {
                createNumberInput: (cfg) => {
                    numberInputs.push(cfg);
                    return { input: cfg };
                },
                createFormGroup: (cfg) => {
                    groups.push(cfg);
                    return { group: cfg };
                },
            },
        },
    };
});

afterEach(() => {
    globalThis.game = realGame;
    globalThis.foundry = realFoundry;
    globalThis.document = realDocument;
});

test('validateLedInput', () => {
    assert.deepEqual(validateLedInput('', ''), { kind: 'clear' });
    assert.deepEqual(validateLedInput('  ', ' '), { kind: 'clear' });
    assert.deepEqual(validateLedInput('3', '9'), { kind: 'save', start: 3, stop: 9 });
    assert.deepEqual(validateLedInput('0', '1'), { kind: 'save', start: 0, stop: 1 });
    for (const [a, b] of [
        ['9', '3'],
        ['-1', '4'],
        ['a', '4'],
        ['3', ''],
        ['', '3'],
        ['1.5', '4'],
        ['5', '5'],
        ['0', '0'],
    ]) {
        assert.deepEqual(validateLedInput(a, b), { kind: 'invalid' }, `${a},${b}`);
    }
});

test('the dialog is built with createFormGroup/createNumberInput and prefilled', async () => {
    await openLedConfig(actorWith({ startLed: '12', stopLed: 20 }));

    assert.equal(numberInputs.length, 2);
    assert.deepEqual(
        numberInputs.map((c) => [c.name, c.value, c.min, c.step]),
        [
            ['startLed', 12, 0, 1],
            ['stopLed', 20, 0, 1],
        ],
    );
    assert.equal(groups.length, 2);
    assert.equal(groups[1].hint, 'foundry-wled.ledConfig.hint');
    assert.equal(groups[1].localize, true);
    assert.equal(groups[0].localize, true);
    assert.equal(typeof dialogArgs.content, 'object');
    assert.equal(dialogArgs.content.children.length, 2);
});

test('unset flags prefill blank', async () => {
    await openLedConfig(actorWith());
    assert.deepEqual(
        numberInputs.map((c) => c.value),
        ['', ''],
    );
});

test('save writes numbers', async () => {
    const actor = actorWith();
    await openLedConfig(actor);
    assert.deepEqual(actor.calls.set, [
        ['foundry-wled', 'startLed', 3],
        ['foundry-wled', 'stopLed', 9],
    ]);
});

test('string form values are normalised and saved as numbers', async () => {
    dialogResult = { startLed: '4', stopLed: '8' };
    const actor = actorWith();
    await openLedConfig(actor);
    assert.deepEqual(
        actor.calls.set.map((c) => c[2]),
        [4, 8],
    );
});

test('blank (null / empty) clears both flags', async () => {
    for (const blank of [null, '', undefined]) {
        dialogResult = { startLed: blank, stopLed: blank };
        const actor = actorWith({ startLed: 1, stopLed: 2 });
        await openLedConfig(actor);
        assert.deepEqual(actor.calls.unset, [
            ['foundry-wled', 'startLed'],
            ['foundry-wled', 'stopLed'],
        ]);
        assert.equal(actor.calls.set.length, 0);
    }
});

test('invalid input warns and writes nothing', async () => {
    const warnings = [];
    globalThis.ui.notifications.warn = (m) => warnings.push(m);
    dialogResult = { startLed: 9, stopLed: 3 };
    const actor = actorWith();
    await openLedConfig(actor);
    assert.equal(actor.calls.set.length + actor.calls.unset.length, 0);
    assert.deepEqual(warnings, ['foundry-wled.ledConfig.invalid']);
});

test('dismissing the dialog writes nothing', async () => {
    dialogResult = null;
    const actor = actorWith();
    await openLedConfig(actor);
    assert.equal(actor.calls.set.length + actor.calls.unset.length, 0);
});

test('the dialog title is formatted with the actor name', async () => {
    await openLedConfig(actorWith());
    assert.equal(dialogArgs.window.title, 'foundry-wled.ledConfig.title|Hero');
});
