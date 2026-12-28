import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  extractUsernameFromEmail,
  fetchUserProfile,
  incrementCloudStats,
  logoutPlayer,
  subscribeToAuth,
  updateCloudAvatar,
  updateUserActiveRoom,
} from '../firebase/auth.js';
import {
  PRESENCE_STATUS,
  goOfflineNow,
  startPresence,
  subscribeToOnlinePlayers,
  updatePresenceFields,
} from '../firebase/presence.js';
import {
  RECONNECT_GRACE_PLAYING_MS,
  RECONNECT_GRACE_WAITING_MS,
  checkRejoinableRoom,
  claimRoomHost,
  createRoom,
  joinRoom,
  kickMemberFromRoom,
  leaveRoom,
  markMemberDisconnected,
  markMemberReconnected,
  subscribeToRoom,
  updateMemberCoin,
  updateMemberReady,
  updateRoomSettings,
} from '../firebase/rooms.js';
import {
  removeRoomInvite,
  sendRoomInvite,
  subscribeToMyInvites,
} from '../firebase/invites.js';
import {
  forfeitAbandonedPlayer,
  returnRoomToLobby,
  startOnlineGameInRoom,
} from '../firebase/onlineGame.js';
import {
  clearActiveRoomCode,
  loadActiveRoomCode,
  saveActiveRoomCode,
} from '../utils/storage.js';
import { sfx } from '../utils/sound.js';

const HOST_FAILOVER_MS = 5_000;

/**
 * Custom hook encapsulating Firebase Authentication, Realtime Presence,
 * Rooms (up to 6 players, Bots & Friends), Live Invites, and
 * Seamless Reconnection with Grace Period (iPhone / F5 / network drops).
 */
