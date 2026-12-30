export const SHADOW_STYLES = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Helvetica Neue", sans-serif;
  font-size: 13px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  color: var(--lsb-text);
  z-index: 2147483000;
}

.lsb-root {
  --lsb-glass: rgba(246, 246, 249, 0.84);
  --lsb-glass-header: rgba(255, 255, 255, 0.56);
  --lsb-surface: rgba(255, 255, 255, 0.90);
  --lsb-surface-solid: #ffffff;
  --lsb-fill: rgba(120, 120, 128, 0.12);
  --lsb-fill-hover: rgba(120, 120, 128, 0.18);
  --lsb-separator: rgba(60, 60, 67, 0.12);
  --lsb-separator-subtle: rgba(60, 60, 67, 0.07);
  --lsb-text: #1d1d1f;
  --lsb-text-secondary: #6e6e73;
  --lsb-text-tertiary: #8e8e93;
  --lsb-accent: #007aff;
  --lsb-accent-hover: #0066d6;
  --lsb-accent-soft: rgba(0, 122, 255, 0.11);
  --lsb-success: #28a745;
  --lsb-success-soft: rgba(52, 199, 89, 0.14);
  --lsb-warn: #d97706;
  --lsb-warn-soft: rgba(255, 149, 0, 0.14);
  --lsb-danger: #ff3b30;
  --lsb-danger-soft: rgba(255, 59, 48, 0.12);
  --lsb-dry: #af52de;
  --lsb-dry-soft: rgba(175, 82, 222, 0.13);
  --lsb-shadow: 0 22px 56px rgba(0, 0, 0, 0.16), 0 2px 10px rgba(0, 0, 0, 0.05), 0 0 0 0.5px rgba(0, 0, 0, 0.08);
  --lsb-seg-active-bg: #ffffff;
  --lsb-seg-active-shadow: 0 2px 6px rgba(0, 0, 0, 0.10), 0 0 0 0.5px rgba(0, 0, 0, 0.04);
  --lsb-radius-panel: 18px;
  --lsb-radius-card: 12px;
  --lsb-radius-ctrl: 8px;
}

.lsb-root.theme-dark {
  --lsb-glass: rgba(28, 28, 30, 0.84);
  --lsb-glass-header: rgba(44, 44, 46, 0.52);
  --lsb-surface: rgba(44, 44, 46, 0.72);
  --lsb-surface-solid: #2c2c2e;
  --lsb-fill: rgba(120, 120, 128, 0.24);
  --lsb-fill-hover: rgba(120, 120, 128, 0.34);
  --lsb-separator: rgba(255, 255, 255, 0.12);
  --lsb-separator-subtle: rgba(255, 255, 255, 0.07);
  --lsb-text: #f5f5f7;
  --lsb-text-secondary: #a1a1a6;
  --lsb-text-tertiary: #6e6e73;
  --lsb-accent: #0a84ff;
  --lsb-accent-hover: #409cff;
  --lsb-accent-soft: rgba(10, 132, 255, 0.18);
  --lsb-success: #30d158;
  --lsb-success-soft: rgba(48, 209, 88, 0.16);
  --lsb-warn: #ff9f0a;
  --lsb-warn-soft: rgba(255, 159, 10, 0.18);
  --lsb-danger: #ff453a;
  --lsb-danger-soft: rgba(255, 69, 58, 0.18);
  --lsb-dry: #bf5af2;
  --lsb-dry-soft: rgba(191, 90, 242, 0.20);
  --lsb-shadow: 0 28px 68px rgba(0, 0, 0, 0.58), 0 0 0 0.5px rgba(255, 255, 255, 0.14);
  --lsb-seg-active-bg: rgba(99, 99, 102, 0.72);
  --lsb-seg-active-shadow: 0 2px 6px rgba(0, 0, 0, 0.32), 0 0 0 0.5px rgba(255, 255, 255, 0.10);
}

* {
  box-sizing: border-box;
}

.lsb-num {
  font-variant-numeric: tabular-nums;
}

