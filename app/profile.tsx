import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronLeft,
  Cloud,
  CloudDownload,
  CloudUpload,
  Eye,
  EyeOff,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlayerAvatar } from '../src/components/PlayerAvatar';
import { useAuth } from '../src/context/AuthContext';
import { useOpenFlight } from '../src/context/OpenFlightContext';
import {
  AVATAR_COLORS,
  buildPublicStatsSummary,
  DISTANCE_UNITS,
  normalizeHandle,
  suggestHandleFromUser,
  THROW_HANDS,
  validateHandle,
} from '../src/engine/profileValidation';
import { pickAndCompressAvatar } from '../src/utils/avatarUpload';
import {
  isHandleAvailable,
  searchPublicProfilesByPrefix,
} from '../src/services/profileService';
import {
  Colors,
  formatRelativeScore,
  formatShortDate,
} from '../src/theme/colors';
import { Fonts } from '../src/theme/typography';
import {
  AvatarColorHex,
  DistanceUnit,
  ProfileFormInput,
  PublicPlayerProfile,
  ThrowHand,
} from '../src/types/models';
import { selectHaptic, successHaptic } from '../src/utils/haptics';
import { detectGooglePixelAsync } from '../src/utils/pixelDevice';

type GuestTab = 'signin' | 'signup' | 'lookup';
type AccountTab = 'card' | 'edit' | 'lookup';

