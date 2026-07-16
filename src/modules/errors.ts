export class UnsupportedTargetError extends Error {
  constructor(mime: string) {
    super(`Unsupported target MIME type: ${mime}`);
    this.name = 'UnsupportedTargetError';
  }
}

export class MalformedInkError extends Error {
  constructor(reason: string) {
    super(`Malformed ink: ${reason}`);
    this.name = 'MalformedInkError';
  }
}

export class ParseSpecError extends Error {
  constructor(reason: string) {
    super(`Invalid spec: ${reason}`);
    this.name = 'ParseSpecError';
  }
}

export class ProcessingError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'ProcessingError';
  }
}