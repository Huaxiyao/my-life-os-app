import { useEffect, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  className?: string;
  children: ReactNode;
}

export function Modal({ open, onClose, title, className, children }: ModalProps) {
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
        <h2>{title}</h2>
        <button className="icon-btn" type="button" aria-label="关闭窗口" onClick={onClose}>×</button>
      </div>
      {children}
    </dialog>
  );
}

export function WeekSwitch({ label, startText, endText, isCurrent, onPrev, onNext, onBack }: {
  label: string;
  startText: string;
  endText: string;
  isCurrent: boolean;
  onPrev: () => void;
  onNext: () => void;
  onBack: () => void;
}) {
  return (
    <div className="week-switch">
      <span className="week-switch-tag">{isCurrent ? '本周' : label}</span>
      <button className="week-btn" type="button" aria-label="上一周" onClick={onPrev}>‹</button>
      <strong className="week-switch-range">{startText} – {endText}</strong>
      <button className="week-btn" type="button" aria-label="下一周" disabled={isCurrent} onClick={onNext}>›</button>
      {!isCurrent && <button className="text-btn week-back" type="button" onClick={onBack}>回到本周</button>}
    </div>
  );
}
