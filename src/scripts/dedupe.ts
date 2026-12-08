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

    descriptors.forEach((descriptor, index) => {
        if (!descriptor) {
            return;
        }

        const candidate = { ...descriptor, isActive: index === activeIndex };
        const identity = identityOf(descriptor);
        const existing = unique.get(identity);

        if (!existing) {
            unique.set(identity, candidate);
        } else if (candidate.isCharacter && !existing.isActive) {
            unique.set(identity, candidate);
        } else {
            existing.isActive = existing.isActive || candidate.isActive;
        }
    });

    return [...unique.values()];
}
