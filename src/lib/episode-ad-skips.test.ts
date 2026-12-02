import { describe, expect, it } from 'vitest';
import { adSkipDestination, repeatedAdFragmentCandidates } from './episode-ad-skips';

describe('adSkipDestination', () => {
  const ranges = [{ start: 12, end: 24 }, { start: 18, end: 28 }];

  it('seeks to the end of a matching range, including overlapping marks', () => {
    expect(adSkipDestination(ranges, 12, 60)).toBe(24);
    expect(adSkipDestination(ranges, 20, 60)).toBe(28);
  });

  it('preserves playback outside marks and avoids seeking again at the end', () => {
    expect(adSkipDestination(ranges, 11.9, 60)).toBeUndefined();
    expect(adSkipDestination(ranges, 27.98, 60)).toBeUndefined();
    expect(adSkipDestination(ranges, 45, 60)).toBeUndefined();
  });

  it('ignores ranges beyond the available playback timeline', () => {
    expect(adSkipDestination(ranges, 16, 20)).toBeUndefined();
    expect(adSkipDestination(ranges, 16, Infinity)).toBeUndefined();
  });
});

describe('repeatedAdFragmentCandidates', () => {
  const clip = (cc: number, start: number, prefix: string) => [4, 4, 4, 4, 3].map((duration, i) => ({
    cc, start: start + i * 4, duration, url: `https://example.com/${prefix}-${i}.ts`,
  }));

  it('finds the two occurrences of a repeated clip and keeps their original timeline positions', () => {
    const first = clip(1, 441.72, 'candidate');
    const repeated = clip(3, 2920.84, 'candidate');
    const candidates = repeatedAdFragmentCandidates([...first, ...clip(2, 700, 'program'), ...repeated]);
    expect(candidates.size).toBe(5);
    expect(candidates.get(first[0].url)?.ranges).toEqual([
      { start: 441.72, end: 460.72 },
      { start: 2920.84, end: 2939.84 },
    ]);
  });

  it('leaves groups with different segment URLs or timings as ordinary playback', () => {
    const first = clip(1, 10, 'candidate');
    expect(repeatedAdFragmentCandidates([...first, ...clip(2, 60, 'unrelated')]).size).toBe(0);
    const longer = clip(2, 60, 'candidate');
    longer[0].duration = 4.25;
    expect(repeatedAdFragmentCandidates([...first, ...longer]).size).toBe(0);
  });
});
