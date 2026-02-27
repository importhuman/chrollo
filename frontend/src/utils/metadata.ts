import type { BookMetadata } from '../types'

export const FALLBACK_STATUSES = ['reading', 'to read', 'read', 'abandoned']
export const FALLBACK_GENRES = [
  'fiction',
  'non-fiction',
  'science fiction',
  'fantasy',
  'adventure',
  'mystery',
  'thriller',
  'romance',
  'historical',
  'biography',
  'self-help',
  'business',
  'philosophy',
  'poetry',
  'young adult',
  'children',
  'graphic novel',
  'essay',
  'memoir',
  'horror',
  'classic',
]

export const mergeOptions = (defaults: string[], custom: string[] | undefined) => {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of [...defaults, ...(custom ?? [])]) {
    const label = value.trim()
    if (!label) continue
    const normalized = label.toLowerCase()
    if (seen.has(normalized)) continue
    seen.add(normalized)
    result.push(label)
  }
  return result
}

export const normalizeEntries = (values: string[]) => {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    if (!trimmed) continue
    const normalized = trimmed.toLowerCase()
    if (seen.has(normalized)) continue
    seen.add(normalized)
    result.push(trimmed)
  }
  return result
}

export const resolveMetadata = (value?: BookMetadata | null): BookMetadata => ({
  reading_status: value?.reading_status ?? null,
  tags: Array.isArray(value?.tags) ? [...value.tags] : [],
  genres: Array.isArray(value?.genres) ? [...value.genres] : [],
})

export const normalizeMetadata = (value: BookMetadata): BookMetadata => ({
  reading_status: value.reading_status ?? null,
  tags: normalizeEntries(value.tags),
  genres: normalizeEntries(value.genres),
})

const sortValues = (values: string[]) => [...values].sort((a, b) => a.localeCompare(b))

const arraysEqual = (a: string[], b: string[]) => {
  const normalizedA = sortValues(normalizeEntries(a))
  const normalizedB = sortValues(normalizeEntries(b))
  if (normalizedA.length !== normalizedB.length) return false
  return normalizedA.every((value, index) => normalizedB[index] === value)
}

export const metadataEquals = (a: BookMetadata, b: BookMetadata) =>
  a.reading_status === b.reading_status &&
  arraysEqual(a.tags, b.tags) &&
  arraysEqual(a.genres, b.genres)
