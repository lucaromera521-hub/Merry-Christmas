import fs from 'node:fs';

const sampleRate = 22050;
const seconds = 48;
const channelCount = 2;
const dataSize = sampleRate * seconds * channelCount * 2;
const buffer = Buffer.alloc(44 + dataSize);

buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + dataSize, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(channelCount, 22);
buffer.writeUInt32LE(sampleRate, 24);
buffer.writeUInt32LE(sampleRate * channelCount * 2, 28);
buffer.writeUInt16LE(channelCount * 2, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(dataSize, 40);

const notes = {
  C3:130.81,D3:146.83,E3:164.81,F3:174.61,G3:196,A3:220,B3:246.94,
  C4:261.63,D4:293.66,E4:329.63,F4:349.23,G4:392,A4:440,B4:493.88,
  C5:523.25,D5:587.33,E5:659.25,F5:698.46,G5:783.99
};

const melody = [
  ['G4',2],['C5',2],['C5',1],['D5',1],['C5',1],['B4',1],['A4',2],['A4',2],
  ['A4',2],['D5',2],['D5',1],['E5',1],['D5',1],['C5',1],['B4',2],['G4',2],
  ['G4',2],['E5',2],['E5',1],['F5',1],['E5',1],['D5',1],['C5',2],['A4',2],
  ['G4',1],['G4',1],['A4',1],['G4',1],['G4',2],['F4',1],['E4',1],['D4',1],['C4',4]
];

const beat = 0.42;
const events = [];
let cursor = 0.8;
for (const [name, beats] of melody) {
  events.push({ start: cursor, duration: beat * beats * 0.82, frequency: notes[name] });
  cursor += beat * beats;
}

const bass = ['C3','G3','A3','F3','C3','G3','A3','C3'];
for (let i = 0; i < 16; i++) {
  events.push({ start: 0.8 + i * beat * 2, duration: beat * 1.72, frequency: notes[bass[i % bass.length]] });
}

const bellPattern = [notes.G4, notes.C5, notes.E5, notes.G5];
for (let i = 0; i < 12; i++) {
  events.push({ start: 1.2 + i * 3.9, duration: 1.1, frequency: bellPattern[i % bellPattern.length], bell: true });
}

function envelope(t, duration, bell = false) {
  if (t < 0.018) return t / 0.018;
  if (bell) return Math.exp(-4.2 * t / duration);
  return Math.exp(-2.1 * t / duration);
}

for (let i = 0; i < sampleRate * seconds; i++) {
  const time = i / sampleRate;
  let left = 0;
  let right = 0;

  for (const event of events) {
    const t = time - event.start;
    if (t < 0 || t > event.duration) continue;
    const env = envelope(t, event.duration, event.bell);
    if (event.bell) {
      left += Math.sin(2 * Math.PI * event.frequency * t) * 0.18 * env;
      right += Math.sin(2 * Math.PI * event.frequency * t + 0.2) * 0.18 * env;
      left += Math.sin(2 * Math.PI * event.frequency * 2.01 * t) * 0.07 * env;
      right += Math.sin(2 * Math.PI * event.frequency * 2.01 * t) * 0.07 * env;
    } else if (event.frequency < 180) {
      left += Math.sin(2 * Math.PI * event.frequency * t) * 0.11 * env;
      right += Math.sin(2 * Math.PI * event.frequency * t) * 0.11 * env;
    } else {
      const piano = Math.sin(2 * Math.PI * event.frequency * t) + 0.28 * Math.sin(2 * Math.PI * event.frequency * 2 * t);
      left += piano * 0.095 * env;
      right += piano * 0.095 * env;
    }
  }

  const fade = Math.min(1, time / 2.2, (seconds - time) / 2.2);
  left *= Math.max(0, fade);
  right *= Math.max(0, fade);
  left = Math.tanh(left * 1.15);
  right = Math.tanh(right * 1.15);

  const offset = 44 + i * channelCount * 2;
  buffer.writeInt16LE(Math.round(left * 32767), offset);
  buffer.writeInt16LE(Math.round(right * 32767), offset + 2);
}

fs.mkdirSync('assets/audio', { recursive: true });
