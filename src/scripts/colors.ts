export type Rgb = [number, number, number];

export function healthColor(percent: number): Rgb {
    const clamped = Math.min(100, Math.max(0, percent));

    return [Math.round(255 - clamped * 2.55), Math.round(clamped * 2.55), 5];
}

export function gmColor(isActive: boolean, inactiveStrength: number): Rgb {
    return isActive ? [255, 255, 255] : [inactiveStrength, inactiveStrength, inactiveStrength];
}
