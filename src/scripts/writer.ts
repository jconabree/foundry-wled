/* global game -- Foundry runtime globals, declared so optional chaining on them is not flagged */

/**
 * Only the active GM's client talks to the device, so several connected
 * browsers never send duplicate requests.
 */
export function isWriter(): boolean {
    return game.user?.isActiveGM === true;
}
