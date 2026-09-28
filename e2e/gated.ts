export const GATED_PORT = 4324;

export const GATE_PASSWORD = 'a-password-the-smoke-run-unlocks-with';

export const gatedUrl = (): string => `http://localhost:${GATED_PORT}`;
