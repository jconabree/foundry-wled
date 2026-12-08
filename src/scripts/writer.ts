/**
 * Only the active GM's client talks to the device, so several connected
 * browsers never send duplicate requests.
 */
export function isWriter(): boolean {
    return game.user?.isActiveGM === true;
}
