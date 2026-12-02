// Sharp is supplied by Astro. Originals are preserved; never resize a derivative.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
const names = ['start', 'curiosity', 'creation', 'ascent', 'momentum', 'conversation'];
const widths = [960, 1280, 1664, 2240, 2752];
const directory = new URL('../src/assets/journey/responsive/', import.meta.url);
await mkdir(directory, { recursive: true });
const report = [];
for (const name of names) {
  for (const width of widths) {
    const output = new URL(`${name}-${width}.webp`, directory);
    const info = await sharp(fileURLToPath(new URL(`../src/assets/journey/${name}.webp`, import.meta.url)))
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 85, alphaQuality: 100, effort: 6 })
      .toFile(fileURLToPath(output));
    report.push({name,width:info.width,height:info.height,bytes:info.size});
  }
}
await writeFile(new URL('../docs/research/image-loading-2026-12-03/variants.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(report);
