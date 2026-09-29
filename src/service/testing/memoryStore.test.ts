import { describe } from 'vitest';
import { aStore } from './memoryStore';
import { theStoreContract } from './storeContract';

describe('a store in memory', () => {
  theStoreContract(async (...reports) => aStore(...reports));
});
