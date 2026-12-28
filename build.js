const fs = require("node:fs"),
  esbuild = require("esbuild");
const url = process.env.REACT_APP_SERVER_URL || "";
if (url && !/^https?:\/\/[^/]+$/.test(url))
  throw Error("Use an origin without trailing slash");
fs.rmSync("dist", { recursive: true, force: true });
fs.cpSync("client/public", "dist", { recursive: true });
esbuild.buildSync({
  entryPoints: ["client/src/index.js"],
  bundle: true,
  external: ["/felt.webp"],
  minify: true,
  loader: { ".js": "jsx" },
  outfile: "dist/app.js",
  define: {
    "process.env.REACT_APP_SERVER_URL": JSON.stringify(url),
    "process.env.NODE_ENV": '"production"',
  },
});
