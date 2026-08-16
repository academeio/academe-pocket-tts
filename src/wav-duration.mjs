// Pure WAV header parser — returns duration and format metadata from a RIFF/WAVE Buffer.
export function parseWavDuration(buffer) {
  if (!buffer || buffer.length < 44) {
    throw new Error(`wav-duration: buffer too small (${buffer?.length ?? 0} bytes)`);
  }
  if (buffer.toString('ascii', 0, 4) !== 'RIFF') {
    throw new Error('wav-duration: missing RIFF marker');
  }
  if (buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('wav-duration: missing WAVE marker');
  }
  if (buffer.toString('ascii', 12, 16) !== 'fmt ') {
    throw new Error('wav-duration: expected fmt chunk at offset 12');
  }
  const channels = buffer.readUInt16LE(22);
  const sampleRate = buffer.readUInt32LE(24);
  const bitsPerSample = buffer.readUInt16LE(34);

  let offset = 12;
  let dataBytes = -1;
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      dataBytes = chunkSize;
      break;
    }
    offset += 8 + chunkSize;
  }
  if (dataBytes < 0) throw new Error('wav-duration: data chunk not found');
  if (!sampleRate || !channels || !bitsPerSample) {
    throw new Error(`wav-duration: invalid format (sr=${sampleRate} ch=${channels} bps=${bitsPerSample})`);
  }

  const bytesPerSecond = sampleRate * channels * (bitsPerSample / 8);
  const dataStart = offset + 8;
  // Streaming WAV responses use 0xFFFFFFFF or other large sentinels for data
  // chunk size. If the declared size overflows the actual buffer, use the
  // real byte count (buffer.length - dataStart) instead.
  const actualDataBytes = (dataStart + dataBytes > buffer.length)
    ? buffer.length - dataStart
    : dataBytes;
  return {
    durationSeconds: actualDataBytes / bytesPerSecond,
    sampleRate,
    bitsPerSample,
    channels,
    dataBytes: actualDataBytes,
  };
}
