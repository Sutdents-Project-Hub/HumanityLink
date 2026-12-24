import type { PartnerView } from '../../app/view'
import { useI18n } from '../../i18n'
import { SceneTile } from '../art/extras'
import { quantityText, TownName } from './Pieces'

/** Partners are told apart by what they bring and where from. A drawn face would claim to know somebody we do not. */
export function PartnerLine({ partner }: { partner: PartnerView }) {
  const i18n = useI18n()
  const { fmt } = i18n
  const shown = partner.brings.slice(0, 3)
  return (
    <>
      <span className="partner-art" data-n={shown.length} aria-hidden="true">
        {shown.map(item => <SceneTile key={item.slotId} capability={item.capability} />)}
      </span>
      <span className="partner-text">
        <strong>{fmt.org(partner.org)}</strong>
        <span className="partner-places">{partner.places.map(place => <TownName key={`${place.country}${place.city}`} place={place} />)}</span>
        <span className="muted">{partner.brings.map(item => quantityText(i18n, item.capability, item.quantity)).join(' · ')}</span>
      </span>
    </>
  )
}
