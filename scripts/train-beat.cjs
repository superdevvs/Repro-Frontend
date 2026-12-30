// Rebuild the small next-note model with node scripts/train-beat.cjs.
// Each number is a position in a two-octave chord, not an absolute pitch.
// These are purpose-written contour exercises, no recordings or remote weights.
const { Architect, Trainer } = require('synaptic');
const fs = require('node:fs');
const path = require('node:path');
const corpus = [
  ['0242142041','2431502410','1402531254','4212543101','0134532410','2531420132','1423102532','2142032410'],
  ['2134212041','3423142310','2431421321','4123102310','2435243120','3142314210','2413242131','3124521021'],
  ['0245321342','1254312453','0123432120','1423124520','0134521341','1354230124','1245321042','0245134210'],
];
function one(i,n) { return Array.from({length:n}, (_, j) => Number(i === j)); }
let state = 7781;
Math.random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
const net = new Architect.Perceptron(20, 16, 6);
const examples = [];
corpus.forEach((lines, mood) => lines.forEach(line => {
  for (let i = 0; i < line.length; i++) {
    const input = [...one(mood,3), ...one(i % 5,5), ...one(+line[i - 2],6), ...one(+line[i - 1],6)];
    examples.push({ input, output: one(+line[i],6) });
  }
}));
new Trainer(net).train(examples, {iterations: 210, error: 0.01, rate: 0.045, shuffle: true});
const { neurons, connections } = net.toJSON();
const round = x => Math.round(x * 100000) / 100000;
function matrix(from, n, out) {
  return Array.from({length:out}, (_, i) => {
    const to = from + n + i;
    const row = Array(n).fill(0);
    connections.filter(e => e.to === to).forEach(e => row[e.from - from] = round(e.weight));
    return [...row, round(neurons[to].bias)];
  });
}
const model = { hidden: matrix(0,20,16), output: matrix(20,16,6) };
fs.writeFileSync(path.join(__dirname,'../src/features/marketing-studio/reels/beatModel.json'), JSON.stringify(model)+'\n');
