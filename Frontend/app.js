const API_BASE = "https://antitheft-backend-nzjg.onrender.com";
const API_URL = `${API_BASE}/api/alert`;
const OTP_API_URL = `${API_BASE}/api/send-otp`;
const QUEUE_KEY = "antitheft_offline_queue";

const isLoginPage = Boolean(document.getElementById("userIdForm"));
let config = JSON.parse(localStorage.getItem("antitheft_config") || "null");

// --- LOGIN & OTP FLOW (Runs on index.html) ---
if (isLoginPage) {
  const userIdForm = document.getElementById("userIdForm");
  const otpForm = document.getElementById("otpForm");
  const userIdInput = document.getElementById("userId");
  const emailInput = document.getElementById("alertEmail");
  const phoneInput = document.getElementById("whatsappPhone");
  const otpInput = document.getElementById("otpInput");
  const sendOtpBtn = document.getElementById("sendOtpBtn");
  const resendOtpBtn = document.getElementById("resendOtpBtn");
  const changeUserBtn = document.getElementById("changeUserBtn");
  const stepBadge = document.getElementById("stepBadge");
  const stepSubtitle = document.getElementById("stepSubtitle");
  const authBanner = document.getElementById("authBanner");

  let pendingAuth = null; // { userId, alertEmail, whatsappPhone, otp, expiresAt }

  if (config) {
    if (config.userId) userIdInput.value = config.userId;
    if (config.alertEmail) emailInput.value = config.alertEmail;
    if (config.whatsappPhone) phoneInput.value = config.whatsappPhone;
  }

  function showBanner(text, type = "info") {
    authBanner.textContent = text;
    authBanner.className = `banner-msg show ${type}`;
  }

  function switchToOtpStep(userId) {
    userIdForm.style.display = "none";
    otpForm.style.display = "block";
    stepBadge.textContent = "Step 2 of 2 • OTP Verification";
    stepSubtitle.textContent = `OTP sent for User ID "${userId}". Enter the 6-digit code to open the main page.`;
    otpInput.value = "";
    otpInput.focus();
  }

  function switchToUserStep() {
    otpForm.style.display = "none";
    userIdForm.style.display = "block";
    stepBadge.textContent = "Step 1 of 2 • User ID Verification";
    stepSubtitle.textContent = "Enter your User ID and alert contacts to receive a 6-digit verification OTP.";
    authBanner.className = "banner-msg";
  }

  async function requestOtp(userId, alertEmail, whatsappPhone) {
    sendOtpBtn.disabled = true;
    resendOtpBtn.disabled = true;
    showBanner(`Verifying User ID "${userId}" and sending OTP...`, "info");

    const fallbackOtp = String(Math.floor(100000 + Math.random() * 900000));

    try {
      const res = await fetch(OTP_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, userEmail: alertEmail, emergencyPhone: whatsappPhone }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      pendingAuth = {
        userId,
        alertEmail,
        whatsappPhone,
        otp: String(data.debugOtp || fallbackOtp),
        expiresAt: Date.now() + 5 * 60 * 1000,
      };

      switchToOtpStep(userId);
      // Remove debugOtp display when deploying to live production
      showBanner(
        `${data.message}. Test OTP: ${pendingAuth.otp} (valid 5 mins)`,
        "info"
      );
    } catch {
      // Offline / backend not running fallback so you can still test OTP flow
      pendingAuth = {
        userId,
        alertEmail,
        whatsappPhone,
        otp: fallbackOtp,
        expiresAt: Date.now() + 5 * 60 * 1000,
      };
      switchToOtpStep(userId);
      showBanner(
        `Backend unreachable — local OTP generated: ${pendingAuth.otp} (valid 5 mins)`,
        "info"
      );
    } finally {
      sendOtpBtn.disabled = false;
      resendOtpBtn.disabled = false;
    }
  }

  userIdForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const userId = userIdInput.value.trim();
    const alertEmail = emailInput.value.trim();
    const whatsappPhone = phoneInput.value.trim();

    if (userId.length < 3) {
      showBanner("User ID must be at least 3 characters long.", "error");
      return;
    }

    requestOtp(userId, alertEmail, whatsappPhone);
  });

  resendOtpBtn.addEventListener("click", () => {
    if (!pendingAuth) return;
    requestOtp(pendingAuth.userId, pendingAuth.alertEmail, pendingAuth.whatsappPhone);
  });

  changeUserBtn.addEventListener("click", () => {
    pendingAuth = null;
    switchToUserStep();
  });

  otpForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const enteredOtp = otpInput.value.trim();

    if (!pendingAuth) {
      showBanner("Session expired. Please request a new OTP.", "error");
      switchToUserStep();
      return;
    }

    if (Date.now() > pendingAuth.expiresAt) {
      showBanner("OTP expired after 5 minutes. Click Resend OTP.", "error");
      return;
    }

    if (enteredOtp !== pendingAuth.otp) {
      showBanner("Invalid OTP. Please check the 6-digit code and try again.", "error");
      return;
    }

    const verifiedConfig = {
      userId: pendingAuth.userId,
      alertEmail: pendingAuth.alertEmail,
      whatsappPhone: pendingAuth.whatsappPhone,
      authenticated: true,
      verifiedAt: new Date().toISOString(),
    };

    localStorage.setItem("antitheft_config", JSON.stringify(verifiedConfig));
    showBanner("Login successful! Opening main dashboard...", "success");

    setTimeout(() => {
      window.location.href = "main.html";
    }, 600);
  });
}

