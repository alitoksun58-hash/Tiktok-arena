
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const lib = require("tiktok-live-connector");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const username = "ali.5858_";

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

const voters = new Set();

function update() {
  io.emit("state", state);
}

io.on("connection", socket => {
  socket.emit("state", state);
});

setInterval(() => {
  if (!state.connected) return;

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

let live;
let connecting = false;

async function connect() {
  if (connecting || state.connected) return;

  connecting = true;

  try {
    if (live) {
      live.removeAllListeners();
      try {
        await live.disconnect();
      } catch (_) {}
    }

    live = new Connector(username, {
      processInitialData: false
    });

    live.on("chat", data => {
      const user = data.user || {};

      const id = String(
        user.id ||
        user.userId ||
        user.uniqueId ||
        user.displayId ||
        data.userId ||
        data.uniqueId ||
        ""
      );

      const comment = String(
        data.content || data.comment || ""
      ).trim().toUpperCase();

      console.log("YORUM ALINDI:", comment);

      if (!state.connected) return;
      if (!id || voters.has(id)) return;

      if (comment === "K") {
        state.women++;
      } else if (comment === "E") {
        state.men++;
      } else {
        return;
      }

      voters.add(id);
      console.log("OY KABUL EDILDI:", comment);
      update();
    });

    live.on("gift", data => {
      if (data.giftType === 1 && !data.repeatEnd)
        return;

      console.log("HEDIYE ALINDI");

      io.emit("gift", {
        message: "Hediye icin tesekkurler!"
      });
    });

    live.on("error", err => {
      console.error(
        "TIKTOK HATASI:",
        err?.message || err
      );
    });

    function disconnected() {
      state.connected = false;
      console.log("TIKTOK BAGLANTISI KESILDI");
      update();
    }

    live.on("disconnected", disconnected);
    live.on("streamEnd", disconnected);

    console.log("BAGLANILIYOR:", username);

    const result = await live.connect();

    state.connected = true;

    console.log(
      "TIKTOK BAGLANDI:",
      result?.roomId || username
    );

  } catch (err) {
    state.connected = false;

    console.error(
      "BAGLANTI BASARISIZ:",
      err?.message || err
    );

  } finally {
    connecting = false;
    update();
  }
}

setInterval(connect, 30000);

server.listen(process.env.PORT || 3000, () => {
  console.log("SUNUCU HAZIR");
  connect();
});
