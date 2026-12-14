import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5188);
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// =========================================================================
// Persistent Server Database (data/db.json) — Users, Profiles, Leaderboard
// =========================================================================
function loadDB() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch {
    // fallback
  }
  return {
    users: {
      ace_demo_1: {
        id: 'ace_demo_1',
        nickname: '골드파일럿',
        exp: 3400,
        wingMoney: 4200,
        totalKills: 84,
        bestScore: 5800,
        selectedAircraftId: 'raptor-sd',
        updatedAt: Date.now(),
      },
      ace_demo_2: {
        id: 'ace_demo_2',
        nickname: '하늘다람쥐',
        exp: 1950,
        wingMoney: 2100,
        totalKills: 49,
        bestScore: 3900,
        selectedAircraftId: 'tomcat-sd',
        updatedAt: Date.now(),
      },
      ace_demo_3: {
        id: 'ace_demo_3',
        nickname: '노르망디에이스',
        exp: 1120,
        wingMoney: 1650,
        totalKills: 31,
        bestScore: 2850,
        selectedAircraftId: 'spitfire-sd',
        updatedAt: Date.now(),
      },
    },
  };
}

let db = loadDB();

function saveDB() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch {
    // ignore write error
  }
}

const BAD_WORDS = ['바보야욕', '씨발', '개새', '병신', 'fuck', 'shit'];
function filterProfanity(text) {
  let clean = String(text || '').slice(0, 120);
  for (const w of BAD_WORDS) {
    clean = clean.replace(new RegExp(w, 'gi'), '***');
  }
  return clean;
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 65536) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(data || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

function writeJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
  });
  res.end(JSON.stringify(obj));
}

// =========================================================================
// HTTP Server: REST API (/api/*) + Static File Serving
// =========================================================================
const rooms = new Map(); // roomCode -> Room

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  // REST API endpoints
  if (pathname === '/api/leaderboard' && req.method === 'GET') {
    const list = Object.values(db.users)
      .sort((a, b) => (b.exp || 0) - (a.exp || 0))
      .slice(0, 20)
      .map((u, i) => ({
        rank: i + 1,
        nickname: u.nickname,
        exp: u.exp || 0,
        totalKills: u.totalKills || 0,
        bestScore: u.bestScore || 0,
        selectedAircraftId: u.selectedAircraftId || 'rookie-biplane',
      }));
    return writeJson(res, 200, { leaderboard: list });
  }

  if (pathname === '/api/rooms' && req.method === 'GET') {
    const list = [];
    for (const r of rooms.values()) {
      list.push({
        roomCode: r.code,
        hostName: r.hostName,
        mapId: r.mapId,
        mode: r.mode,
        playerCount: r.clients.size,
        maxPlayers: 8,
        status: r.status,
      });
    }
    return writeJson(res, 200, { rooms: list });
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const nickname = filterProfanity(String(body.nickname || '').trim()).slice(0, 14) || `파일럿${Math.floor(100 + Math.random() * 899)}`;
    const userId = String(body.userId || '').trim() || `u_${crypto.randomBytes(6).toString('hex')}`;

    if (!db.users[userId]) {
      db.users[userId] = {
        id: userId,
        nickname,
        exp: Number(body.exp || 0),
        wingMoney: Math.min(50000, Math.max(0, Number(body.wingMoney ?? 1000))),
        totalKills: Number(body.totalKills || 0),
        bestScore: Number(body.bestScore || 0),
        selectedAircraftId: String(body.selectedAircraftId || 'rookie-biplane'),
        updatedAt: Date.now(),
      };
    } else {
      db.users[userId].nickname = nickname;
      db.users[userId].updatedAt = Date.now();
    }
    saveDB();
    return writeJson(res, 200, { ok: true, user: db.users[userId] });
  }

  if (pathname === '/api/profile/sync' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const userId = String(body.userId || '').trim();
    if (!userId) return writeJson(res, 400, { ok: false, error: 'Missing userId' });

    const prev = db.users[userId] || {
      id: userId,
      nickname: '파일럿',
      exp: 0,
      wingMoney: 1000,
      totalKills: 0,
      bestScore: 0,
      selectedAircraftId: 'rookie-biplane',
    };

    // Server-side sanity bounds on incremental gains
    const nextExp = Math.max(prev.exp, Math.min(prev.exp + 5000, Number(body.exp ?? prev.exp)));
    const nextKills = Math.max(prev.totalKills, Math.min(prev.totalKills + 200, Number(body.totalKills ?? prev.totalKills)));
    const nextBest = Math.max(prev.bestScore, Number(body.bestScore ?? prev.bestScore));

    db.users[userId] = {
      ...prev,
      nickname: filterProfanity(String(body.nickname || prev.nickname)).slice(0, 14),
      exp: nextExp,
      wingMoney: Math.max(0, Math.min(999999, Number(body.wingMoney ?? prev.wingMoney))),
      totalKills: nextKills,
      bestScore: nextBest,
      selectedAircraftId: String(body.selectedAircraftId || prev.selectedAircraftId),
      updatedAt: Date.now(),
    };
    saveDB();
    return writeJson(res, 200, { ok: true, user: db.users[userId] });
  }

  // Static files
  let relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let fullPath = path.resolve(__dirname, relPath);

  if (!fullPath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    if (fs.existsSync(fullPath + '.js')) {
      fullPath += '.js';
    } else {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
  }

  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(fullPath).pipe(res);
});

