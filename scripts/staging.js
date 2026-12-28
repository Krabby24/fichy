process.env.REACT_APP_SERVER_URL = "";
process.env.CLIENT_ORIGIN = "";
process.env.PORT = "3100";
const { networkInterfaces } = require("node:os");
for (const a of Object.values(networkInterfaces()).flat()) {
  if (a.family === "IPv4" && !a.internal)
    console.log("Wi-Fi / LAN: http://" + a.address + ":3100");
}
require("./../build");
require("../index")
  .createGame()
  .server.listen(3100, "0.0.0.0", () =>
    console.log("Fichy staging: http://localhost:3100"),
  );
