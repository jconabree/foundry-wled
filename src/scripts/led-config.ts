import { FLAGS, MODULE_ID } from './constants.js';
import { readLedRange } from './segment-descriptor.js';

/* global game, ui -- Foundry runtime globals, declared so optional chaining on them is not flagged */

export type LedInput =
    { kind: 'clear' } | { kind: 'save'; start: number; stop: number } | { kind: 'invalid' };

const WHOLE_NUMBER = /^\d+$/;

/**
 * Both blank clears; both whole numbers with stop >= start saves; anything else is invalid.
 */
export function validateLedInput(start: string, stop: string): LedInput {
    const a = start.trim();
    const b = stop.trim();

    if (a === '' && b === '') {
        return { kind: 'clear' };
    }

    if (!WHOLE_NUMBER.test(a) || !WHOLE_NUMBER.test(b)) {
        return { kind: 'invalid' };
    }

    const from = Number(a);
    const to = Number(b);

    return to > from ? { kind: 'save', start: from, stop: to } : { kind: 'invalid' };
}

interface FlagActor {
    setFlag(scope: string, key: string, value: unknown): Promise<unknown>;
    unsetFlag(scope: string, key: string): Promise<unknown>;
}

interface DialogApi {
    input(config: object): Promise<Record<string, unknown> | null>;
}

interface FieldsApi {
    createNumberInput(config: object): HTMLElement;
    createFormGroup(config: object): HTMLElement;
}

function localize(key: string): string {
    return game.i18n?.localize(`${MODULE_ID}.ledConfig.${key}`) ?? key;
}

/**
 * FormDataExtended may hand back numbers, null or "" for number inputs.
 */
function asText(value: unknown): string {
    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function buildContent(actor: Actor): HTMLDivElement {
    const fields = foundry.applications.fields as unknown as FieldsApi;
    const range = readLedRange(actor);
    const field = (name: string, value: number | undefined, label: string, hint?: string) =>
        fields.createFormGroup({
            label: `${MODULE_ID}.ledConfig.${label}`,
            localize: true,
            ...(hint && { hint: `${MODULE_ID}.ledConfig.${hint}` }),
            input: fields.createNumberInput({
                name,
                value: value ?? '',
                min: 0,
                step: 1,
            }),
        });

    const content = document.createElement('div');

    content.append(
        field(FLAGS.START, range?.start, 'start'),
        field(FLAGS.STOP, range?.stop, 'stop', 'hint'),
    );

    return content;
}

export async function openLedConfig(actor: Actor): Promise<void> {
    const dialog = foundry.applications.api.DialogV2 as unknown as DialogApi;
    const data = await dialog.input({
        window: {
            title:
                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- runtime fallback kept; fvtt-types claims non-null
                game.i18n?.format(`${MODULE_ID}.ledConfig.title`, { name: actor.name ?? '' }) ?? '',
        },
        content: buildContent(actor),
        ok: { label: localize('save') },
    });

    if (!data) {
        return;
    }

    const result = validateLedInput(asText(data[FLAGS.START]), asText(data[FLAGS.STOP]));
    if (result.kind === 'invalid') {
        ui.notifications?.warn(localize('invalid'));
        return;
    }

    const target = actor as unknown as FlagActor;

    if (result.kind === 'clear') {
        await target.unsetFlag(MODULE_ID, FLAGS.START);
        await target.unsetFlag(MODULE_ID, FLAGS.STOP);
        return;
    }

    await target.setFlag(MODULE_ID, FLAGS.START, result.start);
    await target.setFlag(MODULE_ID, FLAGS.STOP, result.stop);
}