// --- DASHBOARD FLOW (Runs on main.html) ---
if (!isLoginPage) {
  if (!config || !config.authenticated) {
    window.location.href = "index.html";
  } else {
    let currentBattery = { level: null, charging: null };
    let currentLocation = { lat: null, lng: null };
    let latestPhotoBase64 = null;
    let cameraStream = null;

    const ownerSummary = document.getElementById("ownerSummary");
    const networkBadge = document.getElementById("networkBadge");
    const batteryStatus = document.getElementById("batteryStatus");
    const gpsStatus = document.getElementById("gpsStatus");
    const mapsLink = document.getElementById("mapsLink");
    const activityLog = document.getElementById("activityLog");
    const queueCountEl = document.getElementById("queueCount");
    const videoEl = document.getElementById("videoFeed");
    const canvasEl = document.getElementById("canvas");
    const snapshotPreview = document.getElementById("snapshotPreview");

    ownerSummary.textContent = `User ID: ${config.userId || "Verified"} | Email: ${config.alertEmail} | WhatsApp: ${config.whatsappPhone || "Not set"}`;

    function logEvent(msg) {
      const li = document.createElement("li");
      li.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
      activityLog.prepend(li);
    }

    function getQueue() {
      return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
    }

    function saveQueue(q) {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
      queueCountEl.textContent = String(q.length);
    }

    function updateNetworkStatus() {
      const online = navigator.onLine;
      networkBadge.textContent = online ? "Online" : "Offline";
      networkBadge.className = `status-pill ${online ? "online" : "offline"}`;
      if (online && getQueue().length > 0) {
        flushOfflineQueue();
      }
    }

    async function initBattery() {
      if (!("getBattery" in navigator)) {
        batteryStatus.textContent = "Battery Status API not supported in this browser.";
        return;
      }
      try {
        const battery = await navigator.getBattery();
        const updateBatteryUI = () => {
          currentBattery = { level: battery.level, charging: battery.charging };
          const pct = Math.round(battery.level * 100);
          batteryStatus.textContent = `${pct}% — ${battery.charging ? "Charging ⚡" : "On Battery 🔋"}`;
          if (pct <= 15 && !battery.charging) {
            sendOrQueueAlert("Low battery warning (15% or less)");
          }
        };
        updateBatteryUI();
        battery.addEventListener("levelchange", updateBatteryUI);
        battery.addEventListener("chargingchange", updateBatteryUI);
      } catch {
        batteryStatus.textContent = "Unable to read battery status.";
      }
    }

    function initGPS() {
      if (!("geolocation" in navigator)) {
        gpsStatus.textContent = "Geolocation not supported.";
        return;
      }
      navigator.geolocation.watchPosition(
        (pos) => {
          currentLocation = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          gpsStatus.textContent = `Lat: ${currentLocation.lat.toFixed(5)}, Lng: ${currentLocation.lng.toFixed(5)}`;
          mapsLink.href = `https://www.google.com/maps?q=${currentLocation.lat},${currentLocation.lng}`;
          mapsLink.style.display = "inline-block";
        },
        (err) => {
          gpsStatus.textContent = `GPS error: ${err.message}`;
        },
        { enableHighAccuracy: true, maximumAge: 10000 }
      );
    }

    async function startCamera() {
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
          audio: false,
        });
        videoEl.srcObject = cameraStream;
        logEvent("Camera started.");
      } catch (err) {
        logEvent(`Camera error: ${err.message}`);
      }
    }

    function captureSnapshot() {
      if (!videoEl.srcObject) {
        logEvent("Start the camera before capturing a snapshot.");
        return;
      }
      canvasEl.width = videoEl.videoWidth || 640;
      canvasEl.height = videoEl.videoHeight || 480;
      const ctx = canvasEl.getContext("2d");
      ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
      latestPhotoBase64 = canvasEl.toDataURL("image/jpeg", 0.7);
      snapshotPreview.src = latestPhotoBase64;
      snapshotPreview.style.display = "block";
      logEvent("Snapshot captured.");
    }

    async function sendOrQueueAlert(reason = "Manual theft alert") {
      const payload = {
        userId: config.userId,
        userEmail: config.alertEmail,
        emergencyPhone: config.whatsappPhone,
        reason,
        battery: currentBattery,
        location: currentLocation,
        photoBase64: latestPhotoBase64,
        timestamp: new Date().toISOString(),
      };

      if (!navigator.onLine) {
        const q = getQueue();
        q.push(payload);
        saveQueue(q);
        logEvent(`Offline: queued alert ("${reason}").`);
        return;
      }

      try {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        logEvent(`Alert sent (${reason}) — Email: ${data.results.email}, WhatsApp: ${data.results.whatsapp}`);
      } catch (err) {
        const q = getQueue();
        q.push(payload);
        saveQueue(q);
        logEvent(`Network error (${err.message}): queued alert offline.`);
      }
    }

    async function flushOfflineQueue() {
      const q = getQueue();
      if (q.length === 0 || !navigator.onLine) return;

      const remaining = [];
      for (const item of q) {
        try {
          const res = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          logEvent(`Synced queued alert: "${item.reason}"`);
        } catch {
          remaining.push(item);
        }
      }
      saveQueue(remaining);
    }

    window.addEventListener("online", updateNetworkStatus);
    window.addEventListener("offline", updateNetworkStatus);
    document.getElementById("startCameraBtn").addEventListener("click", startCamera);
    document.getElementById("captureBtn").addEventListener("click", captureSnapshot);
    document.getElementById("triggerAlertBtn").addEventListener("click", () => {
      captureSnapshot();
      sendOrQueueAlert("Manual theft trigger");
    });
    document.getElementById("syncQueueBtn").addEventListener("click", flushOfflineQueue);
    document.getElementById("logoutBtn").addEventListener("click", () => {
      localStorage.setItem("antitheft_config", JSON.stringify({ ...config, authenticated: false }));
      window.location.href = "index.html";
    });

    saveQueue(getQueue());
    updateNetworkStatus();
    initBattery();
    initGPS();
  }
}