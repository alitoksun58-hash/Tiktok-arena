const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const lib = require("tiktok-live-connector");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const questions = [
  "Kim daha iyi sır saklar?",
  "Kim daha çabuk kıskanır?",
  "Kim daha iyi pazarlık yapar?",
  "Kim daha komik?",
  "Kim daha zor özür diler?",
  "Kim daha romantik?",
  "Kim daha sabırlı?",
  "Kim daha iyi yemek yapar?"
];

let state = {
  round: 1,
  time: 30,
  women: 0,
  men: 0,
  womenScore: 0,
  menScore: 0,
  question: questions[0],
  connected: false
};

let voters = new Set();

function update() {
  io.emit("state", state);
}

io.on("connection", socket => {
  socket.emit("state", state);
});

setInterval(() => {
  state.time--;
  if (state.time <= 0) {
    if (state.women > state.men)
      state.womenScore++;
    if (state.men > state.women)
      state.menScore++;

    state.round++;
    state.time = 30;
    state.women = 0;
    state.men = 0;
    voters.clear();
    state.question =
      questions[(state.round - 1) % questions.length];
  }
  update();
}, 1000);

const Connector =
  lib.TikTokLiveConnection ||
  lib.WebcastPushConnection;

const live = new Connector("Ali.5858_", {
  processInitialData: false
});

live.on("chat", data => {
  const user = data.user || data;
  const id = user.uniqueId || user.userId;
  const comment = String(data.comment || "")
    .trim().toLocaleUpperCase("tr");

  if (!id || voters.has(id)) return;

  if (comment === "K") state.women++;
  else if (comment === "E") state.men++;
  else return;

  voters.add(id);
  update();
});

live.on("gift", data => {
  if (data.giftType === 1 && !data.repeatEnd)
    return;
  io.emit("gift", {
    message: "Hediye için teşekkürler!"
  });
});

let connecting = false;

async function connect() {
  if (connecting || state.connected) return;
  connecting = true;
  try {
    await live.connect();
    state.connected = true;
  } catch (err) {
    state.connected = false;
  } finally {
    connecting = false;
    update();
  }
}

live.on("disconnected", () => {
  state.connected = false;
  update();
});

setInterval(connect, 30000);
connect();

server.listen(process.env.PORT || 3000);
