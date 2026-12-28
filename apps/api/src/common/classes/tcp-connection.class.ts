import { createConnection, type Socket } from 'node:net';

/**
 * A TCP connection carrying text messages, each ended by a delimiter. TCP
 * delivers bytes in chunks that do not line up with messages, so complete
 * messages are cut out of the bytes received at each delimiter. A subclass
 * gives the messages their meaning through `onMessage` and `onClose`.
 */
export abstract class TcpConnection {
  private readonly socket: Socket;
  private readonly delimiter: Buffer;
  private readonly maxMessageBytes: number;
  /** Bytes received after the last complete message. */
  private unread = Buffer.alloc(0);
  /** The error the socket closed on, if any. */
  private closeReason: Error | null = null;
  /** Whether the connection was ever open. Until then nothing has been sent. */
  protected hasConnected = false;

  /**
   * Connects to `host:port`. A message of `maxMessageBytes` or more,
   * delimiter included, is refused in either direction.
   */
  constructor({
    host,
    port,
    delimiter,
    maxMessageBytes,
  }: {
    host: string;
    port: number;
    delimiter: string;
    maxMessageBytes: number;
  }) {
    this.delimiter = Buffer.from(delimiter);
    this.maxMessageBytes = maxMessageBytes;
    this.socket = createConnection({ host, port });
    this.socket.on('connect', () => {
      this.hasConnected = true;
    });
    this.socket.on('data', (chunk: Buffer) => {
      this.receive(chunk);
    });
    // `error` always comes before `close`; keep it for `onClose`.
    this.socket.on('error', (err) => {
      this.closeReason = err;
    });
    this.socket.on('close', () => {
      this.onClose(
        this.closeReason ?? new Error(`${host}:${port} closed the connection`),
      );
    });
  }

  /** Closes the socket; `onClose` gets `err` if given. */
  close(err?: Error): void {
    this.socket.destroy(err);
  }

  /** Sends `message` with its delimiter. Throws if it is too long. */
  protected send(message: string): void {
    const framed = Buffer.concat([Buffer.from(message), this.delimiter]);
    if (framed.byteLength > this.maxMessageBytes) {
      throw new Error(`Message is over ${this.maxMessageBytes} bytes`);
    }
    this.socket.write(framed);
  }

  /** Handles one message received, without its delimiter. */
  protected abstract onMessage(message: string): void;

  /** Runs once the socket has closed, with the reason. */
  protected abstract onClose(err: Error): void;

  /** Passes each complete message in `chunk` to `onMessage`; keeps the rest. */
  private receive(chunk: Buffer): void {
    let unread = Buffer.concat([this.unread, chunk]);
    let end = unread.indexOf(this.delimiter);
    while (end !== -1) {
      this.onMessage(unread.subarray(0, end).toString());
      // `onMessage` may have closed the connection.
      if (this.socket.destroyed) return;
      unread = unread.subarray(end + this.delimiter.byteLength);
      end = unread.indexOf(this.delimiter);
    }
    this.unread = unread;
    if (unread.byteLength >= this.maxMessageBytes) {
      this.close(
        new Error(`Received a message over ${this.maxMessageBytes} bytes`),
      );
    }
  }
}
