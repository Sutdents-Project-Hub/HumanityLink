import { useI18n } from '../../i18n'
import { flags } from '../geo/flags'

/** A country's real flag. Screen readers hear the country name, unless `decorative` says the text beside it already has it. */
export function Flag({ country, decorative = false, className = 'flag' }: { country: string; decorative?: boolean; className?: string }) {
  const { fmt } = useI18n()
  const source = flags[country]
  if (!source) return decorative ? null : <span className="sr-only">{fmt.country(country)}</span>
  return <img className={className} src={source} alt={decorative ? '' : fmt.country(country)} width={24} height={16} decoding="async" draggable={false} />
}
