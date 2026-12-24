import { Component, type ReactNode } from 'react'
import { useI18n } from '../../i18n'
import { EmptyBlock } from './Blocks'

function Fallback() {
  const { t } = useI18n()
  return <EmptyBlock kind="error" title={t('error.title')} body={t('error.body')} action={t('common.home')} to="/" />
}

export class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Fallback /> : this.props.children }
}