/* Floating Action Pill (Collapsed) */
.lsb-fab {
  position: fixed;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 15px;
  border-radius: 999px;
  background: var(--lsb-glass);
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  color: var(--lsb-text);
  font-weight: 600;
  font-size: 13px;
  letter-spacing: -0.01em;
  border: 0.5px solid var(--lsb-separator);
  box-shadow: var(--lsb-shadow);
  cursor: pointer;
  user-select: none;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background 0.15s ease;
  z-index: 2147483000;
}
.lsb-fab:hover {
  transform: translateY(-1px);
  background: var(--lsb-surface-solid);
}
.lsb-fab:active {
  transform: scale(0.97);
}
.lsb-fab-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--lsb-success);
  box-shadow: 0 0 0 3px var(--lsb-success-soft);
}
.lsb-fab-dot.dry {
  background: var(--lsb-dry);
  box-shadow: 0 0 0 3px var(--lsb-dry-soft);
}
.lsb-app-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
}
.lsb-app-icon.sm {
  width: 19px;
  height: 19px;
}
.lsb-app-icon svg {
  width: 100%;
  height: 100%;
  display: block;
}

/* Main Floating Glass Panel — customizable width & height with drag-resize handles */
.lsb-panel {
  position: fixed;
  max-width: calc(100vw - 20px);
  max-height: calc(100vh - 20px);
  display: flex;
  flex-direction: column;
  background: var(--lsb-glass);
  backdrop-filter: blur(30px) saturate(190%);
  -webkit-backdrop-filter: blur(30px) saturate(190%);
  color: var(--lsb-text);
  border-radius: var(--lsb-radius-panel);
  box-shadow: var(--lsb-shadow);
  overflow: hidden;
  z-index: 2147483000;
}
.lsb-panel.anim-size {
  transition: width 0.18s cubic-bezier(0.22, 1, 0.36, 1), height 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

/* Invisible macOS-style edge & corner resize handles */
.lsb-resize-handle {
  position: absolute;
  z-index: 20;
  touch-action: none;
}
.lsb-resize-n {
  top: 0;
  left: 14px;
  right: 14px;
  height: 6px;
  cursor: ns-resize;
}
.lsb-resize-s {
  bottom: 0;
  left: 14px;
  right: 14px;
  height: 6px;
  cursor: ns-resize;
}
.lsb-resize-w {
  top: 14px;
  bottom: 14px;
  left: 0;
  width: 6px;
  cursor: ew-resize;
}
.lsb-resize-e {
  top: 14px;
  bottom: 14px;
  right: 0;
  width: 6px;
  cursor: ew-resize;
}
.lsb-resize-nw {
  top: 0;
  left: 0;
  width: 14px;
  height: 14px;
  cursor: nwse-resize;
}
.lsb-resize-ne {
  top: 0;
  right: 0;
  width: 14px;
  height: 14px;
  cursor: nesw-resize;
}
.lsb-resize-sw {
  bottom: 0;
  left: 0;
  width: 14px;
  height: 14px;
  cursor: nesw-resize;
}
.lsb-resize-se {
  bottom: 0;
  right: 0;
  width: 14px;
  height: 14px;
  cursor: nwse-resize;
}
.lsb-resize-nw::after {
  content: "";
  position: absolute;
  top: 4px;
  left: 4px;
  width: 6px;
  height: 6px;
  border-top: 1.5px solid var(--lsb-text-tertiary);
  border-left: 1.5px solid var(--lsb-text-tertiary);
  border-top-left-radius: 2px;
  opacity: 0;
  transition: opacity 0.15s ease;
}
.lsb-panel:hover .lsb-resize-nw::after {
  opacity: 0.55;
}
.lsb-resize-nw:hover::after {
  opacity: 1 !important;
  border-color: var(--lsb-accent);
}

/* macOS-inspired Minimalist Header */
.lsb-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 13px 18px;
  background: var(--lsb-glass-header);
  border-bottom: 0.5px solid var(--lsb-separator);
  cursor: grab;
  user-select: none;
  flex-shrink: 0;
}
.lsb-header:active {
  cursor: grabbing;
}
.lsb-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.lsb-traffic {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-right: 2px;
}
.lsb-traffic-btn {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 0.5px solid rgba(0, 0, 0, 0.14);
  padding: 0;
  cursor: pointer;
  transition: filter 0.15s ease, transform 0.12s ease;
}
.lsb-traffic-btn:hover {
  filter: brightness(0.9);
  transform: scale(1.06);
}
.lsb-traffic-btn.minimize {
  background: #ffbd2e;
}
.lsb-title {
  font-weight: 600;
  font-size: 13.5px;
  letter-spacing: -0.015em;
  white-space: nowrap;
}
.lsb-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* Status Pills */
.lsb-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
}
.lsb-pill.dry {
  background: var(--lsb-dry-soft);
  color: var(--lsb-dry);
}
.lsb-pill.live {
  background: var(--lsb-success-soft);
  color: var(--lsb-success);
}
.lsb-pill.warn {
  background: var(--lsb-warn-soft);
  color: var(--lsb-warn);
}
.lsb-pill.danger {
  background: var(--lsb-danger-soft);
  color: var(--lsb-danger);
}
.lsb-pill.info {
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
}
.lsb-pill.neutral {
  background: var(--lsb-fill);
  color: var(--lsb-text-secondary);
}

