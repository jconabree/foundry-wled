/**
 * A segment as reported by WLED's /json/state.
 */
export interface WledSegment {
    id: number;
    start?: number;
    stop?: number;
    n?: string;
    on?: boolean;
    col?: number[][];
}

export interface WledState {
    seg?: WledSegment[];
}

export type Rgb = [number, number, number];

/**
 * Desired state for one named segment.
 */
export interface SegmentUpdate {
    name: string;
    start: number;
    stop: number;
    on: boolean;
    col: Rgb;
}
