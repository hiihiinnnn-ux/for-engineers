import { Atom, BatteryCharging, ChartNoAxesCombined, FolderOpen, Globe2, LayoutGrid, Network, Settings2, Sun, Thermometer, Wind } from 'lucide-react';

export type Language = 'ar' | 'en';
export type Pair = readonly [string, string];
export const tr = (language: Language, copy: Pair) => copy[language === 'ar' ? 0 : 1];

export const stations = {
  home: { name: ['مركز القيادة', 'Command Center'], icon: LayoutGrid },
  solar: { name: ['سخّر الشمس', 'Solar Engineering Studio'], icon: Sun, desc: ['احسب إنتاج الألواح وتأثير الحرارة والاتجاه.', 'Model PV yield, temperature, and orientation.'], tone: 'solar' },
  wind: { name: ['روّض الرياح', 'Wind Engineering Lab'], icon: Wind, desc: ['حلّل قدرة التوربين ومنحنى التشغيل.', 'Explore turbine output and its operating curve.'], tone: 'wind' },
  battery: { name: ['خزّن الطاقة', 'Battery & Storage Lab'], icon: BatteryCharging, desc: ['اختبر السعة الاحتياطية وزمن التشغيل.', 'Estimate reserve energy and runtime.'], tone: 'battery' },
  grid: { name: ['ابنِ منظومتك', 'Grid Builder'], icon: Network, desc: ['اربط المكونات وافحص توازن القدرة.', 'Connect components and inspect power balance.'], tone: 'grid' },
  thermal: { name: ['تحكّم بالحرارة', 'Thermal Engineering Lab'], icon: Thermometer, desc: ['جرّب التوصيل الحراري عبر جدار مستوٍ.', 'Explore steady heat conduction through a wall.'], tone: 'thermal' },
  atlas: { name: ['اكتشف الطاقة', 'Energy Atlas'], icon: Globe2, desc: ['استكشف بيانات الإشعاع والطقس حسب الموقع.', 'Explore location-based solar and weather data.'], tone: 'atlas' },
  research: { name: ['ابحث يا مهندسنا', "Engineer's Research Studio"], icon: Atom },
  projects: { name: ['بصمتك الهندسية', 'My Engineering Projects'], icon: FolderOpen },
  results: { name: ['جرّبها بنفسك', 'Experiments & Results'], icon: ChartNoAxesCombined },
  settings: { name: ['الإعدادات', 'Settings'], icon: Settings2 },
} as const;

export type View = keyof typeof stations;
export const labViews = ['solar', 'wind', 'battery', 'grid', 'thermal', 'atlas'] as const;
export const navGroups = [
  { label: ['مساحة العمل', 'WORKSPACE'], views: ['home'] },
  { label: ['المختبرات الهندسية', 'ENGINEERING LABS'], views: labViews },
  { label: ['البحث والمشاريع', 'RESEARCH & PROJECTS'], views: ['research', 'projects', 'results'] },
] as const;
