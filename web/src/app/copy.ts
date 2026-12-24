import type { Need } from '../engine'
import type { I18n, TKey } from '../i18n'
import { isFeatured, isOwn } from './view'

/** Titles and story text for needs. The engine only has English stories, so Chinese text is looked up here by id. */
export function needTitle(i18n: I18n, need: Need): string {
  const { t, fmt } = i18n
  if (isFeatured(need.id)) return t(`story.${need.id}.title` as TKey)
  if (isOwn(need.id)) return t('own.title', { who: t(`own.who.${need.audience}` as TKey, { n: need.people }), city: fmt.town(need.place.city, need.place.country) })
  return t(`need.title.${need.slots[0].capability}` as TKey, { city: fmt.city(need.place.city, need.place.country) })
}

/** What was asked for, as one short list: "Asks for teaching, 12 laptops." */
export function needLine(i18n: I18n, need: Need): string {
  const { t, cap, fmt } = i18n
  if (isFeatured(need.id)) return t(`story.${need.id}.line` as TKey)
  if (!isOwn(need.id)) return needStory(i18n, need)
  const items = need.slots.map(slot => slot.quantity > 1 && slot.capability !== 'teaching' ? t('own.item', { n: slot.quantity, cap: cap(slot.capability) }) : cap(slot.capability))
  return t('own.line', { items: fmt.list(items) })
}

export function needStory(i18n: I18n, need: Need): string {
  if (isOwn(need.id)) return needLine(i18n, need)
  if (i18n.lang === 'en') return need.story
  const key = isFeatured(need.id) ? `storyText.${need.id}` : `storyText.cap.${need.slots[0].capability}`
  return i18n.t(key as TKey, { city: i18n.fmt.city(need.place.city, need.place.country) })
}
