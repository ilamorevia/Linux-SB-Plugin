import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';

export interface ConfirmModalProps {
  open: boolean;
  title: string;
  badge?: ComponentChildren;
  onClose: () => void;
  footer: ComponentChildren;
  children: ComponentChildren;
}

export function ConfirmModal({ open, title, badge, onClose, footer, children }: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      class="lsb-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="lsb-modal-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div class="lsb-modal-header">
          <div class="lsb-modal-title-wrap">
            <span class="lsb-modal-title">{title}</span>
            {badge}
          </div>
          <button
            type="button"
            class="lsb-btn sm ghost"
            aria-label="关闭弹窗"
            title="关闭 (Esc)"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <div class="lsb-modal-body">{children}</div>
        <div class="lsb-modal-footer">{footer}</div>
      </div>
    </div>
  );
}