/* iOS Segmented Control Navigation */
.lsb-tabs-wrap {
  padding: 10px 18px;
  border-bottom: 0.5px solid var(--lsb-separator-subtle);
  flex-shrink: 0;
}
.lsb-segmented {
  display: flex;
  align-items: center;
  padding: 3px;
  border-radius: 10px;
  background: var(--lsb-fill);
  gap: 3px;
}
.lsb-segmented.compact {
  display: inline-flex;
  border-radius: 9px;
  padding: 2.5px;
}
.lsb-seg-btn {
  flex: 1;
  appearance: none;
  border: none;
  background: transparent;
  color: var(--lsb-text-secondary);
  padding: 6px 12px;
  border-radius: 7.5px;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.01em;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}
.lsb-segmented.compact .lsb-seg-btn {
  flex: 0 1 auto;
  padding: 5px 12px;
  font-size: 12.5px;
  border-radius: 7px;
}
.lsb-seg-btn:hover:not(.active) {
  color: var(--lsb-text);
}
.lsb-seg-btn.active {
  background: var(--lsb-seg-active-bg);
  color: var(--lsb-text);
  font-weight: 600;
  box-shadow: var(--lsb-seg-active-shadow);
}

/* Tab Content Container + Unified Sticky Footer Layout */
.lsb-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.lsb-tab-shell {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.lsb-tab-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-gutter: stable;
  padding: 15px 18px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.lsb-tab-scroll::-webkit-scrollbar,
.lsb-table-wrap::-webkit-scrollbar,
.lsb-log-list::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.lsb-tab-scroll::-webkit-scrollbar-thumb,
.lsb-table-wrap::-webkit-scrollbar-thumb,
.lsb-log-list::-webkit-scrollbar-thumb {
  background: var(--lsb-fill-hover);
  border-radius: 999px;
}
.lsb-tab-footer {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 18px;
  background: var(--lsb-glass-header);
  border-top: 0.5px solid var(--lsb-separator);
}

/* Fixed macOS Bottom Status Bar (dual-channel: global task + dedicated auto-monitor) */
.lsb-status-dock {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
}
.lsb-statusbar {
  position: relative;
  height: 36px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 16px;
  background: var(--lsb-glass-header);
  border-top: 0.5px solid var(--lsb-separator);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--lsb-text-secondary);
}
.lsb-statusbar.bg-channel {
  height: 32px;
  background: var(--lsb-surface-solid);
}
.lsb-statusbar.bg-channel .lsb-status-progress-fill {
  background: var(--lsb-success);
}
.lsb-channel-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 600;
  flex-shrink: 0;
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
}
.lsb-channel-tag.bg {
  background: var(--lsb-success-soft);
  color: var(--lsb-success);
}
.lsb-status-progress-track {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2.5px;
  background: var(--lsb-fill);
  overflow: hidden;
}
.lsb-status-progress-fill {
  height: 100%;
  background: var(--lsb-accent);
  transition: width 0.25s ease;
}
.lsb-status-progress-fill.paused {
  background: var(--lsb-warn);
}
.lsb-status-progress-fill.indeterminate {
  width: 35%;
  animation: lsb-indeterminate 1.2s ease-in-out infinite;
}
@keyframes lsb-indeterminate {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(360%); }
}
.lsb-status-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lsb-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--lsb-success);
}
.lsb-status-dot.dry { background: var(--lsb-dry); }
.lsb-status-dot.running { background: var(--lsb-accent); }
.lsb-status-dot.paused { background: var(--lsb-warn); }

