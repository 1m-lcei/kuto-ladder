import { cp, rm } from "node:fs/promises";

const build = await Bun.build({
  entrypoints: ["./index.html"],
  publicPath: "/kuto-ladder/",
  naming: { asset: "[name].[ext]" },
  cssTarget: "esnext",
  minify: true,
});

await rm("dist", { recursive: true, force: true });
// The SVG sprite and Open Graph image are referenced without imports.
await cp("public", "dist", { recursive: true });
for (const output of build.outputs) {
  const content = output.path.endsWith(".html")
    ? (await output.text())
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/^[ \t]*\r?\n/gm, "")
    : output;
  await Bun.write(`dist/${output.path}`, content);
}
