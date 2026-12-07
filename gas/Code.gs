/**
 * Call Web token endpoint.
 * Script Property: ABLY_API_KEY = appId.keyId:secret
 * Deploy as Web App: execute as owner; access: Anyone.
 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const cb = String(p.callback || "");
  const room = String(p.room || "");
  const clientId = String(p.clientId || "");
  if (!/^__callAuth_[A-Za-z0-9_]+$/.test(cb)) return ContentService.createTextOutput("/* invalid callback */").setMimeType(ContentService.MimeType.JAVASCRIPT);
  if (p.action !== "ably-token") return jsonp_(cb, null, "unsupported_action");
  if (!/^[A-Za-z0-9_-]{12,40}$/.test(room)) return jsonp_(cb, null, "invalid_room");
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(clientId)) return jsonp_(cb, null, "invalid_client_id");
  try {
    const apiKey = PropertiesService.getScriptProperties().getProperty("ABLY_API_KEY");
    // Do not restrict the secret to a guessed character set. The full key is
    // sent only to Ably over HTTPS using Basic authentication.
    const separator = apiKey ? apiKey.indexOf(":") : -1;
    if (separator <= 0 || separator === apiKey.length - 1) {
      throw new Error("ABLY_API_KEY missing or malformed");
    }
    const keyName = apiKey.substring(0, separator);
    const cache = CacheService.getScriptCache();
    const throttleKey = "token_" + clientId;
    if (cache.get(throttleKey)) return jsonp_(cb, null, "rate_limited");
    cache.put(throttleKey, "1", 3);
    const capability = {};
    capability["call:" + room] = ["publish", "subscribe", "presence"];
    const tokenRequest = {
      keyName: keyName,
      clientId: clientId,
      capability: JSON.stringify(capability),
      ttl: 900000,
      timestamp: Date.now(),
      nonce: Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "")
    };
    // Ably accepts an unsigned TokenRequest when the server authenticates
    // this request with HTTP Basic auth. Never expose apiKey to the browser.
    const response = UrlFetchApp.fetch("https://rest.ably.io/keys/" + encodeURIComponent(keyName) + "/requestToken", {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Basic " + Utilities.base64Encode(apiKey) },
      payload: JSON.stringify(tokenRequest),
      muteHttpExceptions: true
    });
    if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
      console.error("Ably token request failed: " + response.getResponseCode() + " " + response.getContentText().slice(0, 500));
      throw new Error("Ably token request failed");
    }
    const result = JSON.parse(response.getContentText());
    if (!result || !result.token) throw new Error("Invalid Ably token response");
    return jsonp_(cb, result, null);
  } catch (err) {
    console.error(err);
    return jsonp_(cb, null, "token_request_failed");
  }
}
function jsonp_(callback, data, code) {
  const err = code ? {message: String(code)} : null;
  const safeErr = JSON.stringify(err).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  const safeData = JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  return ContentService.createTextOutput(callback + "(" + safeErr + "," + safeData + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
}
