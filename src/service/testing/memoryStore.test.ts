import { describe, expect, it } from 'vitest';
import { aStore, EVERY_RUN } from './memoryStore';
import { theStoreContract } from './storeContract';

describe('a store in memory', () => {
  theStoreContract(async (...reports) => aStore(...reports));

  it('refuses any call once closed, as an ended pool does', async () => {
    const store = aStore();

    await store.close();

    await expect(store.runs(EVERY_RUN)).rejects.toThrow('runs once closed');
    await expect(store.close()).rejects.toThrow('close once closed');
  });
});
