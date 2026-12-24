import { POST_SUFFIX, PRE_SUFFIX } from './constants.js';

export interface SegmentKeys {
    main: string;
    pre: string;
    post: string;
}

export function segmentKeysFor(name: string): SegmentKeys | null {
    const main = name
        .toLowerCase()
        .split(' ', 1)[0]
        // eslint-disable-next-line unicorn/prefer-string-replace-all -- replaceAll is not in the ES2020 lib
        .replace(/[^a-z1-9]/g, '');

    return main ? { main, pre: `${main}${PRE_SUFFIX}`, post: `${main}${POST_SUFFIX}` } : null;
}
