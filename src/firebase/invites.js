import { onValue, ref, remove, set } from 'firebase/database';
import { db } from './config.js';

const INVITE_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Sends a real-time room invite to another online user at `/invites/{toUid}/{inviteId}`.
 */
export async function sendRoomInvite({ fromUser, toUid, roomCode }) {
  if (!fromUser?.uid || !toUid || !roomCode) {
    throw new Error('Datos de invitación incompletos.');
  }
  if (fromUser.uid === toUid) return;

  const inviteId = `${roomCode}_${fromUser.uid}`;
  const payload = {
    id: inviteId,
    roomCode,
    fromUid: fromUser.uid,
    fromUsername: fromUser.username,
    fromAvatar: fromUser.avatar || '🔥',
    createdAt: Date.now(),
  };

  await set(ref(db, `invites/${toUid}/${inviteId}`), payload);
  return inviteId;
}

/**
 * Deletes an invite (on accept, decline, or expiration).
 */
export function removeRoomInvite(myUid, inviteId) {
  if (!myUid || !inviteId) return Promise.resolve();
  return remove(ref(db, `invites/${myUid}/${inviteId}`)).catch(() => {});
}

/**
 * Subscribes to incoming room invites for `myUid` in real time.
 */
export function subscribeToMyInvites(myUid, callback) {
  if (!myUid) return () => {};
  const invitesRef = ref(db, `invites/${myUid}`);

  return onValue(invitesRef, (snap) => {
    const raw = snap.val() || {};
    const now = Date.now();
    const fresh = [];

    for (const invite of Object.values(raw)) {
      if (!invite?.roomCode) continue;
      if (invite.createdAt && now - invite.createdAt > INVITE_TTL_MS) {
        // Clean up expired invite lazily
        removeRoomInvite(myUid, invite.id);
        continue;
      }
      fresh.push(invite);
    }

    fresh.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    callback(fresh);
  });
}
