import logger from './logger.js';

/**
 * Wraps a hook or action handler so it never throws into Foundry.
 * @param fn The handler to protect (sync or async).
 * @returns A handler that resolves to the result, or logs the error and resolves undefined.
 */
export function guard<A extends unknown[], R>(
    fn: (...args: A) => R | Promise<R>,
): (...args: A) => Promise<R | undefined> {
    return async (...args: A) => {
        try {
            return await fn(...args);
        } catch (error) {
            logger.error(`Handler "${fn.name || 'anonymous'}" failed`, error);
            return undefined;
        }
    };
}
