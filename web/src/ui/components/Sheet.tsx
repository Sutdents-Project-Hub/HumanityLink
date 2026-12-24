import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useI18n } from '../../i18n'

/** A modal sheet on the native dialog element: focus is trapped, Escape closes it and focus returns to the opener. */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog ref={ref} className={`sheet ${wide ? 'sheet-wide' : ''}`} aria-labelledby="sheet-title" onClose={onClose}
      onClick={event => { if (event.target === ref.current) onClose() }}>
      {open && (
        <div className="sheet-body">
          <div className="sheet-head">
            <h2 id="sheet-title">{title}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}><X aria-hidden="true" /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}
