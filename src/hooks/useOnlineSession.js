import { useCallback, useEffect, useRef, useState } from 'react';
import {
  extractUsernameFromEmail,
  fetchUserProfile,
  incrementCloudStats,
  logoutPlayer,
  subscribeToAuth,
  updateCloudAvatar,
} from '../firebase/auth.js';
import {
  PRESENCE_STATUS,
  goOfflineNow,
  startPresence,
  subscribeToOnlinePlayers,
  updatePresenceFields,
} from '../firebase/presence.js';
import {
  claimRoomHost,
  createRoom,
  joinRoom,
  kickMemberFromRoom,
  leaveRoom,
  removeMemberOnPageExit,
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
import { sfx } from '../utils/sound.js';

/**
 * Custom hook encapsulating Firebase Authentication, Realtime Presence,
 * Multiplayer Rooms, Live Invites, and Abandonment Handling.
 */
export function useOnlineSession({
  profile,
  onSyncPlayerName,
  isInLocalMatch,
  onLeaveLocalMatch,
}) {
  const [onlineUser, setOnlineUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [onlinePlayers, setOnlinePlayers] = useState([]);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showOnlineHub, setShowOnlineHub] = useState(false);
  const [activeRoomCode, setActiveRoomCode] = useState(null);
  const [activeRoom, setActiveRoom] = useState(null);
  const [incomingInvites, setIncomingInvites] = useState([]);
  const [invitedUids, setInvitedUids] = useState(() => new Set());
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState('');

  const lastInviteCountRef = useRef(0);
  const leavingRoomRef = useRef(false);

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

  // 1. Firebase Auth persistence across reloads / APK restarts
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToAuth(async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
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
  }, [activeRoomCode, onlineUid]);

  // 4. Auto-claim Host & detect abandoned rivals (close app / F5)
  useEffect(() => {
    if (!activeRoom || !onlineUid) return;

    const membersMap = activeRoom.members || {};
    const membersList = activeRoom.membersList || [];
    const onlineByUid = new Map(onlinePlayers.map((p) => [p.uid, p]));

    if (
      activeRoom.hostUid &&
      !membersMap[activeRoom.hostUid] &&
      membersList.length > 0 &&
      membersList[0].uid === onlineUid
    ) {
      claimRoomHost(activeRoom.code, onlineUid);
    }

    if (
      activeRoom.status === 'playing' &&
      activeRoom.gameState &&
      activeRoom.gameState.phase !== 'game_over'
    ) {
      const missingHuman = activeRoom.gameState.players.find((p) => {
        if (p.isBot || p.eliminated || p.id === onlineUid) return false;
        if (!membersMap[p.id]) return true;
        const presence = onlineByUid.get(p.id);
        return Boolean(
          presence &&
            presence.status === PRESENCE_STATUS.AVAILABLE &&
            presence.roomCode !== activeRoom.code
        );
      });
      if (missingHuman) {
        if (membersMap[missingHuman.id]) {
          kickMemberFromRoom(activeRoom.code, missingHuman.id).catch(() => {});
        }
        forfeitAbandonedPlayer(activeRoom.code, missingHuman.id).catch(() => {});
      }
    }
  }, [activeRoom, onlineUid, onlinePlayers]);

  // 5. Fast page-exit cleanup without cancelling Firebase onDisconnect
  useEffect(() => {
    if (!activeRoomCode || !onlineUid) return undefined;
    const handlePageExit = () => {
      removeMemberOnPageExit(activeRoomCode, onlineUid);
    };
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);
    return () => {
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
    };
  }, [activeRoomCode, onlineUid]);

  // 6. Keep presence status synchronized
  const isInAnyMatch = isOnlineMatch || isInLocalMatch;
  useEffect(() => {
    if (!onlineUid) return;
    const status = isInAnyMatch
      ? PRESENCE_STATUS.IN_GAME
      : activeRoomCode
        ? PRESENCE_STATUS.IN_ROOM
        : PRESENCE_STATUS.AVAILABLE;
    updatePresenceFields(onlineUid, {
      status,
      roomCode: activeRoomCode || null,
    });
  }, [onlineUid, isInAnyMatch, activeRoomCode]);

  // ==================== ACTIONS ====================

  const openOnline = () => {
    if (onlineUser) {
      if (activeRoomCode && activeRoom) {
        setShowOnlineHub(false);
      } else {
        setShowOnlineHub(true);
      }
    } else {
      setShowAuthModal(true);
    }
  };

  const handleAuthSuccess = (cloudProfile) => {
    setOnlineUser(cloudProfile);
    onSyncPlayerName(cloudProfile.username);
    setShowAuthModal(false);
    setShowOnlineHub(true);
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
    leavingRoomRef.current = true;
    setActiveRoomCode(null);
    setActiveRoom(null);
    setIncomingInvites([]);
    setInvitedUids(new Set());
    setShowOnlineHub(false);

    try {
      if (codeToLeave && onlineUser?.uid) {
        if (wasPlaying) {
          await forfeitAbandonedPlayer(codeToLeave, onlineUser.uid).catch(() => {});
        }
        await leaveRoom(codeToLeave, onlineUser.uid).catch(() => {});
      }
      if (onlineUser?.uid) {
        await goOfflineNow(onlineUser.uid);
      }
      await logoutPlayer().catch(() => {});
    } finally {
      leavingRoomRef.current = false;
      setOnlineUser(null);
      setOnlinePlayers([]);
    }
  };

  const createNewRoom = async () => {
    if (!onlineUser) return;
    leavingRoomRef.current = false;
    setRoomBusy(true);
    setRoomError('');
    try {
      const code = await createRoom(onlineUser, {
        includeExpansion: profile.includeExpansion,
        drawMode: profile.drawMode,
        humanCoinSide: profile.humanCoinSide,
      });
      setInvitedUids(new Set());
      setActiveRoomCode(code);
      setShowOnlineHub(false);
    } catch (err) {
      sfx.danger();
      setRoomError(err.message || 'No se pudo crear la sala.');
    } finally {
      setRoomBusy(false);
    }
  };

  const joinRoomByCode = async (codeInput) => {
    if (!onlineUser) return;
    leavingRoomRef.current = false;
    setRoomBusy(true);
    setRoomError('');
    try {
      const code = await joinRoom(codeInput, onlineUser, profile.humanCoinSide);
      setInvitedUids(new Set());
      setActiveRoomCode(code);
      setShowOnlineHub(false);
    } catch (err) {
      sfx.danger();
      setRoomError(err.message || 'No se pudo entrar a la sala.');
    } finally {
      setRoomBusy(false);
    }
  };

  const quickInviteFromHub = async (targetUid) => {
    if (!onlineUser) return;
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
        }));
      await sendRoomInvite({ fromUser: onlineUser, toUid: targetUid, roomCode: code });
      markRecentlyInvited(targetUid);
      setActiveRoomCode(code);
      setShowOnlineHub(false);
    } catch (err) {
      sfx.danger();
      setRoomError(err.message || 'No se pudo enviar la invitación.');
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
    onLeaveLocalMatch();
    setShowOnlineHub(false);
    setRoomError('');
    try {
      const code = await joinRoom(invite.roomCode, onlineUser, profile.humanCoinSide);
      setInvitedUids(new Set());
      setActiveRoomCode(code);
    } catch (err) {
      sfx.danger();
      setRoomError(err.message || 'La sala ya no está disponible.');
      setShowOnlineHub(true);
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
    setShowOnlineHub(false);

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
      return err.message || 'No se pudo iniciar la partida online.';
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
    showAuthModal,
    setShowAuthModal,
    showOnlineHub,
    setShowOnlineHub,
    activeRoom,
    isOnlineMatch,
    isOnlineHost,
    incomingInvites,
    invitedUids,
    roomBusy,
    roomError,
    clearRoomError: () => setRoomError(''),
    openOnline,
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
