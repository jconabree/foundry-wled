import type { SegmentDescriptor } from './segment-descriptor.js';
import { GM_SEGMENT } from './constants.js';

export type ActiveDescriptor = SegmentDescriptor & { isActive: boolean };

function identityOf(descriptor: SegmentDescriptor): string {
    return descriptor.isGmArea || !descriptor.key ? GM_SEGMENT : descriptor.key.main;
}

export function dedupeSegments(
    descriptors: readonly (SegmentDescriptor | null)[],
    activeIndex: number,
): ActiveDescriptor[] {
    const unique = new Map<string, ActiveDescriptor>();

    for (const [index, descriptor] of descriptors.entries()) {
        if (!descriptor) {
            continue;
        }

        const candidate = { ...descriptor, isActive: index === activeIndex };
        const identity = identityOf(descriptor);
        const existing = unique.get(identity);

        if (!existing || (candidate.isCharacter && !existing.isActive)) {
            unique.set(identity, candidate);
        } else {
            existing.isActive ||= candidate.isActive;
        }
    }

    // eslint-disable-next-line unicorn/prefer-iterator-to-array -- Iterator#toArray is not in the ES2020 lib
    return [...unique.values()];
}
