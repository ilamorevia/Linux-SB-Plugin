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
  --lsb-inner-highlight: inset 0 0.5px 0 rgba(255, 255, 255, 0.58);
  --lsb-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --lsb-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --lsb-ease-in-out: cubic-bezier(0.45, 0, 0.55, 1);
  --lsb-dur-micro: 140ms;
  --lsb-dur-med: 230ms;
  --lsb-dur-panel: 280ms;
}

.lsb-root.theme-dark {
  --lsb-inner-highlight: inset 0 0.5px 0 rgba(255, 255, 255, 0.14);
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

/* Floating Action Pill (Collapsed) — Squash & Stretch, Anticipation, Secondary Action */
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
  box-shadow: var(--lsb-shadow), var(--lsb-inner-highlight);
  cursor: grab;
  user-select: none;
  touch-action: none;
  transform-origin: center;
  animation: lsb-fab-enter var(--lsb-dur-med) var(--lsb-ease-spring);
  transition:
    transform var(--lsb-dur-micro) var(--lsb-ease-spring),
    background var(--lsb-dur-micro) ease,
    box-shadow var(--lsb-dur-med) var(--lsb-ease-out);
  z-index: 2147483000;
}
.lsb-fab:hover {
  transform: translateY(-2px) scale(1.015);
  background: var(--lsb-surface-solid);
}
.lsb-fab:hover .lsb-app-icon {
  transform: rotate(-10deg) scale(1.1);
}
.lsb-fab:active {
  transform: translateY(0) scaleX(1.035) scaleY(0.94);
  transition-duration: 90ms;
}
.lsb-fab.dragging,
.lsb-fab.dragging:hover,
.lsb-fab.dragging:active {
  cursor: grabbing;
  transition: none;
  transform: scale(1.03);
  background: var(--lsb-surface-solid);
}
.lsb-fab-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--lsb-success);
  box-shadow: 0 0 0 3px var(--lsb-success-soft);
  animation: lsb-dot-breathe 2.4s var(--lsb-ease-in-out) infinite;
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
  transition: transform var(--lsb-dur-med) var(--lsb-ease-spring);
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

/* Main Floating Glass Panel — Arc Entrance, Solid Drawing, Smooth Resize */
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
  box-shadow: var(--lsb-shadow), var(--lsb-inner-highlight);
  overflow: hidden;
  transform-origin: bottom right;
  animation: lsb-panel-enter var(--lsb-dur-panel) var(--lsb-ease-spring);
  z-index: 2147483000;
}
.lsb-panel.anim-size {
  transition:
    width var(--lsb-dur-med) var(--lsb-ease-out),
    height var(--lsb-dur-med) var(--lsb-ease-out);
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

/* iOS Segmented Control Navigation with Spring Sliding Pill */
.lsb-tabs-wrap {
  padding: 10px 18px;
  border-bottom: 0.5px solid var(--lsb-separator-subtle);
  flex-shrink: 0;
}
.lsb-segmented {
  position: relative;
  display: flex;
  align-items: center;
  padding: 3px;
  border-radius: 10px;
  background: var(--lsb-fill);
  gap: 3px;
}
.lsb-segmented.compact {
  display: inline-flex;
  height: 26px;
  border-radius: 7px;
  padding: 2px;
}
.lsb-seg-indicator {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 0;
  border-radius: 7.5px;
  background: var(--lsb-seg-active-bg);
  box-shadow: var(--lsb-seg-active-shadow), var(--lsb-inner-highlight);
  pointer-events: none;
  z-index: 0;
  transition:
    transform 270ms var(--lsb-ease-spring),
    width 220ms var(--lsb-ease-out);
  will-change: transform, width;
}
.lsb-segmented.compact .lsb-seg-indicator {
  top: 2px;
  bottom: 2px;
  border-radius: 5.5px;
}
.lsb-seg-btn {
  position: relative;
  z-index: 1;
  flex: 1;
  appearance: none;
  border: none;
  background: transparent;
  color: var(--lsb-text-secondary);
  height: 28px;
  padding: 0 12px;
  border-radius: 7.5px;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.01em;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
.lsb-segmented.compact .lsb-seg-btn {
  flex: 0 1 auto;
  height: 22px;
  padding: 0 10px;
  font-size: 12px;
  border-radius: 5.5px;
}
.lsb-seg-btn:hover:not(.active) {
  color: var(--lsb-text);
}
.lsb-seg-btn:active {
  transform: scale(0.96);
}
.lsb-seg-btn.active {
  color: var(--lsb-text);
  font-weight: 600;
}
/* Fallback highlight if a segmented container renders without sliding indicator */
.lsb-segmented:not(:has(.lsb-seg-indicator)) .lsb-seg-btn.active {
  background: var(--lsb-seg-active-bg);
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
  animation: lsb-view-enter var(--lsb-dur-med) var(--lsb-ease-out);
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
  position: relative;
  height: 100%;
  background: var(--lsb-accent);
  transition: width 260ms var(--lsb-ease-out);
  overflow: hidden;
}
.lsb-status-progress-fill::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.48) 50%, transparent 100%);
  transform: translateX(-100%);
  animation: lsb-progress-sheen 1.6s var(--lsb-ease-in-out) infinite;
}
.lsb-status-progress-fill.paused {
  background: var(--lsb-warn);
}
.lsb-status-progress-fill.paused::after {
  animation: none;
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
.lsb-status-dot.running {
  background: var(--lsb-accent);
  animation: lsb-pulse-ring 1.8s var(--lsb-ease-out) infinite;
}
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
  height: 18px;
  border-radius: 5px;
  padding: 0 6px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background var(--lsb-dur-micro) ease, color var(--lsb-dur-micro) ease;
}
.lsb-tag-btn:hover {
  background: var(--lsb-accent);
  color: #ffffff;
}
.lsb-depth-line {
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--lsb-text-secondary);
}

