import { MODULE_ID } from './constants.js';

/** The slice of an Actor this module reads; keeps fvtt-types flag typing out of the logic. */
interface ActorData {
    name: string;
    type: string;
    system?: { attributes?: { hp?: { value: number; max: number } } };
    flags?: { dnd5e?: { summonedCopy?: boolean; summon?: { origin?: string } } };
    ownership?: Record<string, number>;
    getFlag(scope: string, key: string): unknown;
}

export function actorData(actor: Actor): ActorData {
    // Structural view over the document; fvtt-types does not model other packages' flags.
    return actor as unknown as ActorData;
}

export function readModuleFlag(actor: Actor, key: string): unknown {
    return actorData(actor).getFlag(MODULE_ID, key);
}
