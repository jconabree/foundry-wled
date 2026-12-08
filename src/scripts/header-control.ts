import { MODULE_ID } from './constants.js';
import { guard } from './guard.js';
import { openLedConfig } from './led-config.js';

const ACTION = `${MODULE_ID}-config`;

export interface HeaderControl {
    action: string;
    label?: string;
    icon?: string;
    ownership?: string;
    onClick?: () => unknown;
}

interface AppLike {
    document?: unknown;
}

/** Adds the LED-range entry to the header menu of an owned character sheet (decided at hook time). */
export function addLedConfigControl(app: object, controls: HeaderControl[]): void {
    if (!(app instanceof foundry.applications.sheets.ActorSheetV2)) {
        return;
    }

    const actor = (app as AppLike).document;

    if (!(actor instanceof Actor) || actor.type !== 'character') {
        return;
    }

    if ((actor as unknown as { isOwner?: boolean }).isOwner !== true) {
        return;
    }

    if (controls.some((control) => control.action === ACTION)) {
        return;
    }

    const open = guard(openLedConfig);

    controls.push({
        action: ACTION,
        label: `${MODULE_ID}.ledConfig.menu`,
        icon: 'fa-solid fa-lightbulb',
        ownership: 'OWNER',
        onClick: () => open(actor as Actor),
    });
}
