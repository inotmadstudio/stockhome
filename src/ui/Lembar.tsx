import { X } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'

/** Lembar yang naik dari bawah di HP dan menjadi dialog di layar lebar. */
export function Lembar({ judul, tutup, children }: { judul: string; tutup: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="lembar"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        tutup()
      }}
      onMouseDown={(e) => e.target === e.currentTarget && tutup()}
    >
      <div className="lembar-isi">
        <header>
          <h2 id={id}>{judul}</h2>
          <button type="button" className="ikon" onClick={tutup} aria-label="Tutup">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
