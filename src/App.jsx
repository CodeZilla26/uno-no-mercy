import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COIN_SIDES,
  COLORS,
  COLOR_LABELS,
  MERCY_LIMIT,
  getCardLabel,
} from './game/constants.js';
import {
  activateMercyCoin,
  canPlayCard,
  catchUno,
  createInitialGameState,
  declareUno,
  drawAction,
  getPlayableCards,
  getTopDiscard,
  injectSandboxCard,
  passTurnAfterDraw,
  playCard,
  resolveColorRoulette,
  resolveMercySave,
  resolveSwapTarget,
  resolveWildColor,
  resolveWildContinueColor,
  resolveWildDiscardColor,
  setSandboxCoin,
} from './game/engine.js';
import {
  chooseBotColor,
  chooseBotMove,
  chooseBotSwapTarget,
  shouldBotRememberUno,
  shouldBotUseMercyCoin,
} from './game/bot.js';
import {
  loadProfile,
  resetStatsInProfile,
  saveProfile,
} from './utils/storage.js';
import { setAudioPreferences, sfx } from './utils/sound.js';
import {
  fetchUserProfile,
  incrementCloudStats,
  logoutPlayer,
  subscribeToAuth,
  updateCloudAvatar,
} from './firebase/auth.js';
import {
  PRESENCE_STATUS,
  goOfflineNow,
  startPresence,
  subscribeToOnlinePlayers,
  updatePresenceFields,
} from './firebase/presence.js';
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
} from './firebase/rooms.js';
import {
  removeRoomInvite,
  sendRoomInvite,
  subscribeToMyInvites,
} from './firebase/invites.js';
import {
  commitOnlineGameAction,
  forfeitAbandonedPlayer,
  returnRoomToLobby,
  startOnlineGameInRoom,
} from './firebase/onlineGame.js';
import Lobby from './components/Lobby.jsx';
import UnoCard from './components/UnoCard.jsx';
import OpponentSeat from './components/OpponentSeat.jsx';
import ColorPickerModal from './components/ColorPickerModal.jsx';
import SwapPlayerModal from './components/SwapPlayerModal.jsx';
import RouletteModal from './components/RouletteModal.jsx';
import FinalAttackModal from './components/FinalAttackModal.jsx';
import MercySaveModal from './components/MercySaveModal.jsx';
import RulesModal from './components/RulesModal.jsx';
import CardGalleryModal from './components/CardGalleryModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import SandboxPanel from './components/SandboxPanel.jsx';
import AuthModal from './components/AuthModal.jsx';
import OnlineHubModal from './components/OnlineHubModal.jsx';
import RoomLobbyModal from './components/RoomLobbyModal.jsx';
import InviteToast from './components/InviteToast.jsx';
import HandCarousel from './components/HandCarousel.jsx';

