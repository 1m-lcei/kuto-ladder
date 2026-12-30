const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 4173,
  development: false,
  routes: { "/kuto-ladder/*": { dir: "dist" } },
});
console.log(new URL("/kuto-ladder/", server.url).href);