export default function ProfileScreen() {
  const router = useRouter();
  const { state, updateSettings } = useOpenFlight();
  const {
    configured,
    projectId,
    googleSignInSupported,
    authLoading,
    busy,
    user,
    profile,
    backupMeta,
    signUp,
    signUpQuick,
    signIn,
    signInWithGoogle,
    completeProfile,
    saveProfile,
    quickUpdateAvatar,
    syncPublicStats,
    backupNow,
    restoreFromCloud,
    resetPassword,
    signOut,
    deleteAccount,
  } = useAuth();

  const [guestTab, setGuestTab] = useState<GuestTab>('signup');
  const [accountTab, setAccountTab] = useState<AccountTab>('card');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteArmed, setConfirmDeleteArmed] = useState(false);

  // Auth form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Shared Profile form state
  const [handle, setHandle] = useState(profile?.handle ?? '');
  const [displayName, setDisplayName] = useState(
    profile?.displayName ??
      (state.settings.primaryPlayerName !== 'Alex' ? state.settings.primaryPlayerName : '')
  );
  const [pdgaNumber, setPdgaNumber] = useState(
    profile?.pdgaNumber ? String(profile.pdgaNumber) : ''
  );
  const [homeCourse, setHomeCourse] = useState(profile?.homeCourse ?? '');
  const [throwHand, setThrowHand] = useState<ThrowHand>(
    profile?.throwHand ?? state.settings.throwHand
  );
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(
    profile?.distanceUnit ?? state.settings.distanceUnit
  );
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatarColor, setAvatarColor] = useState<AvatarColorHex>(
    profile?.avatarColor ?? '#C94A1E'
  );
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(
    profile?.avatarDataUrl ?? null
  );
  const [photoBusy, setPhotoBusy] = useState(false);
  const [pixelBadgeLabel, setPixelBadgeLabel] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState<boolean>(profile?.isPublic ?? true);

  useEffect(() => {
    let alive = true;
    detectGooglePixelAsync()
      .then((info) => {
        if (alive && info.isPixel && info.claimed) {
          setPixelBadgeLabel(info.modelLabel ?? 'Google Pixel');
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Handle availability indicator
  const [handleStatus, setHandleStatus] = useState<{
    state: 'idle' | 'checking' | 'ok' | 'taken' | 'invalid';
    text: string;
  }>({ state: 'idle', text: '' });

  // Public player lookup state
  const [searchTerm, setSearchTerm] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchResults, setSearchResults] = useState<PublicPlayerProfile[]>([]);
  const [selectedLookup, setSelectedLookup] = useState<PublicPlayerProfile | null>(null);

  const localStats = useMemo(() => buildPublicStatsSummary(state), [state]);

  // Pre-fill handle & display name for first-time Google Sign-In users completing setup
  useEffect(() => {
    if (!user || profile) return;
    if (!handle.trim()) {
      const suggested = suggestHandleFromUser(user.displayName, user.email);
      if (suggested) setHandle(suggested);
    }
    if (
      user.displayName &&
      (!displayName.trim() || displayName.trim().toLowerCase() === 'player 1')
    ) {
      setDisplayName(user.displayName.trim().slice(0, 40));
    }
  }, [user?.uid, profile]);

  const hydrateEditForm = () => {
    if (!profile) return;
    setHandle(profile.handle);
    setDisplayName(profile.displayName);
    setPdgaNumber(profile.pdgaNumber ? String(profile.pdgaNumber) : '');
    setHomeCourse(profile.homeCourse ?? '');
    setThrowHand(profile.throwHand);
    setDistanceUnit(profile.distanceUnit);
    setBio(profile.bio ?? '');
    setAvatarColor(profile.avatarColor);
    setAvatarDataUrl(profile.avatarDataUrl ?? null);
    setIsPublic(profile.isPublic);
    setHandleStatus({ state: 'idle', text: '' });
  };

  const handleUploadPhoto = async () => {
    setPhotoBusy(true);
    setFeedback(null);
    try {
      const res = await pickAndCompressAvatar();
      if (res.cancelled) return;
      if (!res.ok || !res.dataUrl) {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not load photo.' });
        return;
      }
      setAvatarDataUrl(res.dataUrl);
      successHaptic();
      setFeedback({
        kind: 'ok',
        text: `Photo ready (${Math.max(1, Math.round((res.bytes ?? 0) / 1024))} KB). Save profile to store it on the server.`,
      });
    } finally {
      setPhotoBusy(false);
    }
  };

  const currentForm = (): ProfileFormInput => ({
    handle,
    displayName,
    pdgaNumber: pdgaNumber.trim() || null,
    homeCourse: homeCourse.trim() || null,
    throwHand,
    distanceUnit,
    bio: bio.trim() || null,
    avatarColor,
    avatarDataUrl,
    isPublic,
  });

  const handleCheckAvailability = async () => {
    const cleaned = normalizeHandle(handle);
    const err = validateHandle(cleaned);
    if (err) {
      setHandleStatus({ state: 'invalid', text: err });
      return;
    }
    if (profile && cleaned === profile.handle) {
      setHandleStatus({ state: 'ok', text: `@${cleaned} is your current handle.` });
      return;
    }
    setHandleStatus({ state: 'checking', text: 'Checking...' });
    try {
      const ok = await isHandleAvailable(cleaned);
      setHandleStatus(
        ok
          ? { state: 'ok', text: `@${cleaned} is available.` }
          : { state: 'taken', text: `@${cleaned} is already taken.` }
      );
    } catch {
      setHandleStatus({ state: 'invalid', text: 'Could not reach server to check handle.' });
    }
  };

  const handleQuickAvatarChange = async () => {
    setPhotoBusy(true);
    setFeedback(null);
    try {
      const res = await pickAndCompressAvatar();
      if (res.cancelled) return;
      if (!res.ok || !res.dataUrl) {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not load photo.' });
        return;
      }
      const saved = await quickUpdateAvatar(res.dataUrl);
      setFeedback({ kind: saved.ok ? 'ok' : 'err', text: saved.message });
      if (saved.ok) {
        setAvatarDataUrl(res.dataUrl);
        successHaptic();
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleQuickAvatarRemove = async () => {
    setPhotoBusy(true);
    setFeedback(null);
    try {
      const saved = await quickUpdateAvatar(null);
      setFeedback({ kind: saved.ok ? 'ok' : 'err', text: saved.message });
      if (saved.ok) {
        setAvatarDataUrl(null);
        selectHaptic();
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSignUpQuick = async () => {
    setFeedback(null);
    const res = await signUpQuick(displayName, email, password);
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) {
      successHaptic();
      setPassword('');
      setAccountTab('card');
    }
  };

  const handleSignUp = async () => {
    setFeedback(null);
    const res = await signUp(email, password, currentForm());
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) {
      successHaptic();
      setPassword('');
      setAccountTab('card');
    }
  };

  const handleSignIn = async () => {
    setFeedback(null);
    const res = await signIn(email, password);
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) {
      successHaptic();
      setPassword('');
      setAccountTab('card');
    }
  };

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    const res = await signInWithGoogle();
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) {
      successHaptic();
      setPassword('');
      if (!res.needsProfileSetup) {
        setAccountTab('card');
      }
    }
  };

  const handleCompleteProfile = async () => {
    setFeedback(null);
    const res = await completeProfile(currentForm());
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) {
      successHaptic();
      setAccountTab('card');
    }
  };

  const handleSaveEdit = async () => {
    setFeedback(null);
    const res = await saveProfile(currentForm());
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) {
      successHaptic();
      setAccountTab('card');
    }
  };

  const handleResetPassword = async () => {
    setFeedback(null);
    const res = await resetPassword(email);
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleBackup = async () => {
    setFeedback(null);
    const res = await backupNow();
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) successHaptic();
  };

  const handleRestore = async () => {
    setFeedback(null);
    const res = await restoreFromCloud();
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) successHaptic();
  };

  const handleSyncStats = async () => {
    setFeedback(null);
    const res = await syncPublicStats();
    setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) successHaptic();
  };

  const handleLookup = async () => {
    setFeedback(null);
    setSearchBusy(true);
    setSelectedLookup(null);
    try {
      const results = await searchPublicProfilesByPrefix(searchTerm);
      setSearchResults(results);
      if (results.length === 0) {
        setFeedback({
          kind: 'err',
          text: searchTerm.trim()
            ? `No public players found starting with "@${normalizeHandle(searchTerm)}".`
            : 'No public player profiles published yet.',
        });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Could not search profiles right now.' });
    } finally {
      setSearchBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    const runDelete = async () => {
      setFeedback(null);
      setConfirmDeleteArmed(false);
      const res = await deleteAccount();
      setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    };

    if (Platform.OS === 'web') {
      if (!confirmDeleteArmed) {
        setConfirmDeleteArmed(true);
        return;
      }
      await runDelete();
      return;
    }

    Alert.alert(
      'Delete Server Account',
      'Remove your uFree login, profile card, and cloud backup from the server? Your local scorecards stay safe on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: runDelete },
      ]
    );
  };

  const renderGoogleDivider = (heroMode: boolean = false) => {
    if (!googleSignInSupported) return null;
    return (
      <View style={styles.googleBlock}>
        <Pressable
          onPress={handleGoogleSignIn}
          disabled={busy}
          style={({ pressed }) => [
            styles.googleBtn,
            heroMode && styles.googleBtnHero,
            busy && { opacity: 0.6 },
            pressed && { transform: [{ translateY: 1 }] },
          ]}
        >
          <View style={styles.googleMonogram}>
            <Text style={styles.googleMonogramText}>G</Text>
          </View>
          <Text style={styles.googleBtnText}>
            {busy
              ? 'CONNECTING...'
              : heroMode
              ? 'CONTINUE WITH GOOGLE · 1 TAP'
              : 'CONTINUE WITH GOOGLE'}
          </Text>
        </Pressable>
        <View style={styles.orRuleRow}>
          <View style={styles.orRuleLine} />
          <Text style={styles.orRuleText}>
            {heroMode
              ? 'OR 3-FIELD FREE ACCOUNT (NO GOOGLE NEEDED)'
              : 'OR USE EMAIL & PASSWORD (NO GOOGLE NEEDED)'}
          </Text>
          <View style={styles.orRuleLine} />
        </View>
      </View>
    );
  };

  const renderProfileFields = (showEmailPass: boolean) => (
    <View style={styles.formStack}>
      {showEmailPass && (
        <>
          <Text style={styles.fieldLabel}>EMAIL (PRIVATE — NEVER SHOWN PUBLICLY)</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />

          <Text style={styles.fieldLabel}>PASSWORD (MIN 8 CHARACTERS)</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Choose a password"
            placeholderTextColor={Colors.textMuted}
            secureTextEntry
            autoCapitalize="none"
          />
        </>
      )}

      {/* Live Stamp Preview + Photo Upload */}
      <View style={styles.previewCard}>
        <PlayerAvatar
          displayName={displayName || 'OF'}
          avatarColor={avatarColor}
          avatarDataUrl={avatarDataUrl}
          size={54}
          borderRadius={0}
        />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.previewName} numberOfLines={1}>
            {displayName.trim() || 'Player Name'}
          </Text>
          <Text style={styles.previewHandle}>
            @{normalizeHandle(handle) || 'your_handle'} · {throwHand}
            {pdgaNumber.trim() ? ` · PDGA #${pdgaNumber.replace(/[^\d]/g, '')}` : ''}
          </Text>
          <View style={styles.photoActionRow}>
            <Pressable
              onPress={handleUploadPhoto}
              disabled={photoBusy}
              style={styles.photoBtn}
            >
              <Camera size={12} color={Colors.ink} />
              <Text style={styles.photoBtnText}>
                {photoBusy
                  ? 'LOADING...'
                  : avatarDataUrl
                  ? 'CHANGE PHOTO'
                  : 'UPLOAD PHOTO'}
              </Text>
            </Pressable>
            {avatarDataUrl && (
              <Pressable
                onPress={() => {
                  selectHaptic();
                  setAvatarDataUrl(null);
                  setFeedback({ kind: 'ok', text: 'Photo removed. Save profile to update.' });
                }}
                style={styles.photoRemoveBtn}
              >
                <Text style={styles.photoRemoveText}>REMOVE</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>

      <Text style={styles.fieldLabel}>UNIQUE HANDLE</Text>
      <View style={styles.handleRow}>
        <View style={styles.handleInputWrap}>
          <Text style={styles.handlePrefix}>@</Text>
          <TextInput
            style={styles.handleInput}
            value={handle}
            onChangeText={(txt) => {
              setHandle(txt.toLowerCase().replace(/[^a-z0-9_@]/g, ''));
              setHandleStatus({ state: 'idle', text: '' });
            }}
            placeholder="ggp_birdie"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={21}
          />
        </View>
        <Pressable onPress={handleCheckAvailability} style={styles.checkBtn}>
          <Text style={styles.checkBtnText}>CHECK</Text>
        </Pressable>
      </View>
      {handleStatus.state !== 'idle' && (
        <Text
          style={[
            styles.helperText,
            handleStatus.state === 'ok' && { color: Colors.pine },
            (handleStatus.state === 'taken' || handleStatus.state === 'invalid') && {
              color: Colors.danger,
            },
          ]}
        >
          {handleStatus.text}
        </Text>
      )}

      <Text style={styles.fieldLabel}>DISPLAY NAME</Text>
      <TextInput
        style={styles.input}
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="Your scorecard name"
        placeholderTextColor={Colors.textMuted}
        maxLength={40}
      />

      <View style={styles.dualRow}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.fieldLabel}>PDGA # (OPTIONAL)</Text>
          <TextInput
            style={styles.input}
            value={pdgaNumber}
            onChangeText={(t) => setPdgaNumber(t.replace(/[^\d]/g, ''))}
            placeholder="e.g. 123456"
            placeholderTextColor={Colors.textMuted}
            keyboardType="number-pad"
            maxLength={6}
          />
        </View>
        <View style={{ flex: 1.5, gap: 6 }}>
          <Text style={styles.fieldLabel}>HOME COURSE (OPTIONAL)</Text>
          <TextInput
            style={styles.input}
            value={homeCourse}
            onChangeText={setHomeCourse}
            placeholder="e.g. Golden Gate Park DGC"
            placeholderTextColor={Colors.textMuted}
            maxLength={80}
          />
        </View>
      </View>

      <Text style={styles.fieldLabel}>PRIMARY THROW STYLE</Text>
      <View style={styles.chipRow}>
        {THROW_HANDS.map((h) => {
          const active = throwHand === h;
          return (
            <Pressable
              key={h}
              onPress={() => {
                selectHaptic();
                setThrowHand(h);
              }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{h}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.fieldLabel}>DISTANCE UNITS</Text>
      <View style={styles.chipRow}>
        {DISTANCE_UNITS.map((u) => {
          const active = distanceUnit === u;
          return (
            <Pressable
              key={u}
              onPress={() => {
                selectHaptic();
                setDistanceUnit(u);
              }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {u === 'ft' ? 'FEET (FT)' : 'METERS (M)'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.fieldLabel}>STAMP COLOR</Text>
      <View style={styles.swatchRow}>
        {AVATAR_COLORS.map((hex) => {
          const active = avatarColor === hex;
          return (
            <Pressable
              key={hex}
              onPress={() => {
                selectHaptic();
                setAvatarColor(hex);
              }}
              style={[
                styles.swatch,
                { backgroundColor: hex },
                active && styles.swatchActive,
              ]}
            />
          );
        })}
      </View>

      <Text style={styles.fieldLabel}>BIO ({bio.length}/240)</Text>
      <TextInput
        style={[styles.input, styles.bioInput]}
        value={bio}
        onChangeText={setBio}
        placeholder="Home division, favorite mold, or note for cardmates..."
        placeholderTextColor={Colors.textMuted}
        multiline
        maxLength={240}
      />

      <View style={styles.switchRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.switchTitle}>Public Player Card</Text>
          <Text style={styles.switchSub}>
            Allow players to look up @{normalizeHandle(handle) || 'handle'} and career stats. Your email is always private.
          </Text>
        </View>
        <Switch
          value={isPublic}
          onValueChange={(v) => {
            selectHaptic();
            setIsPublic(v);
          }}
          trackColor={{ false: Colors.border, true: Colors.pineDim }}
          thumbColor={isPublic ? Colors.pine : Colors.textMuted}
        />
      </View>
    </View>
  );

  const renderLookupPanel = () => (
    <View style={styles.section}>
      <Text style={styles.sectionIndex}>FIND uFree PLAYERS</Text>
      <View style={styles.handleRow}>
        <View style={styles.handleInputWrap}>
          <Search size={14} color={Colors.textMuted} />
          <TextInput
            style={styles.handleInput}
            value={searchTerm}
            onChangeText={(t) => setSearchTerm(t.toLowerCase().replace(/[^a-z0-9_@]/g, ''))}
            placeholder="Search by handle (or leave blank)"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={handleLookup}
            returnKeyType="search"
          />
        </View>
        <Pressable onPress={handleLookup} disabled={searchBusy} style={styles.checkBtn}>
          <Text style={styles.checkBtnText}>{searchBusy ? '...' : 'SEARCH'}</Text>
        </Pressable>
      </View>

      {selectedLookup && (
        <View style={styles.sheetCard}>
          <View style={styles.cardTop}>
            <PlayerAvatar
              displayName={selectedLookup.displayName}
              avatarColor={selectedLookup.avatarColor}
              avatarDataUrl={selectedLookup.avatarDataUrl}
              size={60}
              borderRadius={0}
              borderWidth={1.75}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.cardName}>{selectedLookup.displayName}</Text>
              <Text style={styles.cardMeta}>
                @{selectedLookup.handle} · {selectedLookup.throwHand}
              </Text>
              {selectedLookup.pdgaNumber && (
                <Text style={styles.cardMeta}>PDGA #{selectedLookup.pdgaNumber}</Text>
              )}
              {selectedLookup.homeCourse && (
                <Text style={styles.cardSub}>{selectedLookup.homeCourse}</Text>
              )}
            </View>
          </View>
          {selectedLookup.bio && <Text style={styles.cardBio}>{selectedLookup.bio}</Text>}
          <View style={styles.statsGrid}>
            <View style={styles.statCell}>
              <Text style={styles.statValue}>{selectedLookup.stats.roundsPlayed}</Text>
              <Text style={styles.statLabel}>ROUNDS</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statValue}>
                {selectedLookup.stats.avgRating ?? '--'}
              </Text>
              <Text style={styles.statLabel}>RATING</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statValue}>
                {selectedLookup.stats.bestRelative !== null
                  ? formatRelativeScore(selectedLookup.stats.bestRelative)
                  : '--'}
              </Text>
              <Text style={styles.statLabel}>BEST</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={styles.statValue}>
                {selectedLookup.stats.birdiePct.toFixed(0)}%
              </Text>
              <Text style={styles.statLabel}>BIRDIE</Text>
            </View>
          </View>
        </View>
      )}

      {searchResults.length > 0 && (
        <View style={styles.listBox}>
          {searchResults.map((item, idx) => (
            <Pressable
              key={item.handle}
              onPress={() => {
                selectHaptic();
                setSelectedLookup(item);
              }}
              style={[
                styles.lookupRow,
                idx === searchResults.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <PlayerAvatar
                displayName={item.displayName}
                avatarColor={item.avatarColor}
                avatarDataUrl={item.avatarDataUrl}
                size={38}
                borderRadius={0}
                borderWidth={1.25}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.lookupName}>{item.displayName}</Text>
                <Text style={styles.lookupMeta}>
                  @{item.handle} · {item.stats.roundsPlayed} RDS ·{' '}
                  {item.stats.avgRating ?? 'NR'}
                </Text>
              </View>
              <Text style={styles.lookupView}>VIEW</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  const badgeLabel = !configured
    ? 'SETUP NEEDED'
    : profile
    ? 'SYNCED'
    : 'LOCAL ONLY';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          style={styles.iconBtn}
        >
          <ChevronLeft size={22} color={Colors.ink} strokeWidth={2.5} />
        </Pressable>
        <Text style={styles.topTitle}>PLAYER PROFILE</Text>
        <View
          style={[
            styles.statusPill,
            profile && styles.statusPillOk,
            !configured && styles.statusPillWarn,
          ]}
        >
          <Text
            style={[
              styles.statusPillText,
              profile && { color: Colors.pine },
              !configured && { color: Colors.gold },
            ]}
          >
            {badgeLabel}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {feedback && (
          <View
            style={[
              styles.banner,
              feedback.kind === 'err' ? styles.bannerErr : styles.bannerOk,
            ]}
          >
            <CheckCircle2
              size={15}
              color={feedback.kind === 'err' ? Colors.danger : Colors.pine}
            />
            <Text
              style={[
                styles.bannerText,
                { color: feedback.kind === 'err' ? Colors.danger : Colors.pine },
              ]}
            >
              {feedback.text}
            </Text>
          </View>
        )}

        {/* Unconfigured Server Notice */}
        {!configured && (
          <View style={styles.section}>
            <Text style={styles.sectionIndex}>SERVER CONFIGURATION PENDING</Text>
            <View style={styles.sheetCard}>
              <Text style={styles.cardName}>Cloud profiles are ready to connect</Text>
              <Text style={styles.bodyText}>
                uFree keeps working 100% offline as a guest right now. To store profiles and cloud backups on your Firebase Spark ($0/mo) project, fill in .env from .env.example and restart Expo.
              </Text>
              <View style={styles.codeStrip}>
                <Text style={styles.codeLine}>EXPO_PUBLIC_FIREBASE_API_KEY=...</Text>
                <Text style={styles.codeLine}>EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=...</Text>
                <Text style={styles.codeLine}>EXPO_PUBLIC_FIREBASE_PROJECT_ID=...</Text>
                <Text style={styles.codeLine}>EXPO_PUBLIC_FIREBASE_APP_ID=...</Text>
              </View>
            </View>

            <Text style={styles.sectionIndex}>LOCAL PLAYER NAME (OFFLINE)</Text>
            <TextInput
              style={styles.input}
              value={state.settings.primaryPlayerName}
              onChangeText={(txt) => updateSettings({ primaryPlayerName: txt })}
              placeholder="Your name on scorecards"
              placeholderTextColor={Colors.textMuted}
            />
            <Pressable
              onPress={() => router.push('/transfer')}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>OPEN TRANSFER & LOCAL BACKUP</Text>
            </Pressable>
          </View>
        )}

        {/* Loading Auth */}
        {configured && authLoading && (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={Colors.ink} />
            <Text style={styles.bodyText}>Checking uFree server session...</Text>
          </View>
        )}

        {/* Signed Out */}
        {configured && !authLoading && !user && (
          <>
            <View style={styles.trustStrip}>
              <ShieldCheck size={15} color={Colors.pine} />
              <Text style={styles.trustText}>
                100% free forever · Offline scoring never needs a login.
              </Text>
            </View>

            <View style={styles.tabRow}>
              {(
                [
                  { key: 'signup', label: 'QUICK START' },
                  { key: 'signin', label: 'SIGN IN' },
                  { key: 'lookup', label: 'LOOKUP' },
                ] as const
              ).map((t) => {
                const active = guestTab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => {
                      selectHaptic();
                      setGuestTab(t.key);
                      setFeedback(null);
                    }}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {guestTab === 'signin' && (
              <View style={styles.section}>
                <Text style={styles.sectionIndex}>SIGN IN TO uFree</Text>
                {renderGoogleDivider(false)}
                <View style={styles.formStack}>
                  <Text style={styles.fieldLabel}>EMAIL</Text>
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={Colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />
                  <Text style={styles.fieldLabel}>PASSWORD</Text>
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Your password"
                    placeholderTextColor={Colors.textMuted}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </View>

                <Pressable
                  onPress={handleSignIn}
                  disabled={busy}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    busy && { opacity: 0.6 },
                    pressed && { transform: [{ translateY: 2 }] },
                  ]}
                >
                  <Text style={styles.primaryBtnText}>
                    {busy ? 'SIGNING IN...' : 'SIGN IN'}
                  </Text>
                </Pressable>

                <Pressable onPress={handleResetPassword} style={styles.linkBtn}>
                  <Text style={styles.linkBtnText}>SEND PASSWORD RESET EMAIL</Text>
                </Pressable>
              </View>
            )}

            {guestTab === 'signup' && (
              <View style={[styles.section, styles.quickStartSection]}>
                {renderGoogleDivider(true)}
                <View style={styles.quickFormStack}>
                  <Text style={styles.fieldLabel}>YOUR NAME</Text>
                  <TextInput
                    style={styles.input}
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder="e.g. Jordan"
                    placeholderTextColor={Colors.textMuted}
                    maxLength={40}
                    returnKeyType="next"
                  />

                  <Text style={styles.fieldLabel}>EMAIL</Text>
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={Colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    returnKeyType="next"
                  />

                  <Text style={styles.fieldLabel}>PASSWORD (8+ CHARS)</Text>
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Choose a password"
                    placeholderTextColor={Colors.textMuted}
                    secureTextEntry
                    autoCapitalize="none"
                    returnKeyType="done"
                    onSubmitEditing={handleSignUpQuick}
                  />
                </View>

                <Pressable
                  onPress={handleSignUpQuick}
                  disabled={busy}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    busy && { opacity: 0.6 },
                    pressed && { transform: [{ translateY: 2 }] },
                  ]}
                >
                  <UserPlus size={16} color={Colors.surface} />
                  <Text style={styles.primaryBtnText}>
                    {busy ? 'CREATING...' : 'START FREE ACCOUNT'}
                  </Text>
                </Pressable>

                <Text style={styles.quickHint}>
                  Auto-assigns your @handle. Add photo, PDGA # &amp; bio anytime in Edit.
                </Text>
              </View>
            )}

            {guestTab === 'lookup' && renderLookupPanel()}
          </>
        )}

        {/* Signed In, Missing Profile Doc (interrupted signup recovery) */}
        {configured && !authLoading && user && !profile && (
          <View style={styles.section}>
            <Text style={styles.sectionIndex}>FINISH PROFILE SETUP</Text>
            <Text style={styles.bodyText}>
              Signed in as {user.email}. Choose your handle and scorecard details to store your profile on the server.
            </Text>
            {renderProfileFields(false)}
            <Pressable
              onPress={handleCompleteProfile}
              disabled={busy}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>
                {busy ? 'SAVING...' : 'SAVE PROFILE TO SERVER'}
              </Text>
            </Pressable>
            <Pressable onPress={signOut} style={styles.secondaryBtn}>
              <LogOut size={14} color={Colors.ink} />
              <Text style={styles.secondaryBtnText}>SIGN OUT</Text>
            </Pressable>
          </View>
        )}

        {/* Signed In With Full Profile */}
        {configured && !authLoading && user && profile && (
          <>
            <View style={styles.tabRow}>
              {(
                [
                  { key: 'card', label: 'MY CARD' },
                  { key: 'edit', label: 'EDIT' },
                  { key: 'lookup', label: 'LOOKUP' },
                ] as const
              ).map((t) => {
                const active = accountTab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => {
                      selectHaptic();
                      if (t.key === 'edit') hydrateEditForm();
                      setAccountTab(t.key);
                      setConfirmDeleteArmed(false);
                      setFeedback(null);
                    }}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {accountTab === 'card' && (
              <>
                <View style={styles.sheetCard}>
                  <View style={styles.cardTop}>
                    <PlayerAvatar
                      displayName={profile.displayName}
                      avatarColor={profile.avatarColor}
                      avatarDataUrl={profile.avatarDataUrl}
                      size={62}
                      borderRadius={0}
                      borderWidth={1.75}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.cardName}>{profile.displayName}</Text>
                      <Text style={styles.cardMeta}>
                        @{profile.handle} · {profile.throwHand} · {profile.distanceUnit.toUpperCase()}
                      </Text>
                      {profile.pdgaNumber && (
                        <Text style={styles.cardMeta}>PDGA #{profile.pdgaNumber}</Text>
                      )}
                      {profile.homeCourse && (
                        <Text style={styles.cardSub}>{profile.homeCourse}</Text>
                      )}
                      {pixelBadgeLabel && (
                        <View style={styles.pixelFounderBadge}>
                          <Text style={styles.pixelFounderBadgeText} numberOfLines={1}>
                            PIXEL BAY FOUNDER · {pixelBadgeLabel.toUpperCase()}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  {profile.bio && <Text style={styles.cardBio}>{profile.bio}</Text>}

                  <View style={styles.cardQuickRow}>
                    <Pressable
                      onPress={handleQuickAvatarChange}
                      disabled={photoBusy || busy}
                      style={[styles.photoBtn, (photoBusy || busy) && { opacity: 0.6 }]}
                    >
                      <Camera size={12} color={Colors.ink} />
                      <Text style={styles.photoBtnText}>
                        {photoBusy
                          ? 'SAVING...'
                          : profile.avatarDataUrl
                          ? 'CHANGE PHOTO'
                          : 'ADD PHOTO'}
                      </Text>
                    </Pressable>
                    {profile.avatarDataUrl && (
                      <Pressable
                        onPress={handleQuickAvatarRemove}
                        disabled={photoBusy || busy}
                        style={styles.photoRemoveBtn}
                      >
                        <Text style={styles.photoRemoveText}>REMOVE</Text>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => router.replace('/(tabs)')}
                      style={styles.cardPlayBtn}
                    >
                      <Text style={styles.cardPlayBtnText}>PLAY NOW</Text>
                      <ArrowRight size={12} color={Colors.pine} strokeWidth={2.5} />
                    </Pressable>
                  </View>

                  <View style={styles.privacyRow}>
                    {profile.isPublic ? (
                      <Eye size={13} color={Colors.pine} />
                    ) : (
                      <EyeOff size={13} color={Colors.textMuted} />
                    )}
                    <Text style={styles.privacyText}>
                      {profile.isPublic
                        ? 'PUBLIC CARD ON LOOKUP · EMAIL PRIVATE'
                        : 'PRIVATE CARD · HIDDEN FROM LOOKUP'}
                    </Text>
                  </View>

                  <View style={styles.statsGrid}>
                    <View style={styles.statCell}>
                      <Text style={styles.statValue}>{localStats.roundsPlayed}</Text>
                      <Text style={styles.statLabel}>ROUNDS</Text>
                    </View>
                    <View style={styles.statCell}>
                      <Text style={styles.statValue}>{localStats.avgRating ?? '--'}</Text>
                      <Text style={styles.statLabel}>RATING</Text>
                    </View>
                    <View style={styles.statCell}>
                      <Text style={styles.statValue}>
                        {localStats.bestRelative !== null
                          ? formatRelativeScore(localStats.bestRelative)
                          : '--'}
                      </Text>
                      <Text style={styles.statLabel}>BEST</Text>
                    </View>
                    <View style={styles.statCell}>
                      <Text style={styles.statValue}>
                        {localStats.c1xPct !== null ? `${localStats.c1xPct.toFixed(0)}%` : '--'}
                      </Text>
                      <Text style={styles.statLabel}>C1X</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionIndex}>CLOUD BACKUP & SYNC</Text>
                  <View style={styles.backupBox}>
                    <View style={styles.backupHead}>
                      <Cloud size={16} color={Colors.sky} />
                      <Text style={styles.backupTitle}>
                        {backupMeta
                          ? `Last backup: ${formatShortDate(backupMeta.updatedAt)}`
                          : 'No server backup uploaded yet'}
                      </Text>
                    </View>
                    {backupMeta ? (
                      <Text style={styles.backupMeta}>
                        {backupMeta.counts.rounds} rounds · {backupMeta.counts.courses} courses ·{' '}
                        {backupMeta.counts.bag} discs · {backupMeta.counts.caddyBookCourses} caddy books ·{' '}
                        {Math.max(1, Math.round(backupMeta.bytes / 1024))} / 927 KB ({backupMeta.deviceLabel})
                      </Text>
                    ) : (
                      <Text style={styles.backupMeta}>
                        Stores one compressed snapshot of your rounds, courses, bag, throw logs, practice drills, leagues, and caddy book notes.
                      </Text>
                    )}
                  </View>

                  <Pressable
                    onPress={handleBackup}
                    disabled={busy}
                    style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
                  >
                    <CloudUpload size={16} color={Colors.surface} />
                    <Text style={styles.primaryBtnText}>
                      {busy ? 'SYNCING...' : 'BACKUP TO SERVER'}
                    </Text>
                  </Pressable>

                  <View style={styles.dualRow}>
                    <Pressable
                      onPress={handleRestore}
                      disabled={busy || !backupMeta}
                      style={[
                        styles.secondaryBtn,
                        { flex: 1 },
                        (!backupMeta || busy) && { opacity: 0.45 },
                      ]}
                    >
                      <CloudDownload size={14} color={Colors.ink} />
                      <Text style={styles.secondaryBtnText}>RESTORE & MERGE</Text>
                    </Pressable>
                    <Pressable
                      onPress={handleSyncStats}
                      disabled={busy || !profile.isPublic}
                      style={[
                        styles.secondaryBtn,
                        { flex: 1 },
                        (!profile.isPublic || busy) && { opacity: 0.45 },
                      ]}
                    >
                      <RefreshCw size={14} color={Colors.pine} />
                      <Text style={styles.secondaryBtnText}>SYNC STATS</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={[styles.section, { borderBottomWidth: 0 }]}>
                  <Text style={styles.sectionIndex}>ACCOUNT ({profile.email})</Text>
                  <Pressable onPress={signOut} disabled={busy} style={styles.secondaryBtn}>
                    <LogOut size={14} color={Colors.ink} />
                    <Text style={styles.secondaryBtnText}>SIGN OUT</Text>
                  </Pressable>

                  <Pressable
                    onPress={handleDeleteAccount}
                    disabled={busy}
                    style={[
                      styles.deleteBtn,
                      confirmDeleteArmed && styles.deleteBtnArmed,
                    ]}
                  >
                    <Trash2
                      size={14}
                      color={confirmDeleteArmed ? Colors.surface : Colors.danger}
                    />
                    <Text
                      style={[
                        styles.deleteBtnText,
                        confirmDeleteArmed && { color: Colors.surface },
                      ]}
                    >
                      {confirmDeleteArmed
                        ? 'TAP AGAIN TO CONFIRM DELETE'
                        : 'DELETE SERVER ACCOUNT'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}

            {accountTab === 'edit' && (
              <View style={styles.section}>
                <Text style={styles.sectionIndex}>EDIT SERVER PROFILE</Text>
                {renderProfileFields(false)}
                <Pressable
                  onPress={handleSaveEdit}
                  disabled={busy}
                  style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
                >
                  <Text style={styles.primaryBtnText}>
                    {busy ? 'SAVING...' : 'SAVE CHANGES'}
                  </Text>
                </Pressable>
              </View>
            )}

            {accountTab === 'lookup' && renderLookupPanel()}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Colors.tabBar,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 20,
    letterSpacing: 0.8,
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  statusPillOk: {
    borderColor: Colors.pine,
    backgroundColor: Colors.pineDim,
  },
  statusPillWarn: {
    borderColor: Colors.gold,
    backgroundColor: Colors.goldDim,
  },
  statusPillText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 36,
    gap: 14,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 0,
    borderWidth: 1.5,
  },
  bannerOk: {
    backgroundColor: Colors.pineDim,
    borderColor: Colors.pine,
  },
  bannerErr: {
    backgroundColor: Colors.doubleDim,
    borderColor: Colors.danger,
  },
  bannerText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    flex: 1,
  },
  trustStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.pineDim,
    borderWidth: 1.25,
    borderColor: Colors.pine,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  trustText: {
    fontFamily: Fonts.sansMed,
    color: Colors.ink,
    fontSize: 12,
    lineHeight: 16,
    flex: 1,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
  },
  tabBtnActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  tabText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  tabTextActive: {
    color: Colors.surface,
  },
  section: {
    gap: 11,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sectionIndex: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.8,
  },
  formStack: {
    gap: 9,
  },
  fieldLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.5,
    marginBottom: -4,
  },
  input: {
    fontFamily: Fonts.sansMed,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  bioInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  handleRow: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
  },
  handleInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    paddingHorizontal: 10,
  },
  handlePrefix: {
    fontFamily: Fonts.monoBold,
    color: Colors.accent,
    fontSize: 14,
  },
  handleInput: {
    flex: 1,
    fontFamily: Fonts.mono,
    color: Colors.ink,
    fontSize: 13,
    paddingVertical: 10,
  },
  checkBtn: {
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  checkBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  helperText: {
    fontFamily: Fonts.sansMed,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: -4,
  },
  dualRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 7,
  },
  chip: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
  },
  chipActive: {
    backgroundColor: Colors.ink,
    borderColor: Colors.ink,
  },
  chipText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  chipTextActive: {
    color: Colors.surface,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 10,
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 0,
    borderWidth: 2,
    borderColor: Colors.border,
  },
  swatchActive: {
    borderWidth: 3,
    borderColor: Colors.ink,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 12,
  },
  switchTitle: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 13,
  },
  switchSub: {
    fontFamily: Fonts.sans,
    color: Colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRightWidth: 2.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    padding: 11,
  },
  avatarStamp: {
    width: 44,
    height: 44,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: Fonts.displayBlack,
    color: Colors.surface,
    fontSize: 20,
    letterSpacing: 0.5,
  },
  previewName: {
    fontFamily: Fonts.displayBold,
    color: Colors.ink,
    fontSize: 20,
  },
  previewHandle: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 11,
  },
  sheetCard: {
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 5,
    borderRightWidth: 3,
    borderRadius: 0,
    padding: 14,
    gap: 11,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarStampLg: {
    width: 56,
    height: 56,
    borderRadius: 0,
    borderWidth: 1.75,
    borderColor: Colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitialsLg: {
    fontFamily: Fonts.displayBlack,
    color: Colors.surface,
    fontSize: 26,
    letterSpacing: 0.6,
  },
  avatarStampSm: {
    width: 34,
    height: 34,
    borderRadius: 0,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitialsSm: {
    fontFamily: Fonts.displayBlack,
    color: Colors.surface,
    fontSize: 15,
  },
  cardName: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 24,
    lineHeight: 26,
  },
  cardMeta: {
    fontFamily: Fonts.monoBold,
    color: Colors.textSecondary,
    fontSize: 11,
    letterSpacing: 0.3,
  },
  cardSub: {
    fontFamily: Fonts.sansMed,
    color: Colors.textMuted,
    fontSize: 12,
  },
  cardBio: {
    fontFamily: Fonts.sans,
    color: Colors.textPrimary,
    fontSize: 13,
    lineHeight: 18,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  privacyText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  statsGrid: {
    flexDirection: 'row',
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    overflow: 'hidden',
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    backgroundColor: Colors.bg,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  statValue: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 21,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 9,
    letterSpacing: 0.5,
  },
  backupBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 12,
    gap: 5,
  },
  backupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  backupTitle: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 13,
  },
  backupMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10.5,
    lineHeight: 16,
  },
  bodyText: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  codeStrip: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 0,
    padding: 10,
    gap: 3,
  },
  codeLine: {
    fontFamily: Fonts.mono,
    color: Colors.ink,
    fontSize: 10.5,
  },
  listBox: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  lookupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  lookupName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 13.5,
  },
  lookupMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textMuted,
    fontSize: 10,
  },
  lookupView: {
    fontFamily: Fonts.monoBold,
    color: Colors.accent,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.accent,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 5,
    borderRightWidth: 3,
    paddingVertical: 13,
    borderRadius: 0,
  },
  primaryBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.7,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 0,
  },
  secondaryBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  linkBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  linkBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.sky,
    fontSize: 10.5,
    letterSpacing: 0.5,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.doubleDim,
    borderWidth: 1.25,
    borderColor: Colors.danger,
    paddingVertical: 11,
    borderRadius: 0,
  },
  deleteBtnArmed: {
    backgroundColor: Colors.danger,
    borderColor: Colors.ink,
  },
  deleteBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.danger,
    fontSize: 10.5,
    letterSpacing: 0.6,
  },
  googleBlock: {
    gap: 10,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.ink,
    borderBottomWidth: 4,
    borderRightWidth: 2.5,
    paddingVertical: 11,
    borderRadius: 0,
  },
  googleMonogram: {
    width: 22,
    height: 22,
    borderRadius: 0,
    backgroundColor: Colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleMonogramText: {
    fontFamily: Fonts.displayBlack,
    color: Colors.surface,
    fontSize: 14,
    lineHeight: 16,
  },
  googleBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 11.5,
    letterSpacing: 0.7,
  },
  orRuleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orRuleLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  orRuleText: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  photoActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 3,
  },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.ink,
    borderRadius: 0,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  photoBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.ink,
    letterSpacing: 0.4,
  },
  googleBtnHero: {
    borderBottomWidth: 5,
    borderRightWidth: 3,
    paddingVertical: 14,
  },
  quickStartSection: {
    gap: 12,
    borderBottomWidth: 0,
  },
  quickFormStack: {
    gap: 8,
  },
  quickHint: {
    fontFamily: Fonts.sans,
    color: Colors.textMuted,
    fontSize: 11.5,
    lineHeight: 16,
    textAlign: 'center',
  },
  cardQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  cardPlayBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.pineDim,
    borderWidth: 1.5,
    borderColor: Colors.pine,
    borderRadius: 0,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  cardPlayBtnText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.pine,
    letterSpacing: 0.5,
  },
  photoRemoveBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: Colors.danger,
    backgroundColor: Colors.doubleDim,
  },
  photoRemoveText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9.5,
    color: Colors.danger,
    letterSpacing: 0.4,
  },
  pixelFounderBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: Colors.skyDim,
    borderWidth: 1.5,
    borderColor: '#4285F4',
    borderRadius: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pixelFounderBadgeText: {
    fontFamily: Fonts.monoBold,
    fontSize: 8.5,
    color: Colors.ink,
    letterSpacing: 0.4,
  },
});
