import page from "../index.html";

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 5173),
  development: true,
  routes: {
    "/kuto-ladder/": page,
    "/kuto-ladder/*": { dir: "public" },
  },
});
console.log(new URL("/kuto-ladder/", server.url).href);
