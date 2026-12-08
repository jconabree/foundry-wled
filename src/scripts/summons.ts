import { actorData, readModuleFlag } from './actor-data.js';
import { FLAGS } from './constants.js';

function originUuid(actor: Actor): string | undefined {
    return actorData(actor).flags?.dnd5e?.summon?.origin;
}

function parentActorId(actor: Actor): string | undefined {
    const id = readModuleFlag(actor, FLAGS.PARENT);

    return typeof id === 'string' && id ? id : undefined;
}

export function isSummon(actor: Actor): boolean {
    return Boolean(
        actorData(actor).flags?.dnd5e?.summonedCopy || originUuid(actor) || parentActorId(actor),
    );
}

export function resolveSummoner(actor: Actor): Actor | null {
    const uuid = originUuid(actor);
    const fromOrigin = uuid
        ? (fromUuidSync(uuid as never) as { actor?: Actor } | null)?.actor
        : null;

    if (fromOrigin) {
        return fromOrigin;
    }

    const parentId = parentActorId(actor);

    return (parentId ? game.actors?.get(parentId) : null) ?? null;
}
