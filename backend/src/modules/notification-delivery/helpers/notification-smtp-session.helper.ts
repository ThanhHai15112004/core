import * as net from 'node:net';
import * as tls from 'node:tls';

export interface SmtpResponse {
  readonly code: number;
  readonly lines: string[];
  readonly raw: string;
}

export class SmtpLineSession {
  private buffer = '';
  private closed = false;
  private socketError: Error | null = null;
  private pendingResolve: ((res: SmtpResponse) => void) | null = null;
  private pendingReject: ((err: Error) => void) | null = null;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private bufferedResponses: SmtpResponse[] = [];
  private activeLines: string[] = [];

  constructor(
    private socket: net.Socket | tls.TLSSocket,
    private readonly timeoutMs: number,
  ) {
    this.attachListeners(socket);
  }

  /** Bắt đầu nghe dữ liệu, lỗi và tín hiệu đóng của kết nối tới máy chủ email */
  private attachListeners(sock: net.Socket | tls.TLSSocket): void {
    sock.on('data', this.onData);
    sock.on('error', this.onError);
    sock.on('close', this.onClose);
  }

  /** Ngừng nghe dữ liệu, lỗi và tín hiệu đóng của kết nối tới máy chủ email */
  private detachListeners(sock: net.Socket | tls.TLSSocket): void {
    sock.off('data', this.onData);
    sock.off('error', this.onError);
    sock.off('close', this.onClose);
  }

  private readonly onData = (chunk: Buffer): void => {
    this.buffer += chunk.toString('utf8');
    let idx = this.buffer.indexOf('\n');
    while (idx !== -1) {
      const line = this.buffer.slice(0, idx).replace(/\r$/, '');
      this.buffer = this.buffer.slice(idx + 1);
      if (line.length >= 3 && /^\d{3}/.test(line)) {
        this.activeLines.push(line);
        if (line.length === 3 || line[3] === ' ') {
          const code = Number.parseInt(line.slice(0, 3), 10);
          const response: SmtpResponse = {
            code,
            lines: [...this.activeLines],
            raw: this.activeLines.join('\n'),
          };
          this.activeLines = [];
          if (this.pendingResolve) {
            const resolve = this.pendingResolve;
            this.clearPending();
            resolve(response);
          } else {
            this.bufferedResponses.push(response);
          }
        }
      }
      idx = this.buffer.indexOf('\n');
    }
  };

  private readonly onError = (err: Error): void => {
    this.socketError = err;
    if (this.pendingReject) {
      const reject = this.pendingReject;
      this.clearPending();
      reject(err);
    }
  };

  private readonly onClose = (): void => {
    this.closed = true;
    if (this.pendingReject) {
      const reject = this.pendingReject;
      this.clearPending();
      reject(this.socketError ?? new Error('SMTP connection closed unexpectedly'));
    }
  };

  /** Hủy việc đang chờ máy chủ email trả lời, gồm cả bộ đếm hết giờ */
  private clearPending(): void {
    if (this.pendingTimer) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    this.pendingResolve = null;
    this.pendingReject = null;
  }

  /** Chờ câu trả lời tiếp theo từ máy chủ email; quá thời gian hoặc mất kết nối thì báo lỗi */
  public readResponse(): Promise<SmtpResponse> {
    const queued = this.bufferedResponses.shift();
    if (queued) {
      return Promise.resolve(queued);
    }
    if (this.socketError) {
      return Promise.reject(this.socketError);
    }
    if (this.closed) {
      return Promise.reject(new Error('SMTP connection closed'));
    }
    return new Promise<SmtpResponse>((resolve, reject) => {
      this.pendingResolve = resolve;
      this.pendingReject = reject;
      this.pendingTimer = setTimeout(() => {
        this.clearPending();
        reject(new Error(`SMTP read timeout after ${this.timeoutMs}ms`));
      }, this.timeoutMs);
    });
  }

  /** Gửi một lệnh tới máy chủ email rồi chờ câu trả lời */
  public async command(line: string): Promise<SmtpResponse> {
    await this.writeRaw(`${line}\r\n`);
    return this.readResponse();
  }

  /** Gửi dữ liệu thô tới máy chủ email; kết nối đã đóng thì báo lỗi */
  public writeRaw(payload: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (this.closed || this.socket.destroyed) {
        reject(new Error('SMTP socket is closed'));
        return;
      }
      this.socket.write(payload, 'utf8', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  /** Chuyển kết nối tới máy chủ email sang dạng mã hóa TLS; quá thời gian thì báo lỗi */
  public async upgradeToTls(host: string, rejectUnauthorized: boolean): Promise<void> {
    const previous = this.socket;
    this.detachListeners(previous);
    const tlsSocket = await new Promise<tls.TLSSocket>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error(`SMTP STARTTLS handshake timeout after ${this.timeoutMs}ms`));
        }
      }, this.timeoutMs);
      const upgraded = tls.connect({
        socket: previous,
        servername: host,
        rejectUnauthorized,
      });
      upgraded.once('secureConnect', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(upgraded);
        }
      });
      upgraded.once('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
    });
    this.socket = tlsSocket;
    this.attachListeners(tlsSocket);
  }

  /** Đóng kết nối tới máy chủ email, bỏ qua lỗi khi đóng */
  public close(): void {
    this.clearPending();
    try {
      this.detachListeners(this.socket);
      this.socket.destroy();
    } catch {
      // ignore close errors
    }
  }
}

/** Mở kết nối tới máy chủ email, có hoặc không mã hóa; quá thời gian thì báo lỗi */
export async function openSmtpSocket(
  host: string,
  port: number,
  secure: boolean,
  rejectUnauthorized: boolean,
  timeoutMs: number,
): Promise<net.Socket | tls.TLSSocket> {
  return new Promise<net.Socket | tls.TLSSocket>((resolve, reject) => {
    let settled = false;
    const sock = secure
      ? tls.connect({ host, port, servername: host, rejectUnauthorized })
      : net.createConnection({ host, port });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        sock.destroy();
        reject(new Error(`SMTP connect timeout (${host}:${port}) after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    const onReady = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(sock);
      }
    };

    sock.once(secure ? 'secureConnect' : 'connect', onReady);
    sock.once('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        sock.destroy();
        reject(err);
      }
    });
  });
}
