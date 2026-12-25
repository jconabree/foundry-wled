/* global game -- Foundry runtime globals, declared so optional chaining on them is not flagged */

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
    const ignored = new Set(ignoredNames.map((name) => name.trim().toLowerCase()));
    // eslint-disable-next-line unicorn/prefer-spread -- Array.from tolerates a non-iterable collection; spread would throw
    const users = Array.from(game.users ?? []) as unknown as User[];

    return users.some((user) => {
        const name = user.name ?? '';

        return (
            !user.isGM &&
            !ignored.has(name.trim().toLowerCase()) &&
            !isDisplayAccount(user.id ?? '') &&
            actor.testUserPermission(user, 'OWNER')
        );
    });
}
