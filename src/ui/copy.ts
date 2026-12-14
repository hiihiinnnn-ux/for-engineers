import { Atom, BatteryCharging, Boxes, ChartNoAxesCombined, FlaskConical, FolderOpen, Globe2, LayoutGrid, Network, Settings2, Sun, Thermometer, Wind } from 'lucide-react';

export type Language = 'ar' | 'en';
export type Pair = readonly [string, string];
export const tr = (language: Language, copy: Pair) => copy[language === 'ar' ? 0 : 1];

export const stations = {
  home: { name: ['مركز القيادة', 'Command Center'], icon: LayoutGrid },
  solar: { name: ['استوديو الطاقة الشمسية', 'Solar Engineering Studio'], icon: Sun, desc: ['احسب إنتاج الألواح وتأثير الحرارة والاتجاه.', 'Model PV yield, temperature, and orientation.'], tone: 'solar' },
  wind: { name: ['مختبر طاقة الرياح', 'Wind Engineering Lab'], icon: Wind, desc: ['حلّل قدرة التوربين ومنحنى التشغيل.', 'Explore turbine output and its operating curve.'], tone: 'wind' },
  battery: { name: ['مختبر تخزين الطاقة', 'Battery & Storage Lab'], icon: BatteryCharging, desc: ['اختبر السعة الاحتياطية وزمن التشغيل.', 'Estimate reserve energy and runtime.'], tone: 'battery' },
  grid: { name: ['مصمم الشبكات', 'Grid Builder'], icon: Network, desc: ['اربط المكونات وافحص توازن القدرة.', 'Connect components and inspect power balance.'], tone: 'grid' },
  thermal: { name: ['مختبر الهندسة الحرارية', 'Thermal Engineering Lab'], icon: Thermometer, desc: ['جرّب التوصيل الحراري عبر جدار مستوٍ.', 'Explore steady heat conduction through a wall.'], tone: 'thermal' },
  atlas: { name: ['أطلس الطاقة', 'Energy Atlas'], icon: Globe2, desc: ['استكشف بيانات الإشعاع والطقس حسب الموقع.', 'Explore location-based solar and weather data.'], tone: 'atlas' },
  research: { name: ['ابحث يا مهندسنا', "Engineer's Research Studio"], icon: Atom },
  projects: { name: ['مشاريعي الهندسية', 'My Engineering Projects'], icon: FolderOpen },
  results: { name: ['التجارب والنتائج', 'Experiments & Results'], icon: ChartNoAxesCombined },
  settings: { name: ['الإعدادات', 'Settings'], icon: Settings2 },
} as const;

export type View = keyof typeof stations;
export const labViews = ['solar', 'wind', 'battery', 'grid', 'thermal', 'atlas'] as const;
export const navGroups = [
  { label: ['مساحة العمل', 'WORKSPACE'], views: ['home'] },
  { label: ['المختبرات الهندسية', 'ENGINEERING LABS'], views: labViews },
  { label: ['البحث والمشاريع', 'RESEARCH & PROJECTS'], views: ['research', 'projects', 'results'] },
] as const;
export const mobileNav = ['home', 'solar', 'research', 'projects'] as const;
export { Boxes, FlaskConical };
