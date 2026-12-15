// Deterministic historical horizontal irradiation analysis. No network or AI.
export function summarizeIrradiation(data) {
  const {year,resolution,irradiationUnit,rows}=data;
  if(!Number.isInteger(year)||year<1900||year>2100||!Array.isArray(rows)) throw new RangeError("Invalid atlas year or rows");
  if(!((resolution==="daily"&&irradiationUnit==="kWh/m²/day")||(resolution==="monthly"&&irradiationUnit==="kWh/m²/month"))) throw new RangeError("Unsupported irradiation unit or resolution");
  const months=Array.from({length:12},(_,i)=>{
    const days=new Date(Date.UTC(year,i+1,0)).getUTCDate();
    return {period:`${year}-${String(i+1).padStart(2,"0")}`,days,expected:resolution==="daily"?days:1,valid:0,observedKWhM2:0};
  });
  const seen=new Set();
  for(const row of rows){
    const period=row.period;
    if(typeof period!=="string"||!(resolution==="daily"?/^\d{4}-\d{2}-\d{2}$/:/^\d{4}-\d{2}$/).test(period)||period.slice(0,4)!==String(year)) throw new RangeError("Invalid period");
    const m=months[Number(period.slice(5,7))-1];
    if(!m||(resolution==="daily"&&(Number(period.slice(8))<1||Number(period.slice(8))>m.days))) throw new RangeError("Invalid calendar period");
    if(seen.has(period)) throw new RangeError("Duplicate period");
    seen.add(period);
    const value=row.irradiation;
    if(value===null) continue;
    if(typeof value!=="number"||!Number.isFinite(value)||value<0) throw new RangeError("Invalid irradiation");
    m.valid++;m.observedKWhM2+=value;
  }
  const monthly=months.map(m=>({...m,coverage:m.valid/m.expected,complete:m.valid===m.expected,totalKWhM2:m.valid===m.expected?m.observedKWhM2:null,meanDailyKWhM2:m.valid===m.expected?m.observedKWhM2/m.days:null}));
  const expected=monthly.reduce((s,m)=>s+m.expected,0),valid=monthly.reduce((s,m)=>s+m.valid,0),days=monthly.reduce((s,m)=>s+m.days,0),observedKWhM2=monthly.reduce((s,m)=>s+m.observedKWhM2,0);
  if(!Number.isFinite(observedKWhM2)) throw new RangeError("Irradiation overflow");
  const complete=valid===expected;
  return {year,resolution,unit:"kWh/m²",monthly,annual:{days,expected,valid,coverage:valid/expected,complete,observedKWhM2,totalKWhM2:complete?observedKWhM2:null,meanDailyKWhM2:complete?observedKWhM2/days:null}};
}

export function estimateHorizontalPV(summary,capacityKWp,performanceRatio){
  if(!Number.isFinite(capacityKWp)||capacityKWp<0||!Number.isFinite(performanceRatio)||performanceRatio<0||performanceRatio>1)throw new RangeError("Invalid PV inputs");
  const estimate=(total)=>{if(total===null)return null;const result=total*capacityKWp*performanceRatio;if(!Number.isFinite(result))throw new RangeError("PV estimate overflow");return result;};
  return {model:"horizontal-irradiation-pr-v1",capacityKWp,performanceRatio,monthly:summary.monthly.map(m=>({period:m.period,energyKWh:estimate(m.totalKWhM2)})),annualKWh:estimate(summary.annual.totalKWhM2)};
}
