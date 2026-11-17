import { useEffect, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  kicker: string;
  title: string;
  className?: string;
  children: ReactNode;
}

export function Modal({ open, onClose, kicker, title, className, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog ref={ref} className={`sop-dialog${className ? ` ${className}` : ''}`} aria-label={title} onClose={onClose}>
      <div className="dialog-heading">
        <div>
          <p className="module-kicker">{kicker}</p>
          <h2>{title}</h2>
        </div>
        <button className="icon-btn" type="button" aria-label="关闭编辑窗口" onClick={onClose}>×</button>
      </div>
      {children}
    </dialog>
  );
}
