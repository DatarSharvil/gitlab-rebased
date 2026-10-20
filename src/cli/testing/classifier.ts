import type { Classifier, RecordFacts, RecordKind, Verdict } from '../publishability/privacy';

export const classifying = (verdictOf: (kind: RecordKind, facts: RecordFacts) => Verdict): Classifier => ({
  classifyAll: async (kind, facts) => facts.map((one) => verdictOf(kind, one)),
});

export const EVERYTHING_PUBLIC = classifying(() => ({ isPrivate: false, reason: 'public in this test' }));

export const EVERYTHING_PRIVATE = classifying(() => ({ isPrivate: true, reason: 'private in this test' }));
