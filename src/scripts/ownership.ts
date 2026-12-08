const MCD_ID = 'monks-common-display';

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
    const ignored = ignoredNames.map((name) => name.trim().toLowerCase());
    const users = Array.from(game.users ?? []) as unknown as User[];

    return users.some((user) => {
        if (user.isGM || ignored.includes((user.name ?? '').trim().toLowerCase())) {
            return false;
        }

        return !isDisplayAccount(user.id ?? '') && actor.testUserPermission(user, 'OWNER');
    });
}
