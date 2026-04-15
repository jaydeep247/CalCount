const DEFAULT_ONESIGNAL_APP_ID = "6e7508d0-977d-4b34-8402-9e7d86d1d1dd";

const buildPlatformFilters = (platform) => {
  if (platform === "ios") {
    return [{ field: "device_type", relation: "=", value: "0" }];
  }

  if (platform === "android") {
    return [{ field: "device_type", relation: "=", value: "1" }];
  }

  if (platform === "web") {
    return [{ field: "device_type", relation: "=", value: "5" }];
  }

  return undefined;
};

exports.sendNotification = async (req, res) => {
  try {
    const {
      title,
      message,
      image,
      cta,
      audience = "all",
      platform = "all",
      schedule = "now",
    } = req.body;

    if (!title || !message) {
      return res.status(400).json({ success: false, error: "title and message are required" });
    }

    const appId = process.env.ONESIGNAL_APP_ID || DEFAULT_ONESIGNAL_APP_ID;
    const apiKey = process.env.ONESIGNAL_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        success: false,
        error: "Missing ONESIGNAL_API_KEY in backend environment",
      });
    }

    const payload = {
      app_id: appId,
      headings: { en: String(title) },
      contents: { en: String(message) },
      included_segments: audience === "segment" ? ["Active Users"] : ["Subscribed Users"],
    };

    const filters = buildPlatformFilters(platform);
    if (filters) {
      payload.filters = filters;
    }

    if (schedule && schedule !== "now") {
      const scheduledAt = new Date(schedule);

      if (Number.isNaN(scheduledAt.getTime())) {
        return res.status(400).json({ success: false, error: "Invalid schedule date" });
      }

      payload.send_after = scheduledAt.toISOString();
    }

    if (image) {
      payload.big_picture = image;
      payload.ios_attachments = { id1: image };
    }

    if (cta && cta.text && cta.url) {
      payload.url = cta.url;
      payload.buttons = [{ id: "btn_1", text: cta.text, url: cta.url }];
    }

    const response = await fetch("https://onesignal.com/api/v1/notifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      const messageText = Array.isArray(data?.errors)
        ? data.errors.join(", ")
        : data?.errors || "Failed to send notification via OneSignal";
      return res.status(response.status).json({ success: false, error: messageText, data });
    }

    // OneSignal can return 200 with errors in the payload when no users match the target.
    if (Array.isArray(data?.errors) && data.errors.length > 0) {
      const errorMessage = data.errors.join(", ");

      if (errorMessage.toLowerCase().includes("not subscribed")) {
        return res.status(200).json({
          success: true,
          skipped: true,
          warning: "No subscribed users found for the selected audience/platform",
          data,
        });
      }

      return res.status(400).json({
        success: false,
        error: errorMessage,
        data,
      });
    }

    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message || "Internal server error" });
  }
};
