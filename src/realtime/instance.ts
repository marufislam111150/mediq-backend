import { Server } from 'socket.io';

let io: Server | null = null;

export function setIO(server: Server) {
  io = server;
}

export function getIO(): Server {
  if (!io) throw new Error('Socket.IO not initialised');
  return io;
}

// Emit korar somoy socket ready na thakle (test/script) crash korbe na
export function tryGetIO(): Server | null {
  return io;
}