/* iOS Grouped Inset Card — Overlapping Follow-Through Stagger & Solid Drawing */
.lsb-card {
  background: var(--lsb-surface);
  border: 0.5px solid var(--lsb-separator);
  border-radius: var(--lsb-radius-card);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: var(--lsb-inner-highlight);
  transition: border-color var(--lsb-dur-micro) ease, box-shadow var(--lsb-dur-med) var(--lsb-ease-out);
}
.lsb-tab-scroll > .lsb-card {
  animation: lsb-card-enter 240ms var(--lsb-ease-out) backwards;
}
.lsb-tab-scroll > .lsb-card:nth-child(2) { animation-delay: 28ms; }
.lsb-tab-scroll > .lsb-card:nth-child(3) { animation-delay: 56ms; }
.lsb-tab-scroll > .lsb-card:nth-child(4) { animation-delay: 84ms; }
.lsb-tab-scroll > .lsb-card:nth-child(5) { animation-delay: 112ms; }
.lsb-card-title {
  font-weight: 600;
  font-size: 13.5px;
  letter-spacing: -0.01em;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.lsb-title-inline {
  display: inline-flex;
  align-items: center;
  gap: 5px;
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

/* Apple-style Inputs & Selects (strict unified heights: 26px compact / 28px standard) */
input[type="text"],
input[type="number"],
select,
textarea {
  appearance: none;
  background: var(--lsb-fill);
  color: var(--lsb-text);
  border: 0.5px solid transparent;
  border-radius: 7px;
  padding: 0 9px;
  font-size: 12px;
  font-family: inherit;
  font-variant-numeric: tabular-nums;
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}
input[type="text"],
select {
  height: 26px;
  line-height: 26px;
}
textarea {
  padding: 6px 9px;
  line-height: 1.45;
}
input[type="number"] {
  width: 82px;
  text-align: right;
  -moz-appearance: textfield;
}
input[type="number"]::-webkit-outer-spin-button,
input[type="number"]::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.lsb-input-unit {
  display: inline-flex;
  align-items: center;
  background: var(--lsb-fill);
  border: 0.5px solid transparent;
  border-radius: var(--lsb-radius-ctrl);
  padding-right: 8px;
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}
.lsb-input-unit:focus-within {
  background: var(--lsb-surface-solid);
  border-color: var(--lsb-accent);
  box-shadow: 0 0 0 3px var(--lsb-accent-soft);
}
.lsb-input-unit input[type="number"] {
  background: transparent;
  border: none;
  box-shadow: none;
  padding-right: 5px;
}
.lsb-input-unit input[type="number"]:focus {
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}
.lsb-input-unit-suffix {
  font-size: 11px;
  color: var(--lsb-text-tertiary);
  user-select: none;
  white-space: nowrap;
}

/* iOS Segmented Pill Stepper [ − | value | + ] */
.lsb-stepper {
  display: inline-flex;
  align-items: stretch;
  background: var(--lsb-fill);
  border: 0.5px solid var(--lsb-separator-subtle);
  border-radius: var(--lsb-radius-ctrl);
  overflow: hidden;
  height: 28px;
  transition:
    background var(--lsb-dur-micro) ease,
    border-color var(--lsb-dur-micro) ease,
    box-shadow var(--lsb-dur-micro) ease;
}
.lsb-stepper:focus-within {
  background: var(--lsb-surface-solid);
  border-color: var(--lsb-accent);
  box-shadow: 0 0 0 3px var(--lsb-accent-soft);
}
.lsb-stepper.is-highlight {
  background: var(--lsb-accent-soft);
  border-color: rgba(0, 122, 255, 0.24);
}
.lsb-stepper.is-disabled {
  opacity: 0.5;
}
.lsb-stepper.size-sm {
  height: 26px;
  border-radius: 7px;
}
.lsb-stepper.size-xs {
  height: 24px;
  border-radius: 7px;
  background: var(--lsb-surface-solid);
}
.lsb-stepper.size-xs.is-highlight {
  background: var(--lsb-accent-soft);
}
.lsb-stepper-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--lsb-text-secondary);
  width: 24px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  user-select: none;
  transition:
    background var(--lsb-dur-micro) ease,
    color var(--lsb-dur-micro) ease,
    transform 90ms var(--lsb-ease-spring);
}
.lsb-stepper.size-sm .lsb-stepper-btn {
  width: 20px;
}
.lsb-stepper.size-xs .lsb-stepper-btn {
  width: 19px;
}
.lsb-stepper-btn.dec {
  border-right: 0.5px solid var(--lsb-separator-subtle);
}
.lsb-stepper-btn.inc {
  border-left: 0.5px solid var(--lsb-separator-subtle);
}
.lsb-stepper-btn:hover:not(:disabled) {
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
}
.lsb-stepper-btn:active:not(:disabled) {
  background: var(--lsb-accent);
  color: #ffffff;
  transform: scale(0.92);
}
.lsb-stepper-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.lsb-stepper-center {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 5px;
  gap: 2px;
  min-width: 0;
}
.lsb-stepper.size-xs .lsb-stepper-center {
  padding: 0 2px;
}
.lsb-stepper-center input[type="number"] {
  flex: 1;
  width: 0;
  min-width: 24px;
  padding: 0 2px;
  background: transparent;
  border: none;
  box-shadow: none;
  text-align: center;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--lsb-text);
}
.lsb-stepper.size-sm .lsb-stepper-center input[type="number"] {
  min-width: 22px;
  font-size: 12px;
}
.lsb-stepper.size-xs .lsb-stepper-center input[type="number"] {
  min-width: 20px;
  font-size: 11.5px;
}
.lsb-stepper.is-highlight .lsb-stepper-center input[type="number"] {
  color: var(--lsb-accent);
}
.lsb-stepper-center input[type="number"]:focus {
  background: transparent;
  border: none;
  box-shadow: none;
}
.lsb-stepper-unit {
  font-size: 10.5px;
  color: var(--lsb-text-tertiary);
  user-select: none;
  white-space: nowrap;
  padding-right: 2px;
}
.lsb-form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 10px 14px;
}
.lsb-form-grid .lsb-field {
  justify-content: space-between;
  width: 100%;
}
.lsb-switch-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding-top: 4px;
}
.lsb-panel.size-compact .lsb-switch-grid {
  grid-template-columns: 1fr;
}
.lsb-switch-tile {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 9px;
  background: var(--lsb-fill);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  transition: background var(--lsb-dur-micro) ease;
}
.lsb-switch-tile:hover {
  background: var(--lsb-fill-hover);
}
.lsb-preset-group {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.lsb-preset-btn {
  appearance: none;
  border: 0.5px solid var(--lsb-separator);
  background: var(--lsb-surface-solid);
  color: var(--lsb-text-secondary);
  height: 28px;
  border-radius: var(--lsb-radius-ctrl);
  padding: 0 7.5px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background var(--lsb-dur-micro) ease,
    color var(--lsb-dur-micro) ease,
    border-color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
.lsb-preset-btn:hover:not(:disabled) {
  background: var(--lsb-accent-soft);
  border-color: transparent;
  color: var(--lsb-accent);
  transform: translateY(-1px);
}
.lsb-preset-btn:active:not(:disabled) {
  transform: scale(0.93);
}
.lsb-preset-btn.active {
  background: var(--lsb-accent);
  border-color: transparent;
  color: #ffffff;
}
.lsb-preset-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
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
  transition: transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
input[type="checkbox"]:checked:not(:disabled) {
  animation: lsb-check-pop 220ms var(--lsb-ease-spring);
}
input[type="checkbox"]:active:not(:disabled) {
  transform: scale(0.84);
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

/* iOS Toggle Switch — Squash & Stretch Thumb + Follow-Through Track */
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
  transition: background 240ms var(--lsb-ease-out);
}
.lsb-switch-track::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.24);
  transition:
    transform 230ms var(--lsb-ease-spring),
    width 140ms var(--lsb-ease-out);
}
.lsb-switch:active .lsb-switch-track::after {
  width: 22px;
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
.lsb-switch:active input:checked + .lsb-switch-track::after {
  transform: translateX(12px);
}

/* Minimalist Apple Buttons — Strict 28px (default) / 26px (sm) Unified Height */
.lsb-btn {
  appearance: none;
  border: 0.5px solid var(--lsb-separator);
  background: var(--lsb-surface-solid);
  color: var(--lsb-text);
  height: 28px;
  border-radius: var(--lsb-radius-ctrl);
  padding: 0 12px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.01em;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  white-space: nowrap;
  box-shadow: var(--lsb-inner-highlight);
  transition:
    background var(--lsb-dur-micro) ease,
    opacity var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring),
    box-shadow var(--lsb-dur-micro) var(--lsb-ease-out);
}
.lsb-btn:hover:not(:disabled) {
  background: var(--lsb-fill);
  transform: translateY(-1px);
}
.lsb-btn:active:not(:disabled) {
  transform: translateY(0) scaleX(1.03) scaleY(0.94);
  transition-duration: 85ms;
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
  box-shadow: 0 2px 8px rgba(0, 122, 255, 0.24), var(--lsb-inner-highlight);
}
.lsb-btn.primary:hover:not(:disabled) {
  background: var(--lsb-accent-hover);
  box-shadow: 0 4px 12px rgba(0, 122, 255, 0.34), var(--lsb-inner-highlight);
}
.lsb-btn.danger {
  background: var(--lsb-danger);
  border-color: transparent;
  color: #ffffff;
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(255, 59, 48, 0.22), var(--lsb-inner-highlight);
}
.lsb-btn.danger:hover:not(:disabled) {
  background: var(--lsb-danger);
  filter: brightness(0.92);
  box-shadow: 0 4px 12px rgba(255, 59, 48, 0.34), var(--lsb-inner-highlight);
}
.lsb-btn.danger-soft {
  background: var(--lsb-danger-soft);
  border-color: transparent;
  color: var(--lsb-danger);
  font-weight: 600;
  box-shadow: none;
}
.lsb-btn.danger-soft:hover:not(:disabled) {
  background: rgba(255, 59, 48, 0.2);
}
.lsb-btn.warn {
  background: var(--lsb-warn);
  border-color: transparent;
  color: #ffffff;
  font-weight: 600;
}
.lsb-btn.warn:hover:not(:disabled) {
  background: var(--lsb-warn);
  filter: brightness(0.92);
  box-shadow: 0 4px 12px rgba(217, 119, 6, 0.3), var(--lsb-inner-highlight);
}
.lsb-btn.sm {
  height: 26px;
  padding: 0 10px;
  font-size: 11.5px;
  border-radius: 7px;
}
.lsb-btn.ghost {
  background: transparent;
  border-color: transparent;
  color: var(--lsb-text-secondary);
  padding: 0 8px;
  box-shadow: none;
}
.lsb-btn.ghost:hover:not(:disabled) {
  background: var(--lsb-fill);
  color: var(--lsb-text);
}

