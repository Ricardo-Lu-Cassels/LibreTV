export interface AdSkipRange {
  start: number;
  end: number;
}

export interface EpisodeAdSkip extends AdSkipRange {
  episodeKey: string;
  duration: number;
}

interface AdFragment {
  cc: number;
  start: number;
  duration: number;
  url: string;
}

interface AdFragmentCandidate {
  sha256: string;
  ranges: AdSkipRange[];
}

const PREFIX_BYTES = 64 * 1024;
// 如意样本中确认过的广告，按分组中各 TS 分片的前 64 KiB 识别。
const VERIFIED_AD = [
  { duration: 4, sha256: 'b3de715263e4dee2f64068fedcc535c605e4673eedf70f3519fbc8b67b2033eb' },
  { duration: 4, sha256: '4e13f32e49fd713d2a359d38efb8276f0ed4a1863ef0eb25c9b7483b92ffd10b' },
  { duration: 4, sha256: 'c922613f3d93919776fb4fb1938e9602bfaa2f9071dfc0c7bc43750fd1090505' },
  { duration: 4, sha256: '8e73b06586a52fd15c54aa8e9ce9cc48d02d3b2eb35906262049d4610cd6b277' },
  { duration: 3, sha256: '83e487a5e485b0190fe9c9566be96169bd6adfb704dbf4b93aa596a55b8a2992' },
];

export function repeatedAdFragmentCandidates(fragments: readonly AdFragment[]): Map<string, AdFragmentCandidate> {
  const repeated = new Map<string, AdSkipRange[]>();
  for (let start = 0; start < fragments.length;) {
    const first = fragments[start];
    let end = start + 1;
    while (end < fragments.length && fragments[end].cc === first.cc) end += 1;
    const group = fragments.slice(start, end);
    start = end;
    if (group.length !== VERIFIED_AD.length ||
        !group.every((fragment, i) => Math.abs(fragment.duration - VERIFIED_AD[i].duration) < 0.05)) continue;
    const signature = group.map((fragment) => fragment.url).join('\n');
    const ranges = repeated.get(signature) ?? [];
    const last = group[group.length - 1];
    ranges.push({ start: first.start, end: last.start + last.duration });
    repeated.set(signature, ranges);
  }

  const candidates = new Map<string, AdFragmentCandidate>();
  for (const [signature, ranges] of repeated) {
    if (ranges.length < 2) continue;
    signature.split('\n').forEach((url, i) => candidates.set(url, { sha256: VERIFIED_AD[i].sha256, ranges }));
  }
  return candidates;
}

export async function matchesAdFragment(payload: ArrayBuffer, sha256: string): Promise<boolean> {
  if (!globalThis.crypto?.subtle || payload.byteLength < PREFIX_BYTES) return false;
  const digest = await crypto.subtle.digest('SHA-256', payload.slice(0, PREFIX_BYTES));
  const received = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return received === sha256;
}

export function adSkipDestination(
  ranges: readonly AdSkipRange[],
  position: number,
  duration: number,
): number | undefined {
  if (!Number.isFinite(duration)) return undefined;
  let destination: number | undefined;
  for (const { start, end } of ranges) {
    // 留出帧时间误差，避免 seek 落在终点前一帧时反复跳转。
    if (start <= position && position < end - 0.05 && end < duration) {
      destination = Math.max(destination ?? 0, end);
    }
  }
  return destination;
}
