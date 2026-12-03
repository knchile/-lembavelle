import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  detectOperator,
  lipilaAmountToMinor,
  normalizeStatus,
  normalizeZambianMsisdn,
  verifyWebhookSignature,
} from "@/server/payments/lipila";

describe("normalizeZambianMsisdn", () => {
  it.each([
    ["0971234567", "260971234567"],
    ["971234567", "260971234567"],
    ["+260 97 123 4567", "260971234567"],
    ["260961234567", "260961234567"],
    ["0761234567", "260761234567"],
    ["0951234567", "260951234567"],
  ])("normalises %s", (input, out) => expect(normalizeZambianMsisdn(input)).toBe(out));

  it.each(["0211234567", "12345", "0981234567", "+27821234567", ""])("rejects %s", (input) =>
    expect(normalizeZambianMsisdn(input)).toBeNull(),
  );

  it("detects operators", () => {
    expect(detectOperator("260961234567")).toBe("MTN");
    expect(detectOperator("260971234567")).toBe("Airtel");
    expect(detectOperator("260951234567")).toBe("Zamtel");
  });
});

describe("normalizeStatus", () => {
  it("maps provider statuses conservatively", () => {
    expect(normalizeStatus("Successful")).toBe("successful");
    expect(normalizeStatus("Pending")).toBe("pending");
    expect(normalizeStatus("Failed")).toBe("failed");
    expect(normalizeStatus("Processing")).toBe("unknown");
    expect(normalizeStatus(undefined)).toBe("unknown");
  });
});

describe("lipilaAmountToMinor", () => {
  it("converts major units without float drift", () => {
    expect(lipilaAmountToMinor(125.5)).toBe(12550);
    expect(lipilaAmountToMinor(0.1 + 0.2)).toBe(30);
    expect(lipilaAmountToMinor("99.99")).toBe(9999);
    expect(lipilaAmountToMinor({})).toBeNull();
  });
});

describe("verifyWebhookSignature", () => {
  const key = Buffer.from("super-secret-signing-key-0123456789");
  const secret = `whsec_${key.toString("base64")}`;
  const body = JSON.stringify({ referenceId: "LV-20260101-ABC123-1", status: "Successful" });
  const now = 1_800_000_000;
  const sign = (id: string, ts: number, raw: string) =>
    `v1,${createHmac("sha256", key).update(`${id}.${ts}.${raw}`).digest("base64")}`;

  it("accepts a valid signature", () => {
    const res = verifyWebhookSignature(body, { id: "msg_1", timestamp: String(now), signature: sign("msg_1", now, body) }, secret, now);
    expect(res).toEqual({ ok: true, id: "msg_1", timestamp: now });
  });
  it("accepts when one of several signatures matches (key rotation)", () => {
    const sig = `v1,AAAA ${sign("msg_1", now, body)}`;
    expect(verifyWebhookSignature(body, { id: "msg_1", timestamp: String(now), signature: sig }, secret, now).ok).toBe(true);
  });
  it("rejects a tampered body", () => {
    const res = verifyWebhookSignature(body.replace("Successful", "Failed"), { id: "msg_1", timestamp: String(now), signature: sign("msg_1", now, body) }, secret, now);
    expect(res).toEqual({ ok: false, reason: "invalid_signature" });
  });
  it("rejects stale timestamps (replay protection)", () => {
    const old = now - 600;
    const res = verifyWebhookSignature(body, { id: "msg_1", timestamp: String(old), signature: sign("msg_1", old, body) }, secret, now);
    expect(res).toEqual({ ok: false, reason: "stale_timestamp" });
  });
  it("rejects missing headers and missing secret", () => {
    expect(verifyWebhookSignature(body, { id: null, timestamp: String(now), signature: "v1,x" }, secret, now).ok).toBe(false);
    expect(verifyWebhookSignature(body, { id: "a", timestamp: String(now), signature: "v1,x" }, "", now)).toEqual({ ok: false, reason: "webhook_secret_not_configured" });
  });
});

describe("lipilaAmountToMinor (provider formats)", () => {
  it("accepts trailing-zero decimals returned by Lipila", () => {
    expect(lipilaAmountToMinor("3.0000")).toBe(300);
    expect(lipilaAmountToMinor(3.0)).toBe(300);
    expect(lipilaAmountToMinor("150.5000")).toBe(15050);
  });
  it("refuses sub-ngwee amounts instead of rounding them", () => {
    expect(lipilaAmountToMinor("80.771")).toBeNull();
    expect(lipilaAmountToMinor(-1)).toBeNull();
  });
});
