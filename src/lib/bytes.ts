// Wraps construction of Blob/Files from Uint8Array data that may be
// backed by ArrayBufferLike (TS 5.7+ types Uint8Array<ArrayBufferLike>).
// Forces a copy into a plain ArrayBuffer so Blob/File constructors
// accept it without SharedArrayBuffer incompatibility errors.

export function bytesToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.buffer.byteLength === bytes.length) {
    return bytes.buffer;
  }
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

export function fileFromBytes(
  bytes: Uint8Array,
  name: string,
  type: string,
): File {
  return new File([bytesToArrayBuffer(bytes)], name, { type });
}

export function blobFromBytes(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytesToArrayBuffer(bytes)], { type });
}