import { briefArcBpm } from "./brief.js";
const CAMELOT = {
  'C major':'8B','G major':'9B','D major':'10B','A major':'11B','E major':'12B','B major':'1B','F♯ major':'2B','C♯ major':'3B','G♯ major':'4B','D♯ major':'5B','A♯ major':'6B','F major':'7B',
  'A minor':'8A','E minor':'9A','B minor':'10A','F♯ minor':'11A','C♯ minor':'12A','G♯ minor':'1A','D♯ minor':'2A','A♯ minor':'3A','F minor':'4A','C minor':'5A','G minor':'6A','D minor':'7A'
};

export function keyCompatibility(a, b) {
  if (!a || !b) return 0;
  const ca=CAMELOT[a], cb=CAMELOT[b];
  if (!ca || !cb) return 0;
  const na=Number(ca.slice(0,-1)), nb=Number(cb.slice(0,-1));
  const ma=ca.slice(-1), mb=cb.slice(-1);
  if (ca===cb) return 9;
  if (na===nb && ma!==mb) return 7;
  const diff=Math.abs(na-nb);
  if ((diff===1 || diff===11) && ma===mb) return 6;
  return 0;
}

function energy(track) { return track.bpm || 120; }

// Greedy transition planner: BPM proximity, Camelot compatibility and a gentle energy arc.
// It is a sequencing heuristic, not a substitute for phrase detection or human DJ judgement.
export function sequenceTracks(input, mode='Party', brief=null) {
  const remaining=[...input];
  if (remaining.length < 3) return remaining.sort((a,b)=>energy(a)-energy(b));
  remaining.sort((a,b)=>energy(a)-energy(b));
  // Brief arc decides where the set starts: slow/chill arcs open low,
  // full-power opens at the peak end.
  const openerTarget = brief ? briefArcBpm(brief, 0, mode==='Chill'?105:mode==='Festival'?132:124) : null;
  let startIndex = 0;
  if (openerTarget !== null) {
    let best = Infinity;
    remaining.forEach((t,i)=>{ const d=Math.abs(energy(t)-openerTarget); if(d<best){best=d;startIndex=i;} });
  }
  const result=[remaining.splice(startIndex,1)[0]];
  while (remaining.length) {
    const prev=result[result.length-1];
    const progress=result.length/Math.max(1,input.length);
    const arcTarget=brief ? briefArcBpm(brief, progress, mode==='Chill'?105:mode==='Festival'?132:124) : null;
    let bestIndex=0, bestScore=Infinity;
    for (let i=0;i<remaining.length;i++) {
      const candidate=remaining[i];
      const bpmDelta=Math.abs(energy(candidate)-energy(prev)) + (arcTarget!==null ? Math.abs(energy(candidate)-arcTarget)*0.8 : 0);
      const confidence=(candidate.keyConfidence||0)>=0.35 && (prev.keyConfidence||0)>=0.35;
      const harmonic=confidence?keyCompatibility(prev.key,candidate.key):0;
      const directionPenalty=mode==='Chill' ? Math.max(0,energy(candidate)-energy(prev)-8)*0.45 : Math.max(0,energy(prev)-energy(candidate)-3)*1.15;
      const score=bpmDelta*0.65 - harmonic - (candidate.genre===prev.genre?1.5:0) - (candidate.language===prev.language?0.5:0) - (candidate.fit||0)*0.35 + directionPenalty;
      if(score<bestScore){bestScore=score;bestIndex=i;}
    }
    result.push(remaining.splice(bestIndex,1)[0]);
  }
  return result;
}
