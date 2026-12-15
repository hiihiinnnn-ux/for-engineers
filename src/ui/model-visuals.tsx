'use client';

import { useId, type CSSProperties } from 'react';

export type Visual = 'solar' | 'wind' | 'battery' | 'thermal' | 'grid' | 'atlas' | 'research';
type Props = { kind: Visual; values?: Record<string, number>; output?: Record<string, number | null>; charging?: boolean; label?: string; className?: string };

const range = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const specks = Array.from({ length: 22 }, (_, i) => ({
  x: 32 + (i * 73 % 285), y: 28 + (i * 43 % 118), delay: -(i * 0.29 % 4),
}));

export function ModelVisual({ kind, values = {}, output = {}, charging = false, label, className }: Props) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  const ref = (name: string) => 'url(#' + id + name + ')';
  const solar = range(values.peakSunHours ?? 5, 0, 24);
  const facing = (values.orientationFactor ?? 1) * 37 - 30;
  const wind = values.windSpeedMS ?? 8;
  const spinning = wind >= (values.cutInMS ?? 3) && wind < (values.cutOutMS ?? 25) && (output.estimatedOutputKW ?? 1) > 0;
  const soc = range(values.initialSOC ?? 0.8, 0, 1);
  const reserve = range(values.minimumSOC ?? 0.2, 0, 1);
  const heat = values.hotC === undefined ? 10 : values.hotC - values.coldC;
  const transfers = (output.heatFlowW ?? heat) > 0;
  const movement = kind === 'solar' ? solar > 0 && (output.adjustedDaily ?? 1) > 0
    : kind === 'wind' ? spinning : kind === 'battery' ? charging ? (output.chargeHours ?? 0) > 0 : (output.runtimeHours ?? 1) > 0
    : kind === 'thermal' ? transfers : true;
  const [panelTop, panelBottom, panelShear] = [65 + facing * 0.58, 134 - facing * 0.1, facing * 0.92];
  const panelPoint = (u: number, v: number) => [69 + 167 * u + panelShear * v, panelTop + 15 * u + (panelBottom - panelTop) * v].join(',');
  const color = kind === 'thermal' ? '#ff737e' : kind === 'battery' ? '#adcaff' : '#7dd3ff';
  return <svg className={'model-art ' + (className ?? '') + ' ' + kind} viewBox="0 0 360 210"
    role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label} data-moving={movement}
    style={{ '--rotor-period': 15 / range(wind, 1, 28) + 's', '--heat': range(heat / 35, 0, 1) } as CSSProperties}>
    <defs>
      <linearGradient id={id + 'metal'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#d4f5ff" /><stop offset=".29" stopColor="#7dacdf" /><stop offset=".56" stopColor="#253b64" /><stop offset="1" stopColor="#a9cfe8" /></linearGradient>
      <linearGradient id={id + 'panel'} x1="0" y1="0" x2=".75" y2="1"><stop stopColor="#3d85cd" /><stop offset=".38" stopColor="#183b83" /><stop offset=".57" stopColor="#0c1d4a" /><stop offset="1" stopColor="#2e5ca1" /></linearGradient>
      <linearGradient id={id + 'heat'}><stop stopColor={heat > 0 ? '#ff737e' : '#78b4fa'} /><stop offset=".46" stopColor="#7b73ad" /><stop offset="1" stopColor="#78b4fa" /></linearGradient>
      <radialGradient id={id + 'halo'}><stop stopColor={color} stopOpacity=".7" /><stop offset=".43" stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity="0" /></radialGradient>
      <pattern id={id + 'dots'} width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#6baeff" opacity=".27" /></pattern>
    </defs>
    <ellipse cx="180" cy="106" rx="150" ry="98" fill={ref('halo')} opacity=".26" />
    <path d="M24 137 177 81l158 57-154 54Z" fill={ref('dots')} opacity=".9" />
    <g stroke={color} strokeWidth=".65" fill="none" opacity=".3">
      <ellipse cx="180" cy="156" rx="126" ry="36" /><ellipse className="art-ring" cx="180" cy="156" rx="148" ry="44" strokeDasharray="14 9 2 7"/>
      <path d="M20 157h320m-160-55v99M29 59v-13h20m263 0h19v13M29 152v15h20m263 0h19v-15" />
    </g>
    {kind === 'solar' && <>
      <circle cx="264" cy="58" r={28 + 24 * solar / 24} fill={ref('halo')} opacity={.15 + .85 * solar / 24} />
      <circle cx="264" cy="58" r="11" fill="#e6f5ff" opacity={solar > 0 ? .94 : .08} />
      <circle className="art-ring" cx="264" cy="58" r="20" stroke="#99d6ff" strokeDasharray="2 4" fill="none" />
      <path d="M137 113v44l24 13 54-16v-25" fill={ref('metal')} stroke="#7bbcff" strokeWidth=".8" />
      <g className="panel-surface">
        <polygon points={[panelPoint(0,0),panelPoint(1,0),panelPoint(1,1),panelPoint(0,1)].join(' ')} fill={ref('panel')} stroke="#9ed8ff" strokeWidth="2" />
        <g stroke="#87bcff" opacity=".65" strokeWidth=".8">
          {[1,2,3,4,5,6,7].map(i => <polyline key={i} points={panelPoint(i/8,0) + ' ' + panelPoint(i/8,1)} />)}
          {[1,2,3].map(i => <polyline key={i} points={panelPoint(0,i/4) + ' ' + panelPoint(1,i/4)} />)}
        </g>
      </g>
      {solar > 0 && <path className="ray-flow" d="m248 70-30 19m51-16-19 34m4-36-34 52m15-54-72 35" fill="none" stroke="#9edfff" strokeWidth="1.4" />}
    </>}
    {kind === 'wind' && <>
      <path className="wind-mast" d="m169 166 11-117h11l7 117-15 8Z" fill={ref('metal')} stroke="#9fcbf9" strokeWidth="1" />
      <ellipse cx="183" cy="173" rx="38" ry="8" fill="#7dd3ff" opacity=".25" />
      <g className="wind-rotor" style={{ transformOrigin: '184px 69px' }}>
        {[0,120,240].map(a => <path key={a} d="M183 68c-8-14-9-28-5-55l5-12 4 17 3 46Z" transform={'rotate(' + a + ' 184 69)'} fill={ref('metal')} stroke="#d6f6ff" strokeWidth=".7" />)}
        <circle cx="184" cy="69" r="8" fill={ref('metal')} stroke="#def4ff" />
      </g>
      <g className="ray-flow" stroke="#89d6ff" strokeWidth="1.2" fill="none"><path d="M39 49c38-12 63-11 94-6m-89 29c25-9 48-10 72-6m111-25c25 2 52 4 87-3m-85 62c32 1 53-3 92-15m-205 43c-32-3-42 0-77 9" /></g>
    </>}
    {kind === 'battery' && <>
      <path d="m60 88 29-28h166l32 26v62l-32 23H88l-28-25Z" fill="#182c4b" stroke="#7eb8f6" strokeWidth="1.5" />
      <path d="m60 88 29-28h166l32 26-34 21H91Z" fill={ref('metal')} opacity=".6" />
      <path d="M287 101h14v37h-14" fill={ref('metal')} />
      {Array.from({ length: 10 }, (_, i) => <path key={i} className={i < Math.ceil(soc * 10) && i >= Math.ceil(reserve * 10) ? 'battery-cell' : ''}
        style={{ animationDelay: (charging ? i : 9 - i) * -.12 + 's' }}
        d={'M' + (89 + i * 17) + ' 112h13v34h-13z'} fill={i < Math.ceil(soc * 10) ? i < Math.ceil(reserve * 10) ? '#7798bd' : '#76b9ff' : '#293c58'} stroke="#658fb7" strokeWidth=".7" />)}
      <path d="M89 154h167" stroke="#7fa6d2" /><path d={'M' + (89 + reserve * 167) + ' 151v9'} stroke="#f3dcea" strokeWidth="2" />
    </>}
    {kind === 'thermal' && <>
      <path d="m103 89 34-31 121 22-29 32Z" fill={ref('heat')} opacity=".8" stroke="#e2d5f2" />
      <path d="m103 89 126 23v55l-126-23Z" fill={ref('heat')} stroke="#c7d5ef" />
      <path d="m229 112 29-32v55l-29 32Z" fill="#37679c" stroke="#a6cafa" />
      {[129,154,179,204].map(x => <path key={x} d={'m' + x + ' ' + (93 + (x - 129) * .18) + 'v55m0-55 32-30'} fill="none" stroke="#f8e5fa" strokeWidth=".9" opacity=".45" />)}
      <g className="ray-flow" opacity={transfers ? range(.3 + (output.flux ?? 40) / 75,.3,.95) : .15} stroke="#ffe5df" strokeWidth="1.3" fill="none"><path d="m61 101 211 41-9-7m9 7-12 3m-199-23 211 41-9-7m9 7-12 3" /></g>
    </>}
    {(kind === 'research' || kind === 'grid' || kind === 'atlas') && <>
      <g className="network-art" stroke={color} fill="none">
        <ellipse cx="180" cy="104" rx="100" ry="35" transform="rotate(-24 180 104)" />
        <ellipse cx="180" cy="104" rx="97" ry="32" transform="rotate(26 180 104)" />
        <ellipse cx="180" cy="104" rx="55" ry="73" /><circle cx="180" cy="104" r="58" strokeDasharray="4 8" />
        {[[93,75],[122,138],[240,148],[252,58],[179,39],[180,104]].map(([x,y],i) => <g key={x}><path d={'M'+x+' '+y+' 180 104'} opacity=".4" /><circle cx={x} cy={y} r={i === 5 ? 8 : 4} fill={color} /></g>)}
      </g>
      <circle cx="180" cy="104" r="61" fill={ref('halo')} opacity=".5" />
      {kind === 'research' && <g stroke="#b9dcff" fill="#18345e" opacity=".88">
        <path className="research-sheet" d="M156 72h38l11 11v47h-49z" /><path d="M194 72v12h11m-39 10h28m-28 7h23m-23 8h28m-28 7h18" />
      </g>}
    </>}
    {specks.map(p => <circle key={p.x} className="art-speck" cx={p.x} cy={p.y} r="1.5" fill={color} style={{ animationDelay: p.delay + 's' }} />)}
  </svg>;
}
