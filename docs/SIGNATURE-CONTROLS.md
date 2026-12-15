# EL signature controls

The neutral, tactile visual direction is shared across the engineering workspace and the existing EL design language. Primary actions use silver metal, dark text and a restrained blue-to-steel-to-crimson rim. Secondary actions use dark graphite, circular icon controls and gentle press feedback. Scientific visuals and module-specific accents remain unchanged. No action, permission, simulation formula, or network contract changes.

Mobile controls should be at least 44 CSS pixels high where practical; use native buttons, preserve accessible names, keyboard focus, disabled and pressed states, and avoid hover-only feedback. Reduced motion removes decorative sweeps and scaling. Verify portrait RTL and LTR, small widths, scroll and layout stability, native WebViews and contrast before release.

The style is deliberately isolated in signature-controls.css and imported after portrait.css. Do not restore the old blue rectangular primary styling or copy third-party game assets.
