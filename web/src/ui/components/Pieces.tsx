import { Ban, Check, CircleDashed, Send, Sparkles, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Need, Plan, Run } from '../../engine'
import { gapOfSlot } from '../../app/gaps'
import { Link } from '../../app/router'
import { renderLine } from '../../app/render'
import { offerById, pieceKey, whyLine, type Town, type ViewSlot } from '../../app/view'
import { useI18n, type I18n, type TKey } from '../../i18n'
import { SceneTile } from '../art/extras'
import { GapPicture } from '../art/gaps'
import { Chip } from './Blocks'
import { Flag } from './Flag'
import { Sheet } from './Sheet'

type Tone = 'plain' | 'sea' | 'coral' | 'sun' | 'leaf' | 'ink'

/** What a piece says about itself in words, so state never depends on colour. */
export function pieceStatus(slot: ViewSlot, asked: boolean, delivered: boolean): { label: TKey; tone: Tone; icon: ReactNode } {
  switch (slot.state) {
    case 'filled': return { label: delivered ? 'state.delivered' : 'state.filled', tone: 'leaf', icon: <Check aria-hidden="true" /> }
    case 'proposed': return asked ? { label: 'state.asked', tone: 'sea', icon: <Send aria-hidden="true" /> } : { label: 'state.proposed', tone: 'sea', icon: <CircleDashed aria-hidden="true" /> }
    case 'hidden': return { label: 'state.hidden', tone: 'sun', icon: <Sparkles aria-hidden="true" /> }
    case 'lost': return { label: 'state.lost', tone: 'coral', icon: <TriangleAlert aria-hidden="true" /> }
    case 'unneeded': return { label: 'state.unneeded', tone: 'plain', icon: <Ban aria-hidden="true" /> }
    case 'unseen': return { label: 'state.unseen', tone: 'plain', icon: <CircleDashed aria-hidden="true" /> }
    case 'returning': return { label: 'state.returning', tone: 'coral', icon: <TriangleAlert aria-hidden="true" /> }
    case 'dropping': return { label: 'state.dropping', tone: 'coral', icon: <TriangleAlert aria-hidden="true" /> }
    default: return { label: 'state.empty', tone: 'coral', icon: <CircleDashed aria-hidden="true" /> }
  }
}

/** A town with its country's flag. The flag's text alternative names the country. */
export function TownName({ place }: { place: Town }) {
  const { fmt } = useI18n()
  return <span className="town"><Flag country={place.country} /> {fmt.city(place.city, place.country)}</span>
}

/** "Laptops ×24", but "Teaching for 100": a class is counted in learners, and "×100" reads like a hundred classes. */
export const quantityText = ({ capTitle, fmt, t }: Pick<I18n, 'capTitle' | 'fmt' | 't'>, capability: string, quantity: number) =>
  quantity <= 1 ? capTitle(capability) : capability === 'teaching' ? t('cap.teaching.for', { n: fmt.n(quantity) }) : `${capTitle(capability)} ×${fmt.n(quantity)}`

interface ListProps { slots: ViewSlot[]; run: Run; need: Need; askedOrgs: ReadonlySet<string>; delivered: ReadonlySet<string>; onSelect: (id: string) => void }

/** The picture in words: what was asked for, then what the helpers found and why each piece is there. */
export function PiecesList({ slots, ...rest }: ListProps) {
  const { t, fmt } = useI18n()
  const groups = [
    { id: 'asked', title: t('piece.askedTag'), slots: slots.filter(slot => !slot.found) },
    { id: 'found', title: t('piece.hiddenTag'), slots: slots.filter(slot => slot.found) },
  ].filter(group => group.slots.length)
  return (
    <div className="piece-groups">
      {groups.map(group => (
        <section key={group.id} data-group={group.id} aria-labelledby={`pieces-${group.id}`}>
          <h3 id={`pieces-${group.id}`}>{group.title} <span className="count">{fmt.n(group.slots.length)}</span></h3>
          <ul className="pieces">{group.slots.map(slot => <PieceRow key={slot.id} slot={slot} {...rest} />)}</ul>
        </section>
      ))}
    </div>
  )
}

function PieceRow({ slot, run, need, askedOrgs, delivered, onSelect }: Omit<ListProps, 'slots'> & { slot: ViewSlot }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const status = pieceStatus(slot, slot.partners.some(org => askedOrgs.has(org)), delivered.has(slot.id))
  const towns = [...new Set((slot.places ?? []).map(place => fmt.town(place.city, place.country)))]
  return (
    <li>
      <button type="button" className="piece-row" data-state={slot.state} onClick={() => onSelect(slot.id)}>
        <SceneTile capability={slot.capability} volts={slot.volts} found={slot.found} className="piece-thumb" />
        <span className="piece-text">
          <strong>{quantityText(i18n, slot.capability, slot.slot.quantity)}</strong>
          {slot.found && <span className="piece-why">{renderLine(i18n, whyLine(slot.slot, need, run))}</span>}
          {towns.length > 0 && <span className="piece-sub">{t('piece.from', { place: towns.join(' + ') })}</span>}
          <Chip tone={status.tone} icon={status.icon}>{t(status.label)}</Chip>
        </span>
      </button>
    </li>
  )
}

export function PieceSheet({ run, plan, need, slot, askedOrgs, delivered, onClose }: {
  run: Run; plan: Plan; need: Need; slot: ViewSlot | undefined; askedOrgs: ReadonlySet<string>; delivered: ReadonlySet<string>; onClose: () => void
}) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const offers = offerById(run)
  const pieces = slot ? plan.pieces.filter(piece => piece.slotId === slot.id) : []
  const status = slot ? pieceStatus(slot, slot.partners.some(org => askedOrgs.has(org)), delivered.has(slot.id)) : undefined
  const missing = slot && (slot.state === 'lost' || slot.state === 'empty' || slot.state === 'hidden') && plan.missing.some(item => item.id === slot.id)
  const gap = slot?.found ? gapOfSlot(slot.slot, run, need) : undefined
  return (
    <Sheet open={!!slot} onClose={onClose} title={slot ? quantityText(i18n, slot.capability, slot.slot.quantity) : ''} wide>
      {slot && status && (
        <div className="piece-sheet">
          <SceneTile capability={slot.capability} volts={slot.volts} found={slot.found} className="piece-big" />
          <div className="piece-detail">
            <Chip tone={status.tone} icon={status.icon}>{t(status.label)}</Chip>
            {gap && (
              <div className="piece-because">
                <GapPicture kind={gap.kind} detail={gap.detail} />
                <div><h3>{t('piece.why')}</h3><p>{renderLine(i18n, whyLine(slot.slot, need, run))}</p></div>
              </div>
            )}
            {pieces.length > 0 && slot.state !== 'unneeded' && (
              <ul className="piece-partners">
                {pieces.map(piece => {
                  const offer = offers.get(piece.offerId)
                  if (!offer) return null
                  return (
                    <li key={pieceKey(piece)}>
                      <strong>{fmt.org(offer.org)}</strong>
                      <TownName place={offer.from} />
                      <span className="muted">{t('piece.count', { n: piece.quantity })} · {piece.session !== undefined
                        ? t('piece.class', { date: fmt.dateTime(piece.session, need.place.zone) })
                        : t('piece.arrives', { date: fmt.date(piece.arrives, need.place.zone) })}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            {missing && (
              <Link to={`/give?need=${encodeURIComponent(need.id)}&cap=${encodeURIComponent(slot.capability)}`} className="btn btn-primary">{t('need.missing.cta')}</Link>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}
