import { POST_SUFFIX, PRE_SUFFIX } from './constants.js';

export interface SegmentKeys {
    main: string;
    pre: string;
    post: string;
}

export function segmentKeysFor(name: string): SegmentKeys | null {
    const main = name
        .toLowerCase()
        .split(' ')[0]
        .replace(/[^a-z1-9]/g, '');

    if (!main) {
        return null;
    }

    return { main, pre: `${main}${PRE_SUFFIX}`, post: `${main}${POST_SUFFIX}` };
}
