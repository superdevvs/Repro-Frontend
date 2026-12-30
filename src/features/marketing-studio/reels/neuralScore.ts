import { get } from '@tonaljs/chord';
import { toMidi } from '@tonaljs/midi';
import model from './beatModel.json';

// Synaptic MLP trained with scripts/train-beat.cjs. Evaluate its two dense layers
// directly so a client never needs runtime code generation or training dependencies.
function predict(matrix: number[][], input: number[]) {
  return matrix.map(row => {
    const sum = input.reduce((total, x, i) => total + x * row[i], row[input.length]);
    return 1 / (1 + Math.exp(-sum));
  });
}

const one = (i: number, n: number) => Array.from({ length: n }, (_, j) => Number(i === j));
const harmonies = [
  ['Dm7', 'Bbmaj7', 'Fmaj7', 'C7'],
  ['Fmaj7', 'Em7', 'Dm7', 'G7'],
  ['Am7', 'Cmaj7', 'Fmaj7', 'Em7'],
];

export function generateBars(style: string, seed: number) {
  const mood = style === 'pulse' ? 0 : style === 'lofi' ? 1 : 2;
  let state = seed;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const pattern = harmonies[mood];
  const shift = Math.floor(next() * 5) - 2;
  const notes: number[] = [];
  return Array.from({ length: 8 }, (_, bar) => {
    const chord = get(pattern[bar % 4]).notes.map(name => toMidi(name + '3'));
    const root = chord[0] + shift;
    const voiced = chord.map(k => k + shift + (k < chord[0] ? 12 : 0));
    const top: number[] = [];
    for (let i = 0; i < 5; i++) {
      const x = [...one(mood, 3), ...one(i, 5), ...one(notes.at(-2), 6), ...one(notes.at(-1), 6)];
      const weights = predict(model.output, predict(model.hidden, x));
      let pick = next() * weights.reduce((total, p) => total + p, 0);
      const degree = Math.max(0, weights.findIndex(p => (pick -= p) <= 0));
      notes.push(degree);
      top.push(voiced[degree % 4] + (degree >= 4 ? 12 : 0) + (root < 53 ? 12 : 0));
    }
    return { chord: [root - (root > 54 ? 24 : 12), ...voiced], top };
  });
}
