const express = require("express");
const http = require("http");
const path = require("path");
const socketio = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = socketio(server);

// =======================
// MIDDLEWARE
// =======================
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.set("view engine", "ejs");

// =======================
// SOCKET.IO
// =======================
io.on("connection", (socket) => {
  socket.on("send-location", (data) => {
    io.emit("receive-location", {
      id: socket.id,
      latitude: data.lat,
      longitude: data.lng,
    });
  });

  socket.on("disconnect", () => {
    io.emit("user-disconnected", socket.id);
  });
});

// =======================
// ROUTE API (ORS)
// =======================
app.post("/route", async (req, res) => {
  const { start, end } = req.body;

  console.log("ROUTE REQUEST:", start, end); // DEBUG

  try {
    const orsRes = await fetch(
      "https://api.openrouteservice.org/v2/directions/foot-walking/geojson",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6ImUyOWJhY2Y4MzM1MjRlM2Q5MTllN2I0OWYyMzI5OGRlIiwiaCI6Im11cm11cjY0In0="
        },
        body: JSON.stringify({
          coordinates: [
            [start.lng, start.lat],
            [end.lng, end.lat],
          ],
          radiuses: [300, 300]
        })
      }
    );

    const data = await orsRes.json();
    console.log("ORS RESPONSE:", data); // DEBUG

    if (!data.features || !data.features.length) {
      return res.status(404).json({ error: "No route" });
    }

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Route failed" });
  }
});

// =======================
// HOME
// =======================
app.get("/", (req, res) => {
  res.render("index");
});

// =======================
// START SERVER
// =======================
server.listen(3000, () => {
  console.log("✅ Server running on http://localhost:3000");
});
