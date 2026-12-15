'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  applyEdgeChanges, applyNodeChanges, Background, Controls, Handle, Position, ReactFlow, useNodesInitialized, useReactFlow,
  type Connection, type Edge, type Node, type NodeProps, type OnEdgesChange, type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Atom, BatteryCharging, ChevronDown, CircuitBoard, Network, PlugZap, Plus, Save, Sun, Trash2, Wind, Zap } from 'lucide-react';
import { balance, exampleGrid, gridSchema, kinds, type GridDesign, type GridKind } from '@/engineering/grid';
import { dispatchSettings, exampleDispatch, modelDispatch, type DispatchSettings } from '@/engineering/dispatch';
import { json, type Identity, type WorkspaceData } from './api';
import { stations, tr, type Language, type Pair } from './copy';
import { PageHeading } from './labs';
import type { ResearchHandoff } from './workspace';

const gridLabels: Record<GridKind, Pair> = {
  solar: ['شمسي', 'Solar'], wind: ['رياح', 'Wind'], battery: ['بطارية', 'Battery'],
  load: ['حمل', 'Load'], grid: ['ربط خارجي', 'Grid connection'], bus: ['ناقل', 'Energy bus'],
};
type GridNode = Node<{ label: string; kind: GridKind; kw: number }, 'energy'>;
const equipment = { solar: Sun, wind: Wind, battery: BatteryCharging, load: PlugZap, grid: Zap, bus: CircuitBoard };
function EnergyNode({ data }: NodeProps<GridNode>) {
  const Icon = equipment[data.kind];
  return <div className={'grid-node component-' + data.kind}><Handle type="target" position={Position.Left} /><Icon size={24} /><div><strong>{data.label}</strong><small dir="ltr">{data.kw} kW</small></div><Handle type="source" position={Position.Right} /></div>;
}
const nodeTypes = { energy: EnergyNode };

function FitMeasuredGrid() {
  const ready = useNodesInitialized();
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (!ready) return;
    // Fitting within ResizeObserver delivery can resize observed nodes in WebKit.
    const frame = requestAnimationFrame(() => { void fitView({ padding:.14, duration:0 }); });
    return () => cancelAnimationFrame(frame);
  }, [ready, fitView]);
  return null;
}

