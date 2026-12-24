// Time anchors: "w12" (word 12 of the cut starts), "w12e" (it ends), "w12+0.3", "end" (the last word ends) or seconds.
export function anchors(words, offset, errors) {
  const lastEnd = words[words.length - 1].e;
  return (v, what) => {
    if (v == null) return null;
    if (typeof v === 'number') return offset + v;
    const m = String(v).trim().match(/^(w(\d+)(e?)|end)\s*([+-]\s*[\d.]+)?$/);
    if (!m) { errors.push(`${what}: cannot read anchor "${v}" (use "w12", "w12e", "w12+0.3", "end" or seconds)`); return offset; }
    let base;
    if (m[1] === 'end') base = lastEnd;
    else {
      const i = +m[2];
      if (i >= words.length) { errors.push(`${what}: word ${i} does not exist (the cut has ${words.length} words)`); return offset; }
      base = m[3] ? words[i].e : words[i].s;
    }
    return offset + base + (m[4] ? parseFloat(m[4].replace(/\s/g, '')) : 0);
  };
}
