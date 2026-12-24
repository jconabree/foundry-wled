import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerSettings, parseIgnoredOwners, ignoredOwners } from '../dist/scripts/settings.js';

const realGame = globalThis.game;
const realFoundry = globalThis.foundry;
let registered;

class FakeField {
    constructor(options = {}) {
        this.options = options;
        this.kind = this.constructor.name;
    }
}
class BooleanField extends FakeField {}
class StringField extends FakeField {}
class NumberField extends FakeField {}

beforeEach(() => {
    registered = {};
    globalThis.foundry = { data: { fields: { BooleanField, StringField, NumberField } } };
    globalThis.game = {
        settings: { register: (ns, key, data) => (registered[key] = { ns, data }) },
    };
});

afterEach(() => {
    globalThis.game = realGame;
    globalThis.foundry = realFoundry;
});

test('registers exactly the five existing keys plus ignored-owners in the module namespace', () => {
    registerSettings();
    assert.deepEqual(
        Object.keys(registered).toSorted((a, b) => a.localeCompare(b)),
        ['enable-encounter', 'gm-end', 'gm-inactive', 'gm-start', 'ignored-owners', 'uri'],
    );
    for (const entry of Object.values(registered)) assert.equal(entry.ns, 'foundry-wled');
});

test('uses DataField types and explicit defaults equal to the legacy ones', () => {
    registerSettings();
    const { 'enable-encounter': enable, uri, 'gm-start': start, 'gm-end': end } = registered;
    const inactive = registered['gm-inactive'];

    assert.equal(enable.data.type.kind, 'BooleanField');
    assert.equal(enable.data.default, false);
    assert.equal(uri.data.type.kind, 'StringField');
    assert.equal(uri.data.default, '');
    assert.equal(start.data.type.kind, 'NumberField');
    assert.equal(start.data.default, 0);
    assert.equal(end.data.type.kind, 'NumberField');
    assert.equal(end.data.default, 0);
    assert.equal(inactive.data.type.kind, 'NumberField');
    assert.equal(inactive.data.default, 255);
    assert.equal(inactive.data.type.options.max, 255);
    assert.equal(start.data.type.options.max, 1000);
});

test('names and hints are i18n keys; all are world scoped and configurable', () => {
    registerSettings();
    for (const [key, { data }] of Object.entries(registered)) {
        assert.equal(data.name, `foundry-wled.settings.${key}.name`);
        assert.equal(data.hint, `foundry-wled.settings.${key}.hint`);
        assert.equal(data.scope, 'world');
        assert.equal(data.config, true);
    }
});

test('the enable setting reports changes to the callback', () => {
    const seen = [];
    registerSettings({
        onEnableChange: (value) => {
            seen.push(value);
        },
    });
    registered['enable-encounter'].data.onChange(true);
    assert.deepEqual(seen, [true]);
});

test('ignored-owners is a world StringField defaulting to empty', () => {
    registerSettings();
    const { data } = registered['ignored-owners'];
    assert.equal(data.scope, 'world');
    assert.equal(data.config, true);
    assert.equal(data.default, '');
    assert.equal(data.type.kind, 'StringField');
    assert.equal(data.name, 'foundry-wled.settings.ignored-owners.name');
    assert.equal(data.hint, 'foundry-wled.settings.ignored-owners.hint');
});

test('parseIgnoredOwners splits, trims, lowercases and drops empties', () => {
    assert.deepEqual(parseIgnoredOwners(' Table, Screen ,, TV '), ['table', 'screen', 'tv']);
    assert.deepEqual(parseIgnoredOwners(''), []);
    assert.deepEqual(parseIgnoredOwners(), []);
    assert.deepEqual(parseIgnoredOwners(5), []);
});

test('ignoredOwners reads the setting at call time', () => {
    let value = 'A';
    globalThis.game = { settings: { get: () => value } };
    assert.deepEqual(ignoredOwners(), ['a']);
    value = 'B, C';
    assert.deepEqual(ignoredOwners(), ['b', 'c']);
});
