import { describe, expect, it } from 'vitest';
import { formatProjectTitle } from '../server/utils/formatters.ts';

describe('formatters', () => {
  it('trims whitespace', () => {
    expect(formatProjectTitle(' hello ')).toBe('hello');
  });
});
