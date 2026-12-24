export const MODULE_ID = 'foundry-wled';

export const FLAGS = {
    START: 'startLed',
    STOP: 'stopLed',
    PARENT: 'parentActorId',
} as const;

export const SETTINGS = {
    ENABLE: 'enable-encounter',
    URI: 'uri',
    GM_START: 'gm-start',
    GM_END: 'gm-end',
    GM_INACTIVE: 'gm-inactive',
    IGNORED_OWNERS: 'ignored-owners',
} as const;

export const REQUEST_TIMEOUT_MS = 5000;
export const WARN_THROTTLE_MS = 30_000;
export const GM_SEGMENT = 'dm';
export const PRE_SUFFIX = '-pre';
export const POST_SUFFIX = '-post';
export const INITIATIVE_LENGTH = 1;