// =========================================================================
// Pure-Node RFC 6455 WebSocket Server: Lobby, Waiting Room, Authoritative PvP & Chat
// =========================================================================
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
let nextClientId = 1;

function encodeWSFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function sendJSON(client, obj) {
  if (client.socket.destroyed) return;
  try {
    client.socket.write(encodeWSFrame(JSON.stringify(obj)));
  } catch {
    // ignore
  }
}

function broadcastRoom(roomCode, obj, excludeId = null) {
  const room = rooms.get(roomCode);
  if (!room) return;
  const frame = encodeWSFrame(JSON.stringify(obj));
  for (const [id, c] of room.clients.entries()) {
    if (id === excludeId || c.socket.destroyed) continue;
    try {
      c.socket.write(frame);
    } catch {
      // ignore
    }
  }
}

function serializeRoom(room) {
  const players = [];
  for (const c of room.clients.values()) {
    players.push({
      id: c.id,
      name: c.name,
      aircraftId: c.aircraftId,
      team: c.team,
      ready: c.ready,
      isHost: c.id === room.hostId,
      hp: c.hp,
      maxHp: c.maxHp,
      kills: c.kills,
    });
  }
  return {
    roomCode: room.code,
    hostId: room.hostId,
    hostName: room.hostName,
    mapId: room.mapId,
    mode: room.mode,
    status: room.status,
    players,
  };
}

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const clientId = `p${nextClientId++}`;
  const client = {
    id: clientId,
    socket,
    roomCode: null,
    name: '파일럿',
    aircraftId: 'rookie-biplane',
    team: 'blue',
    ready: false,
    hp: 120,
    maxHp: 120,
    kills: 0,
    lastShotTs: 0,
  };

  let buffer = Buffer.alloc(0);

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const opcode = buffer[0] & 0x0f;
      const masked = (buffer[1] & 0x80) !== 0;
      let payloadLen = buffer[1] & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) return;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return;
        payloadLen = Number(buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (buffer.length < offset + maskLen + payloadLen) return;

      let payload = buffer.subarray(offset + maskLen, offset + maskLen + payloadLen);
      if (masked) {
        const mask = buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i % 4];
        }
        payload = unmasked;
      }
      buffer = buffer.subarray(offset + maskLen + payloadLen);

      if (opcode === 0x8) {
        socket.end();
        return;
      }
      if (opcode === 0x9) {
        socket.write(Buffer.from([0x8a, 0x00]));
        continue;
      }
      if (opcode === 0x1) {
        try {
          const msg = JSON.parse(payload.toString('utf8'));
          handleClientMessage(client, msg);
        } catch {
          // ignore
        }
      }
    }
  });

  const cleanup = () => {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    if (!room) return;
    room.clients.delete(client.id);
    broadcastRoom(client.roomCode, { type: 'leave', id: client.id, name: client.name });
    if (room.clients.size === 0) {
      rooms.delete(client.roomCode);
    } else {
      if (room.hostId === client.id) {
        const nextHost = room.clients.values().next().value;
        room.hostId = nextHost.id;
        room.hostName = nextHost.name;
      }
      broadcastRoom(client.roomCode, { type: 'roomUpdate', room: serializeRoom(room) });
    }
    client.roomCode = null;
  };

  socket.on('close', cleanup);
  socket.on('error', cleanup);
});

