require("dotenv").config();
const express = require("express");
const cors = require("cors");
const nodemailer = require("nodemailer");
const twilio = require("twilio");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "10mb" }));

const mailTransporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const twilioClient =
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN
    ? twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
    : null;

const otpStore = new Map(); // userId -> { otp, expiresAt }

function normalizeE164(phone) {
  if (!phone) return null;
  const cleaned = String(phone).replace(/^whatsapp:/i, "").replace(/[^\d+]/g, "");
  if (!cleaned) return null;
  return cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
}

app.get("/", (req, res) => {
  res.json({ status: "AntiTheft Backend Running" });
});

app.post("/api/send-otp", async (req, res) => {
  const { userId, userEmail, emergencyPhone, channel } = req.body;

  if (!userId || !String(userId).trim()) {
    return res.status(400).json({ ok: false, message: "User ID is required" });
  }

  const cleanUserId = String(userId).trim().toLowerCase();
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 5 * 60 * 1000;

  otpStore.set(cleanUserId, { otp, expiresAt });
  console.log(`[OTP] User ID: ${cleanUserId} | OTP: ${otp}`);

  const otpText = `Your AntiTheft Guard login OTP is: ${otp}. Valid for 5 minutes.`;
  const e164Phone = normalizeE164(emergencyPhone);
  const preferredChannel = (channel || "both").toLowerCase();

  const delivery = {
    email: "skipped",
    whatsapp: "skipped",
    sms: "skipped",
  };

  // 1. Send OTP via Email
  if (userEmail && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    try {
      await mailTransporter.sendMail({
        from: `"AntiTheft Guard" <${process.env.EMAIL_USER}>`,
        to: userEmail,
        subject: "🔐 AntiTheft Login Verification OTP",
        text: `Hello ${String(userId).trim()},\n\n${otpText}`,
      });
      delivery.email = "sent";
    } catch (err) {
      console.error("OTP Email failed:", err.message);
      delivery.email = "failed";
    }
  }

  // 2. Send OTP via WhatsApp (Twilio)
  const wantsWhatsApp =
    preferredChannel === "whatsapp" || preferredChannel === "both";
  if (
    wantsWhatsApp &&
    e164Phone &&
    twilioClient &&
    process.env.TWILIO_WHATSAPP_FROM
  ) {
    try {
      await twilioClient.messages.create({
        from: process.env.TWILIO_WHATSAPP_FROM.startsWith("whatsapp:")
          ? process.env.TWILIO_WHATSAPP_FROM
          : `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`,
        to: `whatsapp:${e164Phone}`,
        body: `🛡️ ${otpText}`,
      });
      delivery.whatsapp = "sent";
    } catch (err) {
      console.error("OTP WhatsApp failed:", err.message);
      delivery.whatsapp = "failed";
    }
  }

  // 3. Send OTP via SMS (Twilio)
  const wantsSms = preferredChannel === "sms" || preferredChannel === "both";
  if (wantsSms && e164Phone && twilioClient && process.env.TWILIO_SMS_FROM) {
    try {
      await twilioClient.messages.create({
        from: process.env.TWILIO_SMS_FROM,
        to: e164Phone,
        body: otpText,
      });
      delivery.sms = "sent";
    } catch (err) {
      console.error("OTP SMS failed:", err.message);
      delivery.sms = "failed";
    }
  }

  const sentChannels = Object.entries(delivery)
    .filter(([, status]) => status === "sent")
    .map(([name]) => name.toUpperCase());

  return res.status(200).json({
    ok: true,
    message:
      sentChannels.length > 0
        ? `OTP sent via ${sentChannels.join(", ")}`
        : "OTP generated (check server console or test code)",
    delivery,
    // Remove debugOtp in production
    debugOtp: otp,
  });
});

app.post("/api/verify-otp", (req, res) => {
  const { userId, otp } = req.body;
  const cleanUserId = String(userId || "").trim().toLowerCase();
  const record = otpStore.get(cleanUserId);

  if (!record) {
    return res.status(400).json({ ok: false, message: "No OTP found for this User ID" });
  }
  if (Date.now() > record.expiresAt) {
    otpStore.delete(cleanUserId);
    return res.status(400).json({ ok: false, message: "OTP has expired" });
  }
  if (String(otp || "").trim() !== record.otp) {
    return res.status(400).json({ ok: false, message: "Invalid OTP" });
  }

  otpStore.delete(cleanUserId);
  return res.status(200).json({ ok: true, message: "OTP verified successfully" });
});

app.post("/api/alert", async (req, res) => {
  const {
    userEmail,
    emergencyPhone,
    reason,
    battery,
    location,
    photoBase64,
    timestamp,
  } = req.body;

  const mapsLink =
    location && location.lat && location.lng
      ? `https://www.google.com/maps?q=${location.lat},${location.lng}`
      : "Location unavailable";

  const batteryText =
    battery && typeof battery.level === "number"
      ? `${Math.round(battery.level * 100)}% (${battery.charging ? "Charging" : "Not Charging"})`
      : "Unknown";

  const alertMessage = [
    "🚨 ANTI-THEFT SECURITY ALERT 🚨",
    `Reason: ${reason || "Security trigger"}`,
    `Time: ${timestamp || new Date().toISOString()}`,
    `Battery: ${batteryText}`,
    `Location: ${mapsLink}`,
  ].join("\n");

  const results = { email: "skipped", whatsapp: "skipped", sms: "skipped" };

  if (userEmail && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    try {
      const attachments = [];
      if (photoBase64 && photoBase64.startsWith("data:image")) {
        const base64Data = photoBase64.split(",")[1];
        attachments.push({
          filename: "intruder-snapshot.jpg",
          content: Buffer.from(base64Data, "base64"),
          encoding: "base64",
        });
      }

      await mailTransporter.sendMail({
        from: `"AntiTheft Alert" <${process.env.EMAIL_USER}>`,
        to: userEmail,
        subject: `🚨 Anti-Theft Alert: ${reason || "Device Triggered"}`,
        text: alertMessage,
        attachments,
      });
      results.email = "sent";
    } catch (err) {
      console.error("Email error:", err.message);
      results.email = "failed";
    }
  }

  const e164Phone = normalizeE164(emergencyPhone);
  if (e164Phone && twilioClient && process.env.TWILIO_WHATSAPP_FROM) {
    try {
      await twilioClient.messages.create({
        from: process.env.TWILIO_WHATSAPP_FROM.startsWith("whatsapp:")
          ? process.env.TWILIO_WHATSAPP_FROM
          : `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`,
        to: `whatsapp:${e164Phone}`,
        body: alertMessage,
      });
      results.whatsapp = "sent";
    } catch (err) {
      console.error("WhatsApp error:", err.message);
      results.whatsapp = "failed";
    }
  }

  if (e164Phone && twilioClient && process.env.TWILIO_SMS_FROM) {
    try {
      await twilioClient.messages.create({
        from: process.env.TWILIO_SMS_FROM,
        to: e164Phone,
        body: alertMessage,
      });
      results.sms = "sent";
    } catch (err) {
      console.error("SMS error:", err.message);
      results.sms = "failed";
    }
  }

  res.status(200).json({
    ok: true,
    message: "Alert processed",
    results,
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});