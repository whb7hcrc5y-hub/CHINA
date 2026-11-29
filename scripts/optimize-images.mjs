// Оптимизация изображений: берёт файлы из public/assets/img/source и создаёт
// WebP (1254 и 720 px) + JPEG-резерв в public/assets/img/covers.
// Запуск: npm run images
import sharp from 'sharp';
import { readdirSync, mkdirSync } from 'node:fs';
import { join, parse } from 'node:path';
const SRC = 'public/assets/img/source', OUT = 'public/assets/img/covers';
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(SRC)) {
  if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
  const { name } = parse(f);
  const img = sharp(join(SRC, f)).rotate();
  await img.clone().resize({ width: 1254, withoutEnlargement: true }).webp({ quality: 80 }).toFile(join(OUT, `${name}.webp`));
  await img.clone().resize({ width: 720, withoutEnlargement: true }).webp({ quality: 78 }).toFile(join(OUT, `${name}-720.webp`));
  await img.clone().resize({ width: 1254, withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toFile(join(OUT, `${name}.jpg`));
  console.log('✓', name);
}