.lsb-inline-input-group {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.lsb-tag-btn {
  appearance: none;
  border: none;
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
  border-radius: 5px;
  padding: 2px 6px;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
}
.lsb-tag-btn:hover {
  opacity: 0.82;
}
.lsb-depth-line {
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--lsb-text-secondary);
}

/* iOS Grouped Inset Card */
.lsb-card {
  background: var(--lsb-surface);
  border: 0.5px solid var(--lsb-separator);
  border-radius: var(--lsb-radius-card);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lsb-card-title {
  font-weight: 600;
  font-size: 13.5px;
  letter-spacing: -0.01em;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.lsb-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.lsb-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.lsb-field {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
}
.lsb-field label {
  color: var(--lsb-text-secondary);
  white-space: nowrap;
}

/* Apple-style Inputs & Selects */
input[type="text"],
input[type="number"],
select,
textarea {
  appearance: none;
  background: var(--lsb-fill);
  color: var(--lsb-text);
  border: 0.5px solid transparent;
  border-radius: var(--lsb-radius-ctrl);
  padding: 5px 9px;
  font-size: 12.5px;
  font-family: inherit;
  font-variant-numeric: tabular-nums;
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}
input[type="number"] {
  width: 82px;
}
select {
  padding-right: 22px;
  cursor: pointer;
}
input[type="text"]:focus,
input[type="number"]:focus,
select:focus,
textarea:focus {
  outline: none;
  background: var(--lsb-surface-solid);
  border-color: var(--lsb-accent);
  box-shadow: 0 0 0 3px var(--lsb-accent-soft);
}
input[type="checkbox"] {
  accent-color: var(--lsb-accent);
  width: 14px;
  height: 14px;
  cursor: pointer;
}
input[type="checkbox"]:disabled {
  opacity: 0.38;
  cursor: not-allowed;
  filter: grayscale(1);
}
input[type="number"]:disabled,
input[type="text"]:disabled,
select:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* iOS Toggle Switch */
.lsb-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
  user-select: none;
}
.lsb-switch {
  position: relative;
  display: inline-block;
  width: 38px;
  height: 22px;
  flex-shrink: 0;
}
.lsb-switch input {
  opacity: 0;
  width: 0;
  height: 0;
  position: absolute;
}
.lsb-switch-track {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: var(--lsb-fill-hover);
  transition: background 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.lsb-switch-track::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.24);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.lsb-switch input:checked + .lsb-switch-track {
  background: var(--lsb-success);
}
.lsb-switch.purple input:checked + .lsb-switch-track {
  background: var(--lsb-dry);
}
.lsb-switch.blue input:checked + .lsb-switch-track {
  background: var(--lsb-accent);
}
.lsb-switch input:checked + .lsb-switch-track::after {
  transform: translateX(16px);
}

/* Minimalist Apple Buttons */
.lsb-btn {
  appearance: none;
  border: 0.5px solid var(--lsb-separator);
  background: var(--lsb-surface-solid);
  color: var(--lsb-text);
  border-radius: var(--lsb-radius-ctrl);
  padding: 5.5px 11px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: -0.01em;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  white-space: nowrap;
  transition: background 0.14s ease, opacity 0.14s ease, transform 0.1s ease;
}
.lsb-btn:hover:not(:disabled) {
  background: var(--lsb-fill);
}
.lsb-btn:active:not(:disabled) {
  transform: scale(0.98);
}
.lsb-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.lsb-btn.primary {
  background: var(--lsb-accent);
  border-color: transparent;
  color: #ffffff;
  font-weight: 600;
}
.lsb-btn.primary:hover:not(:disabled) {
  background: var(--lsb-accent-hover);
}
.lsb-btn.danger {
  background: var(--lsb-danger);
  border-color: transparent;
  color: #ffffff;
  font-weight: 600;
}
.lsb-btn.danger-soft {
  background: var(--lsb-danger-soft);
  border-color: transparent;
  color: var(--lsb-danger);
  font-weight: 600;
}
.lsb-btn.danger-soft:hover:not(:disabled) {
  opacity: 0.85;
}
.lsb-btn.warn {
  background: var(--lsb-warn);
  border-color: transparent;
  color: #ffffff;
  font-weight: 600;
}
.lsb-btn.sm {
  padding: 4px 9px;
  font-size: 11.5px;
  border-radius: 7px;
}
.lsb-btn.ghost {
  background: transparent;
  border-color: transparent;
  color: var(--lsb-text-secondary);
  padding: 4px 7px;
}
.lsb-btn.ghost:hover:not(:disabled) {
  background: var(--lsb-fill);
  color: var(--lsb-text);
}

/* Soft Alerts */
.lsb-alert {
  padding: 8px 11px;
  border-radius: 9px;
  font-size: 12px;
  line-height: 1.45;
}
.lsb-alert.warn {
  background: var(--lsb-warn-soft);
  color: var(--lsb-warn);
}
.lsb-alert.danger {
  background: var(--lsb-danger-soft);
  color: var(--lsb-danger);
}
.lsb-alert.dry {
  background: var(--lsb-dry-soft);
  color: var(--lsb-dry);
}
.lsb-alert.info {
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
}

/* Tables with Hairline Separators */
.lsb-table-wrap {
  overflow-x: auto;
  max-height: min(440px, 48vh);
  overflow-y: auto;
  border: 0.5px solid var(--lsb-separator);
  border-radius: 10px;
  background: var(--lsb-surface-solid);
}
table.lsb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
}
table.lsb-table th,
table.lsb-table td {
  padding: 10px 12px;
  border-bottom: 0.5px solid var(--lsb-separator-subtle);
  text-align: left;
  vertical-align: middle;
}
table.lsb-table td.align-top {
  vertical-align: top;
}
.lsb-cell-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.lsb-cell-sub {
  font-size: 11.5px;
  color: var(--lsb-text-secondary);
  white-space: nowrap;
  min-height: 17px;
}
table.lsb-table th {
  position: sticky;
  top: 0;
  background: var(--lsb-glass);
  backdrop-filter: blur(12px);
  font-weight: 600;
  font-size: 11.5px;
  color: var(--lsb-text-secondary);
  z-index: 1;
}
table.lsb-table tr:last-child td {
  border-bottom: none;
}
table.lsb-table tr.dimmed {
  opacity: 0.55;
}

