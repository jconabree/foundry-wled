import { actorData, readModuleFlag } from './actor-data.js';
import { FLAGS } from './constants.js';
import logger from './logger.js';

/* global game -- Foundry runtime globals, declared so optional chaining on them is not flagged */

function originUuid(actor: Actor): string | undefined {
    return actorData(actor).flags?.dnd5e?.summon?.origin;
}

function parentActorId(actor: Actor): string | undefined {
    const id = readModuleFlag(actor, FLAGS.PARENT);

    return typeof id === 'string' && id ? id : undefined;
}

export function isSummon(actor: Actor): boolean {
    // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- an empty origin string must fall through to parentActorId
    return Boolean(originUuid(actor) || parentActorId(actor));
}

function actorFromUuid(uuid: string): Actor | null {
    try {
        return (fromUuidSync(uuid as never) as { actor?: Actor } | null)?.actor ?? null;
    } catch (error) {
        logger.debug(`Could not resolve summon origin ${uuid}`, error);
        return null;
    }
}

export function resolveSummoner(actor: Actor): Actor | null {
    const uuid = originUuid(actor);
    const fromOrigin = uuid ? actorFromUuid(uuid) : null;

    if (fromOrigin) {
        return fromOrigin;
    }

    const parentId = parentActorId(actor);

    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- fvtt-types document type from game.actors
    return (parentId ? game.actors?.get(parentId) : null) ?? null;
}
