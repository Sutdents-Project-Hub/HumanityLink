import type { Need } from '../engine'
import type { I18n, TKey } from '../i18n'
import { isFeatured } from './view'

/** Titles and story text for needs. The engine only has English stories, so Chinese text is looked up here by id. */
export function needTitle(i18n: I18n, need: Need): string {
  const { t, fmt, cap } = i18n
  if (isFeatured(need.id)) return t(`story.${need.id}.title` as TKey)
  return t('need.title.other', { city: fmt.city(need.place.city, need.place.country), cap: cap(need.slots[0].capability) })
}

export function needLine(i18n: I18n, need: Need): string {
  const { t, fmt, cap } = i18n
  if (isFeatured(need.id)) return t(`story.${need.id}.line` as TKey)
  return t('need.story.other', { city: fmt.city(need.place.city, need.place.country), cap: cap(need.slots[0].capability) })
}

export function needStory(i18n: I18n, need: Need): string {
  if (i18n.lang === 'en') return need.story
  const key = isFeatured(need.id) ? `storyText.${need.id}` : `storyText.cap.${need.slots[0].capability}`
  return i18n.t(key as TKey, { city: i18n.fmt.city(need.place.city, need.place.country) })
}
