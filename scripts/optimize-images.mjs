// Makes light "web" copies of the site's images so low-end phones decode them
// quickly. Originals are never touched. Re-run after adding or swapping photos:
//   npm run optimize-images
import sharp from "sharp";
import { mkdir, readdir } from "node:fs/promises";
import path from "node:path";

const IMG = "img";
const OUT = path.join(IMG, "web");
await mkdir(OUT, { recursive: true });

for (const file of await readdir(IMG)) {
    const src = path.join(IMG, file);
    const ext = path.extname(file).toLowerCase();

    // Photos: short side 900px is plenty for how big they are shown.
    if (ext === ".jpg" || ext === ".jpeg") {
        await sharp(src)
            .rotate() // respect phone EXIF orientation
            .resize({ width: 900, height: 900, fit: "outside", withoutEnlargement: true })
            .jpeg({ quality: 80, mozjpeg: true })
            .toFile(path.join(OUT, file));
        console.log("photo  ", file);
    }

    // Big PNGs (e.g. the photo strip): WebP keeps the transparency, far smaller.
    if (ext === ".png") {
        const name = path.basename(file, ext) + ".webp";
        await sharp(src)
            .rotate()
            .resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true })
            .webp({ quality: 82 })
            .toFile(path.join(OUT, name));
        console.log("png    ", file, "->", name);
    }
}

// The letter desk's wood texture: a lighter 1K tile.
await sharp("assets/textures/wood-white-maple-2k.jpg")
    .resize({ width: 1024 })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile("assets/textures/wood-white-maple-1k.jpg");
console.log("texture wood-white-maple-1k.jpg");
