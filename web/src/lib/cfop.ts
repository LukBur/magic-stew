/** Splits a detected move sequence into CFOP steps for reconstructions.jonatanklosko.com. */
type V = [number, number, number];
type Sticker = { p: V; n: V; c: string };

const NORMAL: Record<string, V> = { R: [1,0,0], L: [-1,0,0], U: [0,1,0], D: [0,-1,0], F: [0,0,1], B: [0,0,-1] };
const OPP: Record<string, string> = { R:'L', L:'R', U:'D', D:'U', F:'B', B:'F' };
const SLICE: Record<string, string> = { M:'L', E:'D', S:'F', x:'R', y:'U', z:'F' };

interface Move { kind: string; face: string; turns: number; at?: number; from?: Move[] } // turns: quarter turns clockwise, 1..3

function parse(token: string): Move {
  const m = /^([URFDLB]w?|[urfdlbMESxyz])(2'?|')?$/.exec(token.replace(/[’′]/g, "'"));
  if (!m) throw new Error(`Unknown move: ${token}`);
  const [, name, suffix = ''] = m;
  const turns = suffix.startsWith('2') ? 2 : suffix === "'" ? 3 : 1;
  if (SLICE[name]) return { kind: name, face: SLICE[name], turns };
  return { kind: name.length > 1 || name === name.toLowerCase() ? 'w' : '', face: name[0].toUpperCase(), turns };
}

function print({ kind, face, turns }: Move): string {
  const name = kind === '' ? face : kind === 'w' ? face + 'w' : kind;
  return name + ['', '', '2', "'"][turns];
}

/** One clockwise quarter turn, as seen from the given face. */
function quarter([x, y, z]: V, face: string): V {
  const [a, b, c] = NORMAL[face];
  const s = a + b + c;
  if (a) return s > 0 ? [x, z, -y] : [x, -z, y];
  if (b) return s > 0 ? [-z, y, x] : [z, y, -x];
  return s > 0 ? [y, -x, z] : [-y, x, z];
}
const turn = (v: V, face: string, turns: number) => { for (let i = 0; i < turns; i++) v = quarter(v, face); return v; };
const nameOf = (v: V) => Object.keys(NORMAL).find(f => NORMAL[f].every((x, i) => x === v[i]))!;

/** Rewrites a move for a cube that has since been rotated by `rotations`. */
function reframe(move: Move, rotations: Move[]): Move {
  let v = NORMAL[move.face];
  for (const r of rotations) v = turn(v, r.face, r.turns);
  const face = nameOf(v);
  const fixed = SLICE[move.kind];
  if (!fixed) return { ...move, face };
  return face === fixed || face === OPP[fixed] ? { kind: move.kind, face: fixed, turns: face === fixed ? move.turns : 4 - move.turns }
    // A slice or rotation that changes axis becomes the one belonging to the new axis.
    : (() => {
      const group = 'MES'.includes(move.kind) ? ['M','E','S'] : ['x','y','z'];
      const kind = group.find(k => SLICE[k] === face || SLICE[k] === OPP[face])!;
      return { kind, face: SLICE[kind], turns: SLICE[kind] === face ? move.turns : 4 - move.turns };
    })();
}

/** Two opposite faces turned against each other look to the detector exactly like a slice. */
function asSlice(a?: Move, b?: Move): Move | undefined {
  if (!a || !b || a.kind || b.kind || OPP[a.face] !== b.face || (a.turns + b.turns) % 4) return;
  const kind = ['M','E','S'].find(k => SLICE[k] === a.face || SLICE[k] === b.face)!;
  return { kind, face: SLICE[kind], turns: (a.face === SLICE[kind] ? b : a).turns };
}

/** Applies the slices the user confirmed. A slice moves the centres, so later moves are renamed. */
function withSlices(detected: Move[], slices: ReadonlySet<number>): Move[] {
  const out: Move[] = [], centres: Move[] = [];
  for (let i = 0; i < detected.length; i++) {
    const first = reframe(detected[i], centres);
    const second = detected[i + 1] && reframe(detected[i + 1], centres);
    const slice = slices.has(i) ? asSlice(first, second) : undefined;
    if (slice) {
      out.push({ ...slice, at: i, from: [first, second] });
      centres.push({ kind: 'x', face: slice.face, turns: slice.turns });
      i++;
    } else out.push({ ...first, at: i });
  }
  return out;
}

function solvedCube(): Sticker[] {
  const out: Sticker[] = [];
  for (const [face, n] of Object.entries(NORMAL))
    for (const x of [-1,0,1]) for (const y of [-1,0,1]) for (const z of [-1,0,1])
      if (x*n[0] + y*n[1] + z*n[2] === 1) out.push({ p: [x,y,z], n, c: face });
  return out;
}

