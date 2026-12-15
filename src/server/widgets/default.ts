import { widgetPayload } from './publisher';

export const discoveryWidget = widgetPayload.parse({
  widget_key: 'engineering-discovery',
  batch_id: null,
  label: 'هندِسها',
  headline: 'مختبرك الهندسي داخل الصف',
  rows: [
    { lead: 'المختبرات', text: 'جرّب المحاكاة', value: 'الطاقة' },
    { lead: 'الأبحاث', text: 'ناقش أفكارك الهندسية', value: 'AI' },
  ],
  actions: [
    { label: 'اكتشف الطاقة', path: '/?view=atlas', style: 'primary' },
    { label: 'الأبحاث', path: '/?view=research', style: 'secondary' },
  ],
  open_path: '/?view=atlas',
  theme: { background: '#111B30', text: '#FFFFFF', accent: '#79BCFF' },
  template_version: 1,
});
export const discoveryKey = 'global:' + discoveryWidget.widget_key;