function handleClientMessage(client, msg) {
  if (msg.type === 'join') {
    const roomCode = String(msg.roomCode || 'SKY-1').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 14) || 'SKY-1';
    client.roomCode = roomCode;
    client.name = filterProfanity(String(msg.name || '파일럿')).slice(0, 14);
    client.aircraftId = String(msg.aircraftId || 'rookie-biplane');
    client.maxHp = Math.max(80, Math.min(350, Number(msg.maxHp || 130)));
    client.hp = client.maxHp;
    client.ready = false;
    client.kills = 0;

    let room = rooms.get(roomCode);
    if (!room) {
      room = {
        code: roomCode,
        hostId: client.id,
        hostName: client.name,
        mapId: String(msg.mapId || 'tropical'),
        mode: String(msg.mode || 'online'),
        status: msg.autoStart ? 'playing' : 'waiting',
        clients: new Map(),
      };
      rooms.set(roomCode, room);
    }

    // Balance Blue/Red team assignment
    let blueCount = 0;
    let redCount = 0;
    for (const c of room.clients.values()) {
      if (c.team === 'blue') blueCount++;
      else redCount++;
    }
    client.team = blueCount <= redCount ? 'blue' : 'red';
    room.clients.set(client.id, client);

    sendJSON(client, {
      type: 'welcome',
      id: client.id,
      room: serializeRoom(room),
    });

    broadcastRoom(
      roomCode,
      { type: 'join', id: client.id, name: client.name, aircraftId: client.aircraftId, team: client.team },
      client.id
    );
    broadcastRoom(roomCode, { type: 'roomUpdate', room: serializeRoom(room) });
    return;
  }

  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  if (!room) return;

  if (msg.type === 'ready') {
    client.ready = Boolean(msg.ready);
    broadcastRoom(room.code, { type: 'roomUpdate', room: serializeRoom(room) });
  } else if (msg.type === 'roomConfig' && room.hostId === client.id) {
    if (msg.mapId) room.mapId = String(msg.mapId);
    if (msg.mode) room.mode = String(msg.mode);
    broadcastRoom(room.code, { type: 'roomUpdate', room: serializeRoom(room) });
  } else if (msg.type === 'startMatch' && room.hostId === client.id) {
    room.status = 'playing';
    for (const c of room.clients.values()) {
      c.hp = c.maxHp;
      c.kills = 0;
    }
    broadcastRoom(room.code, {
      type: 'matchStart',
      mapId: room.mapId,
      mode: room.mode,
      room: serializeRoom(room),
    });
  } else if (msg.type === 'chat') {
    const text = filterProfanity(msg.text);
    if (!text.trim()) return;
    broadcastRoom(room.code, {
      type: 'chat',
      fromId: client.id,
      fromName: client.name,
      text,
    });
  } else if (msg.type === 'state') {
    broadcastRoom(
      room.code,
      {
        type: 'state',
        id: client.id,
        name: client.name,
        aircraftId: client.aircraftId,
        team: client.team,
        pos: msg.pos,
        quat: msg.quat,
        hp: client.hp,
        maxHp: client.maxHp,
        boosting: Boolean(msg.boosting),
      },
      client.id
    );
  } else if (msg.type === 'shoot') {
    const now = Date.now();
    if (now - client.lastShotTs < 40) return; // basic fire-rate anti-spam
    client.lastShotTs = now;
    broadcastRoom(
      room.code,
      {
        type: 'shoot',
        id: client.id,
        kind: msg.kind,
        origin: msg.origin,
        dir: msg.dir,
      },
      client.id
    );
  } else if (msg.type === 'hit') {
    // Server-authoritative damage clamping & kill tracking
    const target = room.clients.get(msg.targetId);
    if (!target || target.id === client.id) return;
    const dmg = Math.max(1, Math.min(85, Number(msg.damage || 12)));
    target.hp = Math.max(0, target.hp - dmg);
    sendJSON(target, {
      type: 'damage',
      fromId: client.id,
      fromName: client.name,
      damage: dmg,
      newHp: target.hp,
    });
    if (target.hp <= 0) {
      client.kills += 1;
      target.hp = target.maxHp; // respawn HP reset on server
      broadcastRoom(room.code, {
        type: 'killFeed',
        killerId: client.id,
        killerName: client.name,
        victimId: target.id,
        victimName: target.name,
      });
    }
  }
}

server.listen(PORT, () => {
  console.log(`DIAWING Live Server (REST DB + Lobby + Authoritative WS) running at http://localhost:${PORT}`);
});