export default function App() {
  const [profile, setProfile] = useState(() => loadProfile());
  const [config, setConfig] = useState(null);
  const [localGame, setLocalGame] = useState(null);
  const [localMatchKey, setLocalMatchKey] = useState(0);
  const [showPauseMenu, setShowPauseMenu] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSandbox, setShowSandbox] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [peekCards, setPeekCards] = useState(false);
  const [armedNoMercy, setArmedNoMercy] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [dismissedRouletteId, setDismissedRouletteId] = useState(null);
  const [dismissedAttackId, setDismissedAttackId] = useState(null);

  // Firebase Online state (Phase 1: Auth + Presence, Phase 2: Rooms + Invites, Phase 3: Live Game)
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

  const shellRef = useRef(null);
  const recordedMatchKeyRef = useRef(null);
  const lastBannerIdRef = useRef(null);
  const lastInviteCountRef = useRef(0);
  const leavingRoomRef = useRef(false);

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
  // Derived active match context (unified offline + online)
  const isOnlineMatch = Boolean(
    activeRoom &&
      activeRoom.status === 'playing' &&
      activeRoom.gameState &&
      onlineUser
  );
  const activeGame = isOnlineMatch ? activeRoom.gameState : localGame;
  const myPlayerId = isOnlineMatch ? onlineUser.uid : 'human';
  const isOnlineHost = isOnlineMatch && activeRoom.hostUid === onlineUser?.uid;
  const currentMatchKey = isOnlineMatch
    ? `${activeRoom.code}_${activeRoom.matchId || 'online'}`
    : `local_${localMatchKey}`;

  // Unified state updater (local React state vs atomic Firebase transaction)
  const onlineRoomCode = activeRoom?.code || null;
  const dispatchGameAction = useCallback(
    (reducerFn) => {
      if (isOnlineMatch && onlineRoomCode) {
        commitOnlineGameAction(onlineRoomCode, reducerFn).catch(() => {});
      } else {
        setLocalGame((prev) => (prev ? reducerFn(prev) : prev));
      }
    },
    [isOnlineMatch, onlineRoomCode]
  );

  // Listen to Firebase Auth state across reloads / APK restarts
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
        const cloudProfile = await fetchUserProfile(fbUser.uid, fbUser.displayName);
        if (!active) return;
        setOnlineUser(cloudProfile);
      } catch {
        if (!active) return;
        setOnlineUser({
          uid: fbUser.uid,
          username: fbUser.displayName || 'Jugador',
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

  // Manage Realtime Database presence, online list, and incoming invites
  const onlineUid = onlineUser?.uid || null;
  const onlineUsername = onlineUser?.username || '';
  const onlineAvatar = onlineUser?.avatar || '🔥';
  const onlineWins = onlineUser?.stats?.wins || 0;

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

  // Subscribe to active multiplayer room in real time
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
      // Clear invite cooldown for anyone who already joined the room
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

  // Auto-claim Host if host disconnected/refreshed, and forfeit any human who disappeared mid-match
  useEffect(() => {
    if (!activeRoom || !onlineUid) return;

    const membersMap = activeRoom.members || {};
    const membersList = activeRoom.membersList || [];
    const onlineByUid = new Map(onlinePlayers.map((p) => [p.uid, p]));

    // 1. Transfer host automatically if previous host closed the app / refreshed
    if (
      activeRoom.hostUid &&
      !membersMap[activeRoom.hostUid] &&
      membersList.length > 0 &&
      membersList[0].uid === onlineUid
    ) {
      claimRoomHost(activeRoom.code, onlineUid);
    }

    // 2. Detect abandoned human players during an active online match:
    //    - Removed from `room.members` (via onDisconnect / pagehide / leaveRoom), OR
    //    - Reconnected back to the main menu (`status === 'available'` without this roomCode) after a fast F5!
    if (
      activeRoom.status === 'playing' &&
      activeRoom.gameState &&
      activeRoom.gameState.phase !== 'game_over'
    ) {
      const missingHuman = activeRoom.gameState.players.find((p) => {
        if (p.isBot || p.eliminated || p.id === onlineUid) return false;
        if (!membersMap[p.id]) return true;
        const presence = onlineByUid.get(p.id);
        if (
          presence &&
          presence.status === PRESENCE_STATUS.AVAILABLE &&
          presence.roomCode !== activeRoom.code
        ) {
          return true;
        }
        return false;
      });
      if (missingHuman) {
        if (membersMap[missingHuman.id]) {
          kickMemberFromRoom(activeRoom.code, missingHuman.id).catch(() => {});
        }
        forfeitAbandonedPlayer(activeRoom.code, missingHuman.id).catch(() => {});
      }
    }
  }, [activeRoom, onlineUid, onlinePlayers]);

  // Speed up member removal on browser refresh/close WITHOUT cancelling Firebase onDisconnect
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

  // Reflect in_game / in_room / available presence status automatically
  const isInActiveMatch = Boolean(activeGame);
  useEffect(() => {
    if (!onlineUid) return;
    const status = isInActiveMatch
      ? PRESENCE_STATUS.IN_GAME
      : activeRoomCode
        ? PRESENCE_STATUS.IN_ROOM
        : PRESENCE_STATUS.AVAILABLE;
    updatePresenceFields(onlineUid, {
      status,
      roomCode: activeRoomCode || null,
    });
  }, [onlineUid, isInActiveMatch, activeRoomCode]);

  // Sync sound & haptics prefs with profile
  useEffect(() => {
    setAudioPreferences({
      sound: profile.soundEnabled,
      haptics: profile.hapticsEnabled,
    });
  }, [profile.soundEnabled, profile.hapticsEnabled]);

  const updateProfile = (patch) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      saveProfile(next);
      return next;
    });
  };

  const handleResetStats = () => {
    setProfile((prev) => resetStatsInProfile(prev));
  };

  const triggerShake = () => {
    const el = shellRef.current;
    if (!el) return;
    el.classList.remove('is-shaking');
    void el.offsetWidth;
    el.classList.add('is-shaking');
    setTimeout(() => el.classList.remove('is-shaking'), 380);
  };

  const activeRoulette =
    activeGame?.lastRoulette &&
    activeGame.lastRoulette.id !== dismissedRouletteId
      ? activeGame.lastRoulette
      : null;

  const activeFinalAttack =
    activeGame?.lastFinalAttack &&
    activeGame.lastFinalAttack.id !== dismissedAttackId
      ? activeGame.lastFinalAttack
      : null;

  // In online matches, do not pause remote players when you open Pause Menu
  const modalPause = Boolean(
    activeRoulette || activeFinalAttack || (!isOnlineMatch && showPauseMenu)
  );

  // Sound / shake feedback whenever a significant banner appears
  useEffect(() => {
    if (!activeGame?.banner || activeGame.banner.id === lastBannerIdRef.current) {
      return;
    }
    lastBannerIdRef.current = activeGame.banner.id;

    if (activeGame.banner.tone === 'danger') {
      sfx.heavyAttack();
      triggerShake();
    } else if (activeGame.banner.tone === 'uno') {
      sfx.uno();
    } else if (activeGame.banner.tone === 'win') {
      sfx.win();
    } else if (activeGame.banner.tone === 'warning') {
      sfx.danger();
    }
  }, [activeGame?.banner]);

  // Persist stats when a match finishes (local + cloud if signed in)
  useEffect(() => {
    if (!activeGame || activeGame.phase !== 'game_over') return;
    if (recordedMatchKeyRef.current === currentMatchKey) return;
    recordedMatchKeyRef.current = currentMatchKey;

    const won = activeGame.winnerId === myPlayerId;
    setProfile((prev) => {
      const next = {
        ...prev,
        stats: {
          ...prev.stats,
          gamesPlayed: prev.stats.gamesPlayed + 1,
          wins: prev.stats.wins + (won ? 1 : 0),
        },
      };
      saveProfile(next);
      return next;
    });

    if (onlineUid) {
      incrementCloudStats(onlineUid, { won })
        .then((nextStats) => {
          setOnlineUser((prev) => (prev ? { ...prev, stats: nextStats } : prev));
        })
        .catch(() => {});
    }
  }, [activeGame, currentMatchKey, myPlayerId, onlineUid]);

  // ==================== ONLINE HUB & ROOM HANDLERS ====================

  const handleOpenOnline = () => {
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
    updateProfile({ playerName: cloudProfile.username });
    setShowAuthModal(false);
    setShowOnlineHub(true);
  };

  const handleChangeCloudAvatar = async (emoji) => {
    if (!onlineUser) return;
    setOnlineUser((prev) => (prev ? { ...prev, avatar: emoji } : prev));
    await updateCloudAvatar(onlineUser.uid, emoji).catch(() => {});
    await updatePresenceFields(onlineUser.uid, { avatar: emoji });
  };

  const handleLogoutOnline = async () => {
    if (activeRoomCode && onlineUser?.uid) {
      if (isOnlineMatch) {
        await forfeitAbandonedPlayer(activeRoomCode, onlineUser.uid).catch(() => {});
      }
      await leaveRoom(activeRoomCode, onlineUser.uid).catch(() => {});
    }
    if (onlineUser?.uid) {
      await goOfflineNow(onlineUser.uid);
    }
    await logoutPlayer().catch(() => {});
    setActiveRoomCode(null);
    setActiveRoom(null);
    setIncomingInvites([]);
    setInvitedUids(new Set());
    setShowOnlineHub(false);
    setOnlineUser(null);
    setOnlinePlayers([]);
  };

  const handleCreateRoom = async () => {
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

  const handleJoinRoom = async (codeInput) => {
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

  const handleQuickInviteFromHub = async (targetUid) => {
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

  const handleSendInviteInRoom = async (targetUid) => {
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

  const handleAcceptInvite = async (invite) => {
    if (!onlineUser || !invite) return;
    leavingRoomRef.current = false;
    await removeRoomInvite(onlineUser.uid, invite.id);
    if (activeRoomCode && activeRoomCode !== invite.roomCode) {
      if (isOnlineMatch) {
        await forfeitAbandonedPlayer(activeRoomCode, onlineUser.uid).catch(() => {});
      }
      await leaveRoom(activeRoomCode, onlineUser.uid).catch(() => {});
    }
    setLocalGame(null);
    setShowPauseMenu(false);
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

  const handleDeclineInvite = async (invite) => {
    if (!onlineUser || !invite) return;
    await removeRoomInvite(onlineUser.uid, invite.id);
  };

  const handleLeaveRoom = async () => {
    const codeToLeave = activeRoomCode;
    const wasPlaying = isOnlineMatch;
    const matchAlreadyOver = activeGame?.phase === 'game_over';

    // Immediately ignore any further snapshots from this room and return straight to Main Menu
    leavingRoomRef.current = true;
    setActiveRoomCode(null);
    setActiveRoom(null);
    setInvitedUids(new Set());
    setShowPauseMenu(false);
    setShowOnlineHub(false);
    setArmedNoMercy(false);
    setSelectedCardId(null);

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

  const handleStartOnlineMatch = async (room) => {
    try {
      setShowSandbox(false);
      setPeekCards(false);
      setArmedNoMercy(false);
      setSelectedCardId(null);
      setInvitedUids(new Set());
      setDismissedRouletteId(null);
      setDismissedAttackId(null);
      await startOnlineGameInRoom(room);
      return null;
    } catch (err) {
      sfx.danger();
      return err.message || 'No se pudo iniciar la partida online.';
    }
  };

  const handleReturnOnlineToLobby = async () => {
    if (!activeRoom || !isOnlineHost) return;
    sfx.select();
    setArmedNoMercy(false);
    setSelectedCardId(null);
    setInvitedUids(new Set());
    setShowPauseMenu(false);
    await returnRoomToLobby(activeRoom).catch(() => {});
  };

  // ==================== OFFLINE MATCH HANDLERS ====================

  const startLocalGame = (newConfig) => {
    setConfig(newConfig);
    setLocalMatchKey((k) => k + 1);
    setDismissedRouletteId(null);
    setDismissedAttackId(null);
    setArmedNoMercy(false);
    setSelectedCardId(null);
    setShowPauseMenu(false);
    setLocalGame(createInitialGameState(newConfig));
  };

  const restartLocalGame = () => {
    if (!config) return;
    setLocalMatchKey((k) => k + 1);
    setDismissedRouletteId(null);
    setDismissedAttackId(null);
    setArmedNoMercy(false);
    setSelectedCardId(null);
    setShowPauseMenu(false);
    setLocalGame(createInitialGameState(config));
  };

  // ==================== BOT AI AUTOMATION ====================
  // Runs in offline mode OR on the Host's device during online matches with fill bots.
  const canRunBots = !isOnlineMatch || isOnlineHost;

  useEffect(() => {
    if (!activeGame || !canRunBots || activeGame.phase === 'game_over' || modalPause) {
      return;
    }

    if (activeGame.phase === 'choosing_roulette_color' && activeGame.pendingAction) {
      const victim = activeGame.players[activeGame.pendingAction.victimIndex];
      if (victim?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_roulette_color') return prev;
            const bot = prev.players[prev.pendingAction.victimIndex];
            if (!bot?.isBot) return prev;
            return resolveColorRoulette(prev, chooseBotColor(bot.hand));
          });
        }, 900);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (activeGame.phase === 'choosing_swap_target' && activeGame.pendingAction) {
      const actor = activeGame.players[activeGame.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_swap_target') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            if (!bot?.isBot) return prev;
            const targetId = chooseBotSwapTarget(prev, prev.pendingAction.playerId);
            return targetId ? resolveSwapTarget(prev, targetId) : prev;
          });
        }, 800);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (activeGame.phase === 'choosing_color' && activeGame.pendingAction) {
      const actor = activeGame.players[activeGame.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            if (!bot?.isBot) return prev;
            return resolveWildColor(prev, chooseBotColor(bot.hand));
          });
        }, 700);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (activeGame.phase === 'choosing_wild_discard_color' && activeGame.pendingAction) {
      const actor = activeGame.players[activeGame.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_wild_discard_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            if (!bot?.isBot) return prev;
            return resolveWildDiscardColor(prev, chooseBotColor(bot.hand));
          });
        }, 650);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (activeGame.phase === 'choosing_wild_continue_color' && activeGame.pendingAction) {
      const actor = activeGame.players[activeGame.pendingAction.actorIndex];
      if (actor?.isBot) {
        const timer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.phase !== 'choosing_wild_continue_color') return prev;
            const bot = prev.players[prev.pendingAction.actorIndex];
            if (!bot?.isBot) return prev;
            return resolveWildContinueColor(prev, chooseBotColor(bot.hand));
          });
        }, 650);
        return () => clearTimeout(timer);
      }
      return;
    }

    if (activeGame.phase !== 'playing') return;

    const currentPlayer = activeGame.players[activeGame.currentPlayerIndex];
    if (!currentPlayer) return;

    // If a human forgot to call UNO and there is an active Bot, bot catches after 3.2s
    if (activeGame.unoVulnerablePlayerId) {
      const vulnPlayer = activeGame.players.find(
        (p) => p.id === activeGame.unoVulnerablePlayerId && !p.eliminated
      );
      const botCatcher = activeGame.players.find((p) => p.isBot && !p.eliminated);
      if (vulnPlayer && !vulnPlayer.isBot && botCatcher) {
        const catchTimer = setTimeout(() => {
          dispatchGameAction((prev) => {
            if (!prev || prev.unoVulnerablePlayerId !== vulnPlayer.id) return prev;
            return catchUno(prev, botCatcher.id);
          });
        }, 3200);
        return () => clearTimeout(catchTimer);
      }
    }

    // Bot turn execution
    if (currentPlayer.isBot && !currentPlayer.eliminated) {
      const delay =
        activeGame.unoVulnerablePlayerId &&
        activeGame.unoVulnerablePlayerId !== currentPlayer.id
          ? 2000
          : activeGame.hasDrawnThisTurn
            ? 650
            : 950;

      const timer = setTimeout(() => {
        dispatchGameAction((prev) => {
          if (!prev || prev.phase !== 'playing') return prev;
          const bot = prev.players[prev.currentPlayerIndex];
          if (!bot || !bot.isBot || bot.eliminated) return prev;

          if (shouldBotUseMercyCoin(prev, bot)) {
            sfx.coinFlip();
            return activateMercyCoin(prev, bot.id);
          }

          const move = chooseBotMove(prev, bot);
          if (!move) {
            sfx.drawCard();
            return drawAction(prev, bot.id);
          }

          const { card, useNoMercyCoin, discardColor, chosenColor } = move;

          sfx.playCard();
          let afterPlay = playCard(prev, bot.id, card.id, {
            chosenColor,
            discardColor,
            useNoMercyCoin,
          });

          // If the bot dropped to 1 card, roll whether it remembers to call UNO immediately
          if (
            afterPlay.unoVulnerablePlayerId === bot.id &&
            shouldBotRememberUno()
          ) {
            afterPlay = declareUno(afterPlay, bot.id);
          }

          return afterPlay;
        });
      }, delay);

      return () => clearTimeout(timer);
    }
  }, [activeGame, canRunBots, modalPause, dispatchGameAction]);

  // Order opponents clockwise starting right after `myPlayerId`
  const { me, opponents } = useMemo(() => {
    if (!activeGame) return { me: null, opponents: [] };
    const myIdx = activeGame.players.findIndex((p) => p.id === myPlayerId);
    if (myIdx === -1) {
      return {
        me: activeGame.players[0] || null,
        opponents: activeGame.players.slice(1),
      };
    }
    const orderedOpponents = [];
    for (let offset = 1; offset < activeGame.players.length; offset++) {
      orderedOpponents.push(
        activeGame.players[(myIdx + offset) % activeGame.players.length]
      );
    }
    return {
      me: activeGame.players[myIdx],
      opponents: orderedOpponents,
    };
  }, [activeGame, myPlayerId]);

  // ==================== RENDER: MENU / LOBBY ====================
  if (!activeGame || !me) {
    return (
      <>
        <Lobby
          profile={profile}
          onlineUser={onlineUser}
          onlinePlayersCount={onlinePlayers.length}
          authLoading={authLoading}
          onOpenOnline={handleOpenOnline}
          onUpdateProfile={updateProfile}
          onResetStats={handleResetStats}
          onStart={startLocalGame}
        />

        {showAuthModal && (
          <AuthModal
            onSuccess={handleAuthSuccess}
            onClose={() => setShowAuthModal(false)}
          />
        )}

        {showOnlineHub && onlineUser && (
          <OnlineHubModal
            onlineUser={onlineUser}
            onlinePlayers={onlinePlayers}
            invitedUids={invitedUids}
            roomBusy={roomBusy}
            roomError={roomError}
            onClearRoomError={() => setRoomError('')}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onQuickInvite={handleQuickInviteFromHub}
            onChangeAvatar={handleChangeCloudAvatar}
            onLogout={handleLogoutOnline}
            onClose={() => {
              setRoomError('');
              setShowOnlineHub(false);
            }}
          />
        )}

        {activeRoom && activeRoom.status === 'waiting' && onlineUser && (
          <RoomLobbyModal
            room={activeRoom}
            myUser={onlineUser}
            onlinePlayers={onlinePlayers}
            invitedUids={invitedUids}
            onToggleReady={(nextReady) =>
              updateMemberReady(activeRoom.code, onlineUser.uid, nextReady)
            }
            onChangeCoin={(side) =>
              updateMemberCoin(activeRoom.code, onlineUser.uid, side)
            }
            onUpdateSettings={(patch) =>
              updateRoomSettings(activeRoom.code, patch)
            }
            onKickMember={(uid) => kickMemberFromRoom(activeRoom.code, uid)}
            onSendInvite={handleSendInviteInRoom}
            onStartOnlineMatch={handleStartOnlineMatch}
            onLeaveRoom={handleLeaveRoom}
          />
        )}

        <InviteToast
          invites={incomingInvites}
          onAccept={handleAcceptInvite}
          onDecline={handleDeclineInvite}
        />
      </>
    );
  }

  // ==================== RENDER: ACTIVE MATCH TABLE (OFFLINE OR ONLINE) ====================
  const topDiscard = getTopDiscard(activeGame);
  const currentPlayer = activeGame.players[activeGame.currentPlayerIndex];
  const isMyTurn =
    activeGame.phase === 'playing' &&
    currentPlayer?.id === myPlayerId &&
    !me.eliminated &&
    !modalPause;

  const iHaveMercy = me.coin?.side === COIN_SIDES.MERCY && !me.coin?.used;
  const iHaveNoMercy = me.coin?.side === COIN_SIDES.NO_MERCY && !me.coin?.used;
  const effectiveArmedNoMercy = isMyTurn && iHaveNoMercy && armedNoMercy;

  const myPlayableIds = new Set(
    isMyTurn
      ? getPlayableCards(me, activeGame, {
          useNoMercyCoin: effectiveArmedNoMercy,
        }).map((c) => c.id)
      : []
  );

  const selectedCard =
    isMyTurn && selectedCardId
      ? me.hand.find(
          (c) => c.id === selectedCardId && myPlayableIds.has(c.id)
        ) || null
      : null;

  const myCardCount = me.hand.length;
  const myDangerRatio = Math.min(100, Math.round((myCardCount / MERCY_LIMIT) * 100));
  const myDangerLevel =
    myCardCount >= 20 ? 'critical' : myCardCount >= 15 ? 'warning' : 'safe';

  const iAmUnoVulnerable =
    !me.eliminated &&
    myCardCount === 1 &&
    activeGame.unoVulnerablePlayerId === myPlayerId;
  const iAlreadyCalledUno =
    !me.eliminated &&
    myCardCount === 1 &&
    !iAmUnoVulnerable;

  // UNO button is ONLY enabled when you hold exactly 1 card and haven't announced it yet
  const unoButtonActive = iAmUnoVulnerable;

  const myColorCounts = COLORS.reduce((acc, c) => {
    acc[c] = me.hand.filter((card) => card.color === c).length;
    return acc;
  }, {});

  // Friendly status if another online player is currently choosing a modal option
  let waitingRemotePrompt = null;
  if (activeGame.phase !== 'playing' && activeGame.phase !== 'game_over' && activeGame.pendingAction) {
    const actorId =
      activeGame.phase === 'choosing_roulette_color'
        ? activeGame.pendingAction.victimId
        : activeGame.pendingAction.playerId;
    if (actorId && actorId !== myPlayerId) {
      const targetPlayer = activeGame.players.find((p) => p.id === actorId);
      const who = targetPlayer?.name || 'Jugador';
      if (activeGame.phase === 'choosing_roulette_color') {
        waitingRemotePrompt = `🎡 ${who} está eligiendo color en Color Roulette...`;
      } else if (activeGame.phase === 'mercy_save') {
        waitingRemotePrompt = `🛡️ ${who} alcanzó 25+ cartas y decide si usa su Ficha Mercy...`;
      } else if (activeGame.phase === 'choosing_swap_target') {
        waitingRemotePrompt = `🤝 ${who} está eligiendo con quién intercambiar mano...`;
      } else {
        waitingRemotePrompt = `🎨 ${who} está eligiendo color...`;
      }
    }
  }

  const commitPlayCard = (card) => {
    if (!isMyTurn) return;
    const useCoin = effectiveArmedNoMercy && card.drawValue > 0;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.playCard();
    dispatchGameAction((prev) =>
      playCard(prev, myPlayerId, card.id, { useNoMercyCoin: useCoin })
    );
  };

  const handleCardTap = (card) => {
    if (!isMyTurn) return;
    if (!profile.twoTapPlay || selectedCard?.id === card.id) {
      commitPlayCard(card);
    } else {
      sfx.select();
      setSelectedCardId(card.id);
    }
  };

  const handleDrawClick = () => {
    if (!isMyTurn) return;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.drawCard();
    dispatchGameAction((prev) => drawAction(prev, myPlayerId));
  };

  const handlePassTurn = () => {
    if (!isMyTurn || !activeGame.hasDrawnThisTurn) return;
    setArmedNoMercy(false);
    setSelectedCardId(null);
    sfx.select();
    dispatchGameAction((prev) => passTurnAfterDraw(prev, myPlayerId));
  };

  const handleUseMercyCoin = () => {
    if (!isMyTurn || !iHaveMercy) return;
    setSelectedCardId(null);
    sfx.coinFlip();
    dispatchGameAction((prev) => activateMercyCoin(prev, myPlayerId));
  };

  const handleToggleNoMercy = () => {
    if (!isMyTurn || !iHaveNoMercy) return;
    sfx.coinFlip();
    setArmedNoMercy((v) => !v);
  };

  const handleDeclareUno = () => {
    if (!unoButtonActive) return;
    sfx.uno();
    dispatchGameAction((prev) => declareUno(prev, myPlayerId));
  };

  const handleCatchUno = () => {
    sfx.danger();
    dispatchGameAction((prev) => catchUno(prev, myPlayerId));
  };

  const handleInjectCard = (targetId, cardSpec) => {
    if (isOnlineMatch) return;
    setLocalGame((prev) => injectSandboxCard(prev, targetId, cardSpec));
  };

  const handleSetCoin = (targetId, side) => {
    if (isOnlineMatch) return;
    setArmedNoMercy(false);
    setLocalGame((prev) => setSandboxCoin(prev, targetId, side));
  };

  const winner = activeGame.winnerId
    ? activeGame.players.find((p) => p.id === activeGame.winnerId)
    : null;

  const colorOrder = { red: 0, yellow: 1, green: 2, blue: 3, wild: 4 };
  const sortedMyHand = [...me.hand].sort((a, b) => {
    if (colorOrder[a.color] !== colorOrder[b.color]) {
      return colorOrder[a.color] - colorOrder[b.color];
    }
    if (a.type !== b.type) return a.type.localeCompare(b.type);
    return (a.value ?? 99) - (b.value ?? 99);
  });

  return (
    <div ref={shellRef} className="apk-game-shell">
      {/* Minimal Native Game HUD */}
      <header className="apk-hud">
        <button
          type="button"
          className="hud-circle-btn"
          onClick={() => {
            sfx.select();
            setShowPauseMenu(true);
          }}
          aria-label="Menú de pausa"
        >
          ☰
        </button>

        <div className="apk-hud-center">
          {isOnlineMatch && (
            <span className="hud-online-pill" title="Partida Online en tiempo real">
              🌐 {activeRoom.code}
            </span>
          )}
          <span className="hud-turn-pill">
            T#{activeGame.turnCount} · {activeGame.direction === 1 ? '↻' : '↺'}
          </span>
          {activeGame.removedCards.length > 0 && (
            <span className="hud-removed-pill" title="Cartas apartadas de eliminados">
              ☠️ {activeGame.removedCards.length}
            </span>
          )}
        </div>

        <div className="hud-right-group">
          <button
            type="button"
            className="hud-circle-btn"
            onClick={() => {
              updateProfile({ soundEnabled: !profile.soundEnabled });
            }}
            aria-label="Sonido"
          >
            {profile.soundEnabled ? '🔊' : '🔇'}
          </button>
        </div>
      </header>

      <div className="apk-table-body">
        <main className="apk-table-main">
          {/* Compact Opponents Strip */}
          <section className={`opponents-strip count-${opponents.length}`}>
            {opponents.map((opp) => (
              <OpponentSeat
                key={opp.id}
                player={opp}
                isCurrentTurn={
                  activeGame.phase !== 'game_over' && currentPlayer?.id === opp.id
                }
                isUnoVulnerable={activeGame.unoVulnerablePlayerId === opp.id}
                hasPreCalledUno={Boolean(activeGame.preCalledUno?.[opp.id])}
                peekCards={!isOnlineMatch && peekCards}
                onCatchUno={handleCatchUno}
              />
            ))}
          </section>

          {/* Center Table Arena */}
          <section className="apk-center-arena">
            {waitingRemotePrompt ? (
              <div className="event-banner compact tone-special">
                <strong>{waitingRemotePrompt}</strong>
              </div>
            ) : (
              activeGame.banner && (
                <div
                  key={activeGame.banner.id}
                  className={`event-banner compact tone-${activeGame.banner.tone}`}
                >
                  <strong>{activeGame.banner.title}</strong>
                  {activeGame.banner.subtitle && (
                    <span>{activeGame.banner.subtitle}</span>
                  )}
                </div>
              )
            )}

            <div className="apk-arena-core">
              {/* Draw Pile */}
              <div className="pile-block">
                <div className="draw-pile-wrap">
                  <UnoCard
                    faceDown
                    size="md"
                    onClick={isMyTurn ? handleDrawClick : undefined}
                    className={
                      isMyTurn &&
                      (activeGame.pendingDraw > 0 || myPlayableIds.size === 0)
                        ? 'draw-pulse'
                        : ''
                    }
                  />
                  <span className="pile-count-tag">{activeGame.drawPile.length}</span>
                  {activeGame.pendingDraw > 0 && (
                    <div className="stack-badge">
                      <span>+{activeGame.pendingDraw}</span>
                      <small>≥+{activeGame.lastDrawValue}</small>
                    </div>
                  )}
                </div>
                {isMyTurn && (
                  <button
                    type="button"
                    className={
                      activeGame.pendingDraw > 0
                        ? 'btn-danger-sm'
                        : 'btn-secondary-sm'
                    }
                    onClick={handleDrawClick}
                  >
                    {activeGame.pendingDraw > 0
                      ? `Robar +${activeGame.pendingDraw}`
                      : activeGame.hasDrawnThisTurn
                        ? 'Pasar'
                        : 'Robar'}
                  </button>
                )}
              </div>

              {/* Active Color Orb */}
              <div className="apk-orb-wrap">
                <div className={`active-color-orb compact orb-${activeGame.activeColor}`}>
                  <span className="orb-title">Color</span>
                  <strong>{COLOR_LABELS[activeGame.activeColor]}</strong>
                </div>
                <span className="apk-turn-status">
                  {activeGame.phase === 'game_over'
                    ? 'Fin'
                    : isMyTurn
                      ? effectiveArmedNoMercy
                        ? '🔥 ×2 Listo'
                        : '¡Tu turno!'
                      : currentPlayer?.name}
                </span>
              </div>

              {/* Discard Pile */}
              <div className="pile-block">
                <div className="discard-pile-wrap">
                  {topDiscard && <UnoCard card={topDiscard} size="md" />}
                </div>
                <span className="pile-caption">Descarte</span>
              </div>
            </div>
          </section>

          {/* Bottom Player Dock (Thumb Controls + Swipeable Hand) */}
          <section
            className={`apk-player-dock ${isMyTurn ? 'is-your-turn' : ''} ${
              me.eliminated ? 'is-eliminated' : ''
            }`}
          >
            {/* Thumb Action Bar */}
            <div className="thumb-action-bar">
              {/* Left Thumb: Physical Circular Coin */}
              {!me.eliminated && me.coin ? (
                me.coin.side === COIN_SIDES.MERCY ? (
                  <button
                    type="button"
                    className={`thumb-coin-btn mercy ${me.coin.used ? 'used' : ''}`}
                    disabled={!isMyTurn || me.coin.used}
                    onClick={handleUseMercyCoin}
                    title="Usar Ficha Mercy (pon mano bajo mazo y roba 7)"
                  >
                    <span className="thumb-coin-icon">🛡️</span>
                    <span className="thumb-coin-label">
                      {me.coin.used ? 'USADA' : 'MERCY'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`thumb-coin-btn no-mercy ${me.coin.used ? 'used' : ''} ${
                      effectiveArmedNoMercy ? 'armed' : ''
                    }`}
                    disabled={!isMyTurn || me.coin.used}
                    onClick={handleToggleNoMercy}
                    title="Activar Ficha No Mercy (×2 a tu carta de robo)"
                  >
                    <span className="thumb-coin-icon">🔥</span>
                    <span className="thumb-coin-label">
                      {me.coin.used
                        ? 'USADA'
                        : effectiveArmedNoMercy
                          ? '×2 ON'
                          : '×2'}
                    </span>
                  </button>
                )
              ) : (
                <div className="thumb-spacer" />
              )}

              {/* Center: Selected Card Confirm OR Pass OR Mercy Danger Bar */}
              <div className="thumb-center-slot">
                {selectedCard ? (
                  <button
                    type="button"
                    className="confirm-play-pill"
                    onClick={() => commitPlayCard(selectedCard)}
                  >
                    <span>{getCardLabel(selectedCard)}</span>
                    <strong>JUGAR ▶</strong>
                  </button>
                ) : isMyTurn && activeGame.hasDrawnThisTurn ? (
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={handlePassTurn}
                  >
                    ⏭️ Pasar turno
                  </button>
                ) : (
                  <div className="dock-player-status">
                    <span className="dock-player-name">
                      {me.name} · {myCardCount}/{MERCY_LIMIT}
                    </span>
                    {!me.eliminated && (
                      <div className="mercy-meter-track dock-track">
                        <div
                          className={`mercy-meter-fill ${myDangerLevel}`}
                          style={{ width: `${myDangerRatio}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Thumb: Giant Circular UNO Button (active ONLY at 1 card) */}
              <button
                type="button"
                className={[
                  'thumb-uno-btn',
                  iAmUnoVulnerable ? 'is-urgent' : '',
                  iAlreadyCalledUno ? 'is-safe' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                disabled={!unoButtonActive}
                onClick={handleDeclareUno}
                title={
                  iAmUnoVulnerable
                    ? '¡Grita UNO ahora!'
                    : iAlreadyCalledUno
                      ? '¡UNO anunciado!'
                      : 'Se activa cuando te quede 1 sola carta'
                }
              >
                <span>
                  {iAlreadyCalledUno
                    ? '✓ UNO'
                    : iAmUnoVulnerable
                      ? '¡UNO!'
                      : 'UNO'}
                </span>
              </button>
            </div>

            {/* Swipeable Single-Row Hand with Desktop Arrow Controls */}
            {me.eliminated ? (
              <div className="eliminated-notice">
                ☠️ Superaste las {MERCY_LIMIT} cartas y quedaste eliminado.
              </div>
            ) : (
              <HandCarousel
                cards={sortedMyHand}
                isMyTurn={isMyTurn}
                activeGame={activeGame}
                effectiveArmedNoMercy={effectiveArmedNoMercy}
                selectedCardId={selectedCard?.id || null}
                canPlayCardFn={canPlayCard}
                onCardTap={handleCardTap}
              />
            )}
          </section>
        </main>

        {/* Optional Side Drawers (Sandbox disabled during fair online matches) */}
        {!isOnlineMatch && showSandbox && (
          <SandboxPanel
            activeColor={activeGame.activeColor}
            players={activeGame.players}
            peekCards={peekCards}
            onTogglePeek={setPeekCards}
            onInjectCard={handleInjectCard}
            onSetCoin={handleSetCoin}
            onClose={() => setShowSandbox(false)}
          />
        )}

        {showLog && (
          <aside className="log-panel">
            <div className="sandbox-head">
              <h3>📜 Registro</h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowLog(false)}
                aria-label="Cerrar registro"
              >
                ✕
              </button>
            </div>
            <ul className="log-list">
              {activeGame.logs.map((entry) => (
                <li key={entry.id} className={`log-item tone-${entry.tone}`}>
                  <span className="log-turn">T{entry.turn}</span>
                  <span>{entry.text}</span>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>

      {/* Pause Menu Sheet */}
      {showPauseMenu && (
        <div
          className="modal-backdrop"
          onClick={() => setShowPauseMenu(false)}
        >
          <div
            className="modal-panel pause-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-top">
              <h2>{isOnlineMatch ? `🌐 Sala ${activeRoom.code}` : '⏸️ Pausa'}</h2>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowPauseMenu(false)}
                aria-label="Reanudar"
              >
                ✕
              </button>
            </div>

            <div className="pause-menu-grid">
              <button
                type="button"
                className="pause-action-btn primary"
                onClick={() => setShowPauseMenu(false)}
              >
                ▶ Continuar partida
              </button>
              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowGallery(true);
                }}
              >
                🃏 Catálogo de cartas
              </button>
              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowRules(true);
                }}
              >
                ❓ Reglas del juego
              </button>
              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowSettings(true);
                }}
              >
                ⚙️ Ajustes (Sonido / Control)
              </button>

              {!isOnlineMatch && (
                <button
                  type="button"
                  className="pause-action-btn"
                  onClick={() => {
                    setShowPauseMenu(false);
                    setShowSandbox((v) => !v);
                  }}
                >
                  🧪 {showSandbox ? 'Ocultar' : 'Abrir'} Modo Pruebas
                </button>
              )}

              <button
                type="button"
                className="pause-action-btn"
                onClick={() => {
                  setShowPauseMenu(false);
                  setShowLog((v) => !v);
                }}
              >
                📜 {showLog ? 'Ocultar' : 'Ver'} Registro
              </button>

              {!isOnlineMatch && (
                <button
                  type="button"
                  className="pause-action-btn"
                  onClick={restartLocalGame}
                >
                  ↻ Reiniciar mesa
                </button>
              )}

              {isOnlineMatch && isOnlineHost && (
                <button
                  type="button"
                  className="pause-action-btn"
                  onClick={handleReturnOnlineToLobby}
                >
                  ↩️ Volver todos a la sala
                </button>
              )}

              <button
                type="button"
                className="pause-action-btn danger"
                onClick={() => {
                  if (isOnlineMatch) {
                    handleLeaveRoom();
                  } else {
                    setShowPauseMenu(false);
                    setLocalGame(null);
                  }
                }}
              >
                {isOnlineMatch
                  ? '🚪 Salir de la partida online'
                  : '🏠 Salir al menú principal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Targeted Modals (only shown to the exact player who must decide!) */}
      {activeGame.phase === 'choosing_color' &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <ColorPickerModal
            title="Elige el nuevo color activo"
            subtitle={
              activeGame.pendingAction.doubledByNoMercy
                ? '🔥 Ficha No Mercy activada: el robo de esta carta se duplicará.'
                : 'Tu carta comodín cambiará el color en juego.'
            }
            onSelectColor={(color) => {
              sfx.select();
              dispatchGameAction((prev) => resolveWildColor(prev, color));
            }}
          />
        )}

      {activeGame.phase === 'choosing_wild_discard_color' &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <ColorPickerModal
            title="🌈 Wild Discard All — Paso 1/2"
            subtitle="Elige qué color de tu mano quieres descartar por completo:"
            colorCounts={myColorCounts}
            onSelectColor={(color) => {
              sfx.select();
              dispatchGameAction((prev) => resolveWildDiscardColor(prev, color));
            }}
          />
        )}

      {activeGame.phase === 'choosing_wild_continue_color' &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <ColorPickerModal
            title="🌈 Wild Discard All — Paso 2/2"
            subtitle={`Descartaste ${activeGame.pendingAction.discardedCount} carta(s) ${COLOR_LABELS[activeGame.pendingAction.discardedColor]}. Ahora elige el color que continuará:`}
            onSelectColor={(color) => {
              sfx.select();
              dispatchGameAction((prev) => resolveWildContinueColor(prev, color));
            }}
          />
        )}

      {activeGame.phase === 'choosing_roulette_color' &&
        activeGame.pendingAction?.victimId === myPlayerId && (
          <ColorPickerModal
            title="🎡 ¡Color Roulette!"
            subtitle="Elige un color: revelarás y robarás cartas hasta que salga ese color (los comodines no cuentan) y perderás tu turno."
            onSelectColor={(color) => {
              sfx.heavyAttack();
              dispatchGameAction((prev) => resolveColorRoulette(prev, color));
            }}
          />
        )}

      {activeGame.phase === 'choosing_swap_target' &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <SwapPlayerModal
            opponents={opponents.filter((o) => !o.eliminated)}
            onSelectTarget={(targetId) => {
              sfx.select();
              dispatchGameAction((prev) => resolveSwapTarget(prev, targetId));
            }}
          />
        )}

      {activeGame.phase === 'mercy_save' &&
        !modalPause &&
        activeGame.pendingAction?.playerId === myPlayerId && (
          <MercySaveModal
            cardCount={activeGame.pendingAction.cardCount}
            onDecision={(useMercy) => {
              if (useMercy) sfx.coinFlip();
              else sfx.danger();
              dispatchGameAction((prev) => resolveMercySave(prev, useMercy));
            }}
          />
        )}

      {activeRoulette && (
        <RouletteModal
          roulette={activeRoulette}
          onClose={() => setDismissedRouletteId(activeRoulette.id)}
        />
      )}

      {activeFinalAttack && (
        <FinalAttackModal
          attack={activeFinalAttack}
          onClose={() => setDismissedAttackId(activeFinalAttack.id)}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {showGallery && (
        <CardGalleryModal
          includeExpansion={activeGame.includeExpansion}
          onClose={() => setShowGallery(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          profile={profile}
          onUpdateProfile={updateProfile}
          onResetStats={handleResetStats}
          onClose={() => setShowSettings(false)}
        />
      )}

      {activeGame.phase === 'game_over' && !modalPause && winner && (
        <div className="modal-backdrop">
          <div className="modal-panel winner-modal">
            <div className="winner-trophy">
              {winner.id === myPlayerId ? '🏆' : winner.avatar || '🤖'}
            </div>
            <h2>
              {activeGame.winReason === 'opponent_abandoned' &&
              winner.id === myPlayerId
                ? '¡GANASTE POR ABANDONO!'
                : winner.id === myPlayerId
                  ? '¡VICTORIA SIN PIEDAD!'
                  : `${winner.name} ganó la partida`}
            </h2>
            <p className="modal-subtitle">
              {activeGame.winReason === 'opponent_abandoned'
                ? `${activeGame.abandonedByName || 'El otro jugador'} abandonó la sala. ¡Has ganado la partida automáticamente!`
                : activeGame.winReason === 'empty_hand'
                  ? `${winner.name} se quedó sin cartas en el turno #${activeGame.turnCount}.`
                  : `${winner.name} fue el último jugador en pie tras la regla de 25 cartas.`}
            </p>
            <div className="winner-actions">
              {isOnlineMatch ? (
                <>
                  {isOnlineHost ? (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={handleReturnOnlineToLobby}
                    >
                      ↻ Volver a la sala (Revancha)
                    </button>
                  ) : (
                    <p className="waiting-host-note">
                      ⏳ Esperando a que el anfitrión inicie la revancha...
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleLeaveRoom}
                  >
                    🚪 Salir de la sala
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={restartLocalGame}
                  >
                    ↻ Jugar revancha
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setLocalGame(null)}
                  >
                    🏠 Menú principal
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <InviteToast
        invites={incomingInvites}
        onAccept={handleAcceptInvite}
        onDecline={handleDeclineInvite}
      />
    </div>
  );
}
