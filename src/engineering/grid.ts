import { z } from 'zod';

export const kinds = ['solar', 'wind', 'battery', 'load', 'grid', 'bus'] as const;
export type GridKind = typeof kinds[number];
const id = z.string().regex(/^[\w-]{1,60}$/);
export const gridSchema = z.strictObject({
  nodes: z.array(z.strictObject({
    id, kind: z.enum(kinds), kw: z.number().min(-100_000).max(100_000),
    position: z.strictObject({ x: z.number().min(-100_000).max(100_000), y: z.number().min(-100_000).max(100_000) }),
  })).max(60),
  edges: z.array(z.strictObject({ id, source: id, target: id })).max(150),
}).superRefine(({ nodes, edges }, context) => {
  const nodesById = new Map(nodes.map(n => [n.id, n]));
  const links = new Set(edges.map(e => [e.source, e.target].sort().join(':')));
  if (nodesById.size !== nodes.length || new Set(edges.map(e => e.id)).size !== edges.length || links.size !== edges.length
      || edges.some(e => e.source === e.target || !nodesById.has(e.source) || !nodesById.has(e.target))
      || nodes.some(n => n.kind === 'bus' ? n.kw !== 0 : !['battery', 'grid'].includes(n.kind) && n.kw < 0)) {
    context.addIssue({ code: 'custom', message: 'Invalid grid topology or power' });
  }
});
export type GridDesign = z.infer<typeof gridSchema>;

export function balance(design: GridDesign) {
  const links = new Map(design.nodes.map(n => [n.id, new Set<string>()]));
  const buses = new Set(design.nodes.filter(n => n.kind === 'bus').map(n => n.id));
  for (const { source, target } of design.edges) {
    links.get(source)?.add(target);
    links.get(target)?.add(source);
  }

  const seen = new Set<string>(), connected = new Set<string>(), energized = new Set<string>();
  let generation = 0, demand = 0, surplus = 0, deficit = 0;
  const nodeById = new Map(design.nodes.map(node => [node.id, node]));
  for (const node of design.nodes) {
    if (seen.has(node.id)) continue;
    const component = new Set([node.id]);
    for (const key of component) {
      seen.add(key);
      for (const neighbor of links.get(key) ?? []) component.add(neighbor);
    }
    if (![...component].some(key => buses.has(key))) continue;
    let supply = 0, use = 0;
    for (const key of component) {
      connected.add(key);
      const member = nodeById.get(key)!;
      const contribution = member.kind === 'load' ? -member.kw : member.kw;
      supply += Math.max(0, contribution);
      use += Math.max(0, -contribution);
    }
    generation += supply;
    if (supply > 0) for (const key of component) energized.add(key);
    demand += use;
    surplus += Math.max(0, supply - use);
    deficit += Math.max(0, use - supply);
  }
  return { generation, demand, surplus, deficit, connected, energized };
}

export const exampleGrid: GridDesign = {
  nodes: [
    { id: 'solar', kind: 'solar', kw: 6.6, position: { x: 0, y: 0 } },
    { id: 'wind', kind: 'wind', kw: 2.2, position: { x: 0, y: 130 } },
    { id: 'bus', kind: 'bus', kw: 0, position: { x: 240, y: 66 } },
    { id: 'load', kind: 'load', kw: 5, position: { x: 480, y: 66 } },
  ],
  edges: [
    { id: 'solar-bus', source: 'solar', target: 'bus' },
    { id: 'wind-bus', source: 'wind', target: 'bus' },
    { id: 'bus-load', source: 'bus', target: 'load' },
  ],
};
