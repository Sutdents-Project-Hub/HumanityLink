import { Ban, Check, CircleDashed, Send, Sparkles, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Need, Plan, Run } from '../../engine'
import { Link } from '../../app/router'
import { renderLine } from '../../app/render'
import { offerById, whyLine, type ViewSlot } from '../../app/view'
import { useI18n, type TKey } from '../../i18n'
import { factsFor } from '../geo/places'
import { Flag, SceneTile } from '../art/extras'
import { Chip } from './Blocks'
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

export function PartnerName({ org, country, city, showPlace = true }: { org: string; country: string; city: string; showPlace?: boolean }) {
  const { fmt } = useI18n()
  return (
    <span className="partner-name">
      <Flag colors={factsFor(country).flag} />
      <span>{fmt.org(org)}{showPlace && <span className="muted"> · {fmt.city(city, country)}</span>}</span>
    </span>
  )
}

export function quantityText(slot: ViewSlot, cap: (value: string) => string, n: (value: number) => string) {
  return slot.slot.quantity > 1 ? `${cap(slot.capability)} ×${n(slot.slot.quantity)}` : cap(slot.capability)
}

/** The picture in words: one row per piece, in the same order as the picture. */
export function PiecesList({ slots, askedOrgs, delivered, onSelect }: {
  slots: ViewSlot[]; askedOrgs: ReadonlySet<string>; delivered: ReadonlySet<string>; onSelect: (id: string) => void
}) {
  const { t, cap, fmt } = useI18n()
  return (
    <ol className="pieces">
      {slots.map(slot => {
        const asked = slot.partners.some(org => askedOrgs.has(org))
        const status = pieceStatus(slot, asked, delivered.has(slot.id))
        return (
          <li key={slot.id}>
            <button type="button" className="piece-row" data-state={slot.state} onClick={() => onSelect(slot.id)}>
              <SceneTile capability={slot.capability} className="piece-thumb" />
              <span className="piece-text">
                <strong>{quantityText(slot, cap, fmt.n)}</strong>
                <span className="piece-sub">{slot.partners.length ? slot.partners.map(org => fmt.org(org)).join(', ') : slot.slot.origin === 'hidden' ? t('piece.hiddenTag') : t('piece.askedTag')}</span>
                <Chip tone={status.tone} icon={status.icon}>{t(status.label)}</Chip>
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

export function PieceSheet({ run, plan, need, slot, askedOrgs, delivered, onClose }: {
  run: Run; plan: Plan; need: Need; slot: ViewSlot | undefined; askedOrgs: ReadonlySet<string>; delivered: ReadonlySet<string>; onClose: () => void
}) {
  const i18n = useI18n()
  const { t, cap, fmt } = i18n
  const offers = offerById(run)
  const pieces = slot ? plan.pieces.filter(piece => piece.slotId === slot.id) : []
  const status = slot ? pieceStatus(slot, slot.partners.some(org => askedOrgs.has(org)), delivered.has(slot.id)) : undefined
  const missing = slot && (slot.state === 'lost' || slot.state === 'empty' || slot.state === 'hidden') && plan.missing.some(item => item.id === slot.id)
  return (
    <Sheet open={!!slot} onClose={onClose} title={slot ? quantityText(slot, cap, fmt.n) : ''} wide>
      {slot && status && (
        <div className="piece-sheet">
          <SceneTile capability={slot.capability} className="piece-big" />
          <div className="piece-detail">
            <Chip tone={status.tone} icon={status.icon}>{t(status.label)}</Chip>
            {slot.slot.origin === 'hidden' && (
              <>
                <h3>{t('piece.why')}</h3>
                <p>{renderLine(i18n, whyLine(slot.slot, need))}</p>
              </>
            )}
            {pieces.length > 0 && slot.state !== 'unneeded' && (
              <ul className="piece-partners">
                {pieces.map(piece => {
                  const offer = offers.get(piece.offerId)
                  if (!offer) return null
                  return (
                    <li key={piece.offerId}>
                      <PartnerName org={offer.org} country={offer.from.country} city={offer.from.city} />
                      <span className="muted">{fmt.n(piece.quantity)} · {piece.session !== undefined
                        ? t('piece.class', { date: fmt.dateTime(piece.session, need.place.zone) })
                        : t('piece.arrives', { date: fmt.date(piece.arrives, need.place.zone) })}</span>
                    </li>
                  )
                })}
              </ul>
            )}
            {missing && (
              <Link to={`/give?need=${encodeURIComponent(need.id)}&slot=${encodeURIComponent(slot.id)}`} className="btn btn-primary">{t('need.missing.cta')}</Link>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}