function apply(cube: Sticker[], { kind, face, turns }: Move): Sticker[] {
  const axis = NORMAL[face];
  return cube.map(s => {
    const layer = s.p[0]*axis[0] + s.p[1]*axis[1] + s.p[2]*axis[2];
    const moves = kind === '' ? layer === 1 : kind === 'w' ? layer >= 0 : 'MES'.includes(kind) ? layer === 0 : true;
    return moves ? { ...s, p: turn(s.p, face, turns), n: turn(s.n, face, turns) } : s;
  });
}

/** Cross may still be one turn of its layer away from the centres when a pair goes in. */
function analyse(cube: Sticker[], cross: string) {
  const exact = inspect(cube, cross);
  if (exact.crossDone) return exact;
  const face = nameOf(cube.find(s => s.c === cross && s.p.filter(Boolean).length === 1)!.n);
  for (const turns of [1, 2, 3]) {
    const aligned = inspect(apply(cube, { kind: '', face, turns }), cross);
    // Only count an offset cross that already carries a pair, to skip accidental matches.
    if (aligned.crossDone && aligned.slots.length) return aligned;
  }
  return exact;
}

function inspect(cube: Sticker[], cross: string) {
  const centre: Record<string, string> = {}; // colour -> face it is on
  const pieces = new Map<string, Sticker[]>();
  for (const s of cube) {
    if (s.p.filter(Boolean).length === 1) centre[s.c] = nameOf(s.n);
    else pieces.set(s.p.join(), [...pieces.get(s.p.join()) ?? [], s]);
  }
  const all = [...pieces.values()];
  const home = (piece: Sticker[]) => piece.every(s => nameOf(s.n) === centre[s.c]);
  const colours = (piece: Sticker[]) => piece.map(s => s.c);
  const crossDone = all.filter(p => p.length === 2 && colours(p).includes(cross)).every(home);
  const slots = !crossDone ? [] : all.filter(p => p.length === 3 && colours(p).includes(cross) && home(p))
    .map(p => colours(p).filter(c => c !== cross).sort().join(''))
    .filter(key => home(all.find(p => p.length === 2 && colours(p).sort().join('') === key)!));
  const last = OPP[cross], top = centre[last];
  const oriented = (size?: number) => all.filter(p => (!size || p.length === size) && colours(p).includes(last))
    .every(p => nameOf(p.find(s => s.c === last)!.n) === top);
  return { crossDone, slots, top, oll: oriented(), eo: oriented(2) };
}

const isSolved = (cube: Sticker[]) => Object.keys(NORMAL).every(f =>
  new Set(cube.filter(s => nameOf(s.n) === f).map(s => s.c)).size === 1);

export interface SliceChoice { at: number; faces: string; slice: string; accepted: boolean }
export interface Step { label: string; moves: string[]; choices: SliceChoice[] }

