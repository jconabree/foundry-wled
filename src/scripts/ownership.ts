import { actorData } from './actor-data.js';

const MCD_ID = 'monks-common-display';
const OWNER_LEVEL = 3;

interface DisplayEntry {
    display?: boolean;
}

export function isDisplayAccount(userId: string): boolean {
    if (!game.modules?.get(MCD_ID)?.active) {
        return false;
    }

    try {
        const playerdata = game.settings?.get(MCD_ID as never, 'playerdata' as never) as unknown as
            Record<string, DisplayEntry> | undefined;

        return playerdata?.[userId]?.display === true;
    } catch {
        return false;
    }
}

export function isPlayerOwned(actor: Actor, ignoredNames: readonly string[] = []): boolean {
    const ownership = actorData(actor).ownership ?? {};

    return Object.entries(ownership).some(([userId, level]) => {
        if (level !== OWNER_LEVEL) {
            return false;
        }

        const user = game.users?.get(userId);

        return (
            Boolean(user) &&
            !user?.isGM &&
            !ignoredNames.includes(user?.name ?? '') &&
            !isDisplayAccount(userId)
        );
    });
}
