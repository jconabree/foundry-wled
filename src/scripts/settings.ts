import { MODULE_ID, SETTINGS } from './constants.js';

interface SettingsApi {
    register(namespace: string, key: string, data: object): void;
    get(namespace: string, key: string): unknown;
}

function api(): SettingsApi {
    // Structural view; fvtt-types only knows keys registered through its own registry.
    return game.settings as unknown as SettingsApi;
}

export interface RegisterOptions {
    onEnableChange?: (isEnabled: boolean) => void;
}

export function registerSettings({ onEnableChange }: RegisterOptions = {}): void {
    const { BooleanField, StringField, NumberField } = foundry.data.fields;
    const text = (key: string) => ({
        name: `${MODULE_ID}.settings.${key}.name`,
        hint: `${MODULE_ID}.settings.${key}.hint`,
    });

    api().register(MODULE_ID, SETTINGS.ENABLE, {
        ...text(SETTINGS.ENABLE),
        scope: 'world',
        config: true,
        type: new BooleanField({ initial: false }),
        default: false,
        onChange: (value: unknown) => onEnableChange?.(value === true),
    });

    api().register(MODULE_ID, SETTINGS.URI, {
        ...text(SETTINGS.URI),
        scope: 'world',
        config: true,
        type: new StringField({ initial: '', blank: true }),
        default: '',
    });

    api().register(MODULE_ID, SETTINGS.GM_START, {
        ...text(SETTINGS.GM_START),
        scope: 'world',
        config: true,
        type: new NumberField({ min: 0, max: 1000, step: 1, initial: 0, nullable: false }),
        default: 0,
    });

    api().register(MODULE_ID, SETTINGS.GM_END, {
        ...text(SETTINGS.GM_END),
        scope: 'world',
        config: true,
        type: new NumberField({ min: 0, max: 1000, step: 1, initial: 0, nullable: false }),
        default: 0,
    });

    api().register(MODULE_ID, SETTINGS.GM_INACTIVE, {
        ...text(SETTINGS.GM_INACTIVE),
        scope: 'world',
        config: true,
        type: new NumberField({ min: 0, max: 255, initial: 255, nullable: false }),
        default: 255,
    });

    api().register(MODULE_ID, SETTINGS.IGNORED_OWNERS, {
        ...text(SETTINGS.IGNORED_OWNERS),
        scope: 'world',
        config: true,
        type: new StringField({ initial: '', blank: true }),
        default: '',
    });
}

function read(key: string): unknown {
    return api().get(MODULE_ID, key);
}

function readNumber(key: string): number {
    const value = Number(read(key));

    return Number.isFinite(value) ? value : 0;
}

export function isEncounterEnabled(): boolean {
    return read(SETTINGS.ENABLE) === true;
}

export function hasUri(): boolean {
    const uri = read(SETTINGS.URI);

    return typeof uri === 'string' && uri.trim() !== '';
}

export function gmArea(): { start: number; stop: number; inactive: number } {
    return {
        start: readNumber(SETTINGS.GM_START),
        stop: readNumber(SETTINGS.GM_END),
        inactive: readNumber(SETTINGS.GM_INACTIVE),
    };
}

/**
 * Splits the comma-separated setting into trimmed, lowercased, non-empty names.
 */
export function parseIgnoredOwners(raw: unknown): string[] {
    return typeof raw === 'string'
        ? raw
              .split(',')
              .map((name) => name.trim().toLowerCase())
              .filter((name) => name !== '')
        : [];
}

/**
 * User names whose ownership does not make an actor player-owned. Read at call time.
 */
export function ignoredOwners(): string[] {
    return parseIgnoredOwners(read(SETTINGS.IGNORED_OWNERS));
}
