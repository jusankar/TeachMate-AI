import type { Meeting, Topic } from '../types/teachmate';

/**
 * Deterministic lightweight hash of a meeting and its ordered topics/content.
 * Used to detect when approved teaching material changed after a PPTX was generated.
 */
export function computeMeetingContentHash(meeting: Meeting, topics: Topic[]): string {
  const ordered = [...topics]
    .filter((t) => t.meetingId === meeting.id)
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((t) => ({
      id: t.id,
      orderIndex: t.orderIndex,
      title: t.title,
      durationMinutes: t.durationMinutes,
      topicType: t.topicType,
      sections: t.sections || null,
      practicalActivity: t.practicalActivity || null,
    }));

  const payload = JSON.stringify({
    title: meeting.title,
    objective: meeting.objective || '',
    durationMinutes: meeting.durationMinutes,
    recapFromPrevious: meeting.recapFromPrevious || '',
    topics: ordered,
  });

  // FNV-1a 32-bit hash in hex
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `h_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}
