import { useEffect, useRef, useState } from 'preact/hooks';

export interface ExportMenuButtonProps {
  onExportJson: () => void;
  onExportCsv: () => void;
  label?: string;
}

export function ExportMenuButton({
  onExportJson,
  onExportCsv,
  label = '导出',
}: ExportMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (path.includes(wrap)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onOutside, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} class="lsb-menu-wrap">
      <button
        type="button"
        class="lsb-btn sm"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {label} ▾
      </button>
      {open && (
        <div class="lsb-menu-popover" role="menu">
          <button
            type="button"
            class="lsb-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onExportJson();
            }}
          >
            导出 JSON
          </button>
          <button
            type="button"
            class="lsb-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onExportCsv();
            }}
          >
            导出 CSV
          </button>
        </div>
      )}
    </div>
  );
}
