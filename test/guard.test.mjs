import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import logger from '../dist/scripts/logger.js';
import { guard } from '../dist/scripts/guard.js';

const originalError = logger.error;
let errors;

beforeEach(() => {
    errors = [];
    logger.error = (...args) => {
        errors.push(args);
    };
});

afterEach(() => {
    logger.error = originalError;
});

test('passes arguments through and returns the handler value', async () => {
    const guarded = guard((a, b) => [a, b]);
    assert.deepEqual(await guarded(1, 2), [1, 2]);
    assert.equal(errors.length, 0);
});

test('awaits an async handler and returns its value', async () => {
    const guarded = guard(async () => 'done');
    assert.equal(await guarded(), 'done');
    assert.equal(errors.length, 0);
});

test('a throwing handler resolves undefined and logs once', async () => {
    const failure = new Error('boom');
    const guarded = guard(() => {
        throw failure;
    });
    assert.equal(await guarded(), undefined);
    assert.equal(errors.length, 1);
    assert.ok(errors[0].includes(failure));
});

test('a rejecting handler resolves undefined and logs once', async () => {
    const failure = new Error('rejected');
    const guarded = guard(() => Promise.reject(failure));
    assert.equal(await guarded(), undefined);
    assert.equal(errors.length, 1);
    assert.ok(errors[0].includes(failure));
});
