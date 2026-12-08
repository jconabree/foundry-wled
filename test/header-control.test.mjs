import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { addLedConfigControl } from '../dist/scripts/header-control.js';

const realActor = globalThis.Actor;
const realFoundry = globalThis.foundry;

class FakeSheet {
    constructor(document) {
        this.document = document;
    }
}

class FakeActor {
    constructor(type, isOwner) {
        this.type = type;
        this.isOwner = isOwner;
        this.name = 'A';
    }
}

beforeEach(() => {
    globalThis.Actor = FakeActor;
    globalThis.foundry = { applications: { sheets: { ActorSheetV2: FakeSheet } } };
});
afterEach(() => {
    globalThis.Actor = realActor;
    globalThis.foundry = realFoundry;
});

const run = (document) => {
    const controls = [{ action: 'other' }];
    addLedConfigControl(new FakeSheet(document), controls);
    return controls;
};

test('adds a control for an owned character', () => {
    const controls = run(new FakeActor('character', true));
    assert.equal(controls.length, 2);
    const added = controls[1];
    assert.equal(added.action, 'foundry-wled-config');
    assert.equal(added.label, 'foundry-wled.ledConfig.menu');
    assert.equal(added.icon, 'fa-solid fa-lightbulb');
    assert.equal(added.ownership, 'OWNER');
    assert.equal(typeof added.onClick, 'function');
});

test('not added for NPCs, non-owners or non-actor apps', () => {
    assert.equal(run(new FakeActor('npc', true)).length, 1);
    assert.equal(run(new FakeActor('character', false)).length, 1);
    assert.equal(run({ type: 'character', isOwner: true }).length, 1);
    assert.equal(run(undefined).length, 1);
});

test('not added for other apps whose document is an owned character', () => {
    const controls = [];
    addLedConfigControl({ document: new FakeActor('character', true) }, controls);
    assert.equal(controls.length, 0);
});

test('not added twice', () => {
    const doc = new FakeActor('character', true);
    const controls = [];
    addLedConfigControl(new FakeSheet(doc), controls);
    addLedConfigControl(new FakeSheet(doc), controls);
    assert.equal(controls.length, 1);
});

test('onClick opens the dialog for the sheet actor and never rejects', async () => {
    const titles = [];
    let boom = false;
    const realGame = globalThis.game;
    const realFoundry = globalThis.foundry;
    globalThis.game = { i18n: { localize: (k) => k, format: (k, d) => `${d.name} ${k}` } };
    globalThis.foundry = {
        applications: {
            sheets: { ActorSheetV2: FakeSheet },
            api: {
                DialogV2: {
                    input: async (cfg) => {
                        titles.push(cfg.window.title);
                        if (boom) throw new Error('dialog failed');
                        return null;
                    },
                },
            },
            fields: { createNumberInput: () => ({}), createFormGroup: () => ({}) },
        },
    };
    globalThis.document = { createElement: () => ({ append() {} }) };
    try {
        const doc = new FakeActor('character', true);
        doc.name = 'Hero';
        doc.getFlag = () => undefined;
        const control = run(doc)[1];
        await control.onClick();
        assert.equal(titles.length, 1);
        assert.ok(titles[0].startsWith('Hero'));
        boom = true;
        await assert.doesNotReject(async () => control.onClick());
        assert.equal(titles.length, 2);
    } finally {
        globalThis.game = realGame;
        globalThis.foundry = realFoundry;
        delete globalThis.document;
    }
});