/* Rarity Tags */
.lsb-rarity {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}
.lsb-rarity.ur { background: rgba(255, 45, 85, 0.14); color: #ff2d55; }
.lsb-rarity.ssr { background: rgba(255, 149, 0, 0.16); color: #d97706; }
.lsb-rarity.sr { background: rgba(175, 82, 222, 0.16); color: #af52de; }
.lsb-rarity.r { background: rgba(0, 122, 255, 0.14); color: #007aff; }
.lsb-rarity.n { background: rgba(142, 142, 147, 0.18); color: #8e8e93; }

/* Filter / Exclude Chips */
.lsb-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.lsb-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 0.5px solid var(--lsb-separator);
  background: var(--lsb-surface-solid);
  color: var(--lsb-text);
  font-size: 12.5px;
  cursor: pointer;
  user-select: none;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.lsb-chip:hover:not(:disabled) {
  background: var(--lsb-fill);
}
.lsb-chip.selected {
  border-color: transparent;
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
  font-weight: 600;
}
.lsb-chip.excluded {
  border-color: transparent;
  background: var(--lsb-danger-soft);
  color: var(--lsb-danger);
  font-weight: 600;
}

/* Metric Grid */
.lsb-stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.lsb-stat-grid.cols-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.lsb-stat-grid.cols-6 {
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}
.lsb-stat-grid.cols-6 .lsb-stat-box {
  padding: 10px 6px;
}
.lsb-stat-grid.cols-6 .lsb-stat-label,
.lsb-stat-grid.cols-6 .lsb-stat-val,
.lsb-stat-grid.cols-6 .lsb-muted {
  white-space: nowrap;
}
.lsb-stat-grid.cols-6 .lsb-stat-val {
  font-size: 16px;
}
.lsb-panel.size-compact .lsb-stat-grid.cols-6 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.lsb-stat-box.highlight {
  background: var(--lsb-accent-soft);
}
.lsb-stat-box {
  background: var(--lsb-fill);
  border-radius: 11px;
  padding: 11px 12px;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.lsb-stat-label {
  font-size: 11.5px;
  color: var(--lsb-text-secondary);
}
.lsb-stat-val {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.lsb-muted {
  color: var(--lsb-text-secondary);
  font-size: 12px;
}

/* Preview Confirmation Sheet & Modal Dialog */
.lsb-preview-box {
  border: 1px solid var(--lsb-accent);
  background: var(--lsb-surface-solid);
  border-radius: var(--lsb-radius-card);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  box-shadow: 0 6px 20px rgba(0, 122, 255, 0.10);
}
.lsb-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  animation: lsb-modal-fade 0.14s ease;
}
.theme-dark .lsb-modal-backdrop {
  background: rgba(0, 0, 0, 0.56);
}
.lsb-modal-dialog {
  width: min(560px, 100%);
  max-height: calc(100% - 8px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--lsb-surface-solid);
  border: 0.5px solid var(--lsb-separator);
  border-radius: 14px;
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.30), 0 0 0 0.5px var(--lsb-separator);
  animation: lsb-modal-pop 0.16s cubic-bezier(0.22, 1, 0.36, 1);
}
.lsb-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 13px 16px;
  background: var(--lsb-glass-header);
  border-bottom: 0.5px solid var(--lsb-separator);
  flex-shrink: 0;
}
.lsb-modal-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.lsb-modal-title {
  font-weight: 600;
  font-size: 14px;
  letter-spacing: -0.015em;
}
.lsb-modal-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lsb-modal-body::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.lsb-modal-body::-webkit-scrollbar-thumb {
  background: var(--lsb-fill-hover);
  border-radius: 999px;
}
.lsb-modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 11px 16px;
  background: var(--lsb-glass-header);
  border-top: 0.5px solid var(--lsb-separator);
  flex-shrink: 0;
}
@keyframes lsb-modal-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes lsb-modal-pop {
  from { opacity: 0; transform: scale(0.96) translateY(6px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}

/* Settings Sub-rule Blocks */
.lsb-rule-block {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 11px 12px;
  border-radius: 10px;
  background: var(--lsb-fill);
}
.lsb-rule-title {
  font-weight: 600;
  font-size: 12.5px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

/* Subtle Console Log Footer */
.lsb-log-list {
  height: 132px;
  flex-shrink: 0;
  overflow-y: auto;
  background: var(--lsb-glass-header);
  border-top: 0.5px solid var(--lsb-separator);
  padding: 9px 16px;
  font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.lsb-log-item {
  display: flex;
  gap: 6px;
  word-break: break-all;
}
.lsb-log-item.error { color: var(--lsb-danger); }
.lsb-log-item.warn { color: var(--lsb-warn); }
.lsb-log-item.success { color: var(--lsb-success); }
.lsb-log-item.dryrun { color: var(--lsb-dry); }
.lsb-log-item.info { color: var(--lsb-text-secondary); }

/* Soft Probability Comparison Badges & Cloud Stats Bar */
.lsb-prob-diff {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.lsb-prob-diff.high {
  background: rgba(52, 199, 89, 0.11);
  color: #248a3d;
}
.lsb-prob-diff.low {
  background: rgba(255, 59, 48, 0.09);
  color: #c9342c;
}
.lsb-prob-diff.neutral {
  background: rgba(142, 142, 147, 0.11);
  color: var(--lsb-text-secondary);
}
.theme-dark .lsb-prob-diff.high {
  background: rgba(48, 209, 88, 0.15);
  color: #5cd67d;
}
.theme-dark .lsb-prob-diff.low {
  background: rgba(255, 69, 58, 0.15);
  color: #ff7a72;
}
.theme-dark .lsb-prob-diff.neutral {
  background: rgba(152, 152, 157, 0.16);
  color: var(--lsb-text-secondary);
}
.lsb-cloud-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 11px;
  border-radius: 10px;
  background: var(--lsb-fill);
  font-size: 12px;
}
.lsb-cloud-pending {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--lsb-accent-soft);
  font-size: 12px;
}
.lsb-stat-cloud {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex-wrap: wrap;
  font-size: 10.5px;
  color: var(--lsb-text-secondary);
  font-variant-numeric: tabular-nums;
}
`;
