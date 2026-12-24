/* eslint-disable no-console -- module logger: the sanctioned console sink (.claude/rules/code-quality.md) */
import { MODULE_ID } from './constants.js';

const PREFIX = `[${MODULE_ID}]`;

function write(sink: (...data: unknown[]) => void, data: unknown[]) {
    const [message, ...rest] = data;

    if (typeof message === 'string') {
        sink(`${PREFIX} ${message}`, ...rest);
        return;
    }

    sink(PREFIX, ...data);
}

const logger = {
    debug: (...data: unknown[]) => {
        write(console.debug, data);
    },
    info: (...data: unknown[]) => {
        write(console.info, data);
    },
    warn: (...data: unknown[]) => {
        write(console.warn, data);
    },
    error: (...data: unknown[]) => {
        write(console.error, data);
    },
};

export default logger;
