// Клиентские сегменты: у каждого свой лендинг /l/{segment} и /en/l/{segment}.
export const SEGMENTS = ["couples", "parents", "birthday", "partners"] as const;
export type Segment = (typeof SEGMENTS)[number];

export function isSegment(value: string): value is Segment {
  return (SEGMENTS as readonly string[]).includes(value);
}
