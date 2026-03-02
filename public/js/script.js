// =======================
// SOCKET
// =======================
const socket = io();

// =======================
// DOM
// =======================
const routeBtn = document.getElementById("routeBtn");
const destinationInput = document.getElementById("destination");
routeBtn.disabled = true;

// =======================
// MAP
// =======================
const map = L.map("map").setView([0, 0], 16);

L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
  attribution: "&copy; OpenStreetMap &copy; CARTO",
}).addTo(map);

// =======================
// GLOBALS
// =======================
const markers = {};
let myLocation = null;
let routeLine = null;

// =======================
// REVERSE GEOCODING
// =======================
async function getAddress(lat, lng) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
  );
  const data = await res.json();
  return data.display_name;
}

// =======================
// GEOLOCATION
// =======================
if (navigator.geolocation) {
  navigator.geolocation.watchPosition(
    async (pos) => {
      myLocation = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };

      routeBtn.disabled = false;
      socket.emit("send-location", myLocation);

      const address = await getAddress(myLocation.lat, myLocation.lng);

      if (!markers["me"]) {
        markers["me"] = L.marker([myLocation.lat, myLocation.lng]).addTo(map);
      }

      markers["me"]
        .setLatLng([myLocation.lat, myLocation.lng])
        .bindPopup(`<b>You are here</b><br>${address}`)
        .openPopup();

      map.setView([myLocation.lat, myLocation.lng], 16);
    },
    (err) => console.error(err),
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 1000,
    }
  );
}

// =======================
// LIVE USERS
// =======================
socket.on("receive-location", (data) => {
  const { id, latitude, longitude } = data;
  if (id === socket.id) return;

  if (markers[id]) {
    markers[id].setLatLng([latitude, longitude]);
  } else {
    markers[id] = L.marker([latitude, longitude]).addTo(map);
  }
});

socket.on("user-disconnected", (id) => {
  if (markers[id]) {
    map.removeLayer(markers[id]);
    delete markers[id];
  }
});

// =======================
// GEOCODING (DESTINATION)
// =======================
async function getCoordinates(place) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${place}`
  );
  const data = await res.json();
  if (!data.length) return null;

  return {
    lat: parseFloat(data[0].lat),
    lng: parseFloat(data[0].lon),
  };
}

// =======================
// ROUTE FROM BACKEND
// =======================
async function getRoute(start, end) {
  const res = await fetch("/route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ start, end }),
  });

  const data = await res.json();
  if (!data.features || !data.features.length) return null;

  const feature = data.features[0];

  return {
    path: feature.geometry.coordinates.map(c => [c[1], c[0]]),
    distance: feature.properties.summary.distance,
    duration: feature.properties.summary.duration,
  };
}

// =======================
// DRAW ROUTE
// =======================
async function drawRoute(destinationText) {
  if (!myLocation) {
    alert("Waiting for GPS...");
    return;
  }

  const dest = await getCoordinates(destinationText);
  if (!dest) {
    alert("Destination not found");
    return;
  }

  // Destination marker
  if (!markers["dest"]) {
    markers["dest"] = L.marker([dest.lat, dest.lng], {
      icon: L.icon({
        iconUrl: "https://maps.gstatic.com/mapfiles/ms2/micons/red-dot.png",
        iconSize: [32, 32],
        iconAnchor: [16, 32],
      }),
    }).addTo(map);
  }

  markers["dest"]
    .setLatLng([dest.lat, dest.lng])
    .bindPopup(`<b>Destination</b><br>${destinationText}`)
    .openPopup();

  const routeData = await getRoute(myLocation, dest);
  if (!routeData) {
    alert("Route not found");
    return;
  }

  const route = routeData.path;
  const distanceKm = (routeData.distance / 1000).toFixed(2);
  const durationMin = (routeData.duration / 60).toFixed(1);

  if (routeLine) map.removeLayer(routeLine);

  routeLine = L.polyline(route, {
    color: "blue",
    weight: 5,
  }).addTo(map);

  routeLine.bindPopup(
    `<b>Route Info</b><br>
     Distance: ${distanceKm} km<br>
     ETA: ${durationMin} mins`
  ).openPopup();

  map.fitBounds(routeLine.getBounds());
}

// =======================
// BUTTON
// =======================
routeBtn.addEventListener("click", () => {
  const dest = destinationInput.value.trim();
  if (!dest) return;
  drawRoute(dest);
});
