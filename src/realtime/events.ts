import { tryGetIO } from './instance';

// Queue change hole doctor room + patient room e live update pathay.
// Socket ready na thakle chupchap skip kore (API response atkabe na).
export const Events = {
  queueMe(userId: string | number, payload: unknown) {
    tryGetIO()?.to(`user:${userId}`).emit('queue:me', payload);
  },
  queueUpdated(doctorId: string | number, payload: unknown) {
    tryGetIO()?.to(`doctor:${doctorId}`).emit('queue:updated', payload);
  },
  doctorStatus(doctorId: string | number, payload: unknown) {
    tryGetIO()?.to(`doctor:${doctorId}`).emit('doctor:status', payload);
  },
  approaching(userId: string | number, payload: unknown) {
    tryGetIO()?.to(`user:${userId}`).emit('queue:approaching', payload);
  },
  // Ek sathe doctor room + (thakle) patient room e pathano
  queueChanged(
    doctorId: number,
    action: string,
    token: { id: number; patientId?: number | null; [key: string]: unknown }
  ) {
    const payload = { doctorId, action, token, at: new Date().toISOString() };
    Events.queueUpdated(doctorId, payload);
    if (token.patientId) {
      Events.queueMe(token.patientId, payload);
    }
  },
};