export function useOnlineSession({ profile }) {
  const [onlineUser, setOnlineUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [onlinePlayers, setOnlinePlayers] = useState([]);
  const [activeRoomCode, setActiveRoomCode] = useState(null);
  const [activeRoom, setActiveRoom] = useState(null);
  const [incomingInvites, setIncomingInvites] = useState([]);
  const [invitedUids, setInvitedUids] = useState(() => new Set());
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [graceTickMs, setGraceTickMs] = useState(() => Date.now());

  const lastInviteCountRef = useRef(0);
  const leavingRoomRef = useRef(false);
  const rejoinCheckedUidRef = useRef(null);

  const onlineUid = onlineUser?.uid || null;
  const onlineUsername = onlineUser?.username || '';
  const onlineAvatar = onlineUser?.avatar || '🔥';
  const onlineWins = onlineUser?.stats?.wins || 0;

  const isOnlineMatch = Boolean(
    activeRoom &&
      activeRoom.status === 'playing' &&
      activeRoom.gameState &&
      onlineUser
  );
  const isOnlineHost = isOnlineMatch && activeRoom.hostUid === onlineUid;

  const persistRoomForUser = useCallback((uid, code) => {
    if (!uid) return;
    if (code) {
      saveActiveRoomCode(uid, code);
      updateUserActiveRoom(uid, code);
    } else {
      clearActiveRoomCode(uid);
      updateUserActiveRoom(uid, null);
    }
  }, []);

  const markRecentlyInvited = useCallback((targetUid) => {
    setInvitedUids((prev) => new Set([...prev, targetUid]));
    setTimeout(() => {
      setInvitedUids((prev) => {
        if (!prev.has(targetUid)) return prev;
        const next = new Set(prev);
        next.delete(targetUid);
        return next;
      });
    }, 4500);
  }, []);

  // 1. Firebase Auth persistence across reloads / APK restarts / iOS Safari wakes
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToAuth(async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        rejoinCheckedUidRef.current = null;
        setOnlineUser(null);
        setOnlinePlayers([]);
        setAuthLoading(false);
        return;
      }
      try {
        const cloudProfile = await fetchUserProfile(
          fbUser.uid,
          fbUser.displayName,
          fbUser.email
        );
        if (!active) return;
        setOnlineUser(cloudProfile);
      } catch {
        if (!active) return;
        setOnlineUser({
          uid: fbUser.uid,
          username:
            fbUser.displayName ||
            extractUsernameFromEmail(fbUser.email) ||
            'Jugador',
          avatar: '🔥',
          activeRoomCode: null,
          stats: { gamesPlayed: 0, wins: 0 },
        });
      } finally {
        if (active) setAuthLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // 1b. Automatic Reconnection after F5 refresh or iPhone Safari background reload
  useEffect(() => {
    if (!onlineUid || activeRoomCode) return undefined;
    if (rejoinCheckedUidRef.current === onlineUid) return undefined;
    rejoinCheckedUidRef.current = onlineUid;

    const candidateCode =
      onlineUser?.activeRoomCode || loadActiveRoomCode(onlineUid);
    if (!candidateCode) return undefined;

    let cancelled = false;
    checkRejoinableRoom(candidateCode, onlineUid)
      .then((validCode) => {
        if (cancelled) return;
        if (validCode) {
          leavingRoomRef.current = false;
          setActiveRoomCode(validCode);
          saveActiveRoomCode(onlineUid, validCode);
        } else {
          persistRoomForUser(onlineUid, null);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [onlineUid, onlineUser?.activeRoomCode, activeRoomCode, persistRoomForUser]);

  // 2. Realtime Presence + Online Players + Incoming Invites
  useEffect(() => {
    if (!onlineUid) return undefined;

    const stopPresence = startPresence(
      {
        uid: onlineUid,
        username: onlineUsername,
        avatar: onlineAvatar,
        stats: { wins: onlineWins },
      },
      PRESENCE_STATUS.AVAILABLE
    );
    const unsubPlayers = subscribeToOnlinePlayers(setOnlinePlayers);
    const unsubInvites = subscribeToMyInvites(onlineUid, (list) => {
      if (list.length > lastInviteCountRef.current) {
        sfx.uno();
      }
      lastInviteCountRef.current = list.length;
      setIncomingInvites(list);
    });

    return () => {
      unsubInvites();
      unsubPlayers();
      stopPresence();
    };
  }, [onlineUid, onlineUsername, onlineAvatar, onlineWins]);

  // 3. Active Room realtime subscription
  useEffect(() => {
    if (!activeRoomCode || !onlineUid) return undefined;

    const unsubRoom = subscribeToRoom(activeRoomCode, onlineUid, (roomData) => {
      if (leavingRoomRef.current) return;
      if (!roomData || !roomData.members?.[onlineUid]) {
        setActiveRoom(null);
        setActiveRoomCode(null);
        setInvitedUids(new Set());
        persistRoomForUser(onlineUid, null);
        return;
      }
      setActiveRoom(roomData);

      const currentMemberIds = Object.keys(roomData.members || {});
      if (currentMemberIds.length > 0) {
        setInvitedUids((prev) => {
          let changed = false;
          const next = new Set(prev);
          for (const uid of currentMemberIds) {
            if (next.delete(uid)) changed = true;
          }
          return changed ? next : prev;
        });
      }
    });

    return () => unsubRoom();
  }, [activeRoomCode, onlineUid, persistRoomForUser]);

  // 3b. Run a 1-second ticker ONLY while someone in the room is temporarily disconnected
  const hasDisconnectedMember = useMemo(
    () => (activeRoom?.membersList || []).some((m) => m.connected === false),
    [activeRoom]
  );

  useEffect(() => {
    if (!hasDisconnectedMember) return undefined;
    const t = setInterval(() => setGraceTickMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hasDisconnectedMember]);

  // Compute remaining grace seconds for each temporarily disconnected member
  const disconnectedTimers = useMemo(() => {
    const map = {};
    if (!activeRoom) return map;
    const graceMs =
      activeRoom.status === 'playing'
        ? RECONNECT_GRACE_PLAYING_MS
        : RECONNECT_GRACE_WAITING_MS;
    const now = graceTickMs;

    for (const m of activeRoom.membersList || []) {
      if (m.connected === false) {
        const startedAt = m.disconnectedAt || now;
        const elapsed = Math.max(0, now - startedAt);
        const remainingSec = Math.max(0, Math.ceil((graceMs - elapsed) / 1000));
        map[m.uid] = { remainingSec, elapsed, graceMs };
      }
    }
    return map;
  }, [activeRoom, graceTickMs]);

  // 4. Host failover + Grace-Period Abandonment Enforcement
  useEffect(() => {
    if (!activeRoom || !onlineUid) return;

    const membersMap = activeRoom.members || {};
    const membersList = activeRoom.membersList || [];
    const connectedMembers = membersList.filter((m) => m.connected !== false);
    const iAmFirstConnected =
      connectedMembers.length > 0 && connectedMembers[0].uid === onlineUid;

    // 4a. Transfer Host if current host left or has been disconnected >= 5s
    const hostMember = activeRoom.hostUid ? membersMap[activeRoom.hostUid] : null;
    const hostDisconnectedElapsed =
      hostMember && hostMember.connected === false
        ? Math.max(0, graceTickMs - (hostMember.disconnectedAt || graceTickMs))
        : 0;

    if (
      iAmFirstConnected &&
      activeRoom.hostUid !== onlineUid &&
      (!hostMember || hostDisconnectedElapsed >= HOST_FAILOVER_MS)
    ) {
      claimRoomHost(activeRoom.code, onlineUid);
    }

    // 4b. During active match:
    // - If a human member vanished from `members` (clicked "Salir de la sala"), forfeit immediately.
    // - If a human member is temporarily disconnected (`connected === false`), wait full 60s grace!
    if (
      activeRoom.status === 'playing' &&
      activeRoom.gameState &&
      activeRoom.gameState.phase !== 'game_over'
    ) {
      for (const p of activeRoom.gameState.players) {
        if (p.isBot || p.eliminated || p.id === onlineUid) continue;

        const memberEntry = membersMap[p.id];
        if (!memberEntry) {
          forfeitAbandonedPlayer(activeRoom.code, p.id).catch(() => {});
          break;
        }

        if (memberEntry.connected === false && iAmFirstConnected) {
          const timer = disconnectedTimers[p.id];
          if (timer && timer.remainingSec <= 0) {
            kickMemberFromRoom(activeRoom.code, p.id).catch(() => {});
            forfeitAbandonedPlayer(activeRoom.code, p.id).catch(() => {});
            break;
          }
        }
      }
    }

    // 4c. During waiting lobby: clean up members disconnected longer than 2 min grace
    if (activeRoom.status === 'waiting' && iAmFirstConnected) {
      for (const m of membersList) {
        if (m.uid === onlineUid || m.connected !== false) continue;
        const timer = disconnectedTimers[m.uid];
        if (timer && timer.remainingSec <= 0) {
          kickMemberFromRoom(activeRoom.code, m.uid).catch(() => {});
          break;
        }
      }
    }
  }, [activeRoom, onlineUid, graceTickMs, disconnectedTimers]);

  // 5. iOS Safari / Mobile Background & Refresh: mark disconnected (NOT removed) + auto-restore on return
  useEffect(() => {
    if (!activeRoomCode || !onlineUid) return undefined;

    const handlePageHide = () => {
      if (!leavingRoomRef.current) {
        markMemberDisconnected(activeRoomCode, onlineUid);
      }
    };

    const handleVisibilityChange = () => {
      if (leavingRoomRef.current) return;
      if (document.visibilityState === 'hidden') {
        markMemberDisconnected(activeRoomCode, onlineUid);
      } else if (document.visibilityState === 'visible') {
        markMemberReconnected(activeRoomCode, onlineUid);
      }
    };

    const handlePageShow = () => {
      if (!leavingRoomRef.current) {
        markMemberReconnected(activeRoomCode, onlineUid);
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeRoomCode, onlineUid]);

  // 6. Keep presence status synchronized
  useEffect(() => {
    if (!onlineUid) return;
    const status = isOnlineMatch
      ? PRESENCE_STATUS.IN_GAME
      : activeRoomCode
        ? PRESENCE_STATUS.IN_ROOM
        : PRESENCE_STATUS.AVAILABLE;
    updatePresenceFields(onlineUid, {
      status,
      roomCode: activeRoomCode || null,
    });
  }, [onlineUid, isOnlineMatch, activeRoomCode]);

  // ==================== ACTIONS ====================

  const handleAuthSuccess = (cloudProfile) => {
    rejoinCheckedUidRef.current = null;
    setOnlineUser(cloudProfile);
    setRoomError('');
  };

  const changeCloudAvatar = async (emoji) => {
    if (!onlineUser) return;
    setOnlineUser((prev) => (prev ? { ...prev, avatar: emoji } : prev));
    await updateCloudAvatar(onlineUser.uid, emoji).catch(() => {});
    await updatePresenceFields(onlineUser.uid, { avatar: emoji });
  };

  const recordCloudResult = useCallback(
    async ({ won }) => {
      if (!onlineUid) return;
      try {
        const nextStats = await incrementCloudStats(onlineUid, { won });
        setOnlineUser((prev) => (prev ? { ...prev, stats: nextStats } : prev));
      } catch {
        // Ignore transient network errors
      }
    },
    [onlineUid]
  );

  const logoutOnline = async () => {
    const codeToLeave = activeRoomCode;
    const wasPlaying = isOnlineMatch;
    const uidToClear = onlineUser?.uid;
    leavingRoomRef.current = true;
    rejoinCheckedUidRef.current = null;
    setActiveRoomCode(null);
    setActiveRoom(null);
    setIncomingInvites([]);
    setInvitedUids(new Set());
    setRoomError('');

    try {
      if (uidToClear) {
        persistRoomForUser(uidToClear, null);
      }
      if (codeToLeave && uidToClear) {
        if (wasPlaying) {
          await forfeitAbandonedPlayer(codeToLeave, uidToClear).catch(() => {});
        }
        await leaveRoom(codeToLeave, uidToClear).catch(() => {});
      }
      if (uidToClear) {
        await goOfflineNow(uidToClear);
      }
      await logoutPlayer().catch(() => {});
    } finally {
      leavingRoomRef.current = false;
      setOnlineUser(null);
      setOnlinePlayers([]);
    }
  };

  const createNewRoom = async () => {
    if (!onlineUser) return false;
    leavingRoomRef.current = false;
    setRoomBusy(true);
    setRoomError('');
    try {
      const code = await createRoom(onlineUser, {
        includeExpansion: profile.includeExpansion,
        drawMode: profile.drawMode,
        humanCoinSide: profile.humanCoinSide,
        botFill: 1,
      });
      setInvitedUids(new Set());
      setActiveRoomCode(code);
      persistRoomForUser(onlineUser.uid, code);
      return true;
    } catch (err) {
      sfx.danger();
      setRoomError(err.message || 'No se pudo crear la sala.');
      return false;
    } finally {
      setRoomBusy(false);
    }
  };

  const joinRoomByCode = async (codeInput) => {
    if (!onlineUser) return false;
    leavingRoomRef.current = false;
    setRoomBusy(true);
    setRoomError('');
    try {
      const code = await joinRoom(codeInput, onlineUser, profile.humanCoinSide);
      setInvitedUids(new Set());
      setActiveRoomCode(code);
      persistRoomForUser(onlineUser.uid, code);
      return true;
    } catch (err) {
      sfx.danger();
      setRoomError(err.message || 'No se pudo entrar a la sala.');
      return false;
    } finally {
      setRoomBusy(false);
    }
  };

  const quickInviteFromHub = async (targetUid) => {
    if (!onlineUser) return false;
    leavingRoomRef.current = false;
    setRoomBusy(true);
    setRoomError('');
    try {
      const code =
        activeRoomCode ||
        (await createRoom(onlineUser, {
          includeExpansion: profile.includeExpansion,
          drawMode: profile.drawMode,
          humanCoinSide: profile.humanCoinSide,
          botFill: 0,
        }));
      await sendRoomInvite({ fromUser: onlineUser, toUid: targetUid, roomCode: code });
      markRecentlyInvited(targetUid);
      setActiveRoomCode(code);
      persistRoomForUser(onlineUser.uid, code);
      return true;
    } catch (err) {
      sfx.danger();
      setRoomError(err.message || 'No se pudo enviar la invitación.');
      return false;
    } finally {
      setRoomBusy(false);
    }
  };

  const sendInviteInRoom = async (targetUid) => {
    if (!onlineUser || !activeRoomCode) return;
    try {
      await sendRoomInvite({
        fromUser: onlineUser,
        toUid: targetUid,
        roomCode: activeRoomCode,
      });
      sfx.select();
      markRecentlyInvited(targetUid);
    } catch {
      sfx.danger();
    }
  };

  const acceptInvite = async (invite) => {
    if (!onlineUser || !invite) return;
    leavingRoomRef.current = false;
    await removeRoomInvite(onlineUser.uid, invite.id);
    if (activeRoomCode && activeRoomCode !== invite.roomCode) {
      if (isOnlineMatch) {
        await forfeitAbandonedPlayer(activeRoomCode, onlineUser.uid).catch(() => {});
      }
      await leaveRoom(activeRoomCode, onlineUser.uid).catch(() => {});
    }
    setRoomError('');
    try {
      const code = await joinRoom(invite.roomCode, onlineUser, profile.humanCoinSide);
      setInvitedUids(new Set());
      setActiveRoomCode(code);
      persistRoomForUser(onlineUser.uid, code);
    } catch (err) {
      sfx.danger();
      setRoomError(err.message || 'La sala ya no está disponible.');
    }
  };

  const declineInvite = async (invite) => {
    if (!onlineUser || !invite) return;
    await removeRoomInvite(onlineUser.uid, invite.id);
  };

  const leaveCurrentRoom = async () => {
    const codeToLeave = activeRoomCode;
    const wasPlaying = isOnlineMatch;
    const matchAlreadyOver = activeRoom?.gameState?.phase === 'game_over';

    leavingRoomRef.current = true;
    setActiveRoomCode(null);
    setActiveRoom(null);
    setInvitedUids(new Set());
    if (onlineUser?.uid) {
      persistRoomForUser(onlineUser.uid, null);
    }

    try {
      if (codeToLeave && onlineUser?.uid) {
        if (wasPlaying && !matchAlreadyOver) {
          await forfeitAbandonedPlayer(codeToLeave, onlineUser.uid).catch(() => {});
        }
        await leaveRoom(codeToLeave, onlineUser.uid).catch(() => {});
      }
    } finally {
      leavingRoomRef.current = false;
    }
  };

  const startOnlineMatch = async (room) => {
    try {
      setInvitedUids(new Set());
      await startOnlineGameInRoom(room);
      return null;
    } catch (err) {
      sfx.danger();
      return err.message || 'No se pudo iniciar la partida.';
    }
  };

  const returnOnlineToLobby = async () => {
    if (!activeRoom || !isOnlineHost) return;
    sfx.select();
    setInvitedUids(new Set());
    await returnRoomToLobby(activeRoom).catch(() => {});
  };

  return {
    onlineUser,
    authLoading,
    onlinePlayers,
    activeRoom,
    isOnlineMatch,
    isOnlineHost,
    disconnectedTimers,
    incomingInvites,
    invitedUids,
    roomBusy,
    roomError,
    clearRoomError: () => setRoomError(''),
    handleAuthSuccess,
    changeCloudAvatar,
    recordCloudResult,
    logoutOnline,
    createNewRoom,
    joinRoomByCode,
    quickInviteFromHub,
    sendInviteInRoom,
    acceptInvite,
    declineInvite,
    leaveCurrentRoom,
    startOnlineMatch,
    returnOnlineToLobby,
    toggleRoomReady: (nextReady) =>
      activeRoom && onlineUser
        ? updateMemberReady(activeRoom.code, onlineUser.uid, nextReady)
        : undefined,
    changeRoomCoin: (side) =>
      activeRoom && onlineUser
        ? updateMemberCoin(activeRoom.code, onlineUser.uid, side)
        : undefined,
    updateActiveRoomSettings: (patch) =>
      activeRoom ? updateRoomSettings(activeRoom.code, patch) : undefined,
    kickRoomMember: (uid) =>
      activeRoom ? kickMemberFromRoom(activeRoom.code, uid) : undefined,
  };
}
