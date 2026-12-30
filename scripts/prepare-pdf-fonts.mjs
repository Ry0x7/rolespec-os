import { mkdir, readFile, writeFile } from "node:fs/promises"
import { decompress } from "wawoff2"

// Fontsource 6 ships WOFF2. PDFKit needs TrueType outlines for subsetting.
const output = "src/generated/pdf-fonts"
await mkdir(output, { recursive: true })
for (const face of ["400-normal", "400-italic", "700-normal"]) {
  const name = "inter-latin-" + face
  const source = await readFile("node_modules/@fontsource/inter/files/" + name + ".woff2")
  await writeFile(output + "/" + name + ".ttf", await decompress(source))
}
