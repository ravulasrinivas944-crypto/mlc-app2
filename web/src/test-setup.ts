import 'fake-indexeddb/auto';

// Newer Node versions bring their own localStorage, which is empty without extra settings and hides the test browser's: use the browser's
const { jsdom } = globalThis as unknown as { jsdom?: { window: Window } };
if (jsdom && !globalThis.localStorage) Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: jsdom.window.localStorage });
