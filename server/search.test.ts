// Run: npm test  (uses a throwaway data dir)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mimusica-test-'));
const { run } = await import('./db.ts');
const { norm, splitGenres } = await import('./text.ts');
const { explain } = await import('./search.ts');

run(`INSERT INTO folders (id, path, created_at) VALUES ('f', '/m', 0)`);
const lib = [
  ['La Vaca Lola', 'Canticuentos', 'Canciones Infantiles', "Children's Music"],
  ['Noche de Paz', 'Coro', 'Villancicos', 'Christmas'],
  ['Mi Ex', 'Lola Indigo', 'Akelarre', 'Pop'],
  ['Hasta la raíz', 'Natalia Lafourcade', 'Hasta la raíz', 'Romantic Era'],
  ['Bohemian Rhapsody', 'Queen', 'A Night at the Opera', 'Rock'],
];
lib.forEach(([title, artist, album, genre], i) => {
  run(`INSERT INTO tracks (id, folder_id, path, checksum, title, artist, album, indexed_at, title_n, artist_n, album_n)
       VALUES (?, 'f', ?, '', ?, ?, ?, 0, ?, ?, ?)`, `t${i}`, `/m/${i}.mp3`, title, artist, album, norm(title), norm(artist), norm(album));
  run('INSERT INTO track_genres (track_id, genre, genre_n) VALUES (?, ?, ?)', `t${i}`, genre, norm(genre));
});

const first = (c: object) => {
  const r = explain(c as any);
  return r.ok ? r.tracks[0] as any : undefined;
};

test('words in the wrong slot still find the song', () => {
  assert.equal(first({ artist: 'la vaca lola' })?.title, 'La Vaca Lola');
  assert.equal(first({ genre: 'la vaca lola' })?.title, 'La Vaca Lola');
});

test('a slot that matches fully keeps its meaning', () => {
  assert.equal(first({ artist: 'queen' })?.artist, 'Queen');
  assert.equal(first({ song: 'bohemian rhapsody' })?.title, 'Bohemian Rhapsody');
});

test('genres said in Spanish find the English tag', () => {
  assert.equal(first({ genre: 'infantil' })?.title, 'La Vaca Lola');
  assert.equal(first({ genre: 'música navideña' })?.title, 'Noche de Paz');
  assert.equal(first({ query: 'villancicos' })?.title, 'Noche de Paz');
  assert.equal((explain({ genre: 'música navideña' }) as any).name, 'música navideña');
});

test('comma-joined genres are split', () => {
  assert.deepEqual(splitGenres('Cumbia, Latino'), ['Cumbia', 'Latino']);
});