/* Compact Popover Menu (Export JSON / CSV) */
.lsb-menu-wrap {
  position: relative;
  display: inline-flex;
}
.lsb-menu-popover {
  position: absolute;
  top: calc(100% + 5px);
  right: 0;
  z-index: 40;
  min-width: 108px;
  padding: 4px;
  border-radius: 10px;
  background: var(--lsb-surface-solid);
  border: 0.5px solid var(--lsb-separator);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.18), var(--lsb-inner-highlight);
  display: flex;
  flex-direction: column;
  gap: 2px;
  transform-origin: top right;
  animation: lsb-tip-pop-bottom 160ms var(--lsb-ease-spring);
}
.lsb-menu-item {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--lsb-text);
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  white-space: nowrap;
  display: flex;
  align-items: center;
  transition: background var(--lsb-dur-micro) ease, color var(--lsb-dur-micro) ease;
}
.lsb-menu-item:hover {
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
}

/* Custom Apple-style Select Dropdown Menu */
.lsb-select-wrap {
  position: relative;
  display: inline-flex;
}
.lsb-select-btn {
  appearance: none;
  border: 0.5px solid var(--lsb-separator-subtle);
  background: var(--lsb-fill);
  color: var(--lsb-text);
  height: 26px;
  border-radius: 7px;
  padding: 0 8px 0 9px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 7px;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background var(--lsb-dur-micro) ease,
    border-color var(--lsb-dur-micro) ease,
    box-shadow var(--lsb-dur-micro) ease;
}
.lsb-select-btn:hover:not(:disabled) {
  background: var(--lsb-fill-hover);
}
.lsb-select-btn.is-open,
.lsb-select-btn:focus-visible {
  outline: none;
  background: var(--lsb-surface-solid);
  border-color: var(--lsb-accent);
  box-shadow: 0 0 0 3px var(--lsb-accent-soft);
}
.lsb-select-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.lsb-select-label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.lsb-select-label.is-placeholder {
  color: var(--lsb-text-tertiary);
  font-weight: 400;
}
.lsb-select-chevron {
  color: var(--lsb-text-tertiary);
  flex-shrink: 0;
  transition: transform 180ms var(--lsb-ease-out), color var(--lsb-dur-micro) ease;
}
.lsb-select-btn.is-open .lsb-select-chevron {
  transform: rotate(180deg);
  color: var(--lsb-accent);
}
.lsb-select-popover {
  position: absolute;
  top: calc(100% + 5px);
  left: 0;
  z-index: 60;
  min-width: max(100%, 108px);
  max-height: 240px;
  overflow-y: auto;
  padding: 4px;
  border-radius: 10px;
  background: var(--lsb-surface-solid);
  border: 0.5px solid var(--lsb-separator);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.18), var(--lsb-inner-highlight);
  display: flex;
  flex-direction: column;
  gap: 2px;
  transform-origin: top left;
  animation: lsb-tip-pop-bottom 160ms var(--lsb-ease-spring);
}
.lsb-select-popover.align-right {
  left: auto;
  right: 0;
  transform-origin: top right;
}
.lsb-select-popover.open-up {
  top: auto;
  bottom: calc(100% + 5px);
  transform-origin: bottom left;
  animation: lsb-tip-pop-top 160ms var(--lsb-ease-spring);
}
.lsb-select-popover.open-up.align-right {
  transform-origin: bottom right;
}
.lsb-select-item {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--lsb-text);
  height: 28px;
  padding: 0 9px;
  border-radius: 7px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  transition: background var(--lsb-dur-micro) ease, color var(--lsb-dur-micro) ease;
}
.lsb-select-item:hover {
  background: var(--lsb-fill);
}
.lsb-select-item.active {
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
  font-weight: 600;
}