export function Grid({ language, data, identity, refresh, onResearch }: { language: Language; data: WorkspaceData; identity?: Identity; refresh: () => Promise<void>; onResearch: (payload: ResearchHandoff) => void }) {
  const t = (ar: string, en: string) => tr(language, [ar, en]);
  const [nodeState, setNodes] = useState<GridNode[]>(() => exampleGrid.nodes.map(({ id, position, kind, kw }) => ({
    id, position, type: 'energy', data: { kind, kw, label: tr(language, gridLabels[kind]) },
  })));
  const [edgeState, setEdges] = useState<Edge[]>(exampleGrid.edges);
  const [projectId, setProjectId] = useState('');
  const [kind, setKind] = useState<GridKind>('solar');
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const [scenario, setScenario] = useState<DispatchSettings>(exampleDispatch);
  const nodes = useMemo(() => nodeState.map(node => ({ ...node, data: { ...node.data, label: tr(language, gridLabels[node.data.kind]) } })), [language, nodeState]);
  const design = useMemo<GridDesign>(() => ({
    nodes: nodes.map(n => ({ id: n.id, kind: n.data.kind, kw: n.data.kw, position: n.position })),
    edges: edgeState.map(({ id, source, target }) => ({ id, source, target })),
  }), [nodes, edgeState]);
  const totals = balance(design);
  const parsedScenario = dispatchSettings.safeParse(scenario);
  const dispatch = useMemo(() => {
    const validated = dispatchSettings.safeParse(scenario);
    if (!validated.success) return null;
    try { return modelDispatch(gridSchema.parse(design), validated.data); } catch { return null; }
  }, [design, scenario]);
  const active = nodes.find(node => node.id === selected);
  const onNodesChange: OnNodesChange<GridNode> = useCallback(changes => setNodes(current => applyNodeChanges(changes, current)), []);
  const onEdgesChange: OnEdgesChange<Edge> = useCallback(changes => setEdges(current => applyEdgeChanges(changes, current)), []);

  const connect = (connection: Pick<Connection, 'source' | 'target'>) => {
    const { source, target } = connection;
    if (!source || !target || source === target || edgeState.length >= 150 || edgeState.some(e =>
      e.source === source && e.target === target || e.target === source && e.source === target)) return;
    setEdges(current => [...current, { id: crypto.randomUUID(), source, target }]);
  };

  function add() {
    if (nodes.length >= 60) return;
    const id = crypto.randomUUID();
    setNodes(existing => [...existing, { id, type: 'energy', position: { x: 200 + nodes.length % 4 * 46, y: 240 + Math.floor(nodes.length / 4) * 45 },
      data: { kind, kw: kind === 'bus' ? 0 : 1, label: tr(language, gridLabels[kind]) } }]);
    setSelected(id);
    setFitKey(key => key + 1);
  }

  function load(id: string) {
    setProjectId(id); setStatus(''); setSource(''); setTarget(''); setSelected('');
    const result = gridSchema.safeParse(data.projects.find(p => p.id === id)?.grid?.design);
    if (!result.success) return;
    setNodes(result.data.nodes.map(({ id, position, kind, kw }) => ({ id, position, type: 'energy', data: { kind, kw, label: tr(language, gridLabels[kind]) } })));
    setEdges(result.data.edges);
    setFitKey(key => key + 1);
  }

  async function save() {
    setSaving(true);
    try {
      await json('/api/workspace', { action: 'grid', projectId, design });
      await refresh();
      setStatus(t('حُفظ تصميم الشبكة.', 'Grid design saved.'));
    } catch { setStatus(t('تعذر حفظ التصميم.', 'Could not save the grid.')); }
    finally { setSaving(false); }
  }

  const edges = edgeState.filter(e => nodes.some(n => n.id === e.source) && nodes.some(n => n.id === e.target))
    .map(e => ({ ...e, animated: totals.energized.has(e.source), style: { stroke: totals.connected.has(e.source) ? '#6cb8ff' : '#6a778e', strokeWidth: 2 } }));

  return <div className="tone-grid">
    <PageHeading title={tr(language, stations.grid.name)} detail={tr(language, stations.grid.desc)} icon={Network} />
    <div data-tour="grid-components" className="grid-workbench">
      <div className="grid-command"><span className="status-label"><span className="signal" />{t('توازن القدرة', 'POWER BALANCE')}</span><Network size={18} /></div>
      <div className="metrics grid-metrics">
        {([['generation', t('إمداد', 'Supply')], ['demand', t('طلب', 'Demand')], ['surplus', t('فائض', 'Surplus')], ['deficit', t('عجز', 'Deficit')]] as const)
          .map(([key, label]) => <div className="metric" key={key}><span>{label}</span><strong dir="ltr">{Number(totals[key].toFixed(3))}<small>kW</small></strong></div>)}
      </div>
      <div className="grid-editor" dir="ltr">
        <ReactFlow<GridNode, Edge> key={fitKey} colorMode="dark" nodes={nodes} edges={edges} nodeTypes={nodeTypes}
          minZoom={0.2} maxZoom={2.3} nodesConnectable onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
          onNodesDelete={deleted => {
            const ids = new Set(deleted.map(node => node.id));
            setEdges(current => current.filter(edge => !ids.has(edge.source) && !ids.has(edge.target)));
          }}
          onConnect={connect} onNodeClick={(_, node) => setSelected(node.id)}
          aria-label={t('مخطط شبكة الطاقة', 'Energy grid diagram')}><FitMeasuredGrid /><Background gap={23} color="#3b4d6d" /><Controls /></ReactFlow>
      </div>
      <div className="grid-tools grid-add">
        <label className="field"><span>{t('نوع المكوّن', 'Component type')}</span><select value={kind} onChange={event => setKind(event.target.value as GridKind)}>
          {kinds.map(key => <option value={key} key={key}>{tr(language, gridLabels[key])}</option>)}</select></label>
        <button className="button primary self-end" onClick={add} disabled={nodes.length >= 60}><Plus size={17} />{t('أضف مكوّناً', 'Add component')}</button>
        {identity?.authenticated && <><label className="field"><span>{t('مشروع الشبكة', 'Grid project')}</span>
          <select value={projectId} onChange={event => load(event.target.value)}><option value="">{t('اختر مشروعاً', 'Choose project')}</option>
            {data.projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <button className="button quiet self-end" disabled={!projectId || saving} aria-busy={saving} onClick={save}><Save size={17} />{t('احفظ الشبكة', 'Save grid')}</button></>}
      </div>
      {status && <p className="message" role="status">{status}</p>}
      <div className="grid-controls">
        <div className="grid-tools">
          <label className="field">{t('المصدر', 'From')}<select value={source} onChange={event => setSource(event.target.value)}><option value="">—</option>
            {nodes.map(n => <option value={n.id} key={n.id}>{n.data.label} · {n.id.slice(0, 6)}</option>)}</select></label>
          <label className="field">{t('الوجهة', 'To')}<select value={target} onChange={event => setTarget(event.target.value)}><option value="">—</option>
            {nodes.map(n => <option value={n.id} key={n.id}>{n.data.label} · {n.id.slice(0, 6)}</option>)}</select></label>
          <button className="button quiet self-end" disabled={!source || !target || source === target} onClick={() => connect({ source, target })}>{t('اربط المكونات', 'Connect components')}</button>
          <label className="field">{t('تعديل المكوّن', 'Edit component')}<select value={selected} onChange={event => setSelected(event.target.value)}><option value="">—</option>
            {nodes.map(n => <option value={n.id} key={n.id}>{n.data.label} · {n.id.slice(0, 6)}</option>)}</select></label>
          {active && <><label className="field">{t('القدرة (kW)', 'Power (kW)')}<input type="number" step="any" dir="ltr" value={active.data.kw} disabled={active.data.kind === 'bus'} onChange={event => {
            const value = event.currentTarget.valueAsNumber;
            if (!Number.isFinite(value)) return;
            const floor = ['grid', 'battery'].includes(active.data.kind) ? -100_000 : 0;
            const kw = Math.max(floor, Math.min(100_000, value));
            setNodes(list => list.map(n => n.id === active.id ? { ...n, data: { ...n.data, kw } } : n));
          }} /></label>
          <button className="button quiet self-end" onClick={() => {
            setNodes(list => list.filter(n => n.id !== active.id));
            setEdges(list => list.filter(e => e.source !== active.id && e.target !== active.id));
            if (source === active.id) setSource('');
            if (target === active.id) setTarget('');
            setSelected('');
          }}><Trash2 size={16} />{t('احذف المكوّن', 'Remove component')}</button></>}
        </div>
      </div>
      <p className="grid-note">{t('مثال تعليمي. تُحسب الشبكات المتصلة بناقل فقط. تشير القدرة السالبة للبطارية إلى الشحن وللربط إلى التصدير. حركة الخطوط توضّح الاتصال ولا تحسب تدفق الأحمال.',
        'Educational example. Only islands connected to an energy bus count. Negative storage power denotes charging, and negative grid power denotes export. Animated connections illustrate topology without solving load flow.')}</p>
    </div>
    <details data-tour="grid-dispatch" className="control-drawer dispatch-drawer">
      <summary>{t('محاكاة توزيع الطاقة', 'Energy dispatch scenario')}<ChevronDown size={16} /></summary>
      <p>{t('ناقل واحد. يحدد توصيل البطارية أو الشبكة إمكان استخدامها في النموذج.', 'One bus. Connected storage and grid components make those resources available to the model.')}</p>
      <div className="field-grid">
        {([['durationHours', t('الفترة (h)', 'Duration (h)')], ['capacityKWh', t('السعة (kWh)', 'Capacity (kWh)')], ['initialSOC', t('الشحن الأولي (0–1)', 'Initial charge (0–1)')], ['maxPowerKW', t('حد قدرة البطارية (kW)', 'Battery power limit (kW)')]] as const).map(([key,label]) => <label className="field" key={key}>{label}<input type="number" step="any" dir="ltr" value={Number.isFinite(scenario[key]) ? scenario[key] : ''} onChange={event => setScenario({ ...scenario, [key]: event.target.valueAsNumber })} /></label>)}
      </div>
      {dispatch && parsedScenario.success ? <><div className="metrics">
        {([['servedLoadKWh', t('طاقة مخدومة', 'Served load')], ['unservedKWh', t('طاقة غير مخدومة', 'Unserved load')], ['curtailedKWh', t('طاقة فائضة مهدرة', 'Curtailed energy')], ['gridImportKWh', t('استيراد الشبكة', 'Grid import')]] as const).map(([key,label]) => <div className="metric" key={key}><span>{label}</span><strong dir="ltr">{Number(dispatch.totals[key].toFixed(3))}<small>kWh</small></strong></div>)}
      </div><button className="button quiet" onClick={() => onResearch({ design, settings: parsedScenario.data })}><Atom size={17} />{t('أرسل النموذج للأبحاث', 'Send dispatch to Research')}</button></> : <p role="status">{t('تحقق من الإعدادات ومن وجود ناقل واحد.', 'Check the settings and connect a single bus.')}</p>}
    </details>
  </div>;
}
