import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { addLedConfigControl } from '../dist/scripts/header-control.js';

const realActor = globalThis.Actor;

class FakeActor {
    constructor(type, isOwner) {
        this.type = type;
        this.isOwner = isOwner;
        this.name = 'A';
    }
}

beforeEach(() => {
    globalThis.Actor = FakeActor;
});
afterEach(() => {
    globalThis.Actor = realActor;
});

const run = (document) => {
    const controls = [{ action: 'other' }];
    addLedConfigControl({ document }, controls);
    return controls;
};

test('adds a control for an owned character', () => {
    const controls = run(new FakeActor('character', true));
    assert.equal(controls.length, 2);
    const added = controls[1];
    assert.equal(added.action, 'foundry-wled-config');
    assert.equal(added.label, 'foundry-wled.ledConfig.title');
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

test('not added twice', () => {
    const doc = new FakeActor('character', true);
    const controls = [];
    addLedConfigControl({ document: doc }, controls);
    addLedConfigControl({ document: doc }, controls);
    assert.equal(controls.length, 1);
});