/* Soft Alerts — Entrance & Danger Micro-Shake (Exaggeration) */
.lsb-alert {
  padding: 8px 11px;
  border-radius: 9px;
  font-size: 12px;
  line-height: 1.45;
  animation: lsb-alert-enter 220ms var(--lsb-ease-out);
}
.lsb-alert.warn {
  background: var(--lsb-warn-soft);
  color: var(--lsb-warn);
}
.lsb-alert.danger {
  background: var(--lsb-danger-soft);
  color: var(--lsb-danger);
  animation: lsb-alert-shake 320ms var(--lsb-ease-out);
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
table.lsb-table th.col-center,
table.lsb-table td.col-center {
  text-align: center;
}
table.lsb-table th.col-right,
table.lsb-table td.col-right {
  text-align: right;
}
table.lsb-table td.col-empty {
  text-align: center;
  padding: 18px 12px;
}
table.lsb-table th input[type="checkbox"],
table.lsb-table td input[type="checkbox"] {
  vertical-align: middle;
  margin: 0;
}
table.lsb-table td.col-center .lsb-row,
table.lsb-table td.col-center .lsb-inline-input-group {
  justify-content: center;
}
table.lsb-table td.col-center .lsb-cell-stack {
  align-items: center;
}
table.lsb-table td.col-right .lsb-row {
  justify-content: flex-end;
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
  background: var(--lsb-glass);
  font-weight: 600;
  font-size: 11.5px;
  color: var(--lsb-text-secondary);
  white-space: nowrap;
}
table.lsb-table tbody tr {
  transition: background var(--lsb-dur-micro) ease, opacity var(--lsb-dur-med) ease;
}
table.lsb-table tbody tr:hover {
  background: var(--lsb-fill);
}
table.lsb-table tr:last-child td {
  border-bottom: none;
}
table.lsb-table tr.dimmed {
  opacity: 0.52;
}
table.lsb-table tr.dimmed:hover {
  opacity: 0.88;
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
  transition:
    background var(--lsb-dur-micro) ease,
    border-color var(--lsb-dur-micro) ease,
    color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
.lsb-chip:hover:not(:disabled) {
  background: var(--lsb-fill);
  transform: translateY(-1px);
}
.lsb-chip:active:not(:disabled) {
  transform: scaleX(1.04) scaleY(0.93);
  transition-duration: 85ms;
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
  gap: 7px;
}
.lsb-stat-grid.cols-6 .lsb-stat-box {
  padding: 8px 6px 7px;
  gap: 2px;
}
.lsb-stat-grid.cols-6 .lsb-stat-label,
.lsb-stat-grid.cols-6 .lsb-stat-val,
.lsb-stat-grid.cols-6 .lsb-muted {
  white-space: nowrap;
}
.lsb-stat-grid.cols-6 .lsb-stat-val {
  font-size: 15px;
}
.lsb-panel.size-compact .lsb-stat-grid.cols-6 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.lsb-stat-box {
  position: relative;
  overflow: hidden;
  background: var(--lsb-fill);
  border-radius: 11px;
  padding: 11px 12px;
  text-align: center;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  border: 0.5px solid transparent;
  transition:
    transform var(--lsb-dur-med) var(--lsb-ease-spring),
    background var(--lsb-dur-micro) ease,
    border-color var(--lsb-dur-micro) ease;
}
.lsb-stat-box:hover {
  background: var(--lsb-fill-hover);
  transform: translateY(-1.5px);
}
.lsb-stat-box:hover .lsb-stat-val {
  transform: scale(1.03);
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
  transition: transform var(--lsb-dur-med) var(--lsb-ease-spring);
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
  backdrop-filter: blur(5px);
  -webkit-backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  animation: lsb-modal-fade 160ms var(--lsb-ease-out);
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
  box-shadow: 0 24px 58px rgba(0, 0, 0, 0.32), 0 0 0 0.5px var(--lsb-separator), var(--lsb-inner-highlight);
  animation: lsb-modal-pop 240ms var(--lsb-ease-spring);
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
  animation: lsb-follow-through 220ms var(--lsb-ease-out) 30ms backwards;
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
  animation: lsb-follow-through 220ms var(--lsb-ease-out) 55ms backwards;
}

/* HelpTip Floating Bubble (?) */
.lsb-help-wrap {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
}
.lsb-help-trigger {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  padding: 0;
  border-radius: 50%;
  border: 0.5px solid var(--lsb-separator);
  background: var(--lsb-fill);
  color: var(--lsb-text-secondary);
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  cursor: help;
  flex-shrink: 0;
  transition:
    background var(--lsb-dur-micro) ease,
    color var(--lsb-dur-micro) ease,
    border-color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
.lsb-help-trigger:hover,
.lsb-help-trigger:focus-visible {
  outline: none;
  background: var(--lsb-accent-soft);
  border-color: var(--lsb-accent);
  color: var(--lsb-accent);
  transform: scale(1.14);
}
.lsb-help-trigger:active {
  transform: scale(0.92);
}
.lsb-help-bubble {
  position: fixed;
  z-index: 2147483600;
  max-width: 248px;
  padding: 7px 10px;
  border-radius: 9px;
  background: rgba(29, 29, 31, 0.94);
  color: #f5f5f7;
  font-size: 11.5px;
  font-weight: 400;
  line-height: 1.48;
  letter-spacing: 0;
  white-space: normal;
  text-align: left;
  pointer-events: none;
  border: 0.5px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
  opacity: 0;
  visibility: hidden;
}
.theme-dark .lsb-help-bubble {
  background: rgba(52, 52, 56, 0.96);
  border-color: rgba(255, 255, 255, 0.18);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.52);
}
.lsb-help-bubble.ready {
  visibility: visible;
  opacity: 1;
}
.lsb-help-bubble.top.ready {
  transform-origin: var(--lsb-tip-arrow-x, 50%) bottom;
  animation: lsb-tip-pop-top 180ms var(--lsb-ease-spring);
}
.lsb-help-bubble.bottom.ready {
  transform-origin: var(--lsb-tip-arrow-x, 50%) top;
  animation: lsb-tip-pop-bottom 180ms var(--lsb-ease-spring);
}
.lsb-help-bubble::after {
  content: "";
  position: absolute;
  left: var(--lsb-tip-arrow-x, 50%);
  width: 8px;
  height: 8px;
  background: inherit;
  transform: translateX(-50%) rotate(45deg);
}
.lsb-help-bubble.top::after {
  bottom: -4px;
  border-right: 0.5px solid rgba(255, 255, 255, 0.14);
  border-bottom: 0.5px solid rgba(255, 255, 255, 0.14);
}
.lsb-help-bubble.bottom::after {
  top: -4px;
  border-left: 0.5px solid rgba(255, 255, 255, 0.14);
  border-top: 0.5px solid rgba(255, 255, 255, 0.14);
}

/* Disney 12 Principles Keyframes */
@keyframes lsb-panel-enter {
  0% { opacity: 0; transform: translate(10px, 16px) scale(0.92); }
  100% { opacity: 1; transform: translate(0, 0) scale(1); }
}
@keyframes lsb-fab-enter {
  0% { opacity: 0; transform: translateY(10px) scale(0.86); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes lsb-view-enter {
  0% { opacity: 0; transform: translateY(5px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes lsb-card-enter {
  0% { opacity: 0; transform: translateY(7px) scale(0.992); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes lsb-modal-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes lsb-modal-pop {
  0% { opacity: 0; transform: translateY(10px) scale(0.93); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes lsb-follow-through {
  0% { opacity: 0; transform: translateY(4px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes lsb-tip-pop-top {
  0% { opacity: 0; transform: translateY(5px) scale(0.88); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes lsb-tip-pop-bottom {
  0% { opacity: 0; transform: translateY(-5px) scale(0.88); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes lsb-check-pop {
  0% { transform: scale(0.76); }
  55% { transform: scale(1.18); }
  100% { transform: scale(1); }
}
@keyframes lsb-alert-enter {
  0% { opacity: 0; transform: translateY(-4px) scale(0.985); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes lsb-alert-shake {
  0% { opacity: 0; transform: translateX(0) scale(0.985); }
  25% { opacity: 1; transform: translateX(-3px); }
  50% { transform: translateX(3px); }
  75% { transform: translateX(-1.5px); }
  100% { transform: translateX(0) scale(1); }
}
@keyframes lsb-drawer-enter {
  0% { opacity: 0; transform: translateY(8px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes lsb-pulse-ring {
  0% { box-shadow: 0 0 0 0 rgba(0, 122, 255, 0.45); }
  70% { box-shadow: 0 0 0 6px rgba(0, 122, 255, 0); }
  100% { box-shadow: 0 0 0 0 rgba(0, 122, 255, 0); }
}
@keyframes lsb-dot-breathe {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(0.88); opacity: 0.78; }
}
@keyframes lsb-progress-sheen {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(220%); }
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

/* My Titles — Clean Apple / Linear Grouped Showcase (Zero Box-Nesting) */
.lsb-equipped-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-radius: var(--lsb-radius-card);
  background: var(--lsb-surface);
  border: 0.5px solid var(--lsb-separator);
  box-shadow: var(--lsb-inner-highlight);
}
.lsb-equipped-bar.active {
  background: linear-gradient(135deg, var(--lsb-accent-soft) 0%, var(--lsb-surface) 62%);
  border-color: rgba(0, 122, 255, 0.24);
}
.lsb-equipped-meta {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  font-size: 13px;
}
.lsb-equipped-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--lsb-success);
  box-shadow: 0 0 0 3px var(--lsb-success-soft);
  flex-shrink: 0;
}
.lsb-title-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.lsb-title-tile {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--lsb-fill);
  border: 0.5px solid transparent;
  transition:
    background var(--lsb-dur-micro) ease,
    border-color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring),
    opacity var(--lsb-dur-micro) ease;
}
.lsb-title-tile:hover {
  background: var(--lsb-fill-hover);
  transform: translateY(-1px);
}
.lsb-title-tile.is-equipped {
  background: var(--lsb-accent-soft);
  border-color: rgba(0, 122, 255, 0.32);
}
.lsb-title-tile.is-unowned {
  opacity: 0.52;
}
.lsb-title-tile.is-unowned:hover {
  opacity: 0.85;
}
.lsb-title-tile-main {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1;
}
.lsb-title-icon-badge {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--lsb-surface-solid);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  flex-shrink: 0;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}
.lsb-title-tile.dense .lsb-title-icon-badge {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  font-size: 12.5px;
}
.lsb-title-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}
.lsb-title-name-row {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
  font-size: 12.5px;
  color: var(--lsb-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lsb-title-sub {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--lsb-text-secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.lsb-title-serial {
  font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  font-weight: 600;
  color: var(--lsb-text-secondary);
}
.lsb-title-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}
.lsb-equip-btn {
  appearance: none;
  border: none;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--lsb-text-tertiary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition:
    background var(--lsb-dur-micro) ease,
    color var(--lsb-dur-micro) ease,
    box-shadow var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
.lsb-equip-btn:hover:not(:disabled) {
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
  transform: scale(1.08);
}
.lsb-equip-btn:active:not(:disabled) {
  transform: scale(0.9);
}
.lsb-equip-btn.active {
  background: var(--lsb-accent);
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(0, 122, 255, 0.28);
}
.lsb-equip-btn.active:hover:not(:disabled) {
  background: var(--lsb-warn);
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(217, 119, 6, 0.28);
}
.lsb-equip-btn:disabled {
  opacity: 0.36;
  cursor: not-allowed;
}
.lsb-icon-toggle {
  appearance: none;
  border: none;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--lsb-text-tertiary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background var(--lsb-dur-micro) ease,
    color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
.lsb-icon-toggle:hover {
  background: var(--lsb-surface-solid);
  color: var(--lsb-text);
  transform: scale(1.06);
}
.lsb-icon-toggle:active {
  transform: scale(0.9);
}
.lsb-icon-toggle.on-danger {
  background: var(--lsb-danger-soft);
  color: var(--lsb-danger);
}
.lsb-icon-toggle.on-purple {
  background: var(--lsb-dry-soft);
  color: var(--lsb-dry);
}
.lsb-keep-pill {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 5px;
  height: 24px;
  border-radius: 7px;
  background: var(--lsb-surface-solid);
  border: 0.5px solid var(--lsb-separator-subtle);
  transition: border-color var(--lsb-dur-micro) ease, background var(--lsb-dur-micro) ease;
}
.lsb-keep-pill.has-value {
  background: var(--lsb-accent-soft);
  border-color: rgba(0, 122, 255, 0.24);
}
.lsb-keep-pill:focus-within {
  border-color: var(--lsb-accent);
  box-shadow: 0 0 0 2px var(--lsb-accent-soft);
}
.lsb-keep-pill span {
  font-size: 10.5px;
  color: var(--lsb-text-tertiary);
  user-select: none;
}
.lsb-keep-pill.has-value span {
  color: var(--lsb-accent);
  font-weight: 600;
}
.lsb-keep-pill input[type="number"] {
  width: 28px;
  padding: 0 2px;
  background: transparent;
  border: none;
  box-shadow: none;
  font-size: 11.5px;
  font-weight: 600;
  text-align: center;
}
.lsb-keep-pill input[type="number"]:focus {
  background: transparent;
  border: none;
  box-shadow: none;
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
  animation: lsb-drawer-enter 180ms var(--lsb-ease-out);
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
/* Minimalist Cloud Stats Strip & Grouped Stat Tiles */
.lsb-cloud-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lsb-cloud-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 0 8px;
  border-bottom: 0.5px solid var(--lsb-separator-subtle);
  font-size: 11.5px;
  color: var(--lsb-text-secondary);
}
.lsb-cloud-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.lsb-cloud-meta strong {
  color: var(--lsb-text);
  font-weight: 600;
}
.lsb-cloud-svg {
  color: var(--lsb-text-tertiary);
  flex-shrink: 0;
}
.lsb-cloud-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.lsb-cloud-icon-btn {
  appearance: none;
  border: none;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--lsb-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    background var(--lsb-dur-micro) ease,
    color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
.lsb-cloud-icon-btn:hover:not(:disabled) {
  background: var(--lsb-fill);
  color: var(--lsb-text);
  transform: scale(1.06);
}
.lsb-cloud-icon-btn:active:not(:disabled) {
  transform: scale(0.9);
}
.lsb-cloud-icon-btn:disabled {
  color: var(--lsb-text-tertiary);
  opacity: 0.45;
  cursor: not-allowed;
}
.lsb-cloud-icon-btn.is-spinning svg {
  animation: lsb-spin 0.8s linear infinite;
}
.lsb-cloud-upload-pill {
  appearance: none;
  border: 0.5px solid rgba(0, 122, 255, 0.24);
  height: 24px;
  padding: 0 8px;
  border-radius: 7px;
  background: var(--lsb-accent-soft);
  color: var(--lsb-accent);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background var(--lsb-dur-micro) ease,
    color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring);
}
.lsb-cloud-upload-pill:hover {
  background: var(--lsb-accent);
  border-color: transparent;
  color: #ffffff;
  transform: translateY(-1px);
}
.lsb-cloud-upload-pill:active {
  transform: scale(0.94);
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

/* Grouped 3-Column Soft Stat Tile Grid */
.lsb-stat-empty {
  padding: 14px 12px;
  border-radius: 10px;
  background: var(--lsb-fill);
  color: var(--lsb-text-secondary);
  font-size: 12px;
  text-align: center;
}
.lsb-stat-groups {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.lsb-stat-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.lsb-stat-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.lsb-stat-group-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--lsb-text);
}
.lsb-stat-group-meta {
  font-size: 11px;
  color: var(--lsb-text-secondary);
  white-space: nowrap;
}
.lsb-stat-tile-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}
.lsb-panel.size-compact .lsb-stat-tile-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.lsb-stat-tile {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--lsb-fill);
  border: 0.5px solid transparent;
  transition:
    background var(--lsb-dur-micro) ease,
    border-color var(--lsb-dur-micro) ease,
    transform var(--lsb-dur-micro) var(--lsb-ease-spring),
    opacity var(--lsb-dur-micro) ease;
}
.lsb-stat-tile:hover {
  background: var(--lsb-fill-hover);
  transform: translateY(-1px);
}
.lsb-stat-tile.is-empty {
  opacity: 0.64;
}
.lsb-stat-tile.is-empty:hover {
  opacity: 1;
}
.lsb-stat-tile-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.lsb-stat-tile-name {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--lsb-text);
}
.lsb-stat-tile-icon {
  font-size: 13.5px;
  line-height: 1;
  flex-shrink: 0;
}
.lsb-stat-tile-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lsb-stat-tile-count {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--lsb-text);
  flex-shrink: 0;
  white-space: nowrap;
}
.lsb-stat-tile-count.zero {
  font-weight: 500;
  color: var(--lsb-text-tertiary);
}
.lsb-stat-tile-cards {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--lsb-text-secondary);
}
.lsb-stat-tile-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  min-height: 18px;
}
.lsb-stat-tile-cloud {
  color: var(--lsb-text-secondary);
  white-space: nowrap;
}

/* Forge Live Consume Preview & Session Strip */
.lsb-chip-count {
  font-size: 11px;
  font-weight: 700;
  opacity: 0.85;
}
.lsb-chip-count.zero {
  opacity: 0.45;
  font-weight: 500;
}
.lsb-forge-plan-box {
  padding-top: 8px;
  border-top: 0.5px solid var(--lsb-separator-subtle);
}
.lsb-forge-plan-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.lsb-forge-plan-tier {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.lsb-forge-plan-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.lsb-forge-pill-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.lsb-forge-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2.5px 8px;
  border-radius: 7px;
  background: var(--lsb-fill);
  font-size: 11.5px;
  color: var(--lsb-text);
  white-space: nowrap;
}
.lsb-forge-pill-qty {
  font-weight: 700;
  color: var(--lsb-text-secondary);
}
.lsb-forge-pill.is-warn {
  background: var(--lsb-danger-soft);
  color: var(--lsb-danger);
}
.lsb-forge-pill.is-warn .lsb-forge-pill-qty {
  color: var(--lsb-danger);
}
.lsb-forge-session-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 10px;
  border-radius: 9px;
  background: var(--lsb-fill);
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

/* Header Persistent Balance Pill & Nav Running Indicator Dot */
.lsb-balance-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
  white-space: nowrap;
  animation: lsb-balance-pop 280ms var(--lsb-ease-spring);
}
.theme-dark .lsb-balance-pill {
  background: rgba(251, 191, 36, 0.18);
  color: #fbbf24;
}
.lsb-balance-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #f59e0b;
  flex-shrink: 0;
}
.lsb-seg-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}
.lsb-tab-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
.lsb-tab-dot.running {
  background: var(--lsb-accent);
  animation: lsb-pulse-ring 1.8s var(--lsb-ease-out) infinite;
}
.lsb-tab-dot.bg {
  background: var(--lsb-success);
  box-shadow: 0 0 0 2px var(--lsb-success-soft);
  animation: lsb-dot-breathe 2s var(--lsb-ease-in-out) infinite;
}
.lsb-tab-dot.paused {
  background: var(--lsb-warn);
}

/* Floating Glass Toast Stack */
.lsb-toast-stack {
  position: fixed;
  top: 54px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 160;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  width: min(440px, calc(100% - 28px));
  pointer-events: none;
}
.lsb-toast {
  pointer-events: auto;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  padding: 7px 12px;
  border-radius: 999px;
  background: rgba(29, 29, 31, 0.92);
  backdrop-filter: blur(16px) saturate(160%);
  -webkit-backdrop-filter: blur(16px) saturate(160%);
  color: #f5f5f7;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.35;
  border: 0.5px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.24);
  animation: lsb-toast-enter 220ms var(--lsb-ease-spring);
}
.theme-dark .lsb-toast {
  background: rgba(54, 54, 58, 0.95);
  border-color: rgba(255, 255, 255, 0.18);
}
.lsb-toast-icon {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 800;
  flex-shrink: 0;
}
.lsb-toast.success .lsb-toast-icon { background: var(--lsb-success); color: #ffffff; }
.lsb-toast.warn .lsb-toast-icon { background: var(--lsb-warn); color: #ffffff; }
.lsb-toast.error .lsb-toast-icon { background: var(--lsb-danger); color: #ffffff; }
.lsb-toast.dryrun .lsb-toast-icon { background: var(--lsb-dry); color: #ffffff; }
.lsb-toast.info .lsb-toast-icon { background: var(--lsb-accent); color: #ffffff; }
.lsb-toast-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Inline Probability Micro-Bar */
.lsb-prob-cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 72px;
}
.lsb-prob-bar-track {
  width: 100%;
  height: 3px;
  border-radius: 999px;
  background: var(--lsb-fill);
  overflow: hidden;
}
.lsb-prob-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 320ms var(--lsb-ease-out);
}
.lsb-prob-bar-fill.ur { background: #ff2d55; }
.lsb-prob-bar-fill.ssr { background: #f59e0b; }
.lsb-prob-bar-fill.sr { background: #af52de; }
.lsb-prob-bar-fill.r { background: #007aff; }
.lsb-prob-bar-fill.n { background: #8e8e93; }

/* Inline Loading Spinner & Table Skeleton Shimmer */
.lsb-spinner {
  display: inline-block;
  flex-shrink: 0;
  animation: lsb-spin 0.72s linear infinite;
}
.lsb-skeleton-row:hover {
  background: transparent !important;
}
.lsb-skeleton-bar {
  display: inline-block;
  height: 12px;
  border-radius: 6px;
  background: linear-gradient(
    90deg,
    var(--lsb-fill) 25%,
    var(--lsb-fill-hover) 50%,
    var(--lsb-fill) 75%
  );
  background-size: 220% 100%;
  animation: lsb-shimmer 1.25s var(--lsb-ease-in-out) infinite;
}
@keyframes lsb-spin {
  to { transform: rotate(360deg); }
}
@keyframes lsb-shimmer {
  0% { background-position: 100% 0; }
  100% { background-position: -100% 0; }
}
@keyframes lsb-toast-enter {
  0% { opacity: 0; transform: translateY(-8px) scale(0.92); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes lsb-balance-pop {
  0% { transform: scale(0.92); }
  55% { transform: scale(1.07); }
  100% { transform: scale(1); }
}

/* Respect OS reduced-motion preference */
@media (prefers-reduced-motion: reduce) {
  .lsb-root *,
  .lsb-root *::before,
  .lsb-root *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;
