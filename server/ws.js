'use strict';
// 极简 RFC6455 WebSocket 服务端实现（无第三方依赖）
const crypto = require('crypto');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function acceptKey(key) {
  return crypto.createHash('sha1').update(key + GUID).digest('base64');
}

class WSConn {
  constructor(socket) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.onmessage = null;
    this.onclose = null;
    this.closed = false;
    this._done = false;
    if (socket.setNoDelay) socket.setNoDelay(true);
    socket.on('data', (d) => this._onData(d));
    socket.on('close', () => this._finish());
    socket.on('error', () => this._finish());
  }

  _onData(d) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, d]) : d;
    this._parse();
  }

  _parse() {
    for (;;) {
      if (this.buffer.length < 2) return;
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = this.buffer.readUInt32BE(2) * 0x100000000 + this.buffer.readUInt32BE(6);
        off = 10;
      }
      let mask = null;
      if (masked) {
        if (this.buffer.length < off + 4) return;
        mask = this.buffer.slice(off, off + 4);
        off += 4;
      }
      if (this.buffer.length < off + len) return;
      let payload = this.buffer.slice(off, off + len);
      this.buffer = this.buffer.slice(off + len);
      if (mask) {
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      if (opcode === 0x8) { this.close(); return; }
      if (opcode === 0x9) { this._frame(0xA, payload); continue; }
      if (opcode === 0xA) continue;
      if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        this.fragments.push(payload);
        if (fin) {
          const data = Buffer.concat(this.fragments);
          this.fragments = [];
          if (this.onmessage) {
            try { this.onmessage(data.toString('utf8')); } catch (e) { console.error(e); }
          }
        }
      }
    }
  }

  send(str) {
    this._frame(0x1, Buffer.from(str, 'utf8'));
  }

  _frame(opcode, payload) {
    if (this.closed || this.socket.destroyed) return;
    const len = payload.length;
    let head;
    if (len < 126) {
      head = Buffer.from([0x80 | opcode, len]);
    } else if (len < 65536) {
      head = Buffer.alloc(4);
      head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2);
    } else {
      head = Buffer.alloc(10);
      head[0] = 0x80 | opcode; head[1] = 127;
      head.writeUInt32BE(Math.floor(len / 0x100000000), 2);
      head.writeUInt32BE(len >>> 0, 6);
    }
    try { this.socket.write(Buffer.concat([head, payload])); } catch (e) { /* ignore */ }
  }

  ping() { this._frame(0x9, Buffer.alloc(0)); }

  close() {
    if (this.closed) return;
    this._frame(0x8, Buffer.alloc(0));
    this.closed = true;
    try { this.socket.end(); } catch (e) {}
    this._finish();
  }

  _finish() {
    if (this._done) return;
    this._done = true;
    this.closed = true;
    if (this.onclose) { try { this.onclose(); } catch (e) { console.error(e); } }
  }
}

module.exports = { WSConn, acceptKey };
