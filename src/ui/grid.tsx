'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  applyEdgeChanges, applyNodeChanges, Background, Controls, Handle, Position, ReactFlow,
  type Connection, type Edge, type Node, type NodeProps, type OnEdgesChange, type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Network, Plus, Save, Trash2 } from 'lucide-react';
import { balance, exampleGrid, gridSchema, kinds, type GridDesign, type GridKind } from '@/engineering/grid';
import { json, type Identity, type WorkspaceData } from './api';
import { stations, tr, type Language, type Pair } from './copy';
import { PageHeading } from './labs';

const gridLabels: Record<GridKind, Pair> = {
  solar: ['شمسي', 'Solar'], wind: ['رياح', 'Wind'], battery: ['بطارية', 'Battery'],
  load: ['حمل', 'Load'], grid: ['ربط خارجي', 'Grid connection'], bus: ['ناقل', 'Energy bus'],
};
type GridNode = Node<{ label: string; kind: GridKind; kw: number }, 'energy'>;
function EnergyNode({ data }: NodeProps<GridNode>) {
  return <div className="grid-node"><Handle type="target" position={Position.Left} /><strong>{data.label}</strong><small dir="ltr">{data.kw} kW</small><Handle type="source" position={Position.Right} /></div>;
}
const nodeTypes = { energy: EnergyNode };

export function Grid({ language, data, identity, refresh }: { language: Language; data: WorkspaceData; identity?: Identity; refresh: () => Promise<void> }) {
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
  const nodes = useMemo(() => nodeState.map(node => ({ ...node, data: { ...node.data, label: tr(language, gridLabels[node.data.kind]) } })), [language, nodeState]);
  const design = useMemo<GridDesign>(() => ({
    nodes: nodes.map(n => ({ id: n.id, kind: n.data.kind, kw: n.data.kw, position: n.position })),
    edges: edgeState.map(({ id, source, target }) => ({ id, source, target })),
  }), [nodes, edgeState]);
  const totals = balance(design);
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
    <div className="panel">
      <div className="metrics">
        {([['generation', t('إمداد', 'Supply')], ['demand', t('طلب', 'Demand')], ['surplus', t('فائض', 'Surplus')], ['deficit', t('عجز', 'Deficit')]] as const)
          .map(([key, label]) => <div className="metric" key={key}><span>{label}</span><strong dir="ltr">{Number(totals[key].toFixed(3))}<small>kW</small></strong></div>)}
      </div>
      <div className="grid-tools">
        <label className="field"><span>{t('نوع المكوّن', 'Component type')}</span><select value={kind} onChange={event => setKind(event.target.value as GridKind)}>
          {kinds.map(key => <option value={key} key={key}>{tr(language, gridLabels[key])}</option>)}</select></label>
        <button className="button primary self-end" onClick={add} disabled={nodes.length >= 60}><Plus size={17} />{t('أضف مكوّناً', 'Add component')}</button>
        {identity?.authenticated && <><label className="field"><span>{t('مشروع الشبكة', 'Grid project')}</span>
          <select value={projectId} onChange={event => load(event.target.value)}><option value="">{t('اختر مشروعاً', 'Choose project')}</option>
            {data.projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <button className="button quiet self-end" disabled={!projectId || saving} aria-busy={saving} onClick={save}><Save size={17} />{t('احفظ الشبكة', 'Save grid')}</button></>}
      </div>
      {status && <p className="message" role="status">{status}</p>}
      <div className="grid-editor" dir="ltr">
        <ReactFlow<GridNode, Edge> key={fitKey} colorMode="dark" nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView
          minZoom={0.2} maxZoom={2.3} nodesConnectable onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
          onNodesDelete={deleted => {
            const ids = new Set(deleted.map(node => node.id));
            setEdges(current => current.filter(edge => !ids.has(edge.source) && !ids.has(edge.target)));
          }}
          onConnect={connect} onNodeClick={(_, node) => setSelected(node.id)}
          aria-label={t('مخطط شبكة الطاقة', 'Energy grid diagram')}><Background gap={23} color="#3b4d6d" /><Controls /></ReactFlow>
      </div>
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
      <p>{t('مثال تعليمي. تُحسب الشبكات المتصلة بناقل فقط. تشير القدرة السالبة للبطارية إلى الشحن وللربط إلى التصدير. حركة الخطوط توضّح الاتصال ولا تحسب تدفق الأحمال.',
        'Educational example. Only islands connected to an energy bus count. Negative storage power denotes charging, and negative grid power denotes export. Animated connections illustrate topology without solving load flow.')}</p>
    </div>
  </div>;
}
