// Type shim for Vite's `?worker` import suffix.
// Declared here so TS does not fail on toolkit.worker.ts?worker imports.
declare module '*?worker' {
  const worker: { new (): Worker };
  export default worker;
}