export function segmentCfop(scramble: string, detected: readonly string[], slices: ReadonlySet<number> = new Set()) {
  const tokens = (text: string) => text.trim().split(/\s+/).filter(Boolean).map(parse);
  let start = solvedCube();
  for (const m of tokens(scramble)) start = apply(start, m);

  // Express everything in the scramble's frame, without rotations.
  const undo: Move[] = [], plain: Move[] = [];
  for (const token of detected) {
    const move = reframe(parse(token), undo);
    if ('xyz'.includes(move.kind) && move.kind) undo.unshift({ ...parse(token), turns: 4 - parse(token).turns });
    else plain.push(move);
  }
  const moves = withSlices(plain, slices);
  const states = [start];
  for (const m of moves) states.push(apply(states[states.length - 1], m));

  // Cross colour: the one whose first two layers are finished first.
  const candidates = [...'DUFBRL'].map(colour => {
    const info = states.map(s => analyse(s, colour));
    const f2l = info.findIndex(i => i.slots.length === 4);
    const crossAt = info.findIndex(i => i.crossDone);
    return { colour, info, score: f2l >= 0 ? f2l : 1e6 - Math.max(...info.map(i => i.slots.length)) * 1000 + (crossAt < 0 ? 999 : crossAt) };
  });
  const { colour: cross, info } = candidates.sort((a, b) => a.score - b.score)[0];

  const cuts: { label: string; end: number }[] = [];
  const at = () => cuts.length ? cuts[cuts.length - 1].end : 0;
  // Include the turn that lines the cross up again.
  const settle = (i: number) => moves[i]?.kind === '' && !inspect(states[i], cross).crossDone && inspect(states[i + 1], cross).crossDone ? i + 1 : i;
  const crossAt = info.findIndex(i => i.crossDone);
  let slots: string[] = [];
  if (crossAt >= 0) {
    slots = info[crossAt].slots;
    cuts.push({ label: 'x'.repeat(slots.length) + 'cross', end: settle(crossAt) });
    for (let i = at() + 1; i < info.length && slots.length < 4; i++) {
      const now = info[i].slots;
      if (now.length <= slots.length || !slots.every(s => now.includes(s))) continue;
      const ordinal = ['1st', '2nd', '3rd', '4th'];
      const label = ordinal.slice(slots.length, now.length).join(' + ') + ' pair';
      slots = now;
      cuts.push({ label: now.length === 4 && info[i].eo && !info[i].oll ? `${label} / EOLS` : label, end: settle(i) });
    }
  }
  let end = moves.length;
  const solved = isSolved(states[end]);
  // Trailing last-layer turns are the AUF.
  let aufStart = end;
  if (solved && slots.length === 4) {
    while (aufStart > at() && moves[aufStart - 1].kind === '' && moves[aufStart - 1].face === info[aufStart].top) aufStart--;
  }
  if (slots.length === 4) {
    const f2l = info[at()];
    const oll = info.findIndex((x, i) => i > at() && i < aufStart && x.slots.length === 4 && x.oll);
    if (f2l.oll) cuts.push({ label: f2l.eo && solved ? 'PLL' : 'LL', end: aufStart });
    else if (oll >= 0) {
      cuts.push({ label: 'OLL', end: oll });
      cuts.push({ label: solved ? 'PLL' : 'unfinished', end: aufStart });
    } else cuts.push({ label: !solved ? 'unfinished' : f2l.eo ? 'ZBLL' : '1LLL', end: aufStart });
    if (aufStart < end) cuts.push({ label: 'AUF', end });
  } else if (at() < end) cuts.push({ label: 'unfinished', end });

  // Put the cross on the bottom, then pick the y rotation that needs the fewest awkward turns.
  const inspection = ({ U: 'x2', D: '', B: 'x', F: "x'", R: 'z', L: "z'" } as Record<string, string>)[cross];
  const rotations = tokens(inspection);
  const cost: Record<string, number> = { R: 0, U: 0, L: 1, F: 2, D: 2, B: 4 };
  const steps: Step[] = inspection ? [{ label: 'inspection', moves: [inspection], choices: [] }] : [];
  let begin = 0;
  for (const cut of cuts) {
    const segment = moves.slice(begin, cut.end);
    const offset = begin;
    begin = cut.end;
    if (!segment.length) continue;
    let rotation = '';
    if (!cut.label.endsWith('cross') && cut.label !== 'AUF') {
      const score = (r: string) => segment.reduce((sum, m) => sum + cost[reframe(m, [...rotations, ...tokens(r)]).face], r ? 1.5 : 0);
      rotation = ['', 'y', "y'", 'y2'].sort((a, b) => score(a) - score(b))[0];
      rotations.push(...tokens(rotation));
    }
    const merged: Move[] = [];
    for (const m of segment.map(m => reframe(m, rotations))) {
      const previous = merged[merged.length - 1];
      if (previous && previous.kind === m.kind && previous.face === m.face) {
        const turns = (previous.turns + m.turns) % 4;
        if (turns) merged[merged.length - 1] = { ...m, turns }; else merged.pop();
      } else merged.push(m);
    }
    const shown = (m: Move) => print(reframe(m, rotations));
    const choices: SliceChoice[] = [];
    for (let i = offset, free = offset; i < cut.end; i++) {
      const m = moves[i], slice = asSlice(m, moves[i + 1]);
      if (m.from) choices.push({ at: m.at!, faces: m.from.map(shown).join(' '), slice: shown(m), accepted: true });
      else if (slice && i >= free) {
        choices.push({ at: m.at!, faces: `${shown(m)} ${shown(moves[i + 1])}`, slice: shown(slice), accepted: false });
        free = i + 2;
      }
    }
    steps.push({ label: cut.label, moves: [...(rotation ? [rotation] : []), ...merged.map(print)], choices });
  }
  return { steps, solved };
}

export const reconstructionText = (steps: readonly Step[]) =>
  steps.map(s => `${s.moves.join(' ')} // ${s.label}`).join('\n');

/** The site keeps only moves in its URL: step comments are dropped there. */
export function reconstructionUrl(scramble: string, steps: readonly Step[], time?: number, title = 'Magic Stew solve') {
  const params = new URLSearchParams({ title, method: 'cfop', scramble: scramble.replace(/\s+/g, ''),
    solution: steps.flatMap(s => s.moves).join('') });
  if (time && time > 0) params.set('time', time.toFixed(2));
  return `https://reconstructions.jonatanklosko.com/reconstruction?${params}`;
}
