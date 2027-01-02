import { describe, expect, it } from "vitest";
import { audioRange, detectAudioFormat, formatDuration, looksLikeAudio, titleFromFilename } from "@/lib/audio-format";

describe("audioRange", () => {
  it("caps every reply to one chunk", () => {
    expect(audioRange(null, 5000, 1000)).toEqual({ start: 0, end: 999 });
    expect(audioRange("bytes=0-", 5000, 1000)).toEqual({ start: 0, end: 999 });
    expect(audioRange("bytes=4500-", 5000, 1000)).toEqual({ start: 4500, end: 4999 });
  });
  it("honours small and suffix ranges", () => {
    expect(audioRange("bytes=0-1", 5000, 1000)).toEqual({ start: 0, end: 1 });
    expect(audioRange("bytes=-200", 5000, 1000)).toEqual({ start: 4800, end: 4999 });
  });
  it("rejects ranges past the end", () => {
    expect(audioRange("bytes=5000-", 5000)).toBeNull();
    expect(audioRange(null, 0)).toBeNull();
  });
});

describe("audio files", () => {
  it("accepts only mp3 and m4a names", () => {
    expect(detectAudioFormat("01 Intro.MP3")).toBe("mp3");
    expect(detectAudioFormat("a.m4a")).toBe("m4a");
    expect(detectAudioFormat("a.exe")).toBeNull();
  });
  it("checks the real contents", () => {
    expect(looksLikeAudio("mp3", Buffer.from("ID3\u0004"))).toBe(true);
    expect(looksLikeAudio("mp3", Buffer.from([0xff, 0xfb, 0x90]))).toBe(true);
    expect(looksLikeAudio("mp3", Buffer.from("<html>"))).toBe(false);
    expect(looksLikeAudio("m4a", Buffer.from("\0\0\0\u0020ftypM4A "))).toBe(true);
  });
  it("makes chapter titles from file names", () => {
    expect(titleFromFilename("03 Chapter 2 Walking away.mp3")).toBe("Chapter 2 Walking away");
    expect(titleFromFilename("Opening.mp3")).toBe("Opening");
    expect(titleFromFilename("01.mp3")).toBe("01");
  });
  it("formats time", () => {
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(3725)).toBe("1:02:05");
  });
});
