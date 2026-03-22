import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const items = JSON.parse(fs.readFileSync(path.join(ROOT, 'static/data/items.json'), 'utf8'));

let has = 0;
const missing = [];
for (const item of items) {
  const iPath = path.join(ROOT, 'static/textures/item', item.name + '.png');
  const bPath = path.join(ROOT, 'static/textures/block', item.name + '.png');
  if (fs.existsSync(iPath) || fs.existsSync(bPath)) { has++; }
  else { missing.push(item.name); }
}

console.log('Has texture:', has, '/', items.length);
console.log('Missing:', missing.length);

const spawnEggs = missing.filter(n => n.includes('spawn_egg'));
const heads = missing.filter(n => n.includes('head') || n.includes('skull'));
const musicDiscs = missing.filter(n => n.includes('music_disc') || n.includes('disc_fragment'));
const potteryShards = missing.filter(n => n.includes('pottery') || n.includes('sherd'));
const smithing = missing.filter(n => n.includes('smithing_template') || n.includes('armor_trim'));
const bannerPatterns = missing.filter(n => n.includes('banner_pattern'));

const knownCats = new Set([...spawnEggs, ...heads, ...musicDiscs, ...potteryShards, ...smithing, ...bannerPatterns]);
const others = missing.filter(n => !knownCats.has(n));

console.log('\nCategories of missing:');
console.log('  Spawn eggs:', spawnEggs.length);
console.log('  Heads/skulls:', heads.length);
console.log('  Music discs:', musicDiscs.length);
console.log('  Pottery sherds:', potteryShards.length);
console.log('  Smithing templates:', smithing.length);
console.log('  Banner patterns:', bannerPatterns.length);
console.log('  Other:', others.length);
console.log('\nAll others:');
others.forEach(n => console.log('  - ' + n));
