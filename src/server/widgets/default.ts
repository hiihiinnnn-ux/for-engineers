import { widgetPayload } from './publisher';

// Minimal v1 host template: host supplies registered name and icon.
// Optional deep links and rows are intentionally omitted until host acceptance.
export const discoveryWidget = widgetPayload.parse({
  widget_key: 'engineering-discovery',
  batch_id: null,
  label: 'المختبرات',
  headline: 'جرّب مختبرات الطاقة والمحاكاة الهندسية',
  theme: { background: '#111B30', text: '#FFFFFF', accent: '#79BCFF' },
  template_version: 1,
});
export const discoveryKey = 'global:' + discoveryWidget.widget_key;